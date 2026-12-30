"""The Lab half of a group recipe.

A recipe (scripts/card-groups/recipes/recipe.schema.json) names a behaviour group, its
representative card, each seat's deal (hand, top and -- battlefield), the
steps a player takes and the witness the trace must hold. This plays it against the real
worker on lab.py's Game, answering what the steps name and leaving every routine question
to lab.py's DEFAULT, then reads the trace back with check-group-witness.py's facts.

    from lab_groups import play, validate
    result = play(recipe, jar, res, trace)     # {"status": "PASS" | "WRONG" | "INCONCLUSIVE", ...}

A "shoot" step records both seats' boards at that moment in <trace>.moments.json: the
recorded Lab board a replay shot pushes into the real game page (the owner's choice).

Every step must really match: an attacker, blocker, attacker to block or answer a
step names and the game does not offer is a problem ("step 3: ..."), and the recipe is WRONG
however well its witness holds. A "block" step is pairs, [blocker, attacker, blocker, attacker...],
and the blocks on the board must be those pairs. A cast, use or target never offered leaves its
step waiting, so the recipe ends INCONCLUSIVE at it.

Page steps are the one exception, on purpose: a window only the real page opens (an
"answerButton" with "browser": true, "pay-asked", a "confirm" with no "kind"). The Lab's worker
has no such window, so the step is passed by (page_step) and counted as "pageSteps" in the
result: the browser half (groups-driver.ts) is what proves it.

A batch's own step kinds (about 15% of groups need one) live in
scripts/card-groups/steps_batchN.py as STEPS = {"name": fn}; fn(runner, game, frame, step)
returns an actionId / None to answer, or NOT_MINE to leave the question alone, and sets
runner.done(step) when the step is over. load_steps(N) finds the module by that name.
"""
import importlib.util
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
NOT_MINE = object()
STEP_KINDS = ("cast", "activate", "play", "target", "answer", "pay", "attack", "block", "pass", "shoot", "custom")
ROUTINE = {"mulliganKeepHand", "chooseStartingPlayer", "applyManaToCost", "confirmPayment", "chooseManaAbility",
           "chooseSpellAbilityToPlay", "declareAttackers", "declareBlockers",
           "chooseCardsToDiscardToMaximumHandSize"}
TARGET_KINDS = {"chooseTargetsFor", "chooseSingleEntityForEffect", "chooseEntitiesForEffect", "chooseCardsForEffect"}
NAMES = {1: "Alice", 2: "Bob"}


