"""Phase 12 Gate 9, batch 2's own recipe steps (TGT, CH, TR): scripts/lab/lab_groups.py loads STEPS.

Each is fn(runner, game, frame, step) -> actionId / None to answer the question, or
lab_groups.NOT_MINE to leave it to the usual answer; runner.done(step) ends the step.
The browser half of each is in frontend/e2e/groups-steps-2.ts, by the same name.

    {"custom": "onStack", "name": "<card>"}
        wait (every question answered the usual way) until a trigger of that card is on a seat's
        board: the trigger waits there to be shot (the TR groups' screen piece).
    {"custom": "castWith", "name": "<card>", "contains": "<label part>"}
        cast the card from the hand by the option whose label holds the words: a card's other
        way to be cast or used from the hand (face down, cycling, with an additional cost).
    {"custom": "nameCard", "name": "<card name>"}
        answer "name a card" (chooseCardName) by searching for the name and picking it.
    {"custom": "paid"[, "name": "<card>"]}
        wait until nothing is asking for mana and the spell is on the stack: put after "pay", so
        a shot that follows shows the spell cast, not half paid for (no name: any entry, for a
        spell cast face down).
    {"custom": "doneTargets"}
        end an "up to" / "any number of" target question with the targets chosen so far.
    {"custom": "confirm", "label": "<button>"[, "kind": "<question kind>"]}
        the page's confirmation (a payment's "Pay") clicked; the Lab answers it as routine. With
        a kind, the Lab answers that question by the option of that label (any case).
    {"custom": "asked", "seat": N, "kind": "<question kind>"[, "label": "<button>"]
     [, "about": {"<key>": "<value>", ...}][, "contains": "<words>"]}
        wait until the seat is asked that kind of question (then answered the usual way): the
        moment for a shot of a question the harness answers itself, such as a payment. The label
        is for the page only (a yes/no window found by its button). "about" (Lab, spec 0203):
        only a question whose subject holds those values ("cancel": "decline"); "contains"
        (spec 0203): its prompt holds the words (Lab), its window does (page).
    {"custom": "bid", "n": N}
        spec 0201 -- Pain's Reward's starting bid (announceRequirements as the spell resolves):
        answered N only when it is asked as the bid it is -- mandatory (no Pass) and counting
        "bid"; otherwise left to the usual answer and the step never done (the recipe fails). The
        page reads "Your starting bid", clicks + N times and "Bid N life".
    {"custom": "extra", "n": N}
        spec 0204 -- an optional extra cost paid N times (Taste of Paradise): answered N only when
        it is asked as the extra cost it is -- counting "extra", with its Pass (the cast can still
        be taken back) and the option worded "Pay it once" / "Pay it twice" / ...; otherwise the
        step is never done (the recipe fails). The page reads "Pay the extra cost how many
        times?", opens at 0 with "Cast <card>", clicks + N times and its "Pay it ..." button.
    {"custom": "clash"[, "seat": N]}
        spec 0204 -- a clash's top or bottom (willPutCardOnTop marked `clash`), answered Top; a
        scry of one card is not taken. The page reads "Clash: top or bottom?" and "both players
        saw these cards" (no "Scry", no "only you can see") and clicks Done.
    {"custom": "noHeadings", "kind": "<question kind>", "name": "<card>"}
        spec 0206 -- a source chooser (Harm's Way) offers real cards only: done at that question
        when no option's label starts "--" (the engine's list headings) and one is the card, the
        question handed on to the next step. With a heading offered, the card is answered (so the
        engine's re-asking never loops) but the step is never done: the recipe fails. The page
        waits for the window and reads its buttons the same way.
"""
import importlib.util
import json
import os
import queue
import sys
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))


def _not_mine():
    """lab_groups.NOT_MINE: the module that loaded these steps (the same object it compares with)."""
    mod = sys.modules.get("lab_groups")
    if mod is None:
        spec = importlib.util.spec_from_file_location("lab_groups", os.path.join(os.path.dirname(HERE), "lab", "lab_groups.py"))
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
        sys.modules["lab_groups"] = mod
    return mod.NOT_MINE


