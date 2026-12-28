"""Spec 0214 -- a card that reaches outside the game and finds nothing says so (Phase 12 Decision 88).

    python -I scripts/lab/check-found-nothing.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-found-nothing.py --self-test

Plays, against the real worker, each a game of its own (its trace beside the one named:
found-nothing.jsonl -> found-nothing-wish.jsonl ...):

  wish       seat 1 casts Burning Wish with no sideboard (Gate 9's ZM:Sideboard>Hand recipe
             before spec 0215 gave that group a real sideboard).
             Seat 1's report reads "Burning Wish found nothing: this deck has no sideboard."
             with the card; seat 2 is never told; the game goes on to the next turn
             (TEST-009: a later turn, not just another snapshot).
  companion  Lurrus of the Dream-Den in seat 1's deck: at the first turn seat 1 alone reads
             "Lurrus of the Dream-Den can't be your companion: this deck has no sideboard.",
             once, its picture by printing (never the card's own id).

Research, Mountain Mover and Wizened Arbiter took the same report until spec 0215; groups-5
now plays them with a sideboard (check-sideboard.py the wish, the companion and the Arbiter). Exit 0 when every game holds, 1 when one is WRONG, 2 when one never
reached its moment (INCONCLUSIVE).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

WISH = "Burning Wish found nothing: this deck has no sideboard."
LURRUS = "Lurrus of the Dream-Den can't be your companion: this deck has no sideboard."


def wish():
    """Spec 0214's game: Burning Wish with no sideboard (deck groups-5c's cards)."""
    return {"group": "SPEC-0214-WISH", "card": "Burning Wish",
            "seat1": {"hand": ["Burning Wish"], "battlefield": ["Mountain", "Mountain"], "fill": "Mountain"},
            "steps": [{"cast": "Burning Wish"}, {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"report": "FOUND_NOTHING", "hidden": "seat2"}, "maxTurn": 4}


def companion():
    return {"group": "SPEC-0214-COMPANION", "card": "Lurrus of the Dream-Den",
            "seat1": {"hand": ["Grizzly Bears"], "top": ["Lurrus of the Dream-Den"], "fill": "Forest"},
            "steps": [{"pass": "turn"}, {"shoot": "after"}], "witness": {"report": "NO_COMPANION"},
            "maxTurn": 3}


def boards(trace):
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir") == "in" and frame.get("type") == "MATCH_SNAPSHOT":
                state = frame.get("state") or {}
                yield frame.get("seat") or state.get("seat"), state


def said_by_seat(trace, sentence):
    """{seat: [the report entries saying it]}, the report's gathered older ones included."""
    out = {}
    for seat, b in boards(trace):
        a = b.get("action")
        for r in ([a] + list((a or {}).get("gathered") or [])) if isinstance(a, dict) else []:
            if sentence in (r.get("said") or ""):
                out.setdefault(seat, []).append(r)
    return out


def check_wish(trace):
    out = []
    told = said_by_seat(trace, WISH)
    if 1 not in told:
        out.append(f"seat 1 never read {WISH!r}")
    if 2 in told:
        out.append("seat 2 was told about seat 1's Burning Wish")
    for r in told.get(1, [])[:1]:
        names = [c.get("name") for c in r.get("cards") or []]
        if names != ["Burning Wish"]:
            out.append(f"the report's card is {names}, not Burning Wish")
        if r.get("source") != "Burning Wish":
            out.append(f"the report's source is {r.get('source')!r}")
        if "forge" in (r.get("said") or "").lower():
            out.append("the engine's name in player text")
    turns = [b.get("turn") or 0 for _, b in boards(trace)]
    cast_turn = next((b.get("turn") or 0 for s, b in boards(trace) if s == 1 and isinstance(b.get("action"), dict)
                      and WISH in (b["action"].get("said") or "")), None)
    if cast_turn is not None and not any(t > cast_turn for t in turns):
        out.append(f"the game did not go on past turn {cast_turn}")
    return out


