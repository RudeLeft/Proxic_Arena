"""Gate 9 Batch 4 (SA, RP, ST, CNT, DUR, GRANT) -- this batch's own recipe steps.

Loaded by scripts/lab/lab_groups.py (load_steps(4)); each is fn(runner, game, frame, step) and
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
    {"custom": "askedText", "contains": "weren't blocked"} then {"shoot": ...} then
    {"custom": "say", "contains": "Yes"}
        A question with no card to know it by (no "about"): waited for by its words, shot, and
        answered by the button holding the words (in the Lab the default answers it).
    {"custom": "settled"}
        Before a live shot after "pass resolved": the browser waits until nothing is being paid
        for and both stacks are empty; over at once in the Lab.
    {"custom": "payWith", "contains": "Pay 2 life"}
        Answers a cost asked as a yes/no (confirmPayment) with the option holding the words.
    {"custom": "castOnTurn", "name": "Grizzly Bears", "active": 2}
        Cast from hand only while that seat's turn is on (flash given by another card).
    {"custom": "asked", "kind": "declareBlockers", "seat": 1}
        Over when that seat is asked that question (answered the routine way). Spec 0203:
        with "about": {"<key>": "<value>"} only a question whose subject holds those values
        (Lab), with "contains" only one whose prompt (Lab) or window (page) holds the words.
    {"custom": "offered", "name": "Grizzly Bears", "contains": "Add one mana"}
        Over when the seat is offered that ability of that permanent (one another card gave it).
    {"custom": "whyNot", "name": "Grizzly Bears", "contains": "can't be cast"}
        Over when the card in hand is listed as unavailable with that reason (B7's "why not").
    {"custom": "neverPhase", "phase": "UPKEEP", "untilTurn": 3}
        Over at that turn when no board was ever in that phase (a skipped step).
    "board": true with "path" reads the board itself (e.g. combat.blocks, with "length").
    {"custom": "mustTarget", "name": "Standard Bearer"}
        Spec 0206 -- a target question that offers that card alone (no other card, no player,
        no spell): done there, the question handed on to the next step. Anything else offered:
        never done (the recipe fails); the page checks the same on the board (only that card
        lit, no life total).
    {"custom": "wrongClick", "name": "Grizzly Bears", "contains": "You must choose ..."}
        Spec 0206 -- the target question's reason for that card holds the words (the note a
        wrong click shows); the page clicks the card for real, waits for the note and shoots it
        there ("wrong": the note fades before a "shoot" step's wait for a still page ends).
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lab"))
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
    if frame.get("kind") == step["kind"] and frame["authorisedSeat"] == step.get("seat", 1) \
            and says(frame, step):
        runner.done(step)
    return NOT_MINE


def says(frame, step):
    """Spec 0203 -- the question's subject holds the step's "about" values and its prompt the
    step's "contains" words (each when given)."""
    about = frame.get("about") or {}
    if any(about.get(k) != v for k, v in (step.get("about") or {}).items()):
        return False
    return step.get("contains", "").lower() in (frame.get("prompt") or "").lower()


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


def pay_with(runner, game, frame, step):
    """A cost asked as a yes/no (confirmPayment, "Pay 2 life?"): the option holding the words."""
    if frame.get("kind") != "confirmPayment" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    # The page's button says what the cost is (the question's "act"); the Lab's option says
    # "Pay the cost": the words are looked for in the question, the option is its yes.
    words = " ".join([frame.get("prompt") or "", (frame.get("about") or {}).get("act") or ""])
    if step["contains"].lower() in words.lower():
        for o in frame.get("options") or []:
            if o.get("role") == "yes":
                runner.done(step)
                return o["actionId"]
    return NOT_MINE


def settled(runner, game, frame, step):
    """The browser waits here for the board to settle before a shot; the Lab has nothing to wait for."""
    runner.done(step)
    return NOT_MINE


def asked_text(runner, game, frame, step):
    """Over when the seat is asked a question whose prompt or an option holds the words (a question
    with no card to know it by); the Lab's default then answers it, so "say" has nothing left to do."""
    if frame.get("authorisedSeat") != step.get("seat", 1) or not frame.get("kind"):
        return NOT_MINE
    words = [frame.get("prompt") or ""] + [o.get("label") or "" for o in frame.get("options") or []]
    if any(step["contains"].lower() in w.lower() for w in words):
        runner.done(step)
    return NOT_MINE


def say(runner, game, frame, step):
    """The browser clicks the window's button holding the words; in the Lab "askedText" before it
    has already let the default answer, so this is over at once."""
    runner.done(step)
    return NOT_MINE


def _hand_on(runner, game, frame, step):
    """Done at this question, which goes on to the next step (the runner asks one step per frame)."""
    runner.done(step)
    runner.on_board(game)
    return runner.policy(game, frame)


def _targets(frame):
    return [o for o in frame.get("options") or []
            if (o.get("actionId") or "").startswith("target:") and o.get("actionId") != "target:cancel"]


def must_target(runner, game, frame, step):
    """Spec 0206: the target question offers the named card and nothing else."""
    seat = step.get("seat", 1)
    if frame.get("kind") != "chooseTargetsFor" or frame["authorisedSeat"] != seat:
        return NOT_MINE
    names = runner.names(game, seat)
    offered = [names.get(o.get("objectId")) or o.get("label") for o in _targets(frame)]
    if offered != [step["name"]]:
        return NOT_MINE
    return _hand_on(runner, game, frame, step)


def wrong_click(runner, game, frame, step):
    """Spec 0206: the reason the target question gives for the named card holds the words."""
    seat = step.get("seat", 1)
    if frame.get("kind") != "chooseTargetsFor" or frame["authorisedSeat"] != seat:
        return NOT_MINE
    ids = {i for i, n in runner.names(game, seat).items() if n == step["name"]}
    why = frame.get("unavailable") or {}
    if not any(step["contains"] in (why.get(i) or "") for i in ids):
        return NOT_MINE
    return _hand_on(runner, game, frame, step)


def change_split(runner, game, frame, step):
    """At the trampler's own stop, the split offered gives its one blocker `lethal` (Zilortha's is read
    from its power). The browser opens the window there; here the numbers behind it are the check."""
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    fight = next((o["fight"] for o in frame.get("options") or [] if o.get("fight")), None)
    if fight and [b.get("lethal") for b in fight["blockers"]] == [step["lethal"]]:
        runner.done(step)
    return NOT_MINE


def click(runner, game, frame, step):
    """Spec 0236: a card on the table clicked for what it offers this seat, whoever controls it."""
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    option = game.option(frame, name=step["name"], zone="battlefield", land=False)
    if not option:
        return NOT_MINE
    runner.done(step)
    return option


STEPS = {"click": click, "changeSplit": change_split, "giveDamage": settled, "mustTarget": must_target, "wrongClick": wrong_click, "askedText": asked_text, "say": say, "settled": settled, "payWith": pay_with, "expect": expect, "castWith": cast_with, "castOnTurn": cast_on_turn, "asked": asked,
         "offered": offered, "whyNot": why_not, "neverPhase": never_phase}
