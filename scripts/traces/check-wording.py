"""The player's words follow the owner's rules, over whole games.

    python -I scripts/traces/check-wording.py [--res <forge res dir>] [--report-only] <trace.jsonl>...
    python -I scripts/traces/check-wording.py --self-test
    python -I scripts/traces/check-wording.py --source [--root <repo>] [--report-only]

--source reads the source instead of traces: every
player page's strings (frontend/src, through scripts/upkeep/page-strings.mjs and
the frontend's own TypeScript, so frontend/node_modules must be installed),
every server string (server/src/main/kotlin) and the worker's deck-check
words (ForgeRuntime.Resolution), and fails on what source_rules lists: a dash
(the type line's excepted), "(s)", "colour", "Forge", a number written as a
word, "match", "cannot" and a curly apostrophe. Admin pages, logs, exceptions,
comments and code (class names, SQL, CSS, imports) are left out; see
check_source.

Reads every player-visible text field the worker sent in the traces'
DECISION_REQUEST, MATCH_SNAPSHOT (the report window, the reveal tray, the
stack, the play log, the notices, the act button's reason, payments,
players and the card fields), GAME_ENDED and ERROR frames -- never
Forge's own GAME_LOG, which goes only to the admin's game record --
with card and player names replaced by placeholders first, and fails on
(docs/game/PLAYER_WORDS.md):

  dash     an em or en dash, " -- " or a spaced hyphen " - ", except the
           printed type line ("Creature — Goblin") and printed card text
           quoted in a label (owner 2026-11-20, "Keep as printed":
           "Landfall —", "Choose one —", "Ward—{2}"): the words before the
           dash are matched against the card's own text -- its Forge
           script (with --res) and the printed-text fields the frames
           carry (keywords, modes, a room's or emblem's "says") --
           never against a sentence of our own; a card's rules text
           ("rulesText") is printed text, its dashes its own
  number   a card number after a name, " (68)"
  maybe    Forge's "(s)" plural
  spaces   a double space
  colour   "colour" / "Colour" (the owner: "color")
  forge    the word "Forge"
  raw      Forge's own search prefix, "Looking at cards in" (2026-12-07:
           a library search said "Evolving Wilds: Looking at cards in
           Island, ..."; ours is "You are looking at Island, ...")
  placeholder  Forge's "CARDNAME" or "NICKNAME" left in (Petals of
           Insight's choices said "return CARDNAME to its owner's hand"),
           read in EVERY string of those frames, names and printed text too
  glued    a word glued to "from" ("Remove a counter fromBoot Nipper."),
           read in every string as well
  note     the engine's note after a trigger's words, "[Label: value]"
           ("[Number Attackers: [Raffine, Scheming Seer, Grizzly Bears]]",
           "[Zone Changer: Goblin Token]"; the owner's choice: the worker cuts it
           where the words are made), read in every
           string as well; a card's own brackets ("[+1]: Draw a card.") are
           not a label

Each hit is printed with its trace, frame and field. Exit 0 when there
are none (or with --report-only), 1 when there are, 2 when the traces
held no player text at all.
"""
import json
import os
import re
import sys
import tempfile
from collections import Counter

FRAMES = {"DECISION_REQUEST", "MATCH_SNAPSHOT", "GAME_ENDED", "ERROR"}

# A card's or a player's own name: replaced by a placeholder, never read.
NAME_KEYS = {"name", "source", "exiledBy", "faces", "locked", "fromName", "by", "displayName"}
# A card's printed text: kept as printed, and the source of what a label may quote.
PRINTED_KEYS = {"keywords", "gained", "says", "text", "oracle", "types"}
# A card's rules text as the game holds it now (card.rulesText): printed text, so
# its dashes are the card's ("Power-Up — {5}{U}", "Forecast — {0}"; the Oracle may spell the
# word differently, "Power-up"), and a label may quote it; but read for every other rule (a
# double space, Forge's "(s)", "colour", the word "Forge") -- the worker joins its parts, and
# its spaces were wrong (CI 50076178219).
RULES_TEXT_KEYS = {"rulesText"}
# Codes, ids, pictures and mana symbols: not words.
CODE_KEYS = {"actionId", "objectId", "id", "decisionId", "kind", "art", "image", "imageKey",
             "picture", "pictureKey", "set", "edition", "cost", "costNow", "manaCost", "makes",
             "symbol", "key", "messageId", "matchId", "type", "dir", "errorCode", "code",
             "workerVersion", "forgeCommit", "forgeRelease", "javaVersion", "detail", "step",
             "outcome", "zone", "owing", "colour", "color", "counter", "p", "c", "f", "z"}

TYPES = r"(?:Artifact|Battle|Creature|Enchantment|Instant|Land|Planeswalker|Sorcery|Dungeon|Kindred|Tribal|Conspiracy|Plane|Phenomenon|Scheme|Vanguard|Emblem)"
TYPE_LINE = re.compile(r"(?:(?:Legendary|Basic|Snow|World|Token|Ongoing|Host|Elite)\s+)*" + TYPES
                       + r"(?:\s+" + TYPES + r")*\s*$")
