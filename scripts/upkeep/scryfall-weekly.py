"""The weekly check for new Scryfall words. The owner's choice.

    python3 -I scripts/upkeep/scryfall-weekly.py --report REPORT.md [--issue]
    python3 -I scripts/upkeep/scryfall-weekly.py --dry-run
    python3 -I scripts/upkeep/scryfall-weekly.py --self-test

Reads what Scryfall says today and compares it with what Arena knows, the
committed file server/src/main/resources/cards/scryfall-known.json (the
server reads it too: its catalog names and which card shapes are tokens,
emblems or art cards). What it reads, the same as the Windows Deck Builder's
weekly check (tests/taxonomy_audit.py there):

  - Scryfall's eleven catalogs (card types, the subtype lists, keywords and
    ability words), and any "<type>-types" list Scryfall keeps for a card
    type Arena keeps no subtype list for;
  - from its default_cards bulk file: the card shapes (layouts), legality
    words, formats, rarities, set types, and the mana symbols in costs.

New values are written as a plain-words report. With --issue the report goes
into one GitHub issue (gh, GH_TOKEN): opened if none is open, updated if one
is, closed when nothing is new any more. Never two.

It talks to Scryfall only as Scryfall's published rules allow (AGENTS
CARD-002): an accurate User-Agent and an Accept header, API requests at
least 100 ms apart, the bulk file read once (this runs weekly), and a 429
stops every request for at least 30 seconds.

--dry-run reads the catalogs only and prints what is new; no bulk file, no
issue. --self-test runs the whole check against a stand-in Scryfall and a
pretend gh, on the fixture in scripts/upkeep/fixtures/scryfall-weekly/.
"""

import codecs
import gzip
import http.server
import json
import os
import pathlib
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
KNOWN = ROOT / "server" / "src" / "main" / "resources" / "cards" / "scryfall-known.json"
FIXTURE = ROOT / "scripts" / "upkeep" / "fixtures" / "scryfall-weekly"
API = "https://api.scryfall.com"
ACCEPT = "application/json;q=0.9,*/*;q=0.8"
GAP = 0.1
SLOW_DOWN = 30.0
TRIES = 3
ISSUE_TITLE = "New Scryfall words Arena doesn't know yet"

# The report's words for each list, in the order shown.
WORDS = {
    "card-types": "Card types",
    "artifact-types": "Artifact subtypes",
    "battle-types": "Battle subtypes",
    "creature-types": "Creature subtypes",
    "enchantment-types": "Enchantment subtypes",
    "land-types": "Land subtypes",
    "planeswalker-types": "Planeswalker subtypes",
    "spell-types": "Instant and sorcery subtypes",
    "keyword-abilities": "Keyword abilities",
    "keyword-actions": "Keyword actions",
    "ability-words": "Ability words",
    "subtypeLists": "Subtype lists Scryfall keeps that Arena doesn't",
    "layouts": "Card shapes (layouts)",
    "legalityStatuses": "Legality words",
    "formats": "Formats",
    "rarities": "Rarities",
    "setTypes": "Set types",
    "manaSymbols": "Mana symbols in costs",
}


class Scryfall:
    """Requests to Scryfall as its rules ask. `sleep` and `clock` are swappable for the self-test."""

    def __init__(self, api, version, sleep=time.sleep, clock=time.monotonic):
        self.api = api.rstrip("/")
        self.agent = f"ProxicArena/{version}"
        self.sleep = sleep
        self.clock = clock
        self.last = None

    def open(self, url):
        for attempt in range(1, TRIES + 1):
            if url.startswith(self.api) and self.last is not None:
                wait = GAP - (self.clock() - self.last)
                if wait > 0:
                    self.sleep(wait)
            if url.startswith(self.api):
                self.last = self.clock()
            request = urllib.request.Request(url, headers={"User-Agent": self.agent, "Accept": ACCEPT})
            try:
                return urllib.request.urlopen(request, timeout=60)
            except urllib.error.HTTPError as error:
                if error.code != 429 or attempt == TRIES:
                    raise
                after = error.headers.get("Retry-After", "")
                self.sleep(max(SLOW_DOWN, float(after) if after.isdigit() else 0.0))
        raise AssertionError("unreachable")

    def json(self, path):
        with self.open(f"{self.api}{path}") as answer:
            return json.load(answer)

    def catalog(self, name):
        """A catalog's values, or None when Scryfall keeps no such list (404)."""
        try:
            return list(self.json(f"/catalog/{name}").get("data", []))
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise

    def bulk_cards(self):
        """Every card object of today's default_cards file, one at a time."""
        item = self.json("/bulk-data/default_cards")
        url = item.get("jsonl_download_uri") or item["download_uri"]
        with self.open(url) as answer:
            stream = gzip.GzipFile(fileobj=answer) if url.endswith(".gz") else answer
            yield from cards_in(stream)