def _seen_on_stack(game, name, kinds=None):
    """An entry of that name (of one of the kinds, if given) on a board's stack -- now, or in any
    board of the trace so far: the worker asks nobody while a trigger nobody can answer resolves,
    so the boards between two questions are read back from the trace."""
    def hit(entries):
        return any((name is None or e.get("name") == name) and (kinds is None or e.get("kind") in kinds)
                   for e in entries or [])
    if any(hit((game.state.get(seat) or {}).get("stack")) for seat in (1, 2)):
        return True
    path = getattr(game.trace, "name", None)
    if path and os.path.exists(path):
        game.trace.flush()
        with open(path, "rb") as fh:
            for line in fh:
                if b"MATCH_SNAPSHOT" not in line or (name is not None and name.encode() not in line):
                    continue
                try:
                    f = json.loads(line).get("frame") or {}
                except ValueError:
                    continue
                if hit((f.get("state") or {}).get("stack")):
                    return True
    return False


def _done_and_hand_on(runner, game, frame, step):
    """The step is done at this question: the shots that follow are of this moment, and the
    question goes on to the next step (an answer, a name) -- the runner asks one step per frame."""
    runner.done(step)
    runner.on_board(game)
    return runner.policy(game, frame)


def on_stack(runner, game, frame, step):
    """Done once the trigger is (or was) on a board's stack."""
    if _seen_on_stack(game, step["name"], {"trigger"}):
        return _done_and_hand_on(runner, game, frame, step)
    return _not_mine()


def paid(runner, game, frame, step):
    """Done once the spell is paid for and on the stack (a shot after "pay" must wait for the
    whole cost: the page pays one mana source at a time)."""
    if frame.get("kind") != "applyManaToCost" and _seen_on_stack(game, step.get("name")):
        return _done_and_hand_on(runner, game, frame, step)
    return _not_mine()


def cast_with(runner, game, frame, step):
    if frame.get("kind") != "chooseSpellAbilityToPlay" or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    o = game.option(frame, name=step["name"], zone="hand", contains=step["contains"])
    if o:
        runner.done(step)
        return o
    return _not_mine()


def name_card(runner, game, frame, step):
    """Name a card: Forge's names come by search (P6-AG, spec 0196's check-states needle). The
    search is sent and its answer (DECISION_OPTIONS) read here, the frames between kept in order
    for the game loop: lab_groups.play runs Game.run without an on_options listener."""
    if frame.get("kind") != "chooseCardName" or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    from lab import HOLD, now_ms
    want = step["name"]
    game.send({"protocolVersion": 1, "type": "DECISION_SEARCH", "messageId": str(uuid.uuid4()),
               "decisionId": frame["decisionId"], "seat": frame["authorisedSeat"], "query": want})
    held = []
    deadline = time.time() + 60
    pick = None
    while time.time() < deadline:
        try:
            line = game.lines.get(timeout=max(0.1, deadline - time.time()))
        except queue.Empty:
            break
        if line is None:
            held.append(line)
            break
        try:
            f = json.loads(line.strip()) if line.strip().startswith("{") else None
        except ValueError:
            f = None
        if f and f.get("type") == "DECISION_OPTIONS" and f.get("decisionId") == frame["decisionId"]:
            if game.trace:
                game.trace.write(json.dumps({"dir": "in", "t": now_ms(), "frame": f}) + "\n")
            pick = next((o["actionId"] for o in f.get("options", []) if o.get("label") == want), None)
            break
        held.append(line)
    # Put the frames read meanwhile back in front of any that came after them.
    rest = []
    while True:
        try:
            rest.append(game.lines.get_nowait())
        except queue.Empty:
            break
    for line in held + rest:
        game.lines.put(line)
    if pick is None:
        return _not_mine()
    runner.done(step)
    game.answer(frame, pick)
    return HOLD


def asked(runner, game, frame, step):
    """Done when the seat is asked a question of this kind (left to the usual answer): the moment a
    shot that follows waits for, when the question is one the harness answers (a payment)."""
    if frame.get("kind") == step["kind"] and frame["authorisedSeat"] == step.get("seat", 1) \
            and says(frame, step):
        return _done_and_hand_on(runner, game, frame, step)
    return _not_mine()