DASH = re.compile(r"[—–]| -- | - ")
# After a name (a placeholder, or a word with a capital): never a value, "power (5)".
CARD_NUMBER = re.compile(r"(?:«N»|\b[A-Z][^\s(),.:;]*) \(\d+\)")


def plain(text):
    return re.sub(r"\s+", " ", text.replace("–", "—")).strip()


class CardText:
    """The printed text of each card, from Forge's card scripts (by name) and the frames' printed fields."""

    def __init__(self, res=None):
        self.res = os.path.join(res, "cardsfolder") if res else None
        self.index = None
        self.texts = {}
        self.printed = set()
        self.forge_names = None

    def without_forge_names(self, text):
        """[text] with the real cards named with the word (Anax, Hardened in the Forge) as placeholders."""
        if not self.res or not re.search(r"\bforge\b", text, re.I):
            return text
        if self.forge_names is None:
            self.forge_names = []
            for root, _, files in os.walk(self.res):
                for f in files:
                    if "forge" not in f:
                        continue
                    with open(os.path.join(root, f), encoding="utf-8", errors="replace") as fh:
                        self.forge_names += [line[5:].strip() for line in fh if line.startswith("Name:")]
            self.forge_names = sorted((n for n in self.forge_names if re.search(r"\bforge\b", n, re.I)),
                                      key=len, reverse=True)
        for name in self.forge_names:
            text = text.replace(name, "«N»")
        return text

    def _file(self, name):
        stem = re.sub(r"[^a-z0-9 _]", "", name.lower().replace("-", " ")).strip().replace(" ", "_")
        stem = re.sub(r"_+", "_", stem)
        path = os.path.join(self.res, stem[:1], stem + ".txt")
        if os.path.exists(path):
            return path
        if self.index is None:
            self.index = {}
            for root, _, files in os.walk(self.res):
                for f in files:
                    p = os.path.join(root, f)
                    try:
                        with open(p, encoding="utf-8", errors="replace") as fh:
                            for line in fh:
                                if line.startswith("Name:"):
                                    self.index.setdefault(line[5:].strip(), p)
                    except OSError:
                        pass
        return self.index.get(name)

    def of(self, name):
        if not self.res or not name:
            return ""
        if name not in self.texts:
            path = None
            for one in name.split(" // "):
                p = self._file(one.strip())
                if p:
                    path = p
                    with open(p, encoding="utf-8", errors="replace") as fh:
                        self.texts[name] = self.texts.get(name, "") + plain(fh.read()) + " "
            if path is None:
                self.texts[name] = ""
        return self.texts[name]

    def quoted(self, text, at, names):
        """Is the dash at [at] in [text] the card's own printed dash: are the words before it printed?"""
        left = text[:at].rstrip()
        words = re.findall(r"[^\s·:.,;()]+", left)[-2:]
        if not words:
            return False
        for n in range(len(words), 0, -1):
            context = plain(" ".join(words[-n:]) + " —").replace(" —", "—")
            for printed in self.printed:
                if context in printed.replace(" —", "—"):
                    return True
            for name in names:
                if context in self.of(name).replace(" —", "—"):
                    return True
        return False


def walk(value, path, out, printed, names, key=None):
    if isinstance(value, dict):
        for k, v in value.items():
            walk(v, f"{path}.{k}", out, printed, names, k)
    elif isinstance(value, list):
        if key == "parts":
            # A play-log line: its pieces joined as the page joins them.
            # A player piece ({"player": 2}) is a name the page writes: a placeholder.
            line = "".join(p if isinstance(p, str)
                           else (p.get("name") or "«N»") if isinstance(p, dict) else ""
                           for p in value)
            for p in value:
                if isinstance(p, dict) and isinstance(p.get("name"), str):
                    names.add(p["name"])
            out.append((path, line.strip()))
            return
        for v in value:
            walk(v, f"{path}[]", out, printed, names, key)
    elif isinstance(value, str):
        if key in NAME_KEYS:
            names.add(value)
        elif key in PRINTED_KEYS or (key and path.endswith(".modes[].text")):
            printed.add(plain(value))
        elif key in RULES_TEXT_KEYS:
            printed.add(plain(value))
            out.append((path, value))
        elif key in CODE_KEYS or (key and ":" in key and not path.startswith("ERROR")):
            # ids as keys ("card:12") hold words: read those; plain code values are not.
            if key and ":" in key:
                out.append((path, value))
        elif " " in value.strip():
            out.append((path, value))