def cards_in(stream, size=1 << 16):
    """Card objects from a JSON array or JSON lines, read a piece at a time, never whole.
    A piece can end inside a character (é is two bytes), so the bytes go through one
    decoder that keeps the half until the rest arrives."""
    decoder = json.JSONDecoder()
    utf8 = codecs.getincrementaldecoder("utf-8")()
    text = ""
    while True:
        piece = stream.read(size)
        text += utf8.decode(piece, final=not piece) if isinstance(piece, bytes) else piece
        at = 0
        while True:
            while at < len(text) and text[at] in " \t\r\n,[]":
                at += 1
            if at >= len(text):
                break
            try:
                card, at = decoder.raw_decode(text, at)
            except ValueError:
                break
            yield card
        text = text[at:]
        if not piece:
            if text.strip(" \t\r\n,[]"):
                raise ValueError("Scryfall's card file ends part-way through a card")
            return


def cost_symbols(cost):
    return {part.split("}")[0] for part in (cost or "").split("{")[1:] if "}" in part}


def today(scryfall, known, with_bulk):
    """What Scryfall says now, in the known file's shape (lists only)."""
    seen = {name: scryfall.catalog(name) or [] for name in known["catalogs"]}
    kept = {name.split("-")[0].casefold() for name in known["catalogs"]}
    seen["subtypeLists"] = []
    for card_type in seen["card-types"]:
        name = f"{card_type.casefold()}-types"
        if card_type.casefold() not in kept and scryfall.catalog(name) is not None:
            seen["subtypeLists"].append(name)
    if with_bulk:
        found = {key: set() for key in ("layouts", "legalityStatuses", "formats", "rarities", "setTypes", "manaSymbols")}
        for card in scryfall.bulk_cards():
            found["layouts"].add(card.get("layout", ""))
            found["legalityStatuses"].update((card.get("legalities") or {}).values())
            found["formats"].update(card.get("legalities") or {})
            found["rarities"].add(card.get("rarity", ""))
            found["setTypes"].add(card.get("set_type", ""))
            if card.get("set_type") != "funny" and card.get("layout") not in known["layouts"]["art"]:
                faces = card.get("card_faces") or []
                for cost in [card.get("mana_cost")] + [face.get("mana_cost") for face in faces]:
                    found["manaSymbols"].update(f"{{{symbol}}}" for symbol in cost_symbols(cost))
        seen.update({key: sorted(values - {""}) for key, values in found.items()})
    return seen


def known_lists(known):
    lists = dict(known["catalogs"])
    lists["subtypeLists"] = []
    lists["layouts"] = [shape for shapes in known["layouts"].values() for shape in shapes]
    for key in ("legalityStatuses", "formats", "rarities", "setTypes", "manaSymbols"):
        lists[key] = known[key]
    return lists


def news(seen, known):
    """{list: new values}, only for lists read this run."""
    lists = known_lists(known)
    gained = {}
    for key in WORDS:
        if key in seen:
            new = sorted(set(seen[key]) - set(lists.get(key, [])), key=str.casefold)
            if new:
                gained[key] = new
    return gained


