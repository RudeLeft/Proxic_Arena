"""Gate 9's word, window and mark fixes, held in real Lab games.

    python -I scripts/lab/check-rooms-and-words.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-rooms-and-words.py --self-test

Plays, against the real worker, each a game of its own (its trace beside the one
named: rooms-and-words.jsonl -> fixes-0205-dash.jsonl ...):

  dash     Mardu Scout cast for its dash cost: both seats' boards carry
           states.leaves.to "hand" (B4-D1; Forge's earlier "AtEOT" mark had hidden it)
  blitz    Riveteers Requisitioner cast for its blitz cost: "sacrifice"
  counter  Gate 9's CNT-ANY recipe (Thrull Parasite on Boot Nipper): the stack card
           reads "Remove a counter from Boot Nipper.", never "fromBoot" (B4-D2)
  seek     MECH:Seek (Seek New Knowledge): the put-back report says "on the bottom
           of" and its card goes "to": "bottom", never "on top" (B5-D2)
  room     MECH:UnlockDoor (Bottomless Pool // Locker Room, both doors locked): no
           face-up card is called "Face-down" on either seat, and the Room is named (B5-D3)
  petals   ZM:Stack>Hand (Petals of Insight): its "choose what it does" labels name
           it, never "CARDNAME"

The placeholders and the glued "from" are also held over every Lab game by
check-wording.py's "placeholder" and "glued" rules. Exit 0 when every game holds, 1
when one is WRONG, 2 when one never reached its moment (INCONCLUSIVE).
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

RECIPES = os.path.join(os.path.dirname(HERE), "card-groups", "recipes")


def recipe_of(batch, group):
    with open(os.path.join(RECIPES, f"groups-{batch}.json"), encoding="utf-8") as fh:
        for r in json.load(fh)["recipes"]:
            if r["group"] == group:
                return r
    raise SystemExit(f"no recipe {group} in groups-{batch}.json")


def leaving(card, how, to):
    return {"group": "ST-LEAVES-EOT", "card": card,
            "seat1": {"hand": [card], "battlefield": ["Mountain"] * 3, "fill": "Mountain"},
            "steps": [{"custom": "castWith", "name": card, "contains": how}, {"pass": "resolved"},
                      {"custom": "expect", "on": card, "path": "states.leaves.to", "value": to}],
            "witness": {"field": "states:leaves"}, "maxTurn": 2}


def frames(trace):
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir") == "in" and frame.get("type") != "GAME_LOG":
                yield frame


def boards(trace):
    for f in frames(trace):
        if f.get("type") == "MATCH_SNAPSHOT":
            yield f.get("seat"), f.get("state") or {}


# --- each game's own check over its trace: a list of problems (empty: holds) -------------------

def check_counter(trace):
    said = [e.get("description") or "" for _, b in boards(trace) for e in b.get("stack") or []]
    out = [f"glued: {s!r}" for s in said if re.search(r"from[A-Z]", s)]
    if not any("Remove a counter from Boot Nipper." == s for s in said):
        out.append(f"no stack card read 'Remove a counter from Boot Nipper.' ({sorted(set(said))[:4]})")
    return out


def check_seek(trace):
    out = []
    seen = set()
    for seat, b in boards(trace):
        a = b.get("action") or {}
        if a.get("source") != "Seek New Knowledge":
            continue
        seen.add(seat)
        said = a.get("said") or ""
        if "on the bottom of" not in said or "on top of" in said:
            out.append(f"seat {seat}: {said!r}")
        if any(c.get("to") != "bottom" for c in a.get("cards") or []):
            out.append(f"seat {seat}: card goes {[c.get('to') for c in a.get('cards') or []]}")
    if not seen:
        out.append("no Seek New Knowledge report on any seat")
    return out


def check_room(trace):
    out = []
    named = set()
    for seat, b in boards(trace):
        for zone in ("battlefield", "stack"):
            for c in b.get(zone) or []:
                if c.get("name") == "Face-down" and c.get("faceDown") is False:
                    out.append(f"seat {seat}: face-up {c.get('id')} called Face-down")
                if c.get("name") == "Bottomless Pool // Locker Room":
                    named.add(seat)
    if named != {1, 2}:
        out.append(f"the Room is named on seats {sorted(named)} only")
    return sorted(set(out))


def check_petals(trace):
    labels = [o.get("label") or "" for f in frames(trace) if f.get("type") == "DECISION_REQUEST"
              for o in f.get("options") or []]
    out = [f"placeholder: {s!r}" for s in labels if "CARDNAME" in s or "NICKNAME" in s]
    if not any("return Petals of Insight to its owner's hand" in s for s in labels):
        out.append("no choice says 'return Petals of Insight to its owner's hand'")
    return out


GAMES = [
    ("dash", lambda: leaving("Mardu Scout", "Dash", "hand"), None),
    ("blitz", lambda: leaving("Riveteers Requisitioner", "Blitz", "sacrifice"), None),
    ("counter", lambda: recipe_of(4, "CNT-ANY"), check_counter),
    ("seek", lambda: recipe_of(5, "MECH:Seek"), check_seek),
    ("room", lambda: recipe_of(5, "MECH:UnlockDoor"), check_room),
    ("petals", lambda: recipe_of(5, "ZM:Stack>Hand"), check_petals),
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

    def snap(seat, **state):
        return {"type": "MATCH_SNAPSHOT", "seat": seat, "state": state}

    def ask(*labels):
        return {"type": "DECISION_REQUEST", "options": [{"label": x} for x in labels]}

    room = {"id": "card:2", "name": "Bottomless Pool // Locker Room", "faceDown": False}
    cases = [
        ("counter holds", check_counter, [snap(1, stack=[{"description": "Remove a counter from Boot Nipper."}])], True),
        ("counter glued", check_counter, [snap(1, stack=[{"description": "Remove a counter fromBoot Nipper."}])], False),
        ("counter in GAME_LOG only is fine", check_counter,
         [snap(1, stack=[{"description": "Remove a counter from Boot Nipper."}]),
          {"type": "GAME_LOG", "entries": [{"message": "fromBoot Nipper"}]}], True),
        ("seek bottom", check_seek, [snap(2, action={"source": "Seek New Knowledge", "said":
                                     "Alice put a card from their hand on the bottom of their library.",
                                     "cards": [{"to": "bottom"}]})], True),
        ("seek top", check_seek, [snap(2, action={"source": "Seek New Knowledge", "said":
                                  "Alice put a card from their hand on top of their library.",
                                  "cards": [{"to": "top"}]})], False),
        ("room named", check_room, [snap(1, battlefield=[room]), snap(2, battlefield=[room])], True),
        ("room Face-down", check_room, [snap(1, battlefield=[dict(room, name="Face-down")]),
                                        snap(2, battlefield=[room])], False),
        ("a real face-down card may be Face-down", check_room,
         [snap(1, battlefield=[room, {"id": "card:3", "name": "Face-down", "faceDown": True}]),
          snap(2, battlefield=[room])], True),
        ("petals named", check_petals, [ask("If you do, return Petals of Insight to its owner's hand.")], True),
        ("petals CARDNAME", check_petals, [ask("If you do, return CARDNAME to its owner's hand.")], False),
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
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "rooms-and-words.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    custom = lab_groups.load_steps(4)
    statuses = []
    for name, recipe, check in GAMES:
        path = f"{stem}-{name}.jsonl"
        result = lab_groups.play(recipe(), jar, res, path, custom)
        status = result["status"]
        problems = list(result.get("problems") or [])
        if status == "PASS" and check:
            problems = check(path)
            status = "PASS" if not problems else "WRONG"
        statuses.append(status)
        print(f"{name}: {status}" + ("" if not problems else f" {problems}"))
    if all(s == "PASS" for s in statuses):
        print("OK: spec 0205's games all hold")
        return 0
    return 2 if all(s in ("PASS", "INCONCLUSIVE") for s in statuses) else 1

if __name__ == "__main__":
    sys.exit(main(sys.argv))