def rules(text, original, at_quoted, printed=False):
    """The rules a placeholder-named string breaks, as (rule, detail); [printed]: card text, its dashes its own."""
    hits = []
    for m in ([] if printed else DASH.finditer(original)):
        left = original[:m.start()]
        if TYPE_LINE.search(left.rstrip()) and m.group(0).strip() in ("—", "-"):
            continue
        if at_quoted(original, m.start()):
            continue
        hits.append(("dash", repr(m.group(0))))
        break
    if CARD_NUMBER.search(text):
        hits.append(("number", CARD_NUMBER.search(text).group(0)))
    if "(s)" in text:
        hits.append(("maybe", "(s)"))
    if "  " in text.strip():
        hits.append(("spaces", "double space"))
    if re.search(r"colour", text, re.I):
        hits.append(("colour", "colour"))
    if re.search(r"\bforge\b", text, re.I):
        hits.append(("forge", "Forge"))
    if "Looking at cards in" in text:
        hits.append(("raw", "Looking at cards in"))
    return hits


def check_frames(frames, cards, label="trace"):
    """[frames]: (line number, frame). Returns (hits, strings read)."""
    names = set()
    found = []
    placeholder_hits = []
    for number, frame in frames:
        t = frame.get("type")
        if t == "START_GAME":
            for p in frame.get("players", []) or []:
                if isinstance(p.get("name"), str):
                    names.add(p["name"])
                for c in p.get("cards", []) or []:
                    if isinstance(c, dict) and c.get("name"):
                        names.add(c["name"])
            continue
        if t not in FRAMES:
            continue
        out = []
        printed = set()
        walk(frame, t, out, printed, names)
        cards.printed |= printed
        for path, text in out:
            found.append((number, path, text))
        # Forge's placeholders and a glued "from" in ANY string sent to a
        # seat -- names and printed text included (a mode's "text" is printed text,
        # and was where a raw CARDNAME would hide).
        for path, text in every_string(frame, t):
            for rule, detail in raw_rules(text):
                placeholder_hits.append((label, number, path, rule, detail, text))
    names = sorted((n for n in names if n and len(n) > 1), key=len, reverse=True)
    rx = re.compile("|".join(re.escape(n) for n in names)) if names else None
    hits = []
    for number, path, text in found:
        swapped = cards.without_forge_names(rx.sub("«N»", text) if rx else text)
        quoted = lambda s, at: cards.quoted(s, at, names)  # noqa: E731
        is_printed = path.rsplit(".", 1)[-1] in RULES_TEXT_KEYS
        for rule, detail in rules(swapped, text, quoted, is_printed):
            hits.append((label, number, path, rule, detail, text))
    return hits + placeholder_hits, len(found)


# Forge's own placeholders for a card's name, and Forge's stack words
# gluing a name to "from" ("Remove a counter fromBoot Nipper.").
PLACEHOLDER = re.compile(r"\b(CARDNAME|NICKNAME)\b")
GLUED = re.compile(r"\bfrom[A-Z]")
# The owner's choice: the engine's note on a trigger, "[Number Attackers: ...]".
NOTE = re.compile(r"\[[A-Z][A-Za-z' ]*: ")


def every_string(value, path):
    if isinstance(value, dict):
        for k, v in value.items():
            yield from every_string(v, f"{path}.{k}")
    elif isinstance(value, list):
        for v in value:
            yield from every_string(v, f"{path}[]")
    elif isinstance(value, str):
        yield path, value


def raw_rules(text):
    hits = []
    m = PLACEHOLDER.search(text)
    if m:
        hits.append(("placeholder", m.group(1)))
    m = GLUED.search(text)
    if m:
        hits.append(("glued", m.group(0)))
    m = NOTE.search(text)
    if m:
        hits.append(("note", m.group(0).strip()))
    return hits


def frames_of(path):
    for number, line in enumerate(open(path, encoding="utf-8", errors="replace"), 1):
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        frame = entry.get("frame") if isinstance(entry, dict) else None
        if isinstance(frame, dict) and entry.get("dir", "in") != "out":
            yield number, frame


