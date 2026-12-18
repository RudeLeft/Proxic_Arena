"""Blocks the rules forbid are refused, with Forge's reason. Owner 2026-10-21.

    python -I scripts/check-blocks.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Forge's own player interface checks a whole block before accepting it
(CombatUtil.validateBlocks) and says why when it is wrong; Forge's game
loop does not check it again. So the check is the controller's job, and
the first version here skipped it: one creature could block a creature
with menace.

  menace    Boggart Brute (menace) attacks; the defender blocks with one
            Grizzly Bears and says "done". Forge's reason reaches the
            defender ("... cannot be blocked with 1 creatures ..."), they
            are asked again, take the Bear back out and are done; the
            lone block never stands, and the Brute's damage reaches the
            player. Spec 0125, item 1: the board after the refusal tells
            BOTH seats, once, `blockRefused [{attacker: the Brute, blockers:
            [the Bear], why: "menace"}]`, with the lone block still in
            `combat.blocks` (the defender takes it back herself); no other
            board carries it.

  reasons   B7: why a card cannot act, as the player is told when they
            click it -- a second Mountain after the land drop ("already
            played a land"), a Goblin Piker cast this turn at the attack
            ("came in this turn"), a creature card in hand on the
            opponent's turn ("only in your main phase").

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its moment.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BRUTE = "Boggart Brute"


def game(name, seat1, seat2, deal=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"blocks-{name}.jsonl")
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


def cast(g, frame, name):
    return g.option(frame, name=name, zone="hand", land=False)


def menace():
    # The deal: lands for the Brute by turn 5, Bears for the defender.
    g = game("menace", [("Mountain", 30), (BRUTE, 30)], [("Forest", 30), ("Grizzly Bears", 30)],
             deal={1: {"hand": ["Mountain"] * 4 + [BRUTE] * 3},
                   2: {"hand": ["Forest"] * 4 + ["Grizzly Bears"] * 3}})
    st = {"attacked": False, "blocked": 0, "asked_again": 0, "notes": [], "blocks_seen": None,
          "life_before": None, "life_after": None, "done": False, "took_back": False,
          "refusals": {1: [], 2: []}, "revs": {1: set(), 2: set()}}

    def policy(g, f):
        kind, seat = f.get("kind"), f["authorisedSeat"]
        # Spec 0097: the refusal now rides on the question asked again
        # (decision.refused, the combat button's note), not a grey notice.
        if seat == 2 and f.get("refused"):
            st["notes"].append(f["refused"])
        if kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            return cast(g, f, BRUTE if seat == 1 else "Grizzly Bears")
        if kind == "declareAttackers" and seat == 1:
            ready = any(c.get("name") == BRUTE and not c.get("sick") for c in g.mine(1))
            bears = any(c.get("name") == "Grizzly Bears" and not c.get("tapped") for c in g.mine(2))
            if st["attacked"] or not ready or not bears:
                return None
            st["attacked"] = True
            st["life_before"] = (g.player(1, 2) or {}).get("life")
            return next((o["actionId"] for o in f["options"] if BRUTE in (o.get("label") or "")), None)
        if kind == "declareBlockers" and seat == 2 and st["attacked"] and not st["done"]:
            if st["blocked"] == 0:
                # One Bear, alone, in front of the menace creature.
                o = next((o["actionId"] for o in f["options"]
                          if (o.get("label") or "").startswith("Grizzly Bears")), None)
                if o:
                    st["blocked"] = 1
                    return o
            # "Done blocking". Refused, the defender is asked again: take
            # the Bear back out ("unblock:"), then done.
            if st["blocked"] >= 1:
                st["asked_again"] += 1
                back = next((o["actionId"] for o in f["options"]
                             if o["actionId"].startswith("unblock:")), None)
                if st["asked_again"] >= 2 and back and not st["took_back"]:
                    st["took_back"] = True
                    return back
                if st["asked_again"] > 6:
                    st["done"] = True
                return None
            return None
        if kind in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    def until(g):
        # Spec 0125 -- every board each seat was sent that carries blockRefused.
        for seat in (1, 2):
            s = g.state.get(seat) or {}
            rev = s.get("stateRevision")
            if rev in st["revs"][seat]:
                continue
            st["revs"][seat].add(rev)
            if s.get("blockRefused"):
                st["refusals"][seat].append({"rev": rev, "blockRefused": s["blockRefused"],
                                             "blocks": (s.get("combat") or {}).get("blocks"),
                                             "brutes": [c["id"] for c in s.get("battlefield") or []
                                                        if c.get("name") == BRUTE and c.get("attacking")]})
        c = (g.state.get(1) or {}).get("combat")
        if c and c.get("blocks") and st["blocks_seen"] is None:
            st["blocks_seen"] = c.get("blocks")
        if st["attacked"] and not c and st["life_before"] is not None and st["life_after"] is None \
                and (g.state.get(1) or {}).get("phase") in ("MAIN2", "END_OF_TURN", "CLEANUP"):
            st["life_after"] = (g.player(1, 2) or {}).get("life")
        return st["life_after"] is not None

    g.run(policy, until=until, max_turn=24)
    st["notes"] += list(g.notices.get(2, []))
    found = {k: st[k] for k in ("blocked", "asked_again", "took_back", "notes", "blocks_seen", "life_before", "life_after",
                                "refusals")}
    found["stopped"] = g.stopped_badly()
    if not st["attacked"] or st["blocked"] == 0:
        return "inconclusive", "never had the Brute attacking into a Bear", found
    problems = []
    # Spec 0113 (W1-336), spec 0232 digits: "Boggart Brute has menace: block it with 2 or more creatures."
    told = [n for n in st["notes"] if "has menace: block it with 2 or more creatures" in n]
    if not told:
        problems.append("the defender was never told why the lone block is not allowed")
    if not st["took_back"]:
        problems.append("after the refusal the defender was never offered taking the Bear back")
    # The lone block IS shown while it is being declared (the defender
    # sees their own draft); what must not happen is that it stands --
    # which the damage below decides.
    if st["life_before"] is not None and st["life_after"] is not None \
            and st["life_before"] - st["life_after"] != 3:
        problems.append(f"the Brute's 3 damage should reach the player: life {st['life_before']} -> "
                        f"{st['life_after']}")
    # Spec 0125, item 1 -- the refusal on both seats' next board, once, with
    # the lone block still standing there (the defender takes it back).
    for seat in (1, 2):
        told = st["refusals"][seat]
        if len(told) != 1:
            problems.append(f"seat {seat}: exactly one board tells the refusal (blockRefused): {told}")
            continue
        entry = told[0]
        blocks = entry["blocks"] or []
        want = [{"attacker": b["attacker"], "blockers": [b["blocker"]], "why": "menace"} for b in blocks]
        if len(blocks) != 1 or entry["blockRefused"] != want or blocks[0]["attacker"] not in entry["brutes"]:
            problems.append(f"seat {seat}: blockRefused names the attacking Brute and the lone Bear in "
                            f"combat.blocks, why menace: {entry}")
    if all(len(st["refusals"][s]) == 1 for s in (1, 2)) and \
            st["refusals"][1][0]["rev"] != st["refusals"][2][0]["rev"]:
        problems.append("both seats are told on the same round's board")
    if problems:
        return "wrong", "; ".join(problems), found
    return "ok", "a lone block of a menace creature is refused with Forge's reason, told once to both boards " \
                 "(blockRefused, the block still standing); 3 damage to the player", found


def reasons():
    # The deal: two lands in hand at once, and Pikers to spare for the
    # opponent's turn.
    g = game("reasons", [("Mountain", 30), ("Goblin Piker", 30)], [("Forest", 30), ("Grizzly Bears", 30)],
             deal={1: {"hand": ["Mountain"] * 4 + ["Goblin Piker"] * 3},
                   2: {"hand": ["Forest"] * 4 + ["Grizzly Bears"] * 3}})
    seen = {"land": None, "sick": None, "timing": None}

    def note(f):
        why = f.get("unavailable") or {}
        s1 = g.state.get(1) or {}
        hand = {f"card:{c['id']}" if not str(c.get("id", "")).startswith("card:") else c["id"]: c.get("name")
                for c in s1.get("hand", [])}
        active = s1.get("activeSeat")
        for obj, text in why.items():
            name = hand.get(obj)
            # In a main phase with nothing on the stack: anywhere else "main
            # phase only" is the right reason (a CI run caught it in upkeep).
            main = s1.get("phase") in ("MAIN1", "MAIN2") and not s1.get("stack")
            if f.get("kind") == "chooseSpellAbilityToPlay" and name == "Mountain" and active == 1 and main                     and seen["land"] is None:
                seen["land"] = text
            if f.get("kind") == "chooseSpellAbilityToPlay" and name == "Goblin Piker" and active == 2                     and seen["timing"] is None:
                seen["timing"] = text
            if f.get("kind") == "declareAttackers" and seen["sick"] is None:
                seen["sick"] = text

    def policy(g, f):
        if f["authorisedSeat"] == 1:
            note(f)
        kind, seat = f.get("kind"), f["authorisedSeat"]
        if kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            return cast(g, f, "Goblin Piker" if seat == 1 else "Grizzly Bears")
        if kind in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    g.run(policy, until=lambda g: all(seen.values()), max_turn=20)
    found = dict(seen, stopped=g.stopped_badly())
    if not all(seen.values()):
        return "inconclusive", "never saw all three situations", found
    problems = []
    if seen["land"] != "You've already played a land this turn.":
        problems.append(f"second land: {seen['land']!r}")
    if seen["sick"] != "It came in this turn, so it can't attack yet.":
        problems.append(f"a creature cast this turn: {seen['sick']!r}")
    if seen["timing"] != "Only in your main phase, with nothing on the stack.":
        problems.append(f"a creature on the opponent's turn: {seen['timing']!r}")
    if problems:
        return "wrong", "; ".join(problems), found
    return "ok", "a second land, a creature cast this turn and one on the opponent's turn each say why", found


SCENARIOS = {"menace": menace, "reasons": reasons}

if __name__ == "__main__":
    worst = 0
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        status, text, found = scenario()
        print(f"--- {name}")
        print(json.dumps(found, indent=2, ensure_ascii=False, default=str))
        print(f"{status.upper()}: {text}")
        code = {"ok": 0, "wrong": 1, "inconclusive": 2}[status]
        worst = 1 if 1 in (worst, code) else max(worst, code)
    sys.exit(worst)
