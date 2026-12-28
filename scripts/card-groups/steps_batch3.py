"""Phase 12 Gate 9, Batch 3 (family EF) -- the batch's own recipe steps (scripts/lab/lab_groups.py).

    {"custom": "expect", "check": [...]}           the effect itself, on the boards
    {"custom": "castWith", "name": X, "contains": Y, "phase": "MAIN1"}   cast X by the option whose
                                              label holds Y (if given), in that phase (if given)
    {"custom": "controlled"}                       seat 1 is asked a question for seat 2 (Mindslaver)
    {"custom": "playFirst"}                        seat 1 plays first, whoever wins the roll
    {"custom": "answerButton", "label": "No"}      answer a yes/no question by its button's word
                                              (or, in the Lab, by the option's "role" if given);
                                              with "browser": true only the real client asks it
    {"custom": "answerPlayer", "who": "opponent"}  answer by a player's name ("opponent" or "you")

Every batch 3 recipe starts with playFirst: lab_groups.py answers "Play first" for whichever
seat wins the roll, so seat 2 started about half the games and a recipe's turn 1 was not
seat 1's (sorceries waited a turn, counts were off by a draw). Reported to the coordinator.

Many EF groups show a number or a field the witness facts do not read (life, hand and
library counts, damage, power, the mana pool, day and night). Their recipe's witness is
the card on the stack (with its targets); "expect" then holds the game until the effect
is really on the boards -- on BOTH seats' boards unless a check names one "seat" -- and
a recipe whose effect never shows never finishes (INCONCLUSIVE, exit 2), so it is no PASS.

A check is one dict:
    {"player": 2, "life": 17}                 a player's field (life, handCount, libraryCount,
                                              graveyardCount, thisTurn.lifeGained, ...) equals
    {"player": 1, "has": "manaPool"}          ... is there and not empty
    {"card": "Hill Giant", "zone": "battlefield", "damage": 2}   a card in a zone, its fields equal
    {"card": "Hill Giant", "zone": "battlefield", "lacks": "Flying"}  its keywords miss one
    {"absent": "Hill Giant", "zone": "battlefield"}              no card of that name there
    {"top": "dayTime", "value": "day"}        a field of the board itself (value omitted: non-empty)
    {"stack": "Blessed Wine", "turnAtLeast": 2}   on the stack, from that turn on -- or was, since
                                              the check last held: the worker passes the caster's
                                              priority itself, so a spell can come and go between
                                              two questions (the browser waits for it on screen)
    {"action": "Time Warp", "seat": 2}        that seat's board carries a report whose source is the card
    any check + "seat": 1                     on that seat's board only (a private card)
    any check + "op": "ge" | "le"             a number at least / at most
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lab"))
from lab_groups import NAMES, NOT_MINE, ROUTINE  # noqa: E402

ZONES = ("battlefield", "hand", "graveyard", "exile", "stack")


def _get(obj, path):
    for part in path.split("."):
        if not isinstance(obj, dict):
            return None
        obj = obj.get(part)
    return obj


def _same(have, want, op):
    if op == "ge":
        return isinstance(have, (int, float)) and have >= want
    if op == "le":
        return isinstance(have, (int, float)) and have <= want
    return have == want


def _fields(check):
    skip = {"player", "card", "zone", "absent", "top", "value", "stack", "turnAtLeast", "seat", "op", "has", "lacks",
            "action"}
    return {k: v for k, v in check.items() if k not in skip}


def holds_on(board, check, turn=0):
    """Whether one seat's board shows the check."""
    if not board:
        return False
    op = check.get("op")
    if "player" in check:
        p = next((x for x in board.get("players") or [] if x.get("seat") == check["player"]), None)
        if p is None:
            return False
        if check.get("has") and not p.get(check["has"]):
            return False
        return all(_same(_get(p, k), v, op) for k, v in _fields(check).items())
    if "absent" in check:
        return not any(c.get("name") == check["absent"] for c in board.get(check.get("zone", "battlefield")) or [])
    if "card" in check:
        for c in board.get(check.get("zone", "battlefield")) or []:
            if c.get("name") != check["card"]:
                continue
            if check.get("lacks") and check["lacks"] in (c.get("keywords") or []):
                continue
            if check.get("has") and not c.get(check["has"]):
                continue
            if all(_same(_get(c, k), v, op) for k, v in _fields(check).items()):
                return True
        return False
    if "top" in check:
        have = board.get(check["top"])
        return bool(have) if "value" not in check else _same(have, check["value"], op)
    if "action" in check:
        return (board.get("action") or {}).get("source") == check["action"]
    if "stack" in check:
        return turn >= check.get("turnAtLeast", 0) and any(
            e.get("name") == check["stack"] for e in board.get("stack") or [])
    return False


class Seen(dict):
    """game.state that remembers, per seat, each name seen on the stack and the turn it was seen."""

    def __init__(self, *a):
        super().__init__(*a)
        self.stack_seen = {}

    def __setitem__(self, seat, board):
        super().__setitem__(seat, board)
        for e in (board or {}).get("stack") or []:
            self.stack_seen.setdefault(seat, {})[e.get("name")] = (board or {}).get("turn") or 0  # the latest turn


def watch(game):
    if not isinstance(game.state, Seen):
        game.state = Seen(game.state)


def seen_on_stack(game, seat, check):
    turn = ((getattr(game.state, "stack_seen", {}) or {}).get(seat) or {}).get(check["stack"])
    return turn is not None and turn >= check.get("turnAtLeast", 0)