def self_test():
    cards = CardText()
    cards.printed.add(plain("Landfall — Whenever a land you control enters, add one mana of any color."))
    cards.printed.add("Ward—{2}")

    def one(frame):
        hits, _ = check_frames([(1, {"type": "START_GAME", "players": [
            {"name": "Alice", "cards": [{"name": "Lotus Cobra"}, {"name": "Hazmat Suit (Used)"}]}]}), (2, frame)],
            cards, "self-test")
        return sorted({h[3] for h in hits})

    def ask(prompt, labels=()):
        return {"type": "DECISION_REQUEST", "prompt": prompt,
                "options": [{"actionId": f"a:{i}", "label": x} for i, x in enumerate(labels)]}

    cases = [
        ("a dash in a sentence of our own", ask("Crew 3: tap creatures — or Done."), ["dash"]),
        ("an en dash", ask("Pay optional costs.", ["Kicker – {2}{R}"]), ["dash"]),
        ("a double hyphen", ask("Choose a card -- or pass."), ["dash"]),
        ("a spaced hyphen", ask("Goblin Bangchuckers - Call coin flip"), ["dash"]),
        ("the type line", {"type": "MATCH_SNAPSHOT", "state": {"action": {
            "said": "Alice revealed a Creature — Goblin card."}}}, []),
        ("quoted card text keeps its dash", ask("Choose an ability.",
                                                ["Lotus Cobra · Landfall — Whenever a land you control enters"]), []),
        ("a keyword's printed title", ask("Choose.", ["Ward—{2}"]), []),
        ("a card number", ask("Change the target of Lightning Bolt (9)?"), ["number"]),
        ("a value in brackets is not a card number",
         ask("Exchange the roll of 5 with power (5) or toughness (3)?"), []),
        ("a card's own brackets are its name", ask("Hazmat Suit (Used) enters the battlefield."), []),
        ("(s)", ask("Choose card(s) to put into hand"), ["maybe"]),
        ("a double space", {"type": "MATCH_SNAPSHOT", "state": {"reveal": {
            "title": "Transformed cards in  Alice's battlefield"}}}, ["spaces"]),
        ("colour", ask("Choose a colour"), ["colour"]),
        ("Forge", {"type": "GAME_ENDED", "reason": "Forge stopped the game"}, ["forge"]),
        ("a play-log line, joined", {"type": "MATCH_SNAPSHOT", "state": {"playLog": [
            {"parts": [{"name": "Alice"}, " drew  ", "two cards"]}]}}, ["spaces"]),
        ("a player piece is a name", {"type": "MATCH_SNAPSHOT", "state": {"playLog": [
            {"parts": [{"player": 1}, " attacked ", {"player": 2}, " with Grizzly Bears"]}]}}, []),
                ("plain words pass", ask("Put two charge counters on Pentad Prism?", ["Yes", "No"]), []),
        ("Forge's search prefix", ask("Evolving Wilds: Search your library. Evolving Wilds: Looking at cards in "
                                      "Island and 40 more."), ["raw"]),
        ("our own search words", ask("Evolving Wilds: Search your library. You are looking at Island and Forest."),
         []),
        ("GAME_LOG is not read", {"type": "GAME_LOG", "entries": ["Forge - colour (s) CARDNAME fromBoot"]}, []),
        # Placeholders and a glued "from", in any field, printed text and names too.
        ("CARDNAME in a choice", ask("Choose what it does.", ["If you do, return CARDNAME to its owner's hand."]),
         ["placeholder"]),
        ("NICKNAME in a mode's printed text", {"type": "MATCH_SNAPSHOT", "state": {"stack": [
            {"modes": [{"text": "NICKNAME deals 2 damage to any target."}]}]}}, ["placeholder"]),
        ("a glued from on the stack", {"type": "MATCH_SNAPSHOT", "state": {"stack": [
            {"description": "Remove a counter fromBoot Nipper."}]}}, ["glued"]),
        ("from spaced, and inside a word", ask("Remove a counter from Boot Nipper. Fromage, therefrom Island."), []),
        # The owner's choice: the engine's note after a trigger's words, never sent.
        ("a note holding a list on the stack", {"type": "MATCH_SNAPSHOT", "state": {"stack": [
            {"description": "Whenever you attack, target attacking creature connives X. "
                            "[Number Attackers: [Raffine, Scheming Seer, Grizzly Bears]]"}]}}, ["note"]),
        ("a note in an order question's choice", ask("Choose which resolves first.", [
            "Blood Artist · Whenever Blood Artist or another creature dies, target player loses 1 life. "
            "[Zone Changer: Goblin Token]"]), ["note"]),
        # CI 50076178219: a card's rules text keeps its printed dash, but not Forge's spaces or note.
        ("rules text keeps its keyword's dash", {"type": "MATCH_SNAPSHOT", "state": {"hand": [
            {"name": "Aerial Doombot", "rulesText": "Flying\nPower-Up — {5}{U}: Put three +1/+1 counters on this creature."}]}},
         []),
        ("rules text with a double space", {"type": "MATCH_SNAPSHOT", "state": {"hand": [
            {"name": "Harness Infinity", "rulesText": "Exchange your hand and graveyard.  Exile Harness Infinity."}]}},
         ["spaces"]),
        ("rules text with Forge's developer's note", {"type": "MATCH_SNAPSHOT", "state": {"hand": [
            {"name": "Mountain Mover", "rulesText": "Flying, haste\n[Developer's note: For clarity, the first ...]"}]}},
         ["note"]),
        ("a card's own brackets are no note", ask("Choose an ability.", [
            "Ajani Goldmane · [+1]: You gain 2 life.", "Hazmat Suit (Used) · Equip {2}"]), []),
    ]
    failed = 0
    for name, frame, want in cases:
        got = one(frame)
        ok = got == want
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {got}{'' if ok else f' (wanted {want})'}")
    # GitHub run 52334062769: a card made up in the game, offered by its name alone.
    with tempfile.TemporaryDirectory() as res:
        os.makedirs(os.path.join(res, "cardsfolder", "a"))
        with open(os.path.join(res, "cardsfolder", "a", "anax_hardened_in_the_forge.txt"), "w", encoding="utf-8") as fh:
            fh.write("Name:Anax, Hardened in the Forge\nTypes:Creature\n")
        frames = [(1, ask("Choose a card.", ["Anax, Hardened in the Forge"])), (2, ask("Forge asks."))]
        got = [h[1] for h in check_frames(frames, CardText(res))[0]]
        ok = got == [2]
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} a card named with the word, but not the word itself: {got}")
    print("self-test", "PASSED" if not failed else f"FAILED ({failed})")
    return 1 if failed else 0