def _witness_module():
    spec = importlib.util.spec_from_file_location("group_witness", os.path.join(os.path.dirname(HERE), "traces", "check-group-witness.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def answer_button(runner, game, frame, step):
    """{"custom": "answerButton", "label": "No"} -- a yes/no question answered by its button's word
    (any question kind, the routine ones too), or by the option's "role" when the step gives one.
    With "browser": true it is a window only the real client opens (the order of two triggers, a
    "Pay 2 life?" offer), which the Lab's worker answers by itself: the step is done here.
    Made standard from Batch 3's own step (frontend/e2e/groups-driver.ts has the browser half)."""
    if step.get("browser"):
        return runner.page_step(game, frame, step)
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


# The steps every batch may use; a batch's own steps_batchN.py may still define its own.
BUILTIN = {"answerButton": answer_button}


def load_steps(batch):
    """The standard steps and scripts/card-groups/steps_batchN.py's STEPS (which win on a name)."""
    path = os.path.join(os.path.dirname(HERE), "card-groups", f"steps_batch{batch}.py")
    if not os.path.exists(path):
        return dict(BUILTIN)
    spec = importlib.util.spec_from_file_location(f"steps_batch{batch}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return {**BUILTIN, **dict(getattr(mod, "STEPS", {}))}


def step_kind(step):
    kinds = [k for k in STEP_KINDS if k in step]
    return kinds[0] if len(kinds) == 1 else None


def validate(recipe, custom=()):
    """Every fault in one recipe, as sentences."""
    out = []
    for key in ("group", "card", "steps", "witness"):
        if not recipe.get(key):
            out.append(f"no {key}")
    allowed = {"group", "also", "card", "seat1", "seat2", "screen", "maxTurn", "steps", "witness", "notes", "fixture", "first"}
    out += [f"unknown field {k}" for k in recipe if k not in allowed]
    if recipe.get("first", 1) not in (1, 2):
        out.append("first must be 1 or 2")
    if "fixture" in recipe and not re.fullmatch(r"groups-(\d+[a-z]?|lasting)", str(recipe["fixture"])):
        out.append(f"fixture {recipe['fixture']!r} is not groups-N, groups-Nb or groups-lasting")
    for n in (1, 2):
        seat = recipe.get(f"seat{n}") or {}
        out += [f"seat{n}: unknown field {k}" for k in seat
                if k not in ("deck", "fill", "hand", "top", "battlefield", "sideboard", "commanders", "stickerSheets") + RANDOM]
        if len(seat.get("hand") or []) > 7:
            out.append(f"seat{n}: more than seven cards for the hand")
        out += [f"seat{n}: die {d!r} is not dN:R (d6:6)" for d in seat.get("dice") or [] if not die(d)]
    if recipe.get("screen", "live") not in ("live", "replay"):
        out.append(f"screen {recipe.get('screen')!r}")
    for i, step in enumerate(recipe.get("steps") or []):
        kind = step_kind(step)
        if kind is None:
            out.append(f"step {i + 1}: not exactly one step kind: {step}")
        elif kind == "custom" and step["custom"] not in custom:
            out.append(f"step {i + 1}: custom step {step['custom']!r} is in no steps_batchN.py")
        for key in ("attack", "block"):
            if key in step and not step[key]:
                out.append(f"step {i + 1}: {key} names nobody")
        pairs = step.get("block") or (step.get("cards") if step.get("custom") == "block-with" else None) or []
        if len(pairs) % 2:
            out.append(f"step {i + 1}: a block is pairs, [blocker, attacker, ...]: {pairs}")
    w = recipe.get("witness") or {}
    if not any(w.get(k) for k in ("question", "report", "field", "stack", "player", "move")):
        out.append("the witness names nothing to find")
    out += [f"witness: unknown field {k}" for k in w if k not in ("question", "report", "field", "stack", "player",
                                                                  "move", "moved", "card", "hidden", "secret", "changed")]
    if "changed" in w and set(w["changed"] or {}) != {"was", "now", "keyword"}:
        out.append("witness changed needs the word that was, the word it is now and the keyword that says so")
    if w.get("secret") and not w.get("hidden"):
        out.append("witness secret names a card the hidden seat is never told: it needs hidden")
    if w.get("moved") and not w.get("move"):
        out.append("witness moved names the card a move witness moves: it needs move")
    if w.get("move") and not re.fullmatch(r"[A-Z][a-z]+>[A-Z][a-z]+", w["move"]):
        out.append(f"witness move {w['move']!r} is not From>To (zones as in ZM codes)")
    return out


# The owner's choice: the game's random picks and dice, fixed by the deal: the top of
# the seat's Contraption and Attraction decks, and the game's next die results ("d6:6"), in order.
RANDOM = ("contraptions", "attractions", "dice")


def die(text):
    """(sides, result) of "d6:6", or None when it is no die's face."""
    m = re.fullmatch(r"d(\d{1,3}):(\d{1,3})", str(text).strip())
    if not m or int(m.group(1)) < 2 or not 1 <= int(m.group(2)) <= int(m.group(1)):
        return None
    return int(m.group(1)), int(m.group(2))


def frames(trace):
    """Every message the worker sent, from a saved trace; a line cut short is left out."""
    with open(trace, encoding="utf-8") as fh:
        for line in fh:
            try:
                entry = json.loads(line)
            except ValueError:
                continue
            frame = entry.get("frame")
            if isinstance(frame, dict) and entry.get("dir", "in") == "in":
                yield frame


def boards(trace):
    """(seat, board) for every board the worker sent."""
    for f in frames(trace):
        if f.get("type") == "MATCH_SNAPSHOT":
            state = f.get("state") or {}
            yield f.get("seat") or state.get("seat"), state


def rolled(trace):
    """Every die the game rolled, in order, as "dN:R", from the boards' `rolls` (W-17)."""
    seen = {}
    for line in open(trace, encoding="utf-8"):
        frame = (json.loads(line).get("frame") or {})
        if frame.get("type") != "MATCH_SNAPSHOT":
            continue
        for r in (frame.get("state") or {}).get("rolls") or []:
            seen.setdefault(r.get("n"), [f"d{r.get('sides')}:{v}" for v in r.get("results") or []])
    return [d for n in sorted(k for k in seen if k is not None) for d in seen[n]]


def dice_problems(recipe, trace):
    """The dice the deal fixed (seat 1's, then seat 2's) are the game's rolls, in order.
    The boards show a card's roll only (W-17's `rolls`): the roll to visit Attractions has no card and
    is not shown, so the shown rolls must be the plan's in order, any unshown left out. A recipe stops
    before a fair roll could follow the plan (the first len(plan) shown rolls are compared)."""
    planned = [d for n in (1, 2) for d in (recipe.get(f"seat{n}") or {}).get("dice") or []]
    if not planned:
        return []
    if not trace or not os.path.exists(trace):
        return ["no trace to read the dice from"]
    shown = rolled(trace)[:len(planned)]
    if not shown:
        return [f"no die rolled on the boards; the deal fixed {planned}"]
    it = iter(planned)
    if not all(any(d == p for p in it) for d in shown):
        return [f"the dice rolled {shown}, not the deal's {planned} in order"]
    return []


def deck_of(seat):
    """The seat's deck: given, or what its deal names plus `fill` up to 60."""
    if seat.get("deck"):
        return [tuple(x) for x in seat["deck"]]
    counts = {}
    for zone in ("hand", "top", "battlefield"):
        for name in seat.get(zone) or []:
            counts[name] = counts.get(name, 0) + 1
    fill = seat.get("fill", "Island")
    deck = [(name, n) for name, n in counts.items() if name != fill]
    deck.append((fill, max(60 - sum(n for _, n in deck), counts.get(fill, 0))))
    return deck


class Runner:
    def __init__(self, recipe, custom=None):
        self.recipe = recipe
        self.steps = list(recipe["steps"])
        self.i = 0
        self.custom = custom or {}
        self.moments = []
        self.mark = {}      # per-step bookkeeping (pass: the turn it started, whether it passed)
        self.log = []
        self.missed = []    # what a step named and the game never offered: the recipe is WRONG
        self.page_steps = 0

    @property
    def step(self):
        return self.steps[self.i] if self.i < len(self.steps) else None

    def done(self, step=None):
        self.log.append(step or self.step)
        self.i += 1

    def miss(self, what):
        self.missed.append(f"step {self.i + 1}: {what}")

    def page_step(self, game, frame, step):
        """A step only the page can do: passed by here, its question going to the next step."""
        self.page_steps += 1
        self.done(step)
        self.on_board(game)  # a shot that follows is of this moment
        return self.policy(game, frame)

    def finished(self):
        return self.i >= len(self.steps)

    # --- snapshots: shoot and pass are settled here ---------------------------
    def on_board(self, game):
        while self.step is not None:
            step = self.step
            kind = step_kind(step)
            if kind == "shoot":
                self.moments.append({"name": step["shoot"], "turn": game.turn,
                                     "boards": {str(s): game.state.get(s) for s in (1, 2)}})
                self.done()
                continue
            if kind == "pass":
                mark = self.mark.setdefault(self.i, {"turn": game.turn, "passed": False})
                # Resolved: on BOTH seats' boards the stack held something during the
                # step (or a pass was made) and is empty now -- so the other seat's
                # board after it has arrived too (a field is witnessed on both).
                empty = True
                for s in (1, 2):
                    stack = (game.state.get(s) or {}).get("stack") or []
                    mark[f"seen{s}"] = mark.get(f"seen{s}") or bool(stack)
                    empty = empty and not stack and (mark[f"seen{s}"] or mark["passed"])
                if step["pass"] == "resolved" and empty:
                    self.done()
                    continue
                if step["pass"] == "turn" and game.turn > mark["turn"]:
                    self.done()
                    continue
            break
        return self.finished()

    # --- questions ----------------------------------------------------------
    def names(self, game, seat):
        out = {}
        for z in ("hand", "battlefield", "graveyard", "exile", "stack"):
            for c in (game.state.get(seat) or {}).get(z) or []:
                if c.get("id") and c.get("name"):
                    out[c["id"]] = c["name"]
        return out

    def pick_named(self, game, frame, name):
        if name in ("opponent", "you"):
            want = 3 - frame["authorisedSeat"] if name == "opponent" else frame["authorisedSeat"]
            for o in frame.get("options", []):
                if o.get("objectId") == f"player:{want}" or NAMES[want] in (o.get("label") or ""):
                    return o["actionId"]
            return None
        names = self.names(game, frame["authorisedSeat"])
        for o in frame.get("options", []):
            if names.get(o.get("objectId")) == name or (o.get("label") or "").startswith(name):
                return o["actionId"]
        return None

    def answer(self, frame, want):
        """"first", "last", "none" or words in a choice's label. The step is over either way; an
        answer the question does not offer is a miss, left to DEFAULT to play on."""
        options = frame.get("options") or []
        if want == "none":
            if frame.get("mandatory"):
                self.miss(f"{frame.get('kind')} cannot be passed ({frame.get('prompt')})")
            self.done()
            return None
        pick = (options[:1] if want == "first" else options[-1:] if want == "last"
                else [o for o in options if want in (o.get("label") or "")])
        if not pick:
            self.miss(f"{frame.get('kind')} ({frame.get('prompt')}) offers no {want!r}: "
                      f"{[o.get('label') for o in options][:8]}")
        self.done()
        return pick[0]["actionId"] if pick else DEFAULT

    def offered(self, game, frame, prefix, name):
        """The option that puts this card in the fight ("attacker:card:1"), by the card's name."""
        options = [o for o in frame.get("options") or [] if str(o.get("actionId")).startswith(prefix)]
        return self.pick_named(game, dict(frame, options=options), name)

    def attack(self, game, frame, names):
        """Each named card attacks: offered as an attacker, and attacking when the attack is made."""
        mark = self.mark.setdefault(self.i, {"left": list(names), "sent": []})
        while mark["left"]:
            name = mark["left"].pop(0)
            o = self.offered(game, frame, "attacker:", name)
            if o:
                mark["sent"].append((name, o.split(":", 1)[1]))
                return o
            self.miss(f"{name} is not offered as an attacker")
        there = {o["actionId"].split(":", 1)[1] for o in frame.get("options") or []
                 if o["actionId"].startswith("unattack:")}
        for name, card in mark["sent"]:
            if card not in there:
                self.miss(f"{name} was chosen and is not attacking")
        self.done()
        return None

    def block(self, game, frame, cards):
        """Each pair blocks: the blocker is offered, the attacker is the one it is told to block (or
        the only one there, which the game pairs by itself), and the board's blocks are the pairs."""
        seat = frame["authorisedSeat"]
        mark = self.mark.setdefault(self.i, {"left": list(zip(cards[::2], cards[1::2])), "now": None})
        names = self.names(game, seat)
        if frame["kind"] == "chooseBlockTarget":
            blocker, attacker = mark["now"]
            o = self.offered(game, frame, "blocked:", attacker)
            if o is None:
                self.miss(f"{blocker} may not block {attacker}")
            return o or DEFAULT
        while mark["left"]:
            mark["now"] = mark["left"].pop(0)
            o = self.offered(game, frame, "blocker:", mark["now"][0])
            if o:
                return o
            self.miss(f"{mark['now'][0]} is not offered as a blocker")
        blocks = ((game.state.get(seat) or {}).get("combat") or {}).get("blocks") or []
        made = sorted((names.get(b.get("blocker"), "?"), names.get(b.get("attacker"), "?")) for b in blocks)
        # A name may be the start of the card's ("Zilortha"), as everywhere in a recipe.
        want = sorted(zip(cards[::2], cards[1::2]))
        if len(made) != len(want) or not all(m.startswith(w) for a, b in zip(made, want) for m, w in zip(a, b)):
            self.miss(f"the blocks should be {want}; the board has {made}")
        self.done()
        return None

    def policy(self, game, frame):
        step = self.step
        kind = frame.get("kind")
        seat = frame["authorisedSeat"]
        if step is None:
            return DEFAULT
        sk = step_kind(step)
        mine = step.get("seat", 1) == seat
        if sk == "custom":
            answer = self.custom[step["custom"]](self, game, frame, step)
            if answer is not NOT_MINE:
                return answer
            # The roll is answered below, as for every other step: returned DEFAULT here,
            # it took "Play first" for whoever won it, so when seat 2 won, a recipe whose
            # first step is a custom one had seat 2 play first (KW-FACE-DOWN: seat 2
            # played a Plains and was then asked to play on).
            if kind != "chooseStartingPlayer":
                return DEFAULT
        if sk == "cast" and mine and kind == "chooseSpellAbilityToPlay":
            # "contains": which of the card's casts (Gemrazer's mutate).
            o = game.option(frame, name=step["cast"], zone="hand", contains=step.get("contains"), land=False)
            if o:
                self.done()
                return o
            return DEFAULT
        if sk == "activate" and mine and kind == "chooseSpellAbilityToPlay":
            o = game.option(frame, name=step["activate"], zone="battlefield", contains=step.get("contains"), land=False)
            if o:
                self.done()
                return o
            return DEFAULT
        if sk == "play" and mine and kind == "chooseSpellAbilityToPlay":
            o = game.option(frame, name=step["play"], land=True)
            if o:
                self.done()
                return o
            return DEFAULT
        if sk == "target" and mine and kind in TARGET_KINDS:
            o = self.pick_named(game, frame, step["target"])
            if o:
                self.done()
                return o
            return DEFAULT
        if sk == "pay" and mine and kind in ("applyManaToCost", "confirmPayment", "chooseManaAbility"):
            self.done()
            return DEFAULT
        if sk == "attack" and mine and kind == "declareAttackers":
            return self.attack(game, frame, step["attack"])
        if sk == "block" and mine and kind in ("declareBlockers", "chooseBlockTarget"):
            return self.block(game, frame, step["block"])
        if sk == "answer" and mine and kind not in ROUTINE:
            return self.answer(frame, step["answer"])
        if sk == "pass" and kind == "chooseSpellAbilityToPlay":
            self.mark.setdefault(self.i, {"turn": game.turn, "passed": False})["passed"] = True
            return None
        if kind == "chooseStartingPlayer":
            # Seat 1 plays first: a recipe's turn 1 is seat 1's. Whoever wins the roll is
            # asked, so seat 2 draws first ("start:draw"). (The label is "Play first": the
            # old contains="play" never matched it, and seat 2 played first when it won.)
            # A recipe's "first": 2 makes seat 2 play first (a card cast by the seat that went second).
            want = "start:play" if seat == self.recipe.get("first", 1) else "start:draw"
            return next((o["actionId"] for o in frame.get("options", []) if o.get("actionId") == want), DEFAULT)
        return DEFAULT


def witness_problems(recipe, trace):
    """What the recipe's witness asks for and the trace does not hold."""
    if not trace or not os.path.exists(trace):
        return ["no trace to read"]
    gw = _witness_module()
    facts = gw.facts_of(trace)
    w = recipe["witness"]
    card = w.get("card") or recipe["card"]
    out = []

    def has(typ, key, both=False):
        for (_, t, k, c), seats in facts.items():
            if t == typ and (k == key or (typ == "F" and k.startswith(key + ":"))) and (c == card or typ == "P"):
                if not both or {1, 2} <= seats:
                    return True
        return False

    if w.get("question") and not has("Q", w["question"]):
        out.append(f"no {w['question']} question about {card}")
    if w.get("report") and not has("R", w["report"]):
        out.append(f"no {w['report']} report from {card}")
    if w.get("field") and not has("F", w["field"], both=True):
        out.append(f"{card}'s {w['field']} not on both seats' boards")
    if w.get("stack") and not has("K", w["stack"]):
        out.append(f"{card} never on the stack as {w['stack']}")
    if w.get("player") and not has("P", w["player"]):
        out.append(f"no player {w['player']}")
    if w.get("move") and not move_key(facts, w["move"], card):
        out.append(f"no card moved {w['move']} in {card}'s game")
    if w.get("moved") and w.get("move") and not moved_in_play(trace, w["move"], w["moved"]):
        out.append(f"{w['moved']} never moved {w['move']} once the game was under way")
    if w.get("hidden"):
        hidden = int(w["hidden"][-1])
        # About the card (or about no card at all), as the question above is: a routine
        # chooseSpellAbilityToPlay about seat 2's own Plains is no sight of seat 1's card.
        if w.get("question") and any(t == "Q" and k == w["question"] and hidden in seats and c in (card, "-")
                                     for (_, t, k, c), seats in facts.items()):
            out.append(f"seat {hidden} was asked {w['question']}")
        for line in open(trace, encoding="utf-8"):
            frame = (json.loads(line).get("frame") or {})
            s = frame.get("state") or {}
            a = s.get("action") if frame.get("type") == "MATCH_SNAPSHOT" else None
            if s.get("seat") == hidden and isinstance(a, dict) and a.get("source") == card:
                named = [c.get("name") for c in a.get("cards") or [] if c.get("known") and c.get("name")
                         and c.get("to") not in ("battlefield", "graveyard")]
                if named:
                    out.append(f"seat {hidden} saw the report's private cards: {named}")
                    break
    if w.get("changed"):
        out += changed_problems(trace, card, w["changed"])
    if w.get("secret") and w.get("hidden"):
        out += secret_problems(trace, w["secret"], int(w["hidden"][-1]))
    return out


def changed_problems(trace, name, want):
    """The witness's `changed`: on the LAST board of both seats the card [name] says its
    word was `was` and is `now` (states.changed), for the rest of the game, and its own rules follow:
    `keyword` is among its keywords."""
    last = {}
    for line in open(trace, encoding="utf-8"):
        frame = (json.loads(line).get("frame") or {})
        if frame.get("type") == "MATCH_SNAPSHOT":
            last[(frame.get("state") or {}).get("seat")] = frame["state"]
    out = []
    for seat in (1, 2):
        cards = [c for c in (last.get(seat) or {}).get("battlefield") or [] if c.get("name") == name]
        told = [(c.get("states") or {}).get("changed") or {} for c in cards]
        if not any({"was": want["was"], "now": want["now"]} in (t.get("words") or []) and t.get("how") == "game"
                   for t in told):
            out.append(f"seat {seat}: {name} should say {want['was']} became {want['now']} for the game: {told}")
        if not any(want["keyword"] in (c.get("keywords") or []) for c in cards):
            out.append(f"seat {seat}: {name} should have {want['keyword']}: {[c.get('keywords') for c in cards]}")
    return out


def _named_in(node, name):
    """Whether [name] is a card name anywhere in this part of a board (a `name` field)."""
    if isinstance(node, dict):
        return node.get("name") == name or any(_named_in(v, name) for v in node.values())
    if isinstance(node, list):
        return any(_named_in(v, name) for v in node)
    return False


def secret_problems(trace, name, hidden):
    """The witness's `secret`: a card seat [hidden] is never told the name of, on its
    boards, in its report windows or in its play log (Bottled Cloister's face-down exile and back,
    B5-D1), while the other seat, whose card it is, reads its name in its own play log (HID-003)."""
    out, owner_told, boards = [], False, 0
    for raw in open(trace, encoding="utf-8"):
        frame = (json.loads(raw).get("frame") or {})
        if frame.get("type") != "MATCH_SNAPSHOT":
            continue
        s = frame.get("state") or {}
        if s.get("seat") == hidden:
            boards += 1
            for key in ("action", "playLog", "reveal"):
                if _named_in(s.get(key), name) and f"its {key}" not in out:
                    out.append(f"its {key}")
            board = {k: v for k, v in s.items() if k not in ("action", "playLog", "reveal")}
            if _named_in(board, name) and "its board" not in out:
                out.append("its board")
        elif s.get("seat") in (1, 2) and _named_in(s.get("playLog"), name):
            owner_told = True
    out = [f"seat {hidden} was told {name!r} in {where}" for where in out]
    if not boards:
        out.append(f"no board of seat {hidden} to read")
    if not owner_told:
        out.append(f"the other seat's play log never named its own {name!r}")
    return out


def player_card(facts, key, card):
    """The card a player fact is filed under (check-group-witness.py: the state's `from`, else "-"):
    the recipe's card when the trace holds it so, else the first one found, else "-"."""
    found = [c for (_, t, k, c) in facts if t == "P" and k == key]
    if card in found:
        return card
    named = sorted(c for c in found if c != "-")
    return named[0] if named else "-"


def move_key(facts, want, card):
    """The zone-move fact (check-group-witness.py "M", a card moved From>To in a game where
    [card] was played) a "move" witness names, as the trace files it: "Several>" and
    "Chosen>" take any zone the card came from (as the witness job's credit does)."""
    f, t = want.split(">")
    keys = sorted(k for (_, typ, k, c) in facts if typ == "M" and c == card)
    for k in keys:
        mf, mt = k.split(">")
        if mt.lower() == t.lower() and (mf.lower() == f.lower() or f in ("Several", "Chosen")):
            return k
    return None


ZONE_OF = {"Battlefield": "battlefield", "Graveyard": "graveyard", "Exile": "exile", "Hand": "hand",
           "Library": "library", "Stack": "stack", "Command": "command", "Sideboard": "sideboard", "Ante": "ante",
           "Other": "other"}


def moved_in_play(trace, want, name):
    """Whether the card [name] itself moved From>To after the deal (from the first question
    that is not the roll or a keep): the M fact counts any move in the game, and the deal's
    own moves (library to battlefield and hand) would otherwise pass for one. A Lab-only
    check on top of the credited M witness. [name] "*": any card, for a move into or out of a
    hidden zone (library, a hand, face-down exile), where the trace names no card."""
    f, t = (ZONE_OF.get(z, z.lower()) for z in want.split(">"))
    named, started = {}, False
    for line in open(trace, encoding="utf-8"):
        frame = (json.loads(line).get("frame") or {})
        if frame.get("type") == "DECISION_REQUEST" and frame.get("kind") not in ("chooseStartingPlayer",
                                                                                 "mulliganKeepHand"):
            started = True
        if frame.get("type") != "MATCH_SNAPSHOT":
            continue
        s = frame.get("state") or {}
        for z in ("hand", "battlefield", "graveyard", "exile", "stack", "commanders"):
            for c in s.get(z) or []:
                if c.get("id") and c.get("name"):
                    named[c["id"]] = c["name"]
        if not started:
            continue
        for m in s.get("moves") or []:
            mf, mt = (m.get("from") or {}).get("zone"), (m.get("to") or {}).get("zone")
            if mt == t and (mf == f or want.split(">")[0] in ("Several", "Chosen")) and (
                    name == "*" or named.get(m.get("card")) == name):
                return True
    return False


def witness_of(recipe, facts=None):
    """The one fact the evidence records credit (machine.witness), from the recipe's witness.
    A player fact keeps the card it is filed under in the trace ([facts]), so CI's witness
    job, which matches the card too, finds it; "-" only when it has none (a counter)."""
    w = recipe["witness"]
    card = w.get("card") or recipe["card"]
    for typ, key in (("Q", "question"), ("R", "report"), ("F", "field"), ("K", "stack"), ("P", "player"),
                     ("M", "move")):
        if w.get(key):
            if typ == "M":
                found = move_key(facts, w[key], card) if facts is not None else None
                return {"type": "M", "key": found or w[key], "card": card,
                        "note": "co-occurrence: a card moved this way in a game where this card was played"}
            if typ == "P":
                card = player_card(facts, w[key], card) if facts is not None else "-"
            out = {"type": typ, "key": w[key], "card": card}
            if typ == "F":
                out["seats"] = [1, 2]
            return out
    return None


def play(recipe, jar, res, trace=None, custom=None):
    runner = Runner(recipe, custom)
    deal = {}
    for n in (1, 2):
        seat = recipe.get(f"seat{n}") or {}
        # "stickerSheets": the sheets the seat's deck brings, by name (TEST ONLY,
        # the worker's --lab-deal), instead of ten at random; its deck needs a sticker card.
        # RANDOM: the Contraption and Attraction decks' tops and the dice.
        d = {k: list(seat[k]) for k in ("hand", "top", "battlefield", "stickerSheets") + RANDOM if seat.get(k)}
        if d:
            deal[n] = d
    seat2 = recipe.get("seat2") or {"fill": "Plains"}
    # A seat's optional sideboard: [names], one copy each per mention.
    sideboards = {}
    for n in (1, 2):
        names = (recipe.get(f"seat{n}") or {}).get("sideboard") or []
        if names:
            counts = {}
            for name in names:
                counts[name] = counts.get(name, 0) + 1
            sideboards[n] = list(counts.items())
    game = Game(deck_of(recipe.get("seat1") or {}), deck_of(seat2), jar=jar, res=res, trace=trace, deal=deal,
                sideboards=sideboards,
                commanders={n: (recipe.get(f"seat{n}") or {}).get("commanders") or [] for n in (1, 2)})
    game.run(runner.policy, until=runner.on_board, max_turn=recipe.get("maxTurn", 8))
    result = {"group": recipe["group"], "card": recipe["card"], "trace": trace, "stepsDone": runner.i,
              "steps": len(runner.steps), "asked": len(game.asked), "pageSteps": runner.page_steps}
    if trace and runner.moments:
        moments = trace[: -len(".jsonl")] + ".moments.json" if trace.endswith(".jsonl") else trace + ".moments.json"
        with open(moments, "w", encoding="utf-8") as fh:
            json.dump({"group": recipe["group"], "also": recipe.get("also", []), "card": recipe["card"],
                       "moments": runner.moments}, fh)
        result["moments"] = moments
    bad = game.stopped_badly()
    if bad:
        result.update(status="WRONG", problems=[bad, *runner.missed])
    elif runner.missed:
        result.update(status="WRONG", problems=runner.missed)
    elif not runner.finished():
        result.update(status="INCONCLUSIVE",
                      problems=[f"reached step {runner.i + 1} of {len(runner.steps)}: {runner.step}"])
    else:
        problems = witness_problems(recipe, trace) + dice_problems(recipe, trace)
        facts = _witness_module().facts_of(trace) if trace and os.path.exists(trace) else None
        result.update(status="WRONG" if problems else "PASS", problems=problems, witness=witness_of(recipe, facts))
    return result


def strict_self_test(good):
    """A step that matches nothing is a problem, and a true one is not."""
    class Lab:
        turn = 1

        def __init__(self, blocks=()):
            self.state = {s: {"battlefield": [{"id": "card:1", "name": "Craw Wurm"}, {"id": "card:2", "name": "Memnite"},
                                              {"id": "card:3", "name": "Ornithopter"}],
                              "combat": {"blocks": [{"blocker": b, "attacker": a} for b, a in blocks]}} for s in (1, 2)}

    def ask(kind, *ids, **more):
        return dict({"kind": kind, "authorisedSeat": 1, "options": [
            {"actionId": i, "objectId": i.split(":", 1)[1], "label": i} for i in ids]}, **more)

    def missed(step, game, *frames):
        runner = Runner(dict(good, steps=[step]))
        for f in frames:
            runner.policy(game, f)
        assert runner.finished(), f"{step} never ended"
        return runner.missed
    att, unatt = ask("declareAttackers", "attacker:card:1"), ask("declareAttackers", "unattack:card:1")
    assert not missed({"attack": ["Craw Wurm"]}, Lab(), att, unatt)
    assert missed({"attack": ["Memnite"]}, Lab(), att), "an attacker never offered passed"
    assert missed({"attack": ["Craw Wurm"]}, Lab(), unatt), "Stop attacking was taken for an attack"
    assert missed({"attack": ["Craw Wurm"]}, Lab(), att, ask("declareAttackers")), "an attack that did not happen passed"
    blk, done = ask("declareBlockers", "blocker:card:1"), ask("declareBlockers", "unblock:card:1")
    which = ask("chooseBlockTarget", "blocked:card:2", "blocked:card:3")
    step = {"block": ["Craw Wurm", "Ornithopter"]}
    assert not missed(step, Lab([("card:1", "card:3")]), blk, which, done)
    assert not missed(step, Lab([("card:1", "card:3")]), blk, done), "the only attacker, paired by the game"
    assert missed(step, Lab([("card:1", "card:2")]), blk, done), "the wrong attacker blocked passed"
    assert missed({"block": ["Memnite", "Ornithopter"]}, Lab(), blk), "a blocker never offered passed"
    assert missed({"block": ["Craw Wurm", "Craw Wurm"]}, Lab([("card:1", "card:3")]), blk, which, done)
    runner = Runner(dict(good, steps=[step]))
    assert [runner.policy(Lab(), f) for f in (blk, which)] == ["blocker:card:1", "blocked:card:3"]
    q = ask("confirmAction", "confirm:yes", "confirm:no")
    assert not missed({"answer": "yes"}, Lab(), q)
    assert missed({"answer": "Panglacial"}, Lab(), q), "an answer never offered passed"
    assert missed({"answer": "first"}, Lab(), ask("x")), "the first of no choices passed"
    assert missed({"answer": "none"}, Lab(), dict(q, mandatory=True)), "a required question passed on"
    assert validate(dict(good, steps=[{"block": ["Craw Wurm"]}])), "a blocker with nobody to block passed"
    import tempfile
    want = {"was": "White", "now": "Red", "keyword": "Protection from red"}

    def board(seat, words, keyword, how="game"):
        return json.dumps({"frame": {"type": "MATCH_SNAPSHOT", "state": {"seat": seat, "battlefield": [
            {"name": "Black Knight", "keywords": [keyword], "states": {"changed": {"words": words, "how": how}}}]}}})
    right = [{"was": "White", "now": "Red"}]
    with tempfile.TemporaryDirectory() as tmp:
        t = os.path.join(tmp, "changed.jsonl")
        for label, two, n in (("right", (right, "Protection from red"), 0),
                              ("another word", ([{"was": "White", "now": "Blue"}], "Protection from red"), 1),
                              ("its rules unchanged", (right, "Protection from white"), 1),
                              ("this turn only", (right, "Protection from red", "turn"), 1)):
            with open(t, "w", encoding="utf-8") as fh:
                fh.write(board(1, right, "Protection from red") + "\n" + board(2, *two) + "\n")
            got = changed_problems(t, "Black Knight", want)
            assert len(got) == n, f"changed, {label}: {got}"


def self_test():
    good = {"group": "EF-SCRY", "card": "Opt", "seat1": {"hand": ["Opt"], "battlefield": ["Island"]},
            "steps": [{"cast": "Opt"}, {"shoot": "question"}, {"answer": "first"}, {"shoot": "after"}],
            "witness": {"question": "willPutCardOnTop", "report": "SCRY", "hidden": "seat2"}}
    assert not validate(good), validate(good)
    bites = {
        "no witness": dict(good, witness={}),
        "two kinds in a step": dict(good, steps=[{"cast": "Opt", "answer": "first"}]),
        "unknown custom step": dict(good, steps=[{"custom": "nope"}]),
        "eight for a hand": dict(good, seat1={"hand": ["Opt"] * 8}),
        "unknown field": dict(good, extra=1),
        "bad screen": dict(good, screen="photo"),
    }
    for name, recipe in bites.items():
        assert validate(recipe), f"bite {name!r} not caught"
    assert validate(dict(good, steps=[{"custom": "mine"}]), custom={"mine"}) == []
    deck = dict(deck_of({"hand": ["Opt", "Opt"], "battlefield": ["Island"]}))
    assert deck == {"Opt": 2, "Island": 58}, deck
    assert witness_of(good) == {"type": "Q", "key": "willPutCardOnTop", "card": "Opt"}
    lose = dict(good, card="Platinum Angel", witness={"player": "state:cantLose"})
    facts = {("s", "P", "state:cantLose", "Platinum Angel"): {1, 2}, ("s", "P", "counter:POISON", "-"): {1}}
    assert witness_of(lose, facts)["card"] == "Platinum Angel", "a player state lost the card it is filed under"
    assert witness_of(dict(lose, witness={"player": "counter:POISON"}), facts)["card"] == "-"
    moved = dict(good, witness={"move": "Several>Library"})
    assert not validate(moved), validate(moved)
    assert validate(dict(good, witness={"move": "library to hand"})), "a bad move witness passed"
    mf = {("s", "M", "Hand>Library", "Opt"): {0}, ("s", "M", "Library>Hand", "Brainstorm"): {0}}
    assert witness_of(moved, mf)["key"] == "Hand>Library", "Several> did not take the zone the card came from"
    assert move_key(mf, "Library>Hand", "Opt") is None, "another card's game was credited"
    # KW-FACE-DOWN: a custom first step still lets seat 1 play first.
    roll = {"kind": "chooseStartingPlayer", "authorisedSeat": 2,
            "options": [{"actionId": "start:play"}, {"actionId": "start:draw"}]}
    runner = Runner(dict(good, steps=[{"custom": "mine"}]), {"mine": lambda *a: NOT_MINE})
    assert runner.policy(None, roll) == "start:draw", "seat 2 won the roll and played first"
    # ... and the hidden seat's question counts only about the card (or none).
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        trace = os.path.join(tmp, "groups-1-KW-FACE-DOWN.jsonl")

        def ask(names, about=None):
            with open(trace, "w", encoding="utf-8") as fh:
                for i, name in enumerate(names):
                    fh.write(json.dumps({"dir": "in", "frame": {"type": "MATCH_SNAPSHOT", "state": {
                        "seat": 1, "battlefield": [{"id": f"card:{i}", "name": name}]}}}) + "\n")
                fh.write(json.dumps({"dir": "in", "frame": {
                    "type": "DECISION_REQUEST", "authorisedSeat": 2, "kind": "chooseSpellAbilityToPlay",
                    "about": about, "options": [{"actionId": f"a{i}", "objectId": f"card:{i}"}
                                                for i in range(len(names))]}}) + "\n")
            hid = dict(good, card="Willbender", witness={"hidden": "seat2", "question": "chooseSpellAbilityToPlay"})
            return [p for p in witness_problems(hid, trace) if "was asked" in p]
        assert not ask(["Plains"]), "seat 2's own Plains counted as a sight of the card"
        assert ask(["Willbender"]), "seat 2 asked about the card was not caught"
        assert ask([]), "seat 2 asked about no card was not caught"
    assert validate(dict(good, witness={"report": "SCRY", "secret": "Opt"})), "a secret with no hidden seat passed"
    assert not validate(dict(good, witness={"report": "SCRY", "hidden": "seat2", "secret": "Opt"}))
    import tempfile
    def board(seat, **parts):
        return json.dumps({"dir": "in", "frame": {"type": "MATCH_SNAPSHOT", "state": dict(seat=seat, **parts)}})
    bears = {"parts": [{"name": "Grizzly Bears", "known": True}, " was put into ", {"player": 1}, "'s hand"]}
    back = {"parts": ["A card was put into ", {"player": 1}, "'s hand"]}
    with tempfile.TemporaryDirectory() as tmp:
        for label, seat2, problems in (
                ("kept", {"playLog": [back], "action": {"cards": [{"known": False}]}}, 0),
                ("log leak", {"playLog": [bears]}, 1),
                ("report leak", {"action": {"cards": [{"name": "Grizzly Bears", "known": True}]}}, 1),
                ("board leak", {"otherHands": [{"name": "Grizzly Bears"}]}, 1)):
            t = os.path.join(tmp, label + ".jsonl")
            with open(t, "w", encoding="utf-8") as fh:
                fh.write(board(1, playLog=[bears]) + "\n" + board(2, **seat2) + "\n")
            got = secret_problems(t, "Grizzly Bears", 2)
            assert len(got) == problems, f"secret {label}: {got}"
        t = os.path.join(tmp, "owner.jsonl")
        with open(t, "w", encoding="utf-8") as fh:
            fh.write(board(1, playLog=[back]) + "\n" + board(2, playLog=[back]) + "\n")
        assert secret_problems(t, "Grizzly Bears", 2), "an owner never told its own card passed (HID-003)"
    # The random picks and dice are a seat's deal; a die no die shows is refused.
    fixed = dict(good, seat1={"hand": ["Opt"], "contraptions": ["Goblin Slingshot"], "dice": ["d6:6", "d20:1"]})
    assert not validate(fixed), validate(fixed)
    assert validate(dict(good, seat1={"dice": ["d6:7"]})), "a d6 showing 7 passed"
    assert validate(dict(good, seat1={"dice": ["6"]})), "a die with no sides passed"
    with tempfile.TemporaryDirectory() as tmp:
        t = os.path.join(tmp, "dice.jsonl")
        with open(t, "w", encoding="utf-8") as fh:
            for seat in (1, 2):
                fh.write(board(seat, rolls=[{"n": 1, "sides": 6, "results": [6]},
                                            {"n": 2, "sides": 20, "results": [1]}]) + "\n")
        assert rolled(t) == ["d6:6", "d20:1"], rolled(t)
        assert not dice_problems(fixed, t), dice_problems(fixed, t)
        assert dice_problems(dict(fixed, seat1={"dice": ["d6:6", "d20:2"]}), t), "a die that rolled otherwise passed"
        assert dice_problems(dict(fixed, seat1={"dice": ["d20:1", "d6:6"]}), t), "dice out of order passed"
        # An unshown roll (to visit Attractions) is a planned die the boards skip.
        assert not dice_problems(dict(fixed, seat1={"dice": ["d6:3", "d6:6", "d20:1"]}), t)
        bites["dice not as fixed"] = True
    strict_self_test(good)
    print(f"lab_groups self-test passed: {len(bites)} bad recipes refused")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        print(__doc__)
