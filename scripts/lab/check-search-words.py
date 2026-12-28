"""A library search is asked in plain words, never Forge's.

Maintenance, owner 2026-12-07 ("Check and fix"). Spec 0113 (W1-189),
docs/architecture/PLAYER_WORDS.md.

    python -I scripts/lab/check-search-words.py <worker.jar> <res-root> [trace.jsonl]

Forge hands a library search's question a "delayed reveal" (the whole
library, shown to the searcher) with its own prefix, "Evolving Wilds -
Looking at cards in ". Until 2026-12-07 the worker kept that prefix: the
question read "... then shuffle. Evolving Wilds: Looking at cards in
Island, Forest and 40 more.", and the search tray, which cuts the list
off (cardPlans.ts plainPrompt), showed "... then shuffle. Evolving
Wilds:." -- Forge's words, half cut.

Alice searches four ways: Evolving Wilds and Polluted Delta (lands that
search), Rampant Growth (a spell onto the battlefield) and Demonic Tutor
(any card to the hand). For every search question:

  words   no "Looking at cards in"; and, spec 0267 (Decision 138 Q3 A,
          B-03), no list of the library at all: it ended "... and 40
          more." and the tray threw it away (the tray shows every card)
  tray    the tray's line -- the prompt as cardPlans.ts plainPrompt cuts
          it, mirrored below -- ends as a sentence, never on a card's
          name and a colon

Exit 0 when every search held, 1 when one did not, 2 when a search never
happened.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, verdict  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
TRACE = sys.argv[3] if len(sys.argv) > 3 else None
SEARCHERS = ["Evolving Wilds", "Polluted Delta", "Rampant Growth", "Demonic Tutor"]
ALICE = [("Evolving Wilds", 4), ("Polluted Delta", 4), ("Rampant Growth", 4), ("Demonic Tutor", 4),
         ("Swamp", 16), ("Forest", 16), ("Island", 16)]
BOB = [("Island", 60)]
DEAL = {1: {"hand": ["Swamp", "Forest", "Evolving Wilds", "Polluted Delta", "Rampant Growth", "Demonic Tutor",
                     "Island"],
            "top": ["Swamp", "Forest", "Island", "Swamp"]}}
# The searching lands first: each fetches a land, so the spells have mana too.
LANDS = ["Evolving Wilds", "Polluted Delta", "Swamp", "Forest", "Island"]

searches = {}   # searcher -> the question's prompt
st = {"last": None}


def tray_line(prompt, asking):
    """battlefield/casting/cardPlans.ts plainPrompt, mirrored: what the search tray says."""
    if not prompt:
        return None
    words = re.sub(r"\s*-?\s*(Looking at cards in|You are looking at:?)[\s\S]*$", "", prompt).strip()
    if asking and words.endswith(" " + asking):
        words = words[: -len(asking)].strip()
    if asking and words.startswith(asking + ": "):
        words = words[len(asking) + 2:].strip()
        words = words[:1].upper() + words[1:]
    if not words:
        return None
    return words if re.search(r"[.?!)]$", words) else words + "."


def policy(g, f):
    kind, seat = f.get("kind"), f["authorisedSeat"]
    if seat != 1:
        return DEFAULT
    if (f.get("arrange") or {}).get("zone") == "library" and kind in ("chooseSingleEntityForEffect",
                                                                    "chooseEntitiesForEffect"):
        prompt = f.get("prompt") or ""
        who = st["last"] or next((n for n in SEARCHERS if prompt.startswith(n)), None)
        if who and who not in searches:
            searches[who] = prompt
        st["last"] = None
        options = f.get("options", [])
        return options[0]["actionId"] if options else None
    if kind == "chooseSpellAbilityToPlay":
        # A searching land in play: use it at once.
        for name in ("Evolving Wilds", "Polluted Delta"):
            use = next((o["actionId"] for o in f.get("options", [])
                        if (o.get("label") or "").startswith(name) and "Search" in (o.get("label") or "")), None)
            if use and name not in searches:
                st["last"] = name
                return use
        for name in LANDS:
            land = g.option(f, name=name, zone="hand", land=True)
            if land:
                return land
        lands = len(g.untapped_lands(1))
        for name in ("Rampant Growth", "Demonic Tutor"):
            cast = g.option(f, name=name, zone="hand", land=False)
            if cast and lands >= 2 and name not in searches:
                st["last"] = name
                return cast
        return None
    return DEFAULT


g = Game(ALICE, BOB, jar=JAR, res=RES, trace=TRACE, deal=DEAL)
g.run(policy, until=lambda g: len(searches) == len(SEARCHERS), max_turn=16)
found = {who: {"prompt": p, "tray": tray_line(p, who)} for who, p in searches.items()}
missing = [n for n in SEARCHERS if n not in searches]

problems = []
for who, seen in found.items():
    prompt, tray = seen["prompt"], seen["tray"]
    if "Looking at cards in" in prompt:
        problems.append(f"{who}: Forge's words in the question: {prompt!r}")
    if "You are looking at" in prompt or re.search(r"\bmore\.?$", prompt):
        problems.append(f"{who}: the library's cards are said in the question (spec 0267: never): {prompt!r}")
    if not tray or re.search(r":\.?$", tray) or any(tray.rstrip(".").endswith(n) for n in SEARCHERS):
        problems.append(f"{who}: the tray's line ends on a name or a colon: {tray!r}")
verdict(found, problems, "every search is asked in plain words, and the tray's line is a whole sentence",
        inconclusive=f"no search question from {', '.join(missing)}" if missing else None)