# --- the source mode ----------------------------------------------------
#
# The player pages' strings (frontend/src, read by scripts/upkeep/page-strings.mjs with
# the frontend's own TypeScript) and the server's sentences (every string in
# server/src/main/kotlin, read by the small Kotlin reader below) and the
# worker's deck-check words (ForgeRuntime.Resolution), with the same rules as
# the trace mode except the card-text ones (no card text lives in the source):
# a dash, "(s)", "colour", "Forge". Admin pages and logs are exempt (the owner:
# "admin and logs are exempt"), and so is what no player reads: comments, a
# log or exception call, a class name or other code attribute, an import.

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# Admin pages and development pages: no player reads them.
ADMIN_NAMES = (r"Admin(?!Only)[A-Za-z]*\.tsx|admin/(accounts|adminAction|adminPanel|beltRecords|discordSettings|games|invites"
               r"|mailSettings|overview|rooms|serverState|signIns|tone|updateWaiting)\.ts")
PAGE_EXEMPT = re.compile(r"(^|/)(" + ADMIN_NAMES + r"|Dev[A-Za-z]*Page\.tsx|bench[A-Za-z]*\.ts"
                         r"|battlefield/dev/(?:fixture|scenarios)\.ts"
                         # The component catalog, /dev/catalog, a development page.
                         r"|battlefield/catalog/[^/]+"
                         r"|test-setup\.ts|[^/]*\.test\.tsx?|[^/]*\.d\.ts)$")
# A string held by one of these is code, not words.
PAGE_CODE_HOLDERS = re.compile(
    r"^(import|type|index|key|case|compare|console\.[a-z]+|new (Error|TypeError|RangeError|URL|RegExp|Date)"
    r"|attr:(className|class|data-[\w-]+|href|src|type|role|id|htmlFor|key|name|style|rel|target|method|autoComplete"
    r"|inputMode|pattern|accept|viewBox|d|fill|stroke|transform|points|xmlns|lang|dir|mode|kind|sizes|srcSet)"
    r"|[\w.]*(querySelector|querySelectorAll|getElementById|addEventListener|removeEventListener|fetch|getItem"
    r"|setItem|removeItem|classList\.\w+|matchMedia|setAttribute|getAttribute|closest|startsWith|endsWith"
    r"|includes|split|replace|replaceAll|test|match|join|padStart|toLocaleDateString|toLocaleTimeString"
    r"|Intl\.\w+|send|postMessage|createElement|setProperty|getPropertyValue|track|mark|measure))$")
# The server: admin routes are exempt; a log line, an exception's own
# message and a check's are logs, not words. A warning or error line is
# written with warnCoded/errorCoded (LogContext.kt), a log line too.
# AdminTool.kt is `arena-admin`, the administrator's command line.
SERVER_EXEMPT = re.compile(r"/admin/|/AdminTool\.kt$")
SERVER_CODE_HOLDERS = re.compile(
    r"^(([\w.]*\.)?(log|logger|LOG|\w*[lL]og)\.(trace|debug|info|warn|error|warnCoded|errorCoded)|println|print|error|check|require"
    r"|checkNotNull|requireNotNull|\w*Exception|\w*Error|Regex|toRegex|getenv|System\.getenv|getProperty"
    r"|System\.getProperty|env|header|appendHeader|Paths\.get|Path\.of|File|resolve|parameters|queryParameters"
    r"|split|startsWith|endsWith|contains|replace|substringAfter|substringBefore|removePrefix|removeSuffix"
    r"|prepareStatement|executeQuery|executeUpdate|sql|jsonPrimitive|getString|getInt"
    r"|getLong|getBoolean|getTimestamp|getObject|setString|containsKey|MDC\.put|withLoggingContext"
    # Logged only, never sent: a worker's failed start (MatchRuntime.start logs the detail and
    # sends the room the code, which the page words itself, lobby/words.ts matchFailed) and the
    # worker probe's reason (ForgeWorker.probe, the server log and the admin's Server tab).
    r"|WorkerStart\.Failed|Result\.Incompatible)$")
