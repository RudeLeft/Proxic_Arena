"""A cancelled cast can be cast again; one attacker or blocker can be taken back. Spec 0042.

    python -I scripts/check-take-backs.py <worker.jar> <res-root> [trace-dir] [scenario...]

Each scenario is its own small game (Mechanics Lab, Layer B):

  recast        seat 1 casts a Hill Giant and passes (Cancel) at its first
                payment question: the very next "your move" still offers
                the same card, and casting it then puts it on the
                battlefield. Before spec 0042 the worker's loop guard held
                a cancelled card back until priority passed.
  retarget      spec 0058, item 1: seat 1 casts a Shock and presses Cancel
                at its target question ("target:cancel", not a pass): the
                very next "your move" still offers the same Shock, and
                cast again at Bob it deals 2. Before 0058 that Cancel was
                not counted as the player's "no" and the loop guard hid
                the card until the game changed.
  attack-one    seat 1's ONE ready Grizzly Bears attacks, is taken back
                (unattack), attacks again, then seat 1 passes: the Bears
                attacks and seat 2 loses 2. Before spec 0042 the first
                attack ended the question: one attacker could not be taken
                back. Spec 0177 (Decision 39): while it is chosen and not yet
                sent, seat 1's board shows the Bears attacking and seat 2's
                does not; once sent, seat 2's does.
  block-one     seat 2's ONE Grizzly Bears blocks seat 1's attacker, is
                taken back (unblock), blocks again, then seat 2 passes: the
                attack is blocked and seat 2 loses nothing. Spec 0177: the
                block is seat 2's alone until sent, as the attack is.
  untarget      spec 0176 (Decision 36): seat 1 casts Ghostly Flicker
                (two target lands it controls), picks a land, takes it back
                with the question's own take-back ("unpick:card:N", from
                targets.back), then picks the two others and presses Done:
                the take-back removed the pick (the next question offers it
                again, nothing chosen), and the spell on the stack targets
                the two others, not the one taken back.

Each scenario that never reaches its moment is played again, up to three
games in all (a fresh shuffle each); a wrong answer is final.

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its moment.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]


def game(name, seat1, seat2=BEARS, deal=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"take-backs-{name}.jsonl")
    # The Lab's deal (lab.py): each scenario's cards in the opening hand,
    # so its moment never waits on the shuffle.
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


def stack_empty(g):
    return not g.state.get(1, {}).get("stack") and not g.state.get(2, {}).get("stack")


def payable(f, o):
    return o and not any(x["actionId"] == o and x.get("payable") is False for x in f["options"])


def shows(g, viewer, cid, key):
    """Spec 0177 (Decision 39): does [viewer]'s board show [cid] attacking ("attacking") or blocking?"""
    board = g.state.get(viewer, {})
    card = next((c for c in board.get("battlefield") or [] if c.get("id") == cid), {})
    combat = board.get("combat") or {}
    if key == "attacking":
        listed = any(a.get("id") == cid for a in combat.get("attackers") or [])
    else:
        listed = any(b.get("blocker") == cid for b in combat.get("blocks") or [])
    return bool(card.get(key)) or listed


def private(st, problems, who, other, what):
    """Spec 0177 -- while choosing, only the chooser saw it; once sent, the other did too."""
    if any(theirs for _, theirs in st["seen"]):
        problems.append(f"seat {other} saw the {what} while seat {who} was still choosing: {st['seen']}")
    if not all(own for own, _ in st["seen"]):
        problems.append(f"seat {who} did not see its own {what} while choosing: {st['seen']}")
    if not st["seen_after"]:
        problems.append(f"seat {other} never saw the {what} once it was sent")