def report(gained, run_url=""):
    if not gained:
        return "Nothing new: Scryfall uses no word Arena doesn't know.\n"
    lines = [
        "Scryfall uses words Arena doesn't know yet. Each needs a look: does the Deck Builder",
        "page's search show it, and does the server sort it right? Then add it to",
        "`server/src/main/resources/cards/scryfall-known.json`, and this issue closes on the next run.",
        "",
    ]
    for key, values in gained.items():
        lines.append(f"- **{WORDS[key]}** ({len(values)}): {', '.join(values)}")
    if run_url:
        lines += ["", f"Run: {run_url}"]
    return "\n".join(lines) + "\n"


def file_issue(gained, body, gh):
    """Open, update or close the one issue. `gh(args) -> stdout`. Returns what was done."""
    # Only our own: anybody can open an issue with this title.
    found = gh(["issue", "list", "--app", "github-actions", "--state", "open",
                "--search", f'"{ISSUE_TITLE}" in:title', "--json", "number,title"])
    numbers = [item["number"] for item in json.loads(found or "[]") if item.get("title") == ISSUE_TITLE]
    if numbers and gained:
        gh(["issue", "edit", str(numbers[0]), "--body", body])
        return f"updated #{numbers[0]}"
    if numbers:
        gh(["issue", "close", str(numbers[0]), "--comment", "Nothing new any more: Arena knows every word Scryfall uses."])
        return f"closed #{numbers[0]}"
    if gained:
        gh(["issue", "create", "--title", ISSUE_TITLE, "--body", body])
        return "opened"
    return "nothing to do"


def real_gh(args):
    return subprocess.run(["gh", *args], check=True, capture_output=True, text=True).stdout


def version():
    return (ROOT / "VERSION").read_text(encoding="utf-8").strip()


def main(argv):
    known = json.loads(KNOWN.read_text(encoding="utf-8"))
    if argv == ["--dry-run"]:
        gained = news(today(Scryfall(API, version()), known, with_bulk=False), known)
        print(report(gained), end="")
        return 0
    if len(argv) not in (2, 3) or argv[0] != "--report" or argv[2:] not in ([], ["--issue"]):
        print(__doc__)
        return 2
    gained = news(today(Scryfall(API, version()), known, with_bulk=True), known)
    run_url = os.environ.get("RUN_URL", "")
    body = report(gained, run_url)
    pathlib.Path(argv[1]).write_text(body, encoding="utf-8")
    print(body, end="")
    if argv[2:] == ["--issue"]:
        print(f"The issue: {file_issue(gained, body, real_gh)}")
    return 0


# --- the self-test -----------------------------------------------------------