# Not words: CSS values and SQL.
NOT_WORDS = re.compile(r"\b(calc|translate|translateX|translateY|clamp|var|rgba?|hsla?|url|scale|rotate|cubic-bezier)\("
                       r"|^\s*(SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER|LOCK)\b|\bFROM\s+\w+\s|\bWHERE\b.*[<>=]")


def kotlin_strings(path):
    """Every string literal in a Kotlin file: (line, text, holders); "${...}" for a template hole."""
    src = open(path, encoding="utf-8", errors="replace").read()
    out = []
    i, n, line = 0, len(src), 1
    stack = []  # open calls: the word before each "(" still open

    def word_before(at):
        j = at - 1
        while j >= 0 and src[j] in " \t":
            j -= 1
        k = j
        while k >= 0 and (src[k].isalnum() or src[k] in "_."):
            k -= 1
        return src[k + 1:j + 1]

    def read_string(at, raw):
        nonlocal line
        quote = '"""' if raw else '"'
        j = at + len(quote)
        start_line = line
        text = []
        while j < n:
            if src.startswith(quote, j) and (not raw or not src.startswith('""""', j)):
                return j + len(quote), start_line, "".join(text)
            c = src[j]
            if c == "\n":
                line += 1
            if c == "\\" and not raw:
                text.append(src[j:j + 2])
                j += 2
                continue
            if src.startswith("${", j):
                depth, j = 1, j + 2
                while j < n and depth:
                    if src[j] == "{":
                        depth += 1
                    elif src[j] == "}":
                        depth -= 1
                    elif src[j] == "\n":
                        line += 1
                    j += 1
                text.append("${...}")
                continue
            text.append(c)
            j += 1
        return j, start_line, "".join(text)

    while i < n:
        c = src[i]
        if c == "\n":
            line += 1
            i += 1
        elif src.startswith("//", i):
            while i < n and src[i] != "\n":
                i += 1
        elif src.startswith("/*", i):
            end = src.find("*/", i + 2)
            end = n if end < 0 else end + 2
            line += src.count("\n", i, end)
            i = end
        elif src.startswith('"""', i):
            i, at, text = read_string(i, True)
            out.append((at, text, list(stack)))
        elif c == '"':
            i, at, text = read_string(i, False)
            out.append((at, text, list(stack)))
        elif c == "'":
            end = i + 1
            while end < n and src[end] != "'":
                end += 2 if src[end] == "\\" else 1
            i = end + 1
        elif c == "(":
            stack.append(word_before(i))
            i += 1
        elif c == ")":
            if stack:
                stack.pop()
            i += 1
        else:
            i += 1
    return out


# The owner's choice (PLAYER_WORDS.md "Numbers"): every number in
# our own words is a digit. A number word from two up; "one" (beside "a"/"an"), "once",
# "twice", "first" to "tenth" and "both" are kept words, and "Two-Headed Giant" is a
# format's name. ci/look/check-words.mjs holds the same rule for the game screen and the worker.
NUMBER_WORD = re.compile(r"\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen"
                         r"|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty"
                         r"|seventy|eighty|ninety|hundred|thousand)\b(?!-headed)", re.I)
# Quoted text is a card's own ("...you may draw two cards"), left as printed.
QUOTED = re.compile(r'"[^"]*"|\u201c[^\u201d]*\u201d')


# The owner's choice: one word for one thing: the Arena says "game", never
# "match", to players and administrators alike. The verb stays ("The two passwords don't match.",
# "Doesn't match yet", "the second password to match the first"). Also "can't", never "cannot", and
# the straight apostrophe. These three are held on Admin's pages and routes too (ADMIN_WORDS).
MATCH_NOUN = re.compile(r"(?<!n't )(?<!not )(?<!to )\bmatch(?:es)?\b(?!=)", re.I)
CANNOT = re.compile(r"\bcannot\b", re.I)
CURLY = re.compile(r"\w[\u2018\u2019]\w")
ADMIN_WORDS = ("match", "cannot", "apostrophe")
ADMIN_FILE = re.compile(r"(^|/)(" + ADMIN_NAMES + r")$")


def source_rules(text):
    """The rules a source string breaks (no card text lives in the source)."""
    hits = []
    for rule, pattern in (("match", MATCH_NOUN), ("cannot", CANNOT), ("apostrophe", CURLY)):
        found = pattern.search(text)
        if found:
            hits.append((rule, found.group(0)))
    number = NUMBER_WORD.search(QUOTED.sub('""', text))
    if number:
        hits.append(("number", number.group(0)))
    for m in DASH.finditer(text):
        # The printed type line keeps its dash ("Creature — Goblin"), as in the trace mode.
        if TYPE_LINE.search(text[:m.start()].rstrip()) and m.group(0).strip() == "—":
            continue
        hits.append(("dash", repr(m.group(0))))
        break
    if "(s)" in text:
        hits.append(("maybe", "(s)"))
    if re.search(r"colour", text, re.I):
        hits.append(("colour", "colour"))
    if re.search(r"\bforge\b", text, re.I):
        hits.append(("forge", "Forge"))
    return hits


