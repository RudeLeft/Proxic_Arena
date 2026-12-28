"""Spec 0215 -- the optional sideboard in real games (Phase 12 Decision 90).

    python -I scripts/lab/check-sideboard.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-sideboard.py --self-test

Plays, against the real worker, each a game of its own (its trace beside the one named:
sideboard.jsonl -> sideboard-wish.jsonl ...), seat 1 bringing a sideboard:

  wish       Burning Wish with Lava Axe, Flame Slash, Lightning Bolt and Swords to Plowshares in
             the sideboard. Seat 1 is asked in the choosing window (zone "sideboard") with only
             the sorceries, Flame Slash and Lava Axe (R6); takes Lava Axe, which reaches its hand
             while its sideboard keeps the other three. Seat 2 is never asked, its boards carry
             no sideboard, and no frame of its names Flame Slash, Lightning Bolt or Swords to
             Plowshares or carries the id of any other card of seat 1's sideboard (R4); it is
             shown Lava Axe as the revealed card, then as a seen card in seat 1's hand (spec 0070).
  companion  Lurrus of the Dream-Den in the sideboard. Before the opening hands seat 1 alone is
             asked, the question marked `companion`; it uses Lurrus. Seat 2 reads "Alice's
             companion is Lurrus of the Dream-Den." with the card face up; both seats' boards
             list Lurrus in `companions`. Seat 1 pays {3} (the engine's own action, its label
             with "{3}") and Lurrus reaches its hand; `companions` is then empty on both.
  arbiter    Wizened Arbiter with Swords to Plowshares in the sideboard and Grizzly Bears in the
             hand: the Bears go into the sideboard (seat 1's own list shows them), Swords to
             Plowshares comes to the hand; seat 2 never reads the name Grizzly Bears.

Exit 0 when every game holds, 1 when one is WRONG, 2 when one never reached its moment
(INCONCLUSIVE).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

COMPANION = "Alice's companion is Lurrus of the Dream-Den."
WISH_SIDEBOARD = ["Lava Axe", "Flame Slash", "Lightning Bolt", "Swords to Plowshares"]


def wish():
    return {"group": "SPEC-0215-WISH", "card": "Burning Wish",
            "seat1": {"hand": ["Burning Wish"], "battlefield": ["Mountain", "Mountain"], "fill": "Mountain",
                      "sideboard": WISH_SIDEBOARD},
            "steps": [{"cast": "Burning Wish"}, {"answer": "Lava Axe"}, {"pass": "resolved"}, {"shoot": "after"},
                      {"pass": "turn"}],
            "witness": {"move": "Sideboard>Hand", "moved": "Lava Axe", "hidden": "seat2"}, "maxTurn": 4}


def companion():
    return {"group": "SPEC-0215-COMPANION", "card": "Lurrus of the Dream-Den",
            "seat1": {"hand": [], "battlefield": ["Plains", "Plains", "Swamp"], "fill": "Plains",
                      "sideboard": ["Lurrus of the Dream-Den", "Lava Axe"]},
            "steps": [{"answer": "Lurrus"}, {"activate": "Lurrus of the Dream-Den"}, {"pass": "resolved"},
                      {"shoot": "after"}],
            "witness": {"report": "COMPANION"}, "maxTurn": 4}


def arbiter():
    return {"group": "SPEC-0215-ARBITER", "card": "Wizened Arbiter",
            "seat1": {"hand": ["Wizened Arbiter", "Grizzly Bears"], "battlefield": ["Plains", "Plains"],
                      "fill": "Plains", "sideboard": ["Swords to Plowshares", "Lava Axe"]},
            "steps": [{"cast": "Wizened Arbiter"}, {"answer": "Swords to Plowshares"}, {"answer": "Grizzly Bears"},
                      {"pass": "resolved"}, {"shoot": "after"}],
            "witness": {"move": "Hand>Sideboard", "moved": "Grizzly Bears", "hidden": "seat2"}, "maxTurn": 4}


def frames(trace):
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir", "in") == "in":
                yield frame


def boards(trace):
    for f in frames(trace):
        if f.get("type") == "MATCH_SNAPSHOT":
            state = f.get("state") or {}
            yield f.get("seat") or state.get("seat"), state


def questions(trace):
    for f in frames(trace):
        if f.get("type") == "DECISION_REQUEST":
            yield f.get("authorisedSeat"), f


def seat2_text(trace):
    """Everything seat 2 was sent, as one string (its boards and its questions)."""
    out = []
    for f in frames(trace):
        seat = f.get("authorisedSeat") if f.get("type") == "DECISION_REQUEST" else (
            f.get("seat") or (f.get("state") or {}).get("seat"))
        if seat == 2:
            out.append(json.dumps(f))
    return "\n".join(out)


def sideboard_ids(trace):
    return {c.get("id") for s, b in boards(trace) if s == 1 for c in b.get("sideboard") or [] if c.get("id")}


def names(cards):
    return sorted(c.get("name") for c in cards or [])


def reports(trace, seat):
    for s, b in boards(trace):
        a = b.get("action")
        if s == seat and isinstance(a, dict):
            yield from [a] + list(a.get("gathered") or [])


def check_wish(trace):
    out = []
    asked = [f for s, f in questions(trace) if (f.get("arrange") or {}).get("zone") == "sideboard"]
    if not asked:
        return ["seat 1 was never asked to choose from its sideboard"]
    if any(f.get("authorisedSeat") != 1 for f in asked):
        out.append("a seat other than seat 1 was asked about seat 1's sideboard")
    offered = sorted(o.get("label") for o in asked[0].get("options") or [])
    if offered != ["Flame Slash", "Lava Axe"]:
        out.append(f"the wish offered {offered}, not only the sorceries Flame Slash and Lava Axe")
    seen = [names(b.get("sideboard")) for s, b in boards(trace) if s == 1 and b.get("sideboard")]
    if not seen or seen[0] != sorted(WISH_SIDEBOARD):
        out.append(f"seat 1's own board did not list its sideboard: {seen[:1]}")
    if seen and seen[-1] != ["Flame Slash", "Lightning Bolt", "Swords to Plowshares"]:
        out.append(f"after the wish seat 1's sideboard is {seen[-1]}")
    if not any(s == 1 and "Lava Axe" in names(b.get("hand")) for s, b in boards(trace)):
        out.append("Lava Axe never reached seat 1's hand")
    text = seat2_text(trace)
    for name in ("Flame Slash", "Lightning Bolt", "Swords to Plowshares"):
        if f'"{name}"' in text:
            out.append(f"seat 2 was told {name!r}, a card of seat 1's sideboard")
    if any(s == 2 and "sideboard" in b for s, b in boards(trace)):
        out.append("seat 2's board carries a sideboard")
    # The revealed Lava Axe, once in seat 1's hand, is a seen hand card (spec 0070): its id may
    # reach seat 2 there. No other sideboard card's id ever may.
    taken = {c.get("id") for s, b in boards(trace) if s == 1 for c in b.get("hand") or []
             if c.get("name") == "Lava Axe"}
    for cid in sideboard_ids(trace) - taken:
        if f'"{cid}"' in text:
            out.append(f"seat 2 was sent {cid}, the id of a card of seat 1's sideboard")
            break
    if '"Lava Axe"' not in text:
        out.append("seat 2 was never shown the revealed Lava Axe")
    return out


def check_companion(trace):
    out = []
    asked = [(s, f) for s, f in questions(trace) if (f.get("arrange") or {}).get("companion")]
    if not asked:
        return ["no companion question"]
    if any(s != 1 for s, _ in asked):
        out.append("a seat with no companion was asked")
    if (asked[0][1].get("arrange") or {}).get("zone") != "sideboard":
        out.append("the companion question is not marked as the sideboard's")
    told = [r for r in reports(trace, 2) if r.get("said") == COMPANION]
    if not told:
        out.append(f"seat 2 never read {COMPANION!r}")
    for r in told[:1]:
        cards = r.get("cards") or []
        if names(cards) != ["Lurrus of the Dream-Den"] or any(c.get("faceDown") or not c.get("known") for c in cards):
            out.append(f"the report's card is not Lurrus face up: {cards}")
    if any(r.get("said") == COMPANION for r in reports(trace, 1)):
        out.append("seat 1, who chose it, was told too")
    for seat in (1, 2):
        if not any(names(b.get("companions")) == ["Lurrus of the Dream-Den"] for s, b in boards(trace) if s == seat):
            out.append(f"seat {seat}'s board never showed Lurrus beside the plate")
    paid = [o for s, f in questions(trace) if s == 1 and f.get("kind") == "chooseSpellAbilityToPlay"
            for o in f.get("options") or [] if "Lurrus" in (o.get("label") or "") and "{3}" in (o.get("label") or "")]
    if not paid:
        out.append("the engine's {3} action never appeared")
    if not any(s == 1 and "Lurrus of the Dream-Den" in names(b.get("hand")) for s, b in boards(trace)):
        out.append("Lurrus never reached seat 1's hand")
    last = {}
    for s, b in boards(trace):
        last[s] = b
    for seat in (1, 2):
        if (last.get(seat) or {}).get("companions"):
            out.append(f"seat {seat}'s last board still shows a companion waiting")
    if "forge" in json.dumps(told).lower():
        out.append("the engine's name in player text")
    return out


def check_arbiter(trace):
    out = []
    seen = [names(b.get("sideboard")) for s, b in boards(trace) if s == 1 and b.get("sideboard")]
    if not seen or "Grizzly Bears" not in seen[-1]:
        out.append(f"Grizzly Bears never reached seat 1's own sideboard list: {seen[-1:]}")
    if not any(s == 1 and "Swords to Plowshares" in names(b.get("hand")) for s, b in boards(trace)):
        out.append("Swords to Plowshares never reached seat 1's hand")
    if '"Grizzly Bears"' in seat2_text(trace):
        out.append("seat 2 was told the card that went into seat 1's sideboard")
    return out


GAMES = [("wish", wish, check_wish), ("companion", companion, check_companion), ("arbiter", arbiter, check_arbiter)]


def self_test():
    """Each check, on planted traces that hold and ones that do not."""
    import tempfile

    def trace_of(*frames_):
        fd, path = tempfile.mkstemp(suffix=".jsonl")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            for f in frames_:
                fh.write(json.dumps({"dir": "in", "frame": f}) + "\n")
        return path

    def snap(seat, **state):
        return {"type": "MATCH_SNAPSHOT", "seat": seat, "state": dict(state, seat=seat)}

    def ask(seat, arrange, labels, kind="chooseSingleEntityForEffect"):
        return {"type": "DECISION_REQUEST", "authorisedSeat": seat, "kind": kind, "arrange": arrange,
                "options": [{"label": x} for x in labels]}

    def card(i, name):
        return {"id": f"card:{i}", "name": name}

    side = [card(60 + i, n) for i, n in enumerate(WISH_SIDEBOARD)]
    wish_ok = [snap(1, sideboard=side), ask(1, {"zone": "sideboard"}, ["Lava Axe", "Flame Slash"]),
               snap(2, reveal={"cards": [{"id": "revealed:1:0", "name": "Lava Axe"}]}),
               snap(1, sideboard=side[1:], hand=[card(60, "Lava Axe")])]
    lurrus = {"id": "card:61", "name": "Lurrus of the Dream-Den"}
    told = {"said": COMPANION, "cards": [{"id": "action:1:0", "name": "Lurrus of the Dream-Den", "known": True}]}
    pay = ask(1, None, ["Lurrus of the Dream-Den · {3} · Companion"], kind="chooseSpellAbilityToPlay")
    comp_ok = [ask(1, {"zone": "sideboard", "companion": True}, ["Lurrus of the Dream-Den"]),
               snap(1, companions=[lurrus]), snap(2, companions=[lurrus], action=told), pay,
               snap(1, hand=[lurrus]), snap(2)]
    arb_ok = [snap(1, sideboard=[card(70, "Lava Axe"), card(71, "Grizzly Bears")],
                   hand=[card(72, "Swords to Plowshares")]), snap(2)]
    cases = [
        ("wish holds", check_wish, wish_ok, True),
        ("wish offers an instant", check_wish,
         [wish_ok[0], ask(1, {"zone": "sideboard"}, ["Lava Axe", "Flame Slash", "Lightning Bolt"])] + wish_ok[2:],
         False),
        ("wish tells seat 2 a name", check_wish, wish_ok + [snap(2, playLog=[{"name": "Flame Slash"}])], False),
        ("wish sends seat 2 an id", check_wish, wish_ok + [snap(2, moves=[{"card": "card:61"}])], False),
        ("wish gives seat 2 a sideboard", check_wish, wish_ok + [snap(2, sideboard=[])], False),
        ("wish asks seat 2", check_wish, wish_ok + [ask(2, {"zone": "sideboard"}, ["x"])], False),
        ("wish never takes", check_wish, wish_ok[:3], False),
        ("companion holds", check_companion, comp_ok, True),
        ("companion asked of seat 2", check_companion,
         comp_ok + [ask(2, {"zone": "sideboard", "companion": True}, ["x"])], False),
        ("companion face down to seat 2", check_companion,
         [comp_ok[0], comp_ok[1], snap(2, companions=[lurrus], action=dict(told, cards=[{"faceDown": True}]))]
         + comp_ok[3:], False),
        ("companion never paid", check_companion, comp_ok[:3] + comp_ok[4:], False),
        ("companion still waiting", check_companion, comp_ok + [snap(2, companions=[lurrus])], False),
        ("companion told to its owner", check_companion, comp_ok + [snap(1, action=told)], False),
        ("arbiter holds", check_arbiter, arb_ok, True),
        ("arbiter names the Bears to seat 2", check_arbiter, arb_ok + [snap(2, playLog=[{"name": "Grizzly Bears"}])],
         False),
        ("arbiter never exchanges", check_arbiter, [snap(1, sideboard=[card(70, "Lava Axe")])], False),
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
    trace = argv[3] if len(argv) > 3 else os.path.join(os.getcwd(), "sideboard.jsonl")
    stem = trace[: -len(".jsonl")] if trace.endswith(".jsonl") else trace
    statuses = []
    for name, recipe, check in GAMES:
        path = f"{stem}-{name}.jsonl"
        result = lab_groups.play(recipe(), jar, res, path)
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
    print("OK: the sideboard is its owner's alone, a wish takes only what it can, a companion waits and is paid for")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