def self_test():
    known = json.loads((FIXTURE / "known.json").read_text(encoding="utf-8"))
    catalogs = json.loads((FIXTURE / "catalogs.json").read_text(encoding="utf-8"))
    cards = (FIXTURE / "cards.jsonl").read_bytes()
    seen_requests = []
    slowed = {"left": 1}

    class StandIn(http.server.BaseHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            seen_requests.append((self.path, self.headers.get("User-Agent"), self.headers.get("Accept")))
            if self.path == "/catalog/creature-types" and slowed["left"]:
                slowed["left"] -= 1
                self.send_response(429)
                self.send_header("Retry-After", "1")
                self.end_headers()
                return
            if self.path.startswith("/catalog/"):
                values = catalogs.get(self.path.removeprefix("/catalog/"))
                body = json.dumps({"data": values}).encode() if values is not None else b"{}"
                self.send_response(200 if values is not None else 404)
            elif self.path == "/bulk-data/default_cards":
                body = json.dumps({"jsonl_download_uri": f"http://127.0.0.1:{port}/file/cards.jsonl"}).encode()
                self.send_response(200)
            elif self.path == "/file/cards.jsonl":
                body = cards
                self.send_response(200)
            else:
                body = b""
                self.send_response(404)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), StandIn)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    sleeps, moments = [], []
    clock = {"now": 0.0}

    def pretend_sleep(seconds):
        sleeps.append(seconds)
        clock["now"] += seconds

    def pretend_clock():
        moments.append(clock["now"])
        return clock["now"]

    failures = []

    def expect(what, ok):
        if not ok:
            failures.append(what)

    try:
        api = f"http://127.0.0.1:{port}"
        seen = today(Scryfall(api, "9.9.9", pretend_sleep, pretend_clock), known, with_bulk=True)
        gained = news(seen, known)
        expect("every request names Arena and its version", all(agent == "ProxicArena/9.9.9" for _, agent, _ in seen_requests))
        expect("every request carries the Accept header", all(accept == ACCEPT for _, _, accept in seen_requests))
        expect("a 429 waits at least 30 seconds", SLOW_DOWN in sleeps)
        # The pretend clock moves only when slept, so each request after the first
        # (bar the one after the 30 s wait) must have waited its 100 ms. (The
        # stand-in serves the file from the API's own address, so it waits too.)
        gaps = [s for s in sleeps if s != SLOW_DOWN]
        expect("API requests are at least 100 ms apart", len(gaps) == len(seen_requests) - 2 and set(gaps) == {GAP})
        expect("the bulk file is read once", sum(path == "/file/cards.jsonl" for path, _, _ in seen_requests) == 1)
        expect(
            "the new words are found, and nothing Arena knows",
            gained
            == {
                "creature-types": ["Snail"],
                "subtypeLists": ["dungeon-types"],
                "layouts": ["station"],
                "legalityStatuses": ["suspended"],
                "formats": ["newformat"],
                "manaSymbols": ["{TK}"],
            },
        )
        body = report(gained, "https://example.test/run/1")
        expect("the report says it in plain words", "- **Creature subtypes** (1): Snail" in body)
        expect("the report says how to fix it", "scryfall-known.json" in body)
        expect("nothing new says so", report({}).startswith("Nothing new"))
        cut = cards[: len(cards) // 2]
        try:
            list(cards_in(__import__("io").BytesIO(cut)))
            expect("a cut-off card file is a failure", False)
        except ValueError:
            pass
        array = b"[" + b",".join(cards.splitlines()) + b"]"
        accented = b'{"name": "Lim-D\xc3\xbbl\'s Vault"}\n' * 3
        expect("a character split between two pieces reads whole",
               [c["name"] for c in cards_in(__import__("io").BytesIO(accented), size=6)] == ["Lim-D\u00fbl's Vault"] * 3)
        expect("a JSON array reads the same", len(list(cards_in(__import__("io").BytesIO(array)))) == len(cards.splitlines()))

        def pretend_gh(open_issues):
            calls = []

            def gh(args):
                calls.append(args[:2])
                if args[:2] == ["issue", "list"]:
                    return json.dumps(open_issues)
                return ""

            return gh, calls

        gh, calls = pretend_gh([])
        expect("no open issue: one is opened", file_issue(gained, body, gh) == "opened" and ["issue", "create"] in calls)
        gh, calls = pretend_gh([{"number": 7, "title": ISSUE_TITLE}, {"number": 8, "title": "Other"}])
        expect(
            "an open issue is updated, never a second",
            file_issue(gained, body, gh) == "updated #7" and ["issue", "create"] not in calls,
        )
        gh, calls = pretend_gh([{"number": 7, "title": ISSUE_TITLE}])
        expect("nothing new closes the open issue", file_issue({}, report({}), gh) == "closed #7")
        gh, calls = pretend_gh([])
        expect("nothing new and no issue: nothing done", file_issue({}, report({}), gh) == "nothing to do" and len(calls) == 1)
        real = json.loads(KNOWN.read_text(encoding="utf-8"))
        expect("the real known file has the eleven catalogs", len(real["catalogs"]) == 11 and all(real["catalogs"].values()))
    finally:
        server.shutdown()
    if failures:
        for failure in failures:
            print(f"FAIL: {failure}")
        return 1
    print("scryfall-weekly self-test passed: headers, spacing, 429 wait, new words, report, one issue")
    return 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        sys.exit(self_test())
    sys.exit(main(sys.argv[1:]))