def loose_number(text):
    """A number word in a lowercase run of words that words_like passes over (" of five",
    JSX text beside a value). An id or a class list ("five-gems") has no space, so it is never read."""
    if " " not in text.strip() or NOT_WORDS.search(text):
        return None
    number = NUMBER_WORD.search(QUOTED.sub('""', text))
    return number.group(0) if number else None


def words_like(text):
    """A string a person reads: two words or more, not a path, a class list or a code."""
    t = text.strip()
    if " " not in t or not re.search(r"[A-Za-z]{2}", t) or NOT_WORDS.search(t):
        return False
    if re.fullmatch(r"[\w\-:./ ${}…]*", t) and not re.search(r"[A-Z][a-z]+ [a-z]", t) and " - " not in t \
            and "Forge" not in t:
        return False  # "pa-notice pa-notice-warn", "a b c": class lists and ids
    return True


def page_strings(files, node="node"):
    import subprocess
    script = os.path.join(ROOT, "scripts", "upkeep", "page-strings.mjs")
    found = []
    for at in range(0, len(files), 200):
        run = subprocess.run([node, script, *files[at:at + 200]], capture_output=True, text=True,
                             encoding="utf-8", check=False)
        if run.returncode != 0:
            raise SystemExit(f"page-strings.mjs failed: {run.stderr.strip()}")
        for row in run.stdout.splitlines():
            found.append(json.loads(row))
    return found


def check_source(root=ROOT, node="node"):
    """Returns (hits, strings read): hits are (file, line, rule, detail, text)."""
    pages = []
    for base, _, names in os.walk(os.path.join(root, "frontend", "src")):
        if "node_modules" in base:
            continue
        for name in names:
            path = os.path.join(base, name)
            rel = os.path.relpath(path, root).replace("\\", "/")
            if name.endswith((".ts", ".tsx")) and (ADMIN_FILE.search(rel) or not PAGE_EXEMPT.search(rel)):
                pages.append(path)
    hits, read = [], 0
    for s in page_strings(sorted(pages), node):
        if PAGE_CODE_HOLDERS.match(s["where"]):
            continue
        admin = ADMIN_FILE.search(s["file"].replace("\\", "/")) is not None
        if not words_like(s["text"]):
            number = None if admin else loose_number(s["text"])
            if number:
                rel = os.path.relpath(os.path.join(ROOT, s["file"]), root).replace("\\", "/")
                hits.append((rel, s["line"], "number", number, s["text"]))
            continue
        read += 1
        for rule, detail in source_rules(s["text"]):
            if admin and rule not in ADMIN_WORDS:
                continue
            rel = os.path.relpath(os.path.join(ROOT, s["file"]), root).replace("\\", "/")
            hits.append((rel, s["line"], rule, detail, s["text"]))
    kotlin = []
    for base, _, names in os.walk(os.path.join(root, "server", "src", "main", "kotlin")):
        for name in names:
            path = os.path.join(base, name)
            if name.endswith(".kt"):
                kotlin.append(path)
    worker = os.path.join(root, "forge-worker", "src", "main", "java", "net", "barnflix", "proxic", "worker",
                          "ForgeRuntime.java")
    for path in sorted(kotlin) + ([worker] if os.path.exists(worker) else []):
        rel = os.path.relpath(path, root).replace("\\", "/")
        admin = SERVER_EXEMPT.search(path.replace("\\", "/")) is not None
        strings = kotlin_strings(path)
        if path == worker:
            strings = resolution_strings(path)
        for line, text, holders in strings:
            if any(SERVER_CODE_HOLDERS.match(h) for h in holders if h):
                continue
            if not words_like(text):
                number = None if admin else loose_number(text)
                if number:
                    hits.append((rel, line, "number", number, text))
                continue
            read += 1
            for rule, detail in source_rules(text):
                if admin and rule not in ADMIN_WORDS:
                    continue
                hits.append((rel, line, rule, detail, text))
    return hits, read


def resolution_strings(path):
    """The worker's deck-check words: the strings inside ForgeRuntime's Resolution class."""
    src = open(path, encoding="utf-8", errors="replace").read()
    start = src.find("public static final class Resolution")
    if start < 0:
        return []
    depth, at, end = 0, src.find("{", start), None
    for j in range(at, len(src)):
        if src[j] == "{":
            depth += 1
        elif src[j] == "}":
            depth -= 1
            if depth == 0:
                end = j
                break
    body = src[start:end]
    first = src.count("\n", 0, start) + 1
    body = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), body, flags=re.S)
    body = re.sub(r"//[^\n]*", "", body)
    return [(first + body.count("\n", 0, m.start()), m.group(1), [])
            for m in re.finditer(r'"((?:[^"\\\n]|\\.)*)"', body)]