def says(frame, step):
    """Spec 0203 -- the question's subject holds the step's "about" values and its prompt the
    step's "contains" words (each when given)."""
    about = frame.get("about") or {}
    if any(about.get(k) != v for k, v in (step.get("about") or {}).items()):
        return False
    return step.get("contains", "").lower() in (frame.get("prompt") or "").lower()


def done_targets(runner, game, frame, step):
    """Stop choosing targets: a pass on an "up to" target question is Done (the page's button
    reads "Done with N targets")."""
    if frame.get("kind") == "chooseTargetsFor" and frame["authorisedSeat"] == step.get("seat", 1):
        runner.done(step)
        return None
    return _not_mine()


def confirm(runner, game, frame, step):
    """A yes/no the page shows as its own buttons. Without "kind": one the Lab answers itself as
    routine (Forge's "Spend three energy?"), so the step is done at the next question, which goes
    on. With "kind": that seat's question of that kind answered by the option labelled "label"
    (Pain's Reward's "Top the bid?" No)."""
    if frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    if "kind" not in step:
        return runner.page_step(game, frame, step)
    if frame.get("kind") != step["kind"]:
        return _not_mine()
    want = step["label"].lower()
    # The label's words, or (spec 0221: the buttons say what happens) "yes"/"no" as the option's role.
    pick = next((o["actionId"] for o in frame.get("options", [])
                 if (o.get("label") or "").lower() == want
                 or (o.get("label") or "").lower().startswith((want + ":", want + ","))
                 or o.get("role") == want), None)
    if pick is None:
        return _not_mine()
    runner.done(step)
    return pick


def bid(runner, game, frame, step):
    """Spec 0201: the opening bid, asked as a bid with no Pass, answered N."""
    if frame.get("kind") != "announceRequirements" or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    number = ((frame.get("arrange") or {}).get("number") or {})
    if not frame.get("mandatory") or number.get("counts") != "bid":
        return _not_mine()
    want = f"number:{step['n']}"
    if not any(o.get("actionId") == want for o in frame.get("options", [])):
        return _not_mine()
    runner.done(step)
    return want


EXTRA_WORDS = {1: "Pay it once", 2: "Pay it twice"}


def extra(runner, game, frame, step):
    """Spec 0204: the extra cost, asked as one (counting "extra", Pass kept), answered N."""
    if frame.get("kind") != "announceRequirements" or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    number = ((frame.get("arrange") or {}).get("number") or {})
    if frame.get("mandatory") or number.get("counts") != "extra":
        return _not_mine()
    want = f"number:{step['n']}"
    label = EXTRA_WORDS.get(step["n"], "None" if step["n"] == 0 else None)
    if not any(o.get("actionId") == want and (label is None or o.get("label") == label)
               for o in frame.get("options", [])):
        return _not_mine()
    runner.done(step)
    return want


def clash(runner, game, frame, step):
    """Spec 0204: a clash's top or bottom (marked `clash`), answered Top."""
    if frame.get("kind") != "willPutCardOnTop" or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    if (frame.get("arrange") or {}).get("clash") is not True or not frame.get("options"):
        return _not_mine()
    runner.done(step)
    return frame["options"][0]["actionId"]


def no_headings(runner, game, frame, step):
    """Spec 0206: the engine's "--PERMANENTS:--" list headings are never offered as choices."""
    if frame.get("kind") != step["kind"] or frame["authorisedSeat"] != step.get("seat", 1):
        return _not_mine()
    options = frame.get("options", [])
    names = runner.names(game, frame["authorisedSeat"])
    card = next((o["actionId"] for o in options
                 if names.get(o.get("objectId")) == step["name"] or (o.get("label") or "") == step["name"]), None)
    if any((o.get("label") or "").startswith("--") for o in options):
        # The old worker: answered with the real card, so the engine does not ask again forever.
        return card if card else _not_mine()
    if card is None:
        return _not_mine()
    return _done_and_hand_on(runner, game, frame, step)


STEPS = {"noHeadings": no_headings, "bid": bid, "extra": extra, "clash": clash, "onStack": on_stack, "confirm": confirm, "doneTargets": done_targets, "paid": paid, "castWith": cast_with, "nameCard": name_card, "asked": asked}
