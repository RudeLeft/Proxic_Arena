"""Phase 12 Gate 9, batch 1's own recipe steps (GROUP_VERIFICATION_PLAN.md, "Step kinds").

    {"custom": "cast-from", "what": "<card name>", "contains": "<label part>"}

Casts or uses a card from ANY zone the player may play it from (hand, graveyard, exile,
the battlefield), the option chosen by its label: a dash or a flashback, a vengeance half
cast from the graveyard, a renew or a cycling ability. The standard "cast" step looks in
the hand only and takes the card's first option; "activate" looks on the battlefield.

    {"custom": "answer-kind", "kind": "<question kind>", "pick": "first" | "none", "moment": "<shot>"}

Answers the next question of that kind to the step's seat -- also a kind the standard
"answer" step leaves to the routine (a ward's or fabricate's confirmPayment): "first" takes
its first option, "none" declines it. The browser half shoots `moment` (when given) with the
question open, before it answers.

    {"custom": "answer-any", "pick": "first" | "last" | "none" | "<label part>"}

The standard "answer" step; the browser half also answers a yes/no window (a "may" trigger),
whose buttons are no listed choices.

    {"custom": "settle"}   {"custom": "stacked"}

Browser waits before a shot (nothing under way; the spell paid for and on the stack): the
Lab, which answers one frame at a time, has nothing to wait for and takes them as done.

    {"custom": "pay-asked"}

Browser only, before a "target" step: a cost asked as a yes/no window before the target
("Exile Agent of Kotis?") is paid, which the driver's routine cannot do. Done for the Lab.

    {"custom": "turn-over"}

As "pass": "turn"; the browser half also discards to hand size at cleanup, which the
driver's routine does not do.

    {"custom": "attack-with", "cards": [...]}   {"custom": "block-with", "cards": [blocker, attacker, ...]}

The step's seat attacks with those cards (blocks with every other one, the blocker named
before the attacker it blocks), as the standard attack/block steps; the browser half waits
for the page to take each click.

Read by scripts/lab_groups.py (load_steps(1)); the browser half is
frontend/e2e/groups-steps-1.ts, the same names.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lab import DEFAULT  # noqa: E402
from lab_groups import NOT_MINE, ROUTINE  # noqa: E402


def cast_from(runner, game, frame, step):
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    o = game.option(frame, name=step["what"], contains=step.get("contains"), land=False)
    if not o:
        return NOT_MINE
    runner.done(step)
    return o


def answer_kind(runner, game, frame, step):
    if frame.get("kind") != step["kind"] or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    runner.done(step)
    if step.get("pick", "first") == "none":
        return None
    options = frame.get("options") or []
    return options[0]["actionId"] if options else None


def answer_any(runner, game, frame, step):
    """The standard "answer" step (the Lab has no yes/no buttons: a binary is two options)."""
    if frame.get("kind") in ROUTINE or frame["authorisedSeat"] != step.get("seat", 1):
        return NOT_MINE
    options = frame.get("options", [])
    want = step.get("pick", "first")
    runner.done(step)
    if want == "first":
        return options[0]["actionId"] if options else None
    if want == "last":
        return options[-1]["actionId"] if options else None
    if want == "none":
        return None
    return next((o["actionId"] for o in options if want in (o.get("label") or "")), DEFAULT)


def pay_asked(runner, game, frame, step):
    """A browser step before a target: done here, and this frame goes to the next step (the target)."""
    runner.done(step)
    return runner.policy(game, frame)


def settle(runner, game, frame, step):
    """A browser wait (nothing being cast, paid for or on the stack): nothing to do here."""
    runner.done(step)
    return NOT_MINE


def turn_over(runner, game, frame, step):
    """As "pass": "turn": done once the turn number has moved on (the routine answering meanwhile)."""
    mark = runner.mark.setdefault(runner.i, {"turn": game.turn})
    if game.turn > mark["turn"]:
        runner.done(step)
        # This frame is already the new turn's (an untap step's question, say): the next
        # step answers it, as it would have after the built-in pass.
        return runner.policy(game, frame)
    return NOT_MINE


def declare(kind):
    """attack-with / block-with: the step's cards, by name, then done (as the Lab's attack/block)."""
    def handler(runner, game, frame, step):
        if frame.get("kind") != kind or frame["authorisedSeat"] != step.get("seat", 1):
            return NOT_MINE
        left = runner.mark.setdefault(runner.i, {"left": [c for i, c in enumerate(step["cards"])
                                                           if kind == "declareAttackers" or i % 2 == 0]})["left"]
        while left:
            o = runner.pick_named(game, frame, left.pop(0))
            if o:
                return o
        runner.done(step)
        return None
    return handler


STEPS = {"cast-from": cast_from, "answer-kind": answer_kind, "answer-any": answer_any, "settle": settle, "stacked": settle,
         "pay-asked": pay_asked, "turn-over": turn_over,
         "attack-with": declare("declareAttackers"), "block-with": declare("declareBlockers")}
