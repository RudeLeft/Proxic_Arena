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

Read by scripts/lab_groups.py (load_steps(1)); the browser half is
frontend/e2e/groups-steps-1.ts, the same names.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from lab_groups import NOT_MINE  # noqa: E402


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


STEPS = {"cast-from": cast_from, "answer-kind": answer_kind}