def holds(game, check):
    seats = [check["seat"]] if check.get("seat") else [1, 2]
    if "stack" in check and len(check) - ("seat" in check) - ("turnAtLeast" in check) == 1:
        return all(holds_on(game.state.get(s), check, game.turn) or seen_on_stack(game, s, check) for s in seats)
    return all(holds_on(game.state.get(s), check, game.turn) for s in seats)


def expect(runner, game, frame, step):
    watch(game)
    checks = step.get("check") or []
    if all(holds(game, c) for c in checks):
        for c in checks:
            if "stack" in c:
                for seen in getattr(game.state, "stack_seen", {}).values():
                    seen.pop(c["stack"], None)
        runner.done(step)
        # The question in hand belongs to the next step (a trigger's target, a cast with
        # the pool still full): answering it with the default would skip that step.
        return runner.policy(game, frame)
    return NOT_MINE


def cast_with(runner, game, frame, step):
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    if step.get("phase") and (game.state.get(frame["authorisedSeat"]) or {}).get("phase") != step["phase"]:
        return NOT_MINE
    o = game.option(frame, name=step["name"], contains=step.get("contains"), land=False)
    if not o:
        return NOT_MINE
    runner.done(step)
    return o


def controlled(runner, game, frame, step):
    if frame.get("authorisedSeat") == 1 and frame.get("actedForSeat") == 2:
        runner.done(step)
    return NOT_MINE


def play_first(runner, game, frame, step):
    watch(game)
    if frame.get("kind") != "chooseStartingPlayer":
        return NOT_MINE
    want = "Play" if frame["authorisedSeat"] == 1 else "Draw"
    o = next((o["actionId"] for o in frame.get("options", []) if (o.get("label") or "").startswith(want)), None)
    if o is None:
        return NOT_MINE
    runner.done(step)
    return o


def answer_button(runner, game, frame, step):
    # Any question kind, the routine ones too: Harnessed Lightning's "Spend three energy?" is a
    # confirmPayment, which the browser's routine leaves open ({"label": "Pay", "role": "yes"}).
    # "browser": a window only the real client opens (the Lab's worker answers it by itself:
    # the order of two triggers, a "Pay 2 life?" offer), so here it is done.
    if step.get("browser"):
        runner.done(step)
        return runner.policy(game, frame)  # this question belongs to the next step
    if frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    want = step["label"].lower()

    def says(o):  # "No", or "Yes: Apply replacement effect of Clone?..." (role "yes")
        label = (o.get("label") or "").strip().lower()
        return (label == want or label.startswith((want + ":", want + ",")) or o.get("role") == want
                or (step.get("role") is not None and o.get("role") == step["role"]))

    o = next((o["actionId"] for o in frame.get("options", []) if says(o)), None)
    if o is None:
        return NOT_MINE
    runner.done(step)
    return o


def answer_player(runner, game, frame, step):
    """Answer a question by the player's name: the Lab's seats are Alice and Bob, the browser's
    are the test accounts, so a recipe names the player by "opponent" or "you"."""
    seat = step.get("seat", 1)
    if frame["authorisedSeat"] != seat or frame.get("kind") in ROUTINE:
        return NOT_MINE
    name = NAMES[3 - seat if step["who"] == "opponent" else seat]
    o = next((o["actionId"] for o in frame.get("options", []) if (o.get("label") or "").strip() == name), None)
    if o is None:
        return NOT_MINE
    runner.done(step)
    return o


def point_sigil(runner, game, frame, step):
    """Gate 9 (BG-109): the browser points at a plate sigil for its note; the Lab has no pointer."""
    runner.done(step)
    return NOT_MINE


STEPS = {"pointSigil": point_sigil, "answerButton": answer_button, "answerPlayer": answer_player, "expect": expect, "castWith": cast_with, "controlled": controlled, "playFirst": play_first}


def self_test():
    board = {"players": [{"seat": 2, "life": 17, "manaPool": {"B": 3}}], "dayTime": "day",
             "battlefield": [{"name": "Hill Giant", "damage": 2, "keywords": ["Reach"]}],
             "stack": [{"name": "Blessed Wine"}], "action": {"source": "Time Warp"}}
    good = [{"player": 2, "life": 17}, {"player": 2, "has": "manaPool"}, {"card": "Hill Giant", "damage": 2},
            {"card": "Hill Giant", "lacks": "Flying"}, {"absent": "Grizzly Bears"}, {"top": "dayTime", "value": "day"},
            {"player": 2, "life": 15, "op": "ge"}, {"stack": "Blessed Wine", "turnAtLeast": 2}, {"action": "Time Warp"}]
    bad = [{"player": 2, "life": 20}, {"player": 1, "life": 17}, {"card": "Hill Giant", "damage": 3},
           {"card": "Hill Giant", "lacks": "Reach"}, {"absent": "Hill Giant"}, {"top": "dayTime", "value": "night"},
           {"stack": "Blessed Wine", "turnAtLeast": 3}, {"top": "monarch"}]
    for c in good:
        assert holds_on(board, c, 2), c
    for c in bad:
        assert not holds_on(board, c, 2), c
    class G:
        state, turn = {}, 2
    g = G()
    watch(g)
    g.state[1] = g.state[2] = {"turn": 2, "stack": [{"name": "Millstone"}]}
    g.state[1] = g.state[2] = {"turn": 2, "stack": []}
    assert holds(g, {"stack": "Millstone"}) and not holds(g, {"stack": "Millstone", "turnAtLeast": 3})
    assert not holds(g, {"stack": "Fireball"})
    print(f"steps_batch3 self-test passed: {len(good)} checks held, {len(bad)} refused")


if __name__ == "__main__":
    self_test()
