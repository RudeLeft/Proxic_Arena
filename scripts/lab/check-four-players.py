"""A Commander game for 4 in the real engine (the owner's choice: Commander for 2, 3 or 4).

    python -I scripts/lab/check-four-players.py <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-four-players.py --self-test

One game. Seat 1 plays first and has all it needs on the table:

  vote     Council's Judgment: each of the 4 is asked for a vote, once, from seat 1 round the table.
  attack   2 creatures attack, 1 at seat 2 and 1 at seat 3: each player loses that creature's
           damage alone, and every board says who is attacked by what.
  out      Door to Nothingness makes seat 3 lose. The others play on; every board says seat 3 is
           out and why; seat 3 is asked nothing more, gets no turn, and is sent the board a
           spectator sees: no hand.
  leave    Seat 4 concedes while seat 1 is asked something: they go once that is answered.
  end      Seat 2 concedes last. Seat 1 wins; the result names who went out, why and on which turn.

Exit 0 when it holds, 1 when it is WRONG, 2 when it never reached its moment (INCONCLUSIVE).
"""
import copy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

ISAMARU, GHALTA = "Isamaru, Hound of Konda", "Ghalta, Primal Hunger"
ELITE, BEAR = "Elite Vanguard", "Runeclaw Bear"
DOOR, JUDGMENT, INGOT = "Door to Nothingness", "Council's Judgment", "Darksteel Ingot"
SEATS = (1, 2, 3, 4)


def play(jar, res, trace):
    import lab

    lands = [("Plains", 60), ("Island", 9), ("Swamp", 9), ("Mountain", 9), ("Forest", 9)]
    g = lab.Game(lands + [(c, 1) for c in (JUDGMENT, ELITE, BEAR, DOOR)], [("Forest", 98), (INGOT, 1)], jar, res, trace, more={3: [("Forest", 99)], 4: [("Forest", 99)]},
                 commanders={1: [ISAMARU], 2: [GHALTA], 3: [GHALTA], 4: [GHALTA]},
                 deal={1: {"hand": [JUDGMENT],
                           "battlefield": ["Plains"] * 5 + ["Island"] * 2 + ["Swamp"] * 2 + ["Mountain"] * 2
                           + ["Forest"] * 2 + [ELITE, BEAR, DOOR]},
                       2: {"battlefield": [INGOT]}})
    g.stops = {}
    seen = {"votes": [], "asked": [], "attack": None, "out": None, "left": None, "end": None, "last": {}}
    state = {"step": "vote", "aimed": 0, "conceded": set()}

    def public(seat):
        return {p["seat"]: (p.get("life"), p.get("out")) for p in g.state.get(seat, {}).get("players", [])}

    def policy(g, f):
        kind, seat, options = f.get("kind"), f.get("authorisedSeat"), f.get("options", [])
        prompt = f.get("prompt") or ""
        seen["asked"].append((g.turn, seat, kind))
        combat = (g.state.get(1) or {}).get("combat")
        if combat and len(combat.get("attackers", [])) == 2:
            seen["attack"] = {s: sorted(a["target"].get("player") for a in (g.state[s].get("combat") or {})
                                        .get("attackers", [])) for s in SEATS if s in g.state}
        if public(1).get(3, (0, None))[1] and seen["out"] is None:
            seen["out"] = {"at": len(seen["asked"]), "boards": {s: public(s) for s in SEATS if s in g.state},
                           "turn": g.turn}
        if "vote" in prompt.lower() or kind == "vote":
            seen["votes"].append(seat)
            pick = next((o for o in options if "Ingot" in (o.get("label") or "")), options[0])
            return pick["actionId"]
        if kind == "chooseTargetsFor" and seat == 1:
            want = next((o for o in options if "Cara" in (o.get("label") or "")), None)
            return (want or options[0])["actionId"]
        if kind == "declareAttackers" and seat == 1 and g.turn == 1:
            on = next((o for o in options if o["actionId"] not in ("attack:done",) and not o.get("chosen")
                       and any(n in (o.get("label") or "") for n in (ELITE, BEAR))), None)
            if on and state["aimed"] < 2:
                state["aimed"] += 1
                return on["actionId"]
        if kind != "declareAttackers" and "attack" in prompt.lower() and seat == 1:
            name = "Bob" if state["aimed"] < 2 else "Cara"
            return next((o for o in options if name in (o.get("label") or "")), options[0])["actionId"]
        if kind == "chooseSpellAbilityToPlay" and seat == 1:
            if state["step"] == "vote":
                spell = g.option(f, name=JUDGMENT, zone="hand")
                if spell:
                    state["step"] = "attack"
                    return spell
            if g.turn >= 5 and state["step"] == "attack":
                door = g.option(f, name=DOOR, zone="battlefield")
                if door:
                    state["step"] = "door"
                    return door
            if seen["out"] and g.turn >= 9 and 4 not in state["conceded"]:
                state["conceded"].add(4)
                g.concede(4)
            if public(1).get(4, (0, None))[1] and seen["left"] is None:
                seen["left"] = {"turn": g.turn, "asked": len(seen["asked"])}
            if seen["left"] and g.turn > seen["left"]["turn"] and 2 not in state["conceded"]:
                state["conceded"].add(2)
                g.concede(2)
        return lab.DEFAULT

    g.run(policy, max_turn=30)
    seen["end"], seen["error"] = g.ended, g.error
    seen["watching"] = {k: (g.state.get(0) or {}).get(k) for k in ("viewFrom", "hand", "otherHands")}
    return seen


