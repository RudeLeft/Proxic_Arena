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

    {"custom": "refunded", "what": "<card>", "lands": n}

Spec 0199: an activation the player could not finish was taken back whole -- on the step's
seat's next chance to act, no stack, `what` still on the table as it was, and `n` untapped
lands (the mana paid for it came back). Not done (so the recipe stops INCONCLUSIVE at it)
when anything was kept.

    {"custom": "became", "what": "<new name>", "keyword": "<keyword>"}

Spec 0199: a card turned into another face -- a card named `what` on BOTH seats' tables,
with `keyword` among its keywords when given (Skanos, White Dragon Vassal's lifelink).

    {"custom": "reported", "seat": 2, "said": "<sentence>", "mark": "<color>"}

Spec 0207 (Phase 12 Decision 76): a card that changed in place (specialized, flipped,
turned face up) is the standard report on the step's seat (the other player): its
reveal says `said`, carries the color plate `mark` when given (none when not), and no
card in it has a "where it went" tag; the other seat, who did it, has no such report.

    {"custom": "close-up", "what": "<card>", "moment": "<shot>"}

Spec 0199: browser only -- the card's close-up opened on each page and shot. Done here.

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


def refunded(runner, game, frame, step):
    """Spec 0199: the cancelled activation left nothing behind -- checked when the seat may act again."""
    seat = step.get("seat", 1)
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != seat:
        return NOT_MINE
    board = game.state.get(seat) or {}
    lands = [c for c in game.mine(seat) if c.get("kind") == "land"]
    untapped = [c for c in lands if not c.get("tapped")]
    if board.get("stack") or not game.mine(seat, name=step["what"]) or len(untapped) != step["lands"]:
        return NOT_MINE
    runner.done(step)
    return runner.policy(game, frame)


def became(runner, game, frame, step):
    """Spec 0199: the new face, on both seats' tables (with its keyword)."""
    for s in (1, 2):
        found = [c for c in (game.state.get(s) or {}).get("battlefield") or [] if c.get("name") == step["what"]]
        if not found:
            return NOT_MINE
        if step.get("keyword") and not any(step["keyword"].lower() in str(c.get("keywords") or "").lower()
                                           for c in found):
            return NOT_MINE
    runner.done(step)
    return runner.policy(game, frame)


def reported(runner, game, frame, step):
    """Spec 0207: the other player's report of a card changed in place; none for the one who did it."""
    seat = step.get("seat", 2)
    shown = (game.state.get(seat) or {}).get("reveal") or {}
    if shown.get("said") != step["said"]:
        return NOT_MINE
    marks = [m.get("color") for m in shown.get("marks") or [] if m.get("kind") == "color"]
    if marks != ([step["mark"]] if step.get("mark") else []):
        return NOT_MINE
    if any("to" in c for c in shown.get("cards") or []):
        return NOT_MINE
    other = (game.state.get(3 - seat) or {}).get("reveal") or {}
    if other.get("said") == step["said"]:
        return NOT_MINE
    runner.done(step)
    return runner.policy(game, frame)


STEPS = {"cast-from": cast_from, "answer-kind": answer_kind, "answer-any": answer_any, "settle": settle, "stacked": settle,
         "pay-asked": pay_asked, "turn-over": turn_over,
         "attack-with": declare("declareAttackers"), "block-with": declare("declareBlockers"),
         "refunded": refunded, "became": became, "close-up": settle, "reported": reported}