def outcome(problems, ok, found):
    if found.get("stopped"):
        problems = problems + [found["stopped"]]
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def recast():
    g = game("recast", [("Mountain", 30), ("Hill Giant", 30)],
             deal={1: {"hand": ["Mountain"] * 4 + ["Hill Giant"] * 3}})
    st = {"card": None, "cancelled": False, "offered_after": None, "cast": False, "landed": False}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat != 1:
            return DEFAULT
        if k == "applyManaToCost" and st["card"] and not st["cancelled"]:
            st["cancelled"] = True
            return None  # Cancel: back out of the cast
        if k == "chooseSpellAbilityToPlay" and stack_empty(g):
            if st["cancelled"] and st["offered_after"] is None:
                ids = [card_of(o["actionId"]) for o in f["options"]]
                st["offered_after"] = st["card"] in ids
                if st["offered_after"]:
                    st["cast"] = True
                    return next(o["actionId"] for o in f["options"] if card_of(o["actionId"]) == st["card"])
            land = g.play_land(f)
            if land:
                return land
            if st["card"] is None:
                o = g.option(f, name="Hill Giant", zone="hand", land=False)
                if payable(f, o):
                    st["card"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        if st["cast"] and stack_empty(g):
            st["landed"] = any(c["id"] == st["card"] for c in g.mine(1, name="Hill Giant"))
        return st["landed"] or st["offered_after"] is False

    g.run(policy, until=until, max_turn=16)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    if not st["cancelled"]:
        return "inconclusive", "a Hill Giant was never cast", found
    problems = []
    if not st["offered_after"]:
        problems.append("the cancelled Hill Giant was not offered at the next question")
    elif not st["landed"]:
        problems.append("cast again after Cancel, the Hill Giant did not reach the battlefield")
    return outcome(problems, "cancelled at its payment, the Hill Giant was offered at once and cast", found)


def retarget():
    """Spec 0058, item 1: Cancel while choosing targets, then cast it again."""
    g = game("retarget", [("Mountain", 30), ("Shock", 30)],
             deal={1: {"hand": ["Mountain"] * 4 + ["Shock"] * 3}})
    st = {"card": None, "cancelled": False, "offered_after": None, "cast": False, "life": None,
          "after": None, "targeted": False}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat != 1:
            return DEFAULT
        if k == "chooseTargetsFor" and st["card"]:
            if not st["cancelled"]:
                st["cancelled"] = True
                # The target question's own Cancel answer, not a pass.
                return ((f.get("arrange") or {}).get("targets") or {}).get("cancel") or "target:cancel"
            bob = next((o["actionId"] for o in f["options"] if o.get("label") == "Bob"), None)
            if bob and not st["targeted"]:
                st["targeted"] = True
                return bob
            return None
        if k == "chooseSpellAbilityToPlay" and stack_empty(g):
            if st["cancelled"] and st["offered_after"] is None:
                ids = [card_of(o["actionId"]) for o in f["options"]]
                st["offered_after"] = st["card"] in ids
                if st["offered_after"]:
                    st["cast"] = True
                    st["life"] = (g.player(1, 2) or {}).get("life")
                    return next(o["actionId"] for o in f["options"] if card_of(o["actionId"]) == st["card"])
            if st["card"] is None:
                land = g.play_land(f)
                if land:
                    return land
                o = g.option(f, name="Shock", zone="hand", land=False)
                if payable(f, o):
                    st["card"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        # The stack is also empty while the spell is being paid for: done
        # when Bob's life moves, or a turn later (then the check says so).
        if st["cast"] and st["targeted"]:
            st.setdefault("turn", g.turn)
            life = (g.player(1, 2) or {}).get("life")
            if life != st["life"] or g.turn > st["turn"]:
                st["after"] = life
        return st["after"] is not None or st["offered_after"] is False

    g.run(policy, until=until, max_turn=16)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    if not st["cancelled"]:
        return "inconclusive", "a Shock was never cast", found
    problems = []
    if not st["offered_after"]:
        problems.append("the Shock cancelled at its target was not offered at the next question")
    elif st["after"] is None or st["life"] - st["after"] != 2:
        problems.append(f"cast again after Cancel, Shock did not hit Bob for 2: {st['life']} -> {st['after']}")
    return outcome(problems, "cancelled at its target, the Shock was offered at once and cast again (Bob -2)",
                   found)


def attack_one():
    g = game("attack-one", BEARS, [("Island", 60)], deal={1: {"hand": ["Forest"] * 4 + ["Grizzly Bears"] * 3}})
    st = {"steps": [], "life": None, "after": None, "bears": None, "seen": [], "seen_after": False}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "declareAttackers" and seat == 1:
            ids = [o["actionId"] for o in f["options"]]
            if st["life"] is None:
                ready = [c for c in g.mine(1, name="Grizzly Bears") if not c.get("sick") and not c.get("tapped")]
                if len(ready) != 1:
                    return None
                st["bears"] = ready[0]["id"]
                st["life"] = (g.player(1, 2) or {}).get("life")
            attack, back = f"attacker:{st['bears']}", f"unattack:{st['bears']}"
            n = len(st["steps"])
            if n in (1, 3):
                # Spec 0177: chosen, not yet sent -- seat 1's board shows it, seat 2's does not.
                st["seen"].append((shows(g, 1, st["bears"], "attacking"), shows(g, 2, st["bears"], "attacking")))
            if n in (0, 2) and attack in ids:
                st["steps"].append("attack")
                return attack
            if n == 1 and back in ids:
                st["steps"].append("take back")
                return back
            if n == 3 and back in ids:
                st["steps"].append("done")
                return None
            st["steps"].append(f"unexpected: {ids}")
            return None
        if k == "chooseSpellAbilityToPlay" and seat == 1 and stack_empty(g) and st["life"] is None:
            o = g.play_land(f)
            if o:
                return o
            if not g.mine(1, name="Grizzly Bears"):
                o = g.option(f, name="Grizzly Bears", zone="hand", land=False)
                return o if payable(f, o) else None
            return None
        return DEFAULT

    def until(g):
        if "done" in st["steps"] and shows(g, 2, st["bears"], "attacking"):
            st["seen_after"] = True
        if "done" in st["steps"] and stack_empty(g) and g.state.get(1, {}).get("phase") in (
                "COMBAT_END", "MAIN2", "END_OF_TURN", "CLEANUP"):
            st["after"] = (g.player(1, 2) or {}).get("life")
        return st["after"] is not None or any(s.startswith("unexpected") for s in st["steps"])

    g.run(policy, until=until, max_turn=12)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    if st["life"] is None:
        return "inconclusive", "seat 1 never had exactly one Bears ready to attack", found
    problems = []
    if st["steps"] != ["attack", "take back", "attack", "done"]:
        problems.append(f"attack, take back, attack, done was not offered in turn: {st['steps']}")
    else:
        private(st, problems, 1, 2, "attacker")
    if problems:
        pass
    elif st["after"] is None or st["life"] - st["after"] != 2:
        problems.append(f"the Bears attacked once confirmed, but seat 2 went {st['life']} -> {st['after']}")
    return outcome(problems, "one Bears: attacked, taken back, attacked again; confirmed, 2 damage", found)


def block_one():
    g = game("block-one", BEARS, BEARS, deal={1: {"hand": ["Forest"] * 4 + ["Grizzly Bears"] * 3}, 2: {"hand": ["Forest"] * 4 + ["Grizzly Bears"] * 3}})
    st = {"attacked": False, "steps": [], "life": None, "after": None, "blocker": None, "seen": [],
          "seen_after": False}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if k == "declareAttackers" and seat == 1:
            if st["attacked"]:
                return None
            ready2 = [c for c in g.mine(2, name="Grizzly Bears") if not c.get("tapped")]
            o = next((o["actionId"] for o in f["options"] if o["actionId"].startswith("attacker:")), None)
            if o and len(ready2) == 1:
                st["attacked"] = True
                st["life"] = (g.player(1, 2) or {}).get("life")
                return o
            return None
        if k == "declareBlockers" and seat == 2 and st["attacked"]:
            ids = [o["actionId"] for o in f["options"]]
            if st["blocker"] is None:
                st["blocker"] = next((card_of(i) for i in ids if i.startswith("blocker:")), None)
            block, back = f"blocker:{st['blocker']}", f"unblock:{st['blocker']}"
            n = len(st["steps"])
            if n in (1, 3):
                # Spec 0177: chosen, not yet sent -- seat 2's board shows it, seat 1's does not.
                st["seen"].append((shows(g, 2, st["blocker"], "blocking"), shows(g, 1, st["blocker"], "blocking")))
            if n in (0, 2) and block in ids:
                st["steps"].append("block")
                return block
            if n == 1 and back in ids:
                st["steps"].append("take back")
                return back
            if n == 3 and back in ids:
                st["steps"].append("done")
                return None
            st["steps"].append(f"unexpected: {ids}")
            return None
        if k == "chooseSpellAbilityToPlay" and stack_empty(g) and not st["attacked"]:
            o = g.play_land(f)
            if o:
                return o
            if not g.mine(seat, name="Grizzly Bears"):
                o = g.option(f, name="Grizzly Bears", zone="hand", land=False)
                return o if payable(f, o) else None
            return None
        return DEFAULT

    def until(g):
        if "done" in st["steps"] and st["blocker"] and shows(g, 1, st["blocker"], "blocking"):
            st["seen_after"] = True
        if "done" in st["steps"] and stack_empty(g) and g.state.get(1, {}).get("phase") in (
                "COMBAT_END", "MAIN2", "END_OF_TURN", "CLEANUP"):
            st["after"] = (g.player(1, 2) or {}).get("life")
        return st["after"] is not None or any(s.startswith("unexpected") for s in st["steps"])

    g.run(policy, until=until, max_turn=14)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    if not st["steps"]:
        return "inconclusive", "seat 2 never had exactly one Bears to block with", found
    problems = []
    if st["steps"] != ["block", "take back", "block", "done"]:
        problems.append(f"block, take back, block, done was not offered in turn: {st['steps']}")
    else:
        private(st, problems, 2, 1, "blocker")
    if problems:
        pass
    elif st["after"] != st["life"]:
        problems.append(f"the attack was blocked, but seat 2 went {st['life']} -> {st['after']}")
    return outcome(problems, "one Bears: blocked, taken back, blocked again; confirmed, no damage", found)


def untarget():
    """Spec 0176 (Decision 36): a chosen target taken back before Done."""
    g = game("untarget", [("Island", 30), ("Ghostly Flicker", 30)],
             deal={1: {"hand": ["Island"] * 5 + ["Ghostly Flicker"] * 2}})
    st = {"card": None, "first": None, "steps": [], "offered_again": None, "picked": [], "targets": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat != 1:
            return DEFAULT
        if k == "chooseTargetsFor" and st["card"]:
            t = (f.get("arrange") or {}).get("targets") or {}
            chosen, back = t.get("chosen") or [], t.get("back") or []
            offered = [card_of(o["actionId"]) for o in f["options"] if card_of(o["actionId"])]
            if st["first"] is None and offered:
                st["first"] = offered[0]
                st["steps"].append("pick")
                return f"target:{offered[0]}"
            if "take back" not in st["steps"]:
                if chosen == [st["first"]] and back:
                    st["steps"].append("take back")
                    return back[0]
                st["steps"].append(f"unexpected: chosen {chosen}, back {back}")
                return None
            if st["offered_again"] is None:
                st["offered_again"] = not chosen and st["first"] in offered
            other = next((c for c in offered if c != st["first"] and c not in st["picked"]), None)
            if other:
                st["picked"].append(other)
                return f"target:{other}"
            st["steps"].append(f"unexpected: nothing else to pick {offered}")
            return None
        if k == "chooseSpellAbilityToPlay" and stack_empty(g) and st["card"] is None:
            land = g.play_land(f)
            if land:
                return land
            if len(g.mine(1)) >= 3:
                o = g.option(f, name="Ghostly Flicker", zone="hand", land=False)
                if payable(f, o):
                    st["card"] = card_of(o)
                    return o
            return None
        return DEFAULT

    def until(g):
        for entry in g.state.get(1, {}).get("stack") or []:
            if entry.get("name") == "Ghostly Flicker" and len(st["picked"]) == 2:
                st["targets"] = json.dumps(entry.get("targets"))
        return st["targets"] is not None or any(s.startswith("unexpected") for s in st["steps"])

    g.run(policy, until=until, max_turn=14)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    if st["first"] is None:
        return "inconclusive", "Ghostly Flicker was never cast with three lands", found
    problems = [s for s in st["steps"] if s.startswith("unexpected")]
    if not st["offered_again"]:
        problems.append("after the take-back the land was not offered again with nothing chosen")
    if st["targets"] is None:
        problems.append("Ghostly Flicker never reached the stack with two targets")
    else:
        def named(cid):
            return re.search(re.escape(cid) + r"(?!\d)", st["targets"]) is not None
        if named(st["first"]) or not all(named(c) for c in st["picked"]):
            problems.append(f"the stack's targets are not the two picked after the take-back: {st['targets']}")
    return outcome(problems, "a land picked, taken back, two others picked: Flicker targets those two", found)


SCENARIOS = {"recast": recast, "retarget": retarget, "attack-one": attack_one, "block-one": block_one,
             "untarget": untarget}

if __name__ == "__main__":
    codes = []
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        for _ in range(3):
            verdict_, message, found = scenario()
            if verdict_ != "inconclusive":
                break
        codes.append({"ok": 0, "inconclusive": 2, "wrong": 1}[verdict_])
        print(f"{name}: {verdict_.upper()}: {message}")
        if verdict_ != "ok":
            print("  " + json.dumps(found, default=str)[:1200])
        sys.stdout.flush()
    sys.exit(1 if 1 in codes else max(codes, default=0))