def check_companion(trace):
    out = []
    told = said_by_seat(trace, LURRUS)
    if 1 not in told:
        out.append(f"seat 1 never read {LURRUS!r}")
    if 2 in told:
        out.append("seat 2 was told about seat 1's companion")
    stamps = {r.get("stamp") for r in told.get(1, [])}
    if len(stamps) > 1:
        out.append(f"told {len(stamps)} times, not once")
    for r in told.get(1, [])[:1]:
        cards = r.get("cards") or []
        if [c.get("name") for c in cards] != ["Lurrus of the Dream-Den"]:
            out.append(f"the report's cards are {[c.get('name') for c in cards]}")
        if any(not str(c.get("id", "")).startswith("action:") for c in cards):
            out.append("a report card carries a game id")
        if any(c.get("to") for c in cards):
            out.append("the companion is said to go somewhere (it stays in the deck)")
    return out


GAMES = [
    ("wish", wish, check_wish),
    ("companion", companion, check_companion),
]


def self_test():
    """Each trace check, on a planted trace that holds and one that does not."""
    import tempfile

    def trace_of(*frames_):
        fd, path = tempfile.mkstemp(suffix=".jsonl")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            for f in frames_:
                fh.write(json.dumps({"dir": "in", "frame": f}) + "\n")
        return path

    def snap(seat, turn, action=None):
        state = {"seat": seat, "turn": turn}
        if action:
            state["action"] = action
        return {"type": "MATCH_SNAPSHOT", "seat": seat, "state": state}

    wish = {"source": "Burning Wish", "said": WISH, "stamp": 7, "cards": [{"id": "action:7:0", "name": "Burning Wish"}]}
    lurrus = {"source": "Lurrus of the Dream-Den", "said": LURRUS, "stamp": 3,
              "cards": [{"id": "action:3:0", "name": "Lurrus of the Dream-Den"}]}
    cases = [
        ("wish holds", check_wish, [snap(1, 1, wish), snap(2, 1), snap(1, 2)], True),
        ("wish told to seat 2", check_wish, [snap(1, 1, wish), snap(2, 1, wish), snap(1, 2)], False),
        ("wish never told", check_wish, [snap(1, 1), snap(1, 2)], False),
        ("wish gathered under a newer report holds", check_wish,
         [snap(1, 1, {"source": "x", "said": "y", "gathered": [wish]}), snap(1, 2)], True),
        ("wish, the game stopped", check_wish, [snap(1, 1, wish), snap(2, 1)], False),
        ("wish names Forge", check_wish, [snap(1, 1, dict(wish, said=WISH + " Forge")), snap(1, 2)], False),
        ("companion holds", check_companion, [snap(1, 1, lurrus), snap(1, 2, lurrus), snap(2, 1)], True),
        ("companion twice", check_companion, [snap(1, 1, lurrus), snap(1, 2, dict(lurrus, stamp=9))], False),
        ("companion to seat 2", check_companion, [snap(1, 1, lurrus), snap(2, 1, lurrus)], False),
        ("companion going out of the game", check_companion,
         [snap(1, 1, dict(lurrus, cards=[{"id": "action:3:0", "name": "Lurrus of the Dream-Den", "to": "out"}]))],
         False),
        ("companion with a game id", check_companion,
         [snap(1, 1, dict(lurrus, cards=[{"id": "card:12", "name": "Lurrus of the Dream-Den"}]))], False),
    ]
    failed = 0
    for name, check, fs, want in cases:
        path = trace_of(*fs)
        try:
            got = not check(path)
        finally:
            os.remove(path)
        failed += got != want
        print(f"{'ok  ' if got == want else 'FAIL'} {name}")
    print("self-test", "PASSED" if not failed else f"FAILED ({failed})")
    return 1 if failed else 0


def main(argv):
    if argv[1:2] == ["--self-test"]:
        return self_test()
    if len(argv) < 3:
        print(__doc__)
        return 2
    import lab_groups
    jar, res = argv[1], argv[2]
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "found-nothing.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    custom = lab_groups.load_steps(5)
    statuses = []
    for name, recipe, check in GAMES:
        path = f"{stem}-{name}.jsonl"
        result = lab_groups.play(recipe(), jar, res, path, custom)
        status = result["status"]
        problems = list(result.get("problems") or [])
        if status != "INCONCLUSIVE":
            problems += check(path)
            status = "WRONG" if problems else "PASS"
        statuses.append(status)
        print(f"{name}: {status}" + (f" -- {'; '.join(problems)}" if problems else ""))
    if "WRONG" in statuses:
        print("WRONG")
        return 1
    if "INCONCLUSIVE" in statuses:
        print("INCONCLUSIVE")
        return 2
    print("OK: every card that found nothing outside the game said so, to its own player alone")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
