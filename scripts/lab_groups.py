"""Phase 12 Gate 9 -- the Lab half of a group recipe (GROUP_VERIFICATION_PLAN.md, "The recipe drivers").

A recipe (scripts/phase12/recipes/recipe.schema.json) names a behaviour group, its
representative card, each seat's deal (hand, top and -- spec 0195 -- battlefield), the
steps a player takes and the witness the trace must hold. This plays it against the real
worker on lab.py's Game, answering what the steps name and leaving every routine question
to lab.py's DEFAULT, then reads the trace back with check-group-witness.py's facts.

    from lab_groups import play, validate
    result = play(recipe, jar, res, trace)     # {"status": "PASS" | "WRONG" | "INCONCLUSIVE", ...}

A "shoot" step records both seats' boards at that moment in <trace>.moments.json: the
recorded Lab board a replay shot pushes into the real game page (Decision 67).

A batch's own step kinds (about 15% of groups need one) live in
scripts/phase12/steps_batchN.py as STEPS = {"name": fn}; fn(runner, game, frame, step)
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
    spec = importlib.util.spec_from_file_location("group_witness", os.path.join(HERE, "check-group-witness.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def load_steps(batch):
    """scripts/phase12/steps_batchN.py's STEPS, or {} when the batch has none."""
    path = os.path.join(HERE, "phase12", f"steps_batch{batch}.py")
    if not os.path.exists(path):
        return {}
    spec = importlib.util.spec_from_file_location(f"steps_batch{batch}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return dict(getattr(mod, "STEPS", {}))


def step_kind(step):
    kinds = [k for k in STEP_KINDS if k in step]
    return kinds[0] if len(kinds) == 1 else None


def validate(recipe, custom=()):
    """Every fault in one recipe, as sentences."""
    out = []
    for key in ("group", "card", "steps", "witness"):
        if not recipe.get(key):
            out.append(f"no {key}")
    allowed = {"group", "also", "card", "seat1", "seat2", "screen", "maxTurn", "steps", "witness", "notes"}
    out += [f"unknown field {k}" for k in recipe if k not in allowed]
    for n in (1, 2):
        seat = recipe.get(f"seat{n}") or {}
        out += [f"seat{n}: unknown field {k}" for k in seat if k not in ("deck", "fill", "hand", "top", "battlefield")]
        if len(seat.get("hand") or []) > 7:
            out.append(f"seat{n}: more than seven cards for the hand")
    if recipe.get("screen", "live") not in ("live", "replay"):
        out.append(f"screen {recipe.get('screen')!r}")
    for i, step in enumerate(recipe.get("steps") or []):
        kind = step_kind(step)
        if kind is None:
            out.append(f"step {i + 1}: not exactly one step kind: {step}")
        elif kind == "custom" and step["custom"] not in custom:
            out.append(f"step {i + 1}: custom step {step['custom']!r} is in no steps_batchN.py")
    w = recipe.get("witness") or {}
    if not any(w.get(k) for k in ("question", "report", "field", "stack", "player")):
        out.append("the witness names nothing to find")
    out += [f"witness: unknown field {k}" for k in w if k not in ("question", "report", "field", "stack", "player",
                                                                  "card", "hidden")]
    return out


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

    @property
    def step(self):
        return self.steps[self.i] if self.i < len(self.steps) else None

    def done(self, step=None):
        self.log.append(step or self.step)
        self.i += 1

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
            return DEFAULT
        if sk == "cast" and mine and kind == "chooseSpellAbilityToPlay":
            o = game.option(frame, name=step["cast"], zone="hand", land=False)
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
            left = self.mark.setdefault(self.i, {"left": list(step["attack"])})["left"]
            while left:
                o = self.pick_named(game, frame, left.pop(0))
                if o:
                    return o
            self.done()
            return None
        if sk == "block" and mine and kind == "declareBlockers":
            left = self.mark.setdefault(self.i, {"left": list(step["block"])})["left"]
            while left:
                o = self.pick_named(game, frame, left.pop(0))
                if o:
                    return o
            self.done()
            return None
        if sk == "answer" and mine and kind not in ROUTINE:
            options = frame.get("options", [])
            want = step["answer"]
            self.done()
            if want == "first":
                return options[0]["actionId"] if options else None
            if want == "last":
                return options[-1]["actionId"] if options else None
            if want == "none":
                return None
            return next((o["actionId"] for o in options if want in (o.get("label") or "")), DEFAULT)
        if sk == "pass" and kind == "chooseSpellAbilityToPlay":
            self.mark.setdefault(self.i, {"turn": game.turn, "passed": False})["passed"] = True
            return None
        if kind == "chooseStartingPlayer":
            # Seat 1 plays first: a recipe's turn 1 is seat 1's.
            return game.option(frame, contains="play") or DEFAULT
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
    if w.get("hidden"):
        hidden = int(w["hidden"][-1])
        if w.get("question") and any(t == "Q" and k == w["question"] and hidden in seats
                                     for (_, t, k, _c), seats in facts.items()):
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
    return out


def witness_of(recipe):
    """The one fact the evidence records credit (machine.witness), from the recipe's witness."""
    w = recipe["witness"]
    card = w.get("card") or recipe["card"]
    for typ, key in (("Q", "question"), ("R", "report"), ("F", "field"), ("K", "stack"), ("P", "player")):
        if w.get(key):
            out = {"type": typ, "key": w[key], "card": card if typ != "P" else "-"}
            if typ == "F":
                out["seats"] = [1, 2]
            return out
    return None


def play(recipe, jar, res, trace=None, custom=None):
    runner = Runner(recipe, custom)
    deal = {}
    for n in (1, 2):
        seat = recipe.get(f"seat{n}") or {}
        d = {k: list(seat[k]) for k in ("hand", "top", "battlefield") if seat.get(k)}
        if d:
            deal[n] = d
    seat2 = recipe.get("seat2") or {"fill": "Plains"}
    game = Game(deck_of(recipe.get("seat1") or {}), deck_of(seat2), jar=jar, res=res, trace=trace, deal=deal)
    game.run(runner.policy, until=runner.on_board, max_turn=recipe.get("maxTurn", 8))
    result = {"group": recipe["group"], "card": recipe["card"], "trace": trace, "stepsDone": runner.i,
              "steps": len(runner.steps), "asked": len(game.asked)}
    if trace and runner.moments:
        moments = trace[: -len(".jsonl")] + ".moments.json" if trace.endswith(".jsonl") else trace + ".moments.json"
        with open(moments, "w", encoding="utf-8") as fh:
            json.dump({"group": recipe["group"], "also": recipe.get("also", []), "card": recipe["card"],
                       "moments": runner.moments}, fh)
        result["moments"] = moments
    bad = game.stopped_badly()
    if bad:
        result.update(status="WRONG", problems=[bad])
    elif not runner.finished():
        result.update(status="INCONCLUSIVE",
                      problems=[f"reached step {runner.i + 1} of {len(runner.steps)}: {runner.step}"])
    else:
        problems = witness_problems(recipe, trace)
        result.update(status="WRONG" if problems else "PASS", problems=problems, witness=witness_of(recipe))
    return result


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
    print(f"lab_groups self-test passed: {len(bites)} bad recipes refused")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        print(__doc__)