def source_self_test():
    """One case per source rule and exemption, on files written to a temporary tree."""
    cases = []
    with tempfile.TemporaryDirectory() as tmp:
        def write(rel, text):
            path = os.path.join(tmp, rel)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as fh:
                fh.write(text)
        write("frontend/src/Page.tsx",
              'import x from "a - b";\n'
              'export const A = () => <p className="pa-a pa-b">Forge Runtime is down</p>;\n'
              'export const B = `Choose a colour for ${"x"} now`;\n'
              'export const C = "Pick card(s) to keep";\n'
              'export const D = "Ready — go now";\n'
              '// Forge said - colour (s)\n'
              'console.log("Forge stopped - now");\n'
              'export const E = "Two cards in your hand";\n'
              # A number word, a lowercase run beside a value, and the kept words.
              'export const N = <span>{n} of five</span>;\n'
              'export const K = "Draw a card, once or twice; the first one. No cards.";\n'
              'export const Q = "The card says \\"Draw two cards.\\"";\n'
              'export const I = "five-gems";\n'
              # "game", never "match"; the verb stays.
              'export const M = "Start match again now";\n'
              'export const V = "Your passwords don\'t match. The second password to match the first";\n'
              'export const W = "You cannot start Pat\u2019s game";\n')
        write("frontend/src/admin/AdminPage.tsx", 'export const F = "Forge Runtime here";\nexport const M = "No matches yet.";\n')
        write("frontend/src/Page.test.tsx", 'export const G = "Forge Runtime here";\n')
        write("server/src/main/kotlin/x/Deck.kt",
              'val a = ErrorResponse("NOT_FOUND", "Forge does not know a card named \\"$name\\".")\n'
              'val b = ErrorResponse("BAD", "The deck has ${count} cards -- too many.")\n'
              'fun f() { log.warn("Forge worker died - restarting") }\n'
              'fun g() { log.warnCoded("WORKER_DIED", "Forge worker died - restarting") }\n'
              '/* Forge - colour */\n'
              'val c = ErrorResponse("OK", "The deck has no cards in it.")\n'
              'val d = """\n  Choose a colour now\n"""\n'
              'val e = ErrorResponse("BAD", "At most seven cards for a hand.")\n'
              'val f = ErrorResponse("OK", "At most 7 cards for a hand.")\n')
        write("server/src/main/kotlin/x/admin/Admin.kt", 'val a = "Forge Runtime is here"\nval b = "No record of that match."\n')
        hits, read = check_source(tmp)
        got = sorted((h[0].split("/")[-1], h[2]) for h in hits)
        cases.append(("source rules and exemptions", got, sorted([
            ("Page.tsx", "forge"), ("Page.tsx", "colour"), ("Page.tsx", "maybe"), ("Page.tsx", "dash"),
            ("Page.tsx", "number"), ("Page.tsx", "number"),
            ("Page.tsx", "match"), ("Page.tsx", "cannot"), ("Page.tsx", "apostrophe"),
            ("AdminPage.tsx", "match"), ("Admin.kt", "match"),
            ("Deck.kt", "forge"), ("Deck.kt", "dash"), ("Deck.kt", "colour"), ("Deck.kt", "number")])))
        cases.append(("plain words are read", read >= 9, True))
    failed = 0
    for name, got, want in cases:
        ok = got == want
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {name}: {got}{'' if ok else f' (wanted {want})'}")
    return failed


def main_source(argv):
    root = ROOT
    if "--root" in argv:
        root = argv[argv.index("--root") + 1]
    hits, read = check_source(root)
    for file, line, rule, detail, text in hits:
        print(f"{file}:{line}: {rule} ({detail}): {text!r}")
    print(f"check-wording --source: {read} player strings read; {len(hits)} hits "
          f"({dict(Counter(h[2] for h in hits)) or 'none'})")
    if read == 0:
        return 2
    return 1 if hits and "--report-only" not in argv else 0


def main(argv):
    if "--self-test" in argv:
        failed = self_test()
        return 1 if failed or source_self_test() else 0
    if "--source" in argv:
        return main_source(argv)
    report_only = "--report-only" in argv
    res = None
    files = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--res":
            res = argv[i + 1]
            i += 2
            continue
        if not a.startswith("--"):
            files.append(a)
        i += 1
    cards = CardText(res)
    total = 0
    all_hits = []
    for path in files:
        hits, read = check_frames(frames_of(path), cards, os.path.basename(path))
        total += read
        all_hits += hits
    by_rule = Counter(h[3] for h in all_hits)
    seen = set()
    for label, number, path, rule, detail, text in all_hits:
        key = (rule, path, re.sub(r"\d+", "N", text))
        if key in seen:
            continue
        seen.add(key)
        print(f"{label}:{number}: {rule} ({detail}) in {path}: {text!r}")
    print(f"check-wording: {total} player strings read in {len(files)} traces; "
          f"{len(all_hits)} hits ({dict(by_rule) or 'none'}), {len(seen)} distinct")
    if total == 0:
        return 2
    if all_hits and not report_only:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
