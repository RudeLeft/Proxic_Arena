"""Gate 9 Batch 4 (SA, RP, ST, CNT, DUR, GRANT) -- this batch's own recipe steps.

Loaded by scripts/lab_groups.py (load_steps(4)); each is fn(runner, game, frame, step) and
returns an actionId / None to answer the question, or NOT_MINE to leave it to the
recipe's routine. The browser half has the same names in frontend/e2e/groups-steps-4.ts.

    {"custom": "expect", "on": "Grizzly Bears", "path": "states.noUntap"}
        Over when the card's field (a dotted path) is on BOTH seats' boards (truthy, or
        equal to "value" when given; "absent": true for a field that must NOT be there
        once "after" -- a card name -- has left the stack). "who": 1 / 2 reads that
        player's field instead of a card's ("players" entry), "zone" another zone
        ("battlefield" by default), "count" how many cards of that name the zone holds.
        A field the witness mapper (check-group-witness.py) does not read is held this
        way: the recipe never finishes without it, so the Lab scenario exits 2.
    {"custom": "castWith", "name": "Mardu Scout", "contains": "Dash"}
        Cast from hand the way whose label contains the words (an alternative cost, plot), or
        activate a permanent's ability so named; with "settle": true, only once the stack is
        empty (the browser has no "pass resolved" step before it: there the pass outran the
        page and gave the turn away).
    {"custom": "castOnTurn", "name": "Grizzly Bears", "active": 2}
        Cast from hand only while that seat's turn is on (flash given by another card).
    {"custom": "asked", "kind": "declareBlockers", "seat": 1}
        Over when that seat is asked that question (answered the routine way).
    {"custom": "offered", "name": "Grizzly Bears", "contains": "Add one mana"}
        Over when the seat is offered that ability of that permanent (one another card gave it).
    {"custom": "whyNot", "name": "Grizzly Bears", "contains": "can't be cast"}
        Over when the card in hand is listed as unavailable with that reason (B7's "why not").
    {"custom": "neverPhase", "phase": "UPKEEP", "untilTurn": 3}
        Over at that turn when no board was ever in that phase (a skipped step).
    "board": true with "path" reads the board itself (e.g. combat.blocks, with "length").
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lab_groups import NOT_MINE  # noqa: E402


def _get(obj, path):
    for part in path.split("."):
        if isinstance(obj, dict):
            obj = obj.get(part)
        elif isinstance(obj, list) and part.isdigit() and int(part) < len(obj):
            obj = obj[int(part)]
        else:
            return None
    return obj


def _holds(game, seat, step):
    board = game.state.get(seat) or {}
    if step.get("board"):
        return _fits(_get(board, step["path"]), step)
    if step.get("who"):
        player = next((p for p in board.get("players") or [] if p.get("seat") == step["who"]), None)
        value = _get(player or {}, step["path"])
        return _fits(value, step)
    zone = board.get(step.get("zone", "battlefield")) or []
    cards = [c for c in zone if c.get("name") == step["on"]]
    if "count" in step:
        return len(cards) == step["count"]
    if step.get("absent"):
        return bool(cards) and all(not _get(c, step["path"]) for c in cards)
    return any(_fits(_get(c, step["path"]) if step.get("path") else c, step) for c in cards)


def _fits(value, step):
    if "value" in step:
        return value == step["value"]
    if "contains" in step:
        return step["contains"] in str(value)
    if "atLeast" in step:
        return isinstance(value, (int, float)) and value >= step["atLeast"]
    if "length" in step:
        return isinstance(value, list) and len(value) == step["length"]
    return bool(value)


def expect(runner, game, frame, step):
    after = step.get("after")
    if after and any(e.get("name") == after for s in (1, 2) for e in (game.state.get(s) or {}).get("stack") or []):
        return NOT_MINE
    if all(_holds(game, s, step) for s in step.get("seats", (1, 2))):
        runner.done(step)
    return NOT_MINE


def cast_with(runner, game, frame, step):
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    if step.get("settle") and (game.state.get(step.get("seat", 1)) or {}).get("stack"):
        return NOT_MINE
    o = game.option(frame, name=step["name"], contains=step["contains"], land=False)
    if o:
        runner.done(step)
        return o
    return NOT_MINE


def cast_on_turn(runner, game, frame, step):
    seat = step.get("seat", 1)
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != seat:
        return NOT_MINE
    if (game.state.get(seat) or {}).get("activeSeat") != step["active"]:
        return NOT_MINE
    o = game.option(frame, name=step["name"], zone="hand", land=False)
    if o:
        runner.done(step)
        return o
    return NOT_MINE


def asked(runner, game, frame, step):
    if frame.get("kind") == step["kind"] and frame["authorisedSeat"] == step.get("seat", 1):
        runner.done(step)
    return NOT_MINE


def offered(runner, game, frame, step):
    """Over when the seat is offered the card's ability whose label holds the words."""
    seat = step.get("seat", 1)
    if frame.get("kind") == "chooseSpellAbilityToPlay" and frame["authorisedSeat"] == seat \
            and game.option(frame, name=step["name"], contains=step["contains"], zone=step.get("zone", "battlefield")):
        runner.done(step)
    return NOT_MINE


def why_not(runner, game, frame, step):
    """Over when the seat's card in hand is listed as unavailable, its reason holding the words."""
    seat = step.get("seat", 1)
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != seat:
        return NOT_MINE
    ids = {c.get("id") for c in (game.state.get(seat) or {}).get("hand") or [] if c.get("name") == step["name"]}
    why = frame.get("unavailable") or {}
    if any(step["contains"] in (why.get(i) or "") for i in ids):
        runner.done(step)
    return NOT_MINE


def never_phase(runner, game, frame, step):
    """Over once turn `untilTurn` is reached with no board ever in that phase (a skipped step)."""
    mark = runner.mark.setdefault(runner.i, {"seen": False})
    for s in (1, 2):
        mark["seen"] = mark["seen"] or (game.state.get(s) or {}).get("phase") == step["phase"]
    if not mark["seen"] and (game.turn or 0) >= step["untilTurn"]:
        runner.done(step)
    return NOT_MINE


STEPS = {"expect": expect, "castWith": cast_with, "castOnTurn": cast_on_turn, "asked": asked,
         "offered": offered, "whyNot": why_not, "neverPhase": never_phase}