def judge(seen):
    """What is wrong with a game that was played, as sentences."""
    out = []
    if seen.get("error"):
        out.append(f"the game stopped: {seen['error']}")
    if seen["votes"] != [1, 2, 3, 4]:
        out.append(f"the vote asked {seen['votes']}, not each of the 4 once, round the table")
    if not seen["attack"]:
        out.append("no board ever showed the 2 attackers")
    elif any(t != [2, 3] for t in seen["attack"].values()) or len(seen["attack"]) != 4:
        out.append(f"the boards say who is attacked as {seen['attack']}, not players 2 and 3 on all 4")
    if not seen["out"]:
        return out + ["seat 3 never went out"]
    for seat in (1, 2, 4):
        got = seen["out"]["boards"].get(seat, {})
        if got.get(2, (0,))[0] != 38 or got.get(3, (0,))[0] != 38:
            out.append(f"seat {seat} has seats 2 and 3 at {got.get(2)} and {got.get(3)}, not 38 each")
        if got.get(3, (0, None))[1] != "SpellEffect" or any(got.get(s, (0, None))[1] for s in (1, 2, 4)):
            out.append(f"seat {seat}'s board says who is out as {got}")
    late = [a for a in seen["asked"][seen["out"]["at"]:] if a[1] == 3]
    if late:
        out.append(f"seat 3 was asked after going out: {late[:3]}")
    if not seen["left"]:
        out.append("seat 4 never left")
    elif [a for a in seen["asked"][seen["left"]["asked"]:] if a[1] == 4]:
        out.append("seat 4 was asked after leaving")
    end = seen["end"] or {}
    if (end.get("outcome"), end.get("winningSeat")) != ("WINNER", 1):
        out.append(f"it ended as {end.get('outcome')} for seat {end.get('winningSeat')}, not a win for seat 1")
    losses = [(x.get("seat"), x.get("reason")) for x in end.get("losses") or []]
    if losses != [(3, "SpellEffect"), (4, "Conceded"), (2, "Conceded")]:
        out.append(f"the result says who went out as {losses}")
    turns = [x.get("turn") for x in end.get("losses") or []]
    if turns != sorted(turns) or turns[:1] != [seen["out"]["turn"]]:
        out.append(f"the result says they went out on turns {turns}, and seat 3 did on {seen['out']['turn']}")
    if seen["watching"].get("hand") or seen["watching"].get("otherHands") or not seen["watching"].get("viewFrom"):
        out.append(f"a player who is out is sent {seen['watching']}, not a spectator's board from their own side")
    return out


def self_test():
    """A game that holds, then the same with 1 thing wrong at a time."""
    boards = {s: {1: (40, None), 2: (38, None), 3: (38, "SpellEffect"), 4: (40, None)} for s in (1, 2, 4)}
    good = {"votes": [1, 2, 3, 4], "attack": {s: [2, 3] for s in SEATS}, "error": None,
            "asked": [(1, 1, "a"), (1, 3, "a"), (5, 2, "a"), (9, 1, "a"), (10, 2, "a")],
            "out": {"at": 2, "turn": 5, "boards": boards}, "left": {"turn": 9, "asked": 4},
            "end": {"outcome": "WINNER", "winningSeat": 1, "losses": [
                {"seat": 3, "reason": "SpellEffect", "turn": 5}, {"seat": 4, "reason": "Conceded", "turn": 9},
                {"seat": 2, "reason": "Conceded", "turn": 10}]},
            "watching": {"viewFrom": 2, "hand": [], "otherHands": []}}
    faults = [
        ("a vote by 2", lambda g: g.update(votes=[1, 2])),
        ("both at 1 player", lambda g: g["attack"].update({2: [2, 2]})),
        ("nobody is out", lambda g: g["out"]["boards"][2].update({3: (38, None)})),
        ("the wrong life", lambda g: g["out"]["boards"][4].update({3: (36, "SpellEffect")})),
        ("asked while out", lambda g: g["asked"].append((11, 3, "a"))),
        ("asked after leaving", lambda g: g["asked"].append((11, 4, "a"))),
        ("the wrong winner", lambda g: g["end"].update(winningSeat=2)),
        ("nobody named", lambda g: g["end"].pop("losses")),
        ("the wrong turn", lambda g: g["end"]["losses"][0].update(turn=1)),
        ("a hand to somebody out", lambda g: g["watching"].update(hand=[{"id": "card:1"}])),
        ("a crash", lambda g: g.update(error={"errorCode": "X"})),
    ]
    missed = [f"the good game fails: {x}" for x in judge(copy.deepcopy(good))]
    for name, spoil in faults:
        bad = copy.deepcopy(good)
        spoil(bad)
        if not judge(bad):
            missed.append(f"{name} passes")
    print("\n".join(missed) or f"OK: the good game passes and {len(faults)} planted faults are caught")
    return 1 if missed else 0


def main(argv):
    if argv[1:2] == ["--self-test"]:
        return self_test()
    if len(argv) < 3:
        print(__doc__)
        return 2
    seen = play(argv[1], argv[2], argv[3] if len(argv) > 3 else None)
    if not seen["out"] and not seen["error"]:
        print(f"INCONCLUSIVE: seat 3 never went out; the vote asked {seen['votes']}, the attack was {seen['attack']}")
        return 2
    problems = judge(seen)
    if problems:
        print("WRONG: " + "; ".join(problems))
        return 1
    print("OK: 4 vote, 2 players are attacked at once, 1 is out and asked nothing, 2 leave, and the last one wins")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
