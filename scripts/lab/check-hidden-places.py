"""What a report or a board says of cards nobody may place or name.

    python -I scripts/lab/check-hidden-places.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-hidden-places.py --self-test

Plays, against the real worker, each a game of its own (its trace beside the one named:
hidden-places.jsonl -> hidden-places-shuffled.jsonl ...):

  shuffled   seat 1 casts Lightning Bolt, then Feldon's Cane shuffles the graveyard into the
             library: every report says the Bolt was shuffled in, never top, bottom or "library".
  looked-at  seat 1's Jace, the Mind Sculptor looks at seat 2's top card and leaves it there:
             seat 2's report never names it.
  copied     seat 1 copies its own face-down Willbender: no board or log of seat 2 carries
             Willbender's name or printing.
  returned   seat 1's Worldpurge returns every permanent, then each player shuffles cards of
             their hand away unseen: seat 2's report says every card went to a hand, no more.
  own-hand   seat 1's Twinning Glass offers a card of seat 1's hand, never one of seat 2's.

Exit 0 when every game holds, 1 when one is WRONG, 2 when one never reached its moment (INCONCLUSIVE).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)


def shuffled():
    return {"group": "HIDDEN-SHUFFLED", "card": "Feldon's Cane",
            "seat1": {"hand": ["Lightning Bolt"], "battlefield": ["Feldon's Cane", "Mountain"], "fill": "Mountain"},
            "steps": [{"cast": "Lightning Bolt"}, {"target": "opponent"}, {"pass": "resolved"},
                      {"activate": "Feldon's Cane"}, {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"report": "RETURN"}, "maxTurn": 4}


def looked_at():
    return {"group": "HIDDEN-LOOKED-AT", "card": "Jace, the Mind Sculptor",
            "seat1": {"hand": ["Jace, the Mind Sculptor"], "battlefield": ["Island"] * 4, "fill": "Island"},
            "seat2": {"hand": ["Plains"], "top": ["Serra Angel", "Serra Angel"], "fill": "Plains"},
            "steps": [{"cast": "Jace, the Mind Sculptor"}, {"pass": "resolved"},
                      {"activate": "Jace, the Mind Sculptor", "contains": "Look at the top card"},
                      {"target": "opponent"}, {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"report": "DIG"}, "maxTurn": 3}


def copied():
    return {"group": "HIDDEN-COPIED", "card": "Cackling Counterpart",
            "seat1": {"hand": ["Willbender", "Cackling Counterpart"], "battlefield": ["Island"] * 6, "fill": "Island"},
            "steps": [{"custom": "cast-from", "what": "Willbender", "contains": "ace down"}, {"pass": "resolved"},
                      {"cast": "Cackling Counterpart"}, {"target": "Willbender"}, {"pass": "resolved"},
                      {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"question": "chooseTargetsFor"}, "maxTurn": 3}


def returned():
    return {"group": "HIDDEN-RETURNED", "card": "Worldpurge",
            "seat1": {"hand": ["Worldpurge"], "battlefield": ["Island"] * 8 + ["Memnite"], "fill": "Island"},
            "seat2": {"battlefield": ["Grizzly Bears"], "fill": "Forest"},
            "steps": [{"cast": "Worldpurge"}, {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"question": "chooseEntitiesForEffect"}, "maxTurn": 3}


def own_hand():
    return {"group": "HIDDEN-OWN-HAND", "card": "Twinning Glass",
            "seat1": {"hand": ["Memnite", "Memnite"], "battlefield": ["Twinning Glass", "Island"], "fill": "Island"},
            "seat2": {"hand": ["Memnite", "Memnite"], "fill": "Forest"},
            "steps": [{"cast": "Memnite"}, {"pass": "resolved"}, {"activate": "Twinning Glass"},
                      {"target": "Memnite"}, {"pass": "resolved"}, {"shoot": "after"}, {"pass": "turn"}],
            "witness": {"question": "chooseSingleEntityForEffect"}, "maxTurn": 3}


def frames(trace, kind):
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            entry = json.loads(line)
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir") == "in" and frame.get("type") == kind:
                yield frame


def boards(trace):
    for frame in frames(trace, "MATCH_SNAPSHOT"):
        state = frame.get("state") or {}
        yield frame.get("seat") or state.get("seat"), state


def reports(trace, source):
    """(seat, report) for each report of [source], the older ones gathered under a newer included."""
    for seat, b in boards(trace):
        a = b.get("action")
        if isinstance(a, dict):
            for r in [a] + list(a.get("gathered") or []):
                if r.get("source") == source:
                    yield seat, r


def check_shuffled(trace):
    out = set()
    told = 0
    for seat, r in reports(trace, "Feldon's Cane"):
        for c in r.get("cards") or []:
            told += 1
            if c.get("to") != "shuffled":
                out.add(f"seat {seat} was told {c.get('name')} went to {c.get('to')!r}, not shuffled in")
        said = r.get("said") or ""
        if "shuffled" not in said or " top" in said or "bottom" in said:
            out.add(f"seat {seat} read {said!r}")
    return sorted(out) or ([] if told else ["no report of the shuffle"])


def check_looked_at(trace):
    out = set()
    told = False
    for seat, r in reports(trace, "Jace, the Mind Sculptor"):
        told = told or seat == 2
        named = [c.get("name") for c in r.get("cards") or [] if c.get("name")]
        if seat == 2 and (named or "Serra Angel" in json.dumps(r)):
            out.add(f"seat 2 was told the card seat 1 looked at: {named}")
    if not told:
        out.add("seat 2 read no report of the look")
    return sorted(out)


def check_copied(trace):
    out = set()
    printing = None
    copies = False
    for seat, b in boards(trace):
        for c in b.get("hand") or [] if seat == 1 else []:
            if c.get("name") == "Willbender":
                printing = c.get("printing") or printing
        if seat != 2:
            continue
        text = json.dumps(b)
        creatures = [c for c in b.get("battlefield") or [] if str(c.get("power")) == "2" and c.get("seat") == 1]
        copies = copies or len(creatures) == 2
        if "Willbender" in text:
            out.add("seat 2 was sent Willbender's name")
        if printing and f'"{printing}"' in text:
            out.add(f"seat 2 was sent Willbender's printing {printing}")
    if not printing:
        out.add("Willbender's printing was never seen in seat 1's hand: nothing to look for")
    if not copies:
        out.add("seat 2 never saw two face-down 2/2s")
    return sorted(out)


def check_returned(trace):
    out = set()
    told = 0
    for seat, r in reports(trace, "Worldpurge"):
        for c in r.get("cards") or [] if seat == 2 else []:
            told += 1
            if c.get("to") != "hand":
                out.add(f"seat 2 was told {c.get('name')} went to {c.get('to')!r}, not only back to the hand")
    return sorted(out) or ([] if told else ["seat 2 read no report of the return"])


def check_own_hand(trace):
    hands = {1: set(), 2: set()}
    for seat, b in boards(trace):
        if seat in hands:
            hands[seat] |= {c.get("id") for c in b.get("hand") or []}
    asked = [{o["actionId"] for o in f.get("options") or []} for f in frames(trace, "DECISION_REQUEST")
             if f.get("kind") == "chooseSingleEntityForEffect" and f.get("authorisedSeat") == 1]
    if not asked:
        return ["Twinning Glass asked nothing"]
    if not hands[2]:
        return ["seat 2's hand was never seen: nothing to look for"]
    out = [f"seat 1 was offered {sorted(offered & hands[2])} from seat 2's hand" for offered in asked if offered & hands[2]]
    return out or ([] if any(offered & hands[1] for offered in asked) else ["seat 1 was not offered its own card"])


GAMES = [("shuffled", shuffled, check_shuffled), ("looked-at", looked_at, check_looked_at),
         ("copied", copied, check_copied), ("returned", returned, check_returned), ("own-hand", own_hand, check_own_hand)]


def self_test():
    """Each check on a planted trace: one that holds, and one with the fault."""
    import tempfile

    def snap(seat, **state):
        return {"dir": "in", "frame": {"type": "MATCH_SNAPSHOT", "seat": seat, "state": state}}

    def cane(to, said):
        return [snap(2, action={"source": "Feldon's Cane", "said": said, "cards": [{"name": "Lightning Bolt", "to": to}]})]

    def jace(**card):
        return [snap(2, action={"source": "Jace, the Mind Sculptor", "said": "", "cards": [card]})]

    def copy(**extra):
        two = {"seat": 1, "power": 2}
        return [snap(1, hand=[{"name": "Willbender", "printing": "TST-1"}]), snap(2, battlefield=[two, {**two, **extra}])]

    def purge(to):
        return [snap(2, action={"source": "Worldpurge", "said": "", "cards": [{"name": "Memnite", "to": to}]})]

    def glass(*offered):
        asked = {"type": "DECISION_REQUEST", "kind": "chooseSingleEntityForEffect", "authorisedSeat": 1,
                 "options": [{"actionId": o} for o in offered]}
        return [snap(1, hand=[{"id": "card:1"}]), snap(2, hand=[{"id": "card:2"}]), {"dir": "in", "frame": asked}]

    cases = [
        ("shuffled in", check_shuffled, cane("shuffled", "Alice shuffled Lightning Bolt into their library."), True),
        ("placed on top", check_shuffled, cane("top", "Alice put Lightning Bolt on top of their library."), False),
        ("no report", check_shuffled, [], False),
        ("a plain back", check_looked_at, jace(to="bottom"), True),
        ("the card named", check_looked_at, jace(to="bottom", name="Serra Angel"), False),
        ("no look told", check_looked_at, [], False),
        ("two nameless 2/2s", check_copied, copy(), True),
        ("the printing sent", check_copied, copy(printing="TST-1"), False),
        ("the name sent", check_copied, copy(name="Willbender"), False),
        ("back to the hand", check_returned, purge("hand"), True),
        ("shuffled away, told", check_returned, purge("shuffled"), False),
        ("their own card", check_own_hand, glass("card:1"), True),
        ("the other hand's too", check_own_hand, glass("card:1", "card:2"), False),
    ]
    failed = 0
    with tempfile.TemporaryDirectory(dir=HERE) as folder:
        for name, check, entries, holds in cases:
            path = os.path.join(folder, "trace.jsonl")
            with open(path, "w", encoding="utf-8") as fh:
                fh.write("\n".join(json.dumps(e) for e in entries))
            if (not check(path)) != holds:
                failed += 1
                print(f"{name}: FAILED")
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
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "hidden-places.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    custom = lab_groups.load_steps(1)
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
        return 1
    return 2 if "INCONCLUSIVE" in statuses else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
