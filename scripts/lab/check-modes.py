"""Modal spells and their extra costs, chosen by the player. P6-AN, §6.92.

    python -I scripts/lab/check-modes.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is its own small game (Mechanics Lab, Layer B). The player
picks the modes; Forge applies them; the check reads the RESULT off the
board.

  escalate   Collective Brutality: two modes, so a discard as escalate's
             extra cost; the creature dies and 2 life is drained
  cryptic    Cryptic Command: choose two -- bounce and draw; with nothing on
             the stack its counter mode is sent left out, first, with "No
             spell to counter" (spec 0258 item 2)
  entwine    Tooth and Nail: entwine paid, both halves happen
  spree      Three Steps Ahead: two modes, each with its own extra cost
  pawprint   Season of Weaving: modes within a five-pawprint budget

Spec 0180 (Decision 55) -- Cancel at a spell's first "Choose one". The
first pick of a spell cast from priority is not mandatory and carries
about.cancel "cast"; Cancel leaves the card in hand, the lands untapped,
nothing on the stack, no cast counted (a prowess watcher unchanged), and
the card still offered; cast again it resolves. These also guard Forge's
order on every Forge update: the worker's Cancel relies on Forge asking
the mode before the card moves or anything is paid.

  cancel-abrade    Abrade (with Monastery Swiftspear watching), then recast
  cancel-charm     Izzet Charm, then recast: draw two
  cancel-escalate  Collective Brutality; recast with one mode then Pass:
                   no Cancel at the later pick, no escalate discard
  cancel-spree     Three Steps Ahead: no mode cost charged by the Cancel
  trigger-prince   Charming Prince's enter trigger: required, no Cancel
  trigger-gandalf  Gandalf the Grey's cast trigger: required, no Cancel
  trigger-depth-defiler  Depth Defiler's own cast trigger, inside its cast: required, no Cancel
  chooser-lat-nam  Library of Lat-Nam: the opponent's pick, no Cancel
  upto             Season of Weaving: Pass at the first pick = no mode

Phase 9 Amendment 21: every mode question also says how many modes in
all, how many at least, which are chosen so far, each mode's paw prints
and the budget spent, and escalate's cost -- so the window can count
("Choose two · 1 of 2") and the player can tick them all at once.

Spec 0100 (F-0100-A): escalate, cryptic and entwine also read the
spell's stack entry off both seats -- every mode as printed, the chosen
ones marked, and the extra cost paid (escalated, entwined).

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its card.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import CANCEL, DEFAULT, Game, card_of, play_scenarios  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
# A trace DIRECTORY, or a trace FILE path as CI passes every check one
# (each scenario then writes <file stem>-<scenario>.jsonl beside it).
# Anything else is a scenario name to run alone.
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]
# The Lab's deal (protocol/README.md): seat 2 has its Bears out on its
# second turn, so a scenario that needs a creature to aim at has one.
BEARS_DEAL = {"hand": ["Forest", "Forest", "Forest", "Grizzly Bears", "Grizzly Bears"]}


def game(name, seat1, seat2=BEARS, hand=None, top=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"modes-{name}.jsonl")
    # The Lab's deal: each scenario names the opening hand and draws its
    # moment needs, so the shuffle cannot leave it inconclusive.
    deal = {1: {"hand": hand or [], "top": top or []}}
    if seat2 is BEARS:
        deal[2] = BEARS_DEAL
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


def seat2_bears(g, frame):
    if frame.get("kind") == "chooseSpellAbilityToPlay":
        return g.play_land(frame) or (g.option(frame, name="Grizzly Bears", zone="hand", land=False)
                                      if len(g.untapped_lands(2)) >= 2 else None)
    return DEFAULT


def cast(g, frame, name, contains=None):
    return g.option(frame, name=name, zone="hand", contains=contains, land=False)


def pick(frame, text):
    """The option whose label contains `text`."""
    return next((o["actionId"] for o in frame.get("options", []) if text in (o.get("label") or "")), None)


def resolved(g, seat, name, before):
    """One more copy of `name` in the graveyard than `before`, nothing on the stack."""
    return len(g.zone(seat, "graveyard", owner=seat, name=name)) > before and not g.state.get(seat, {}).get("stack")


def watch(g, st, name):
    """Spec 0100 -- each seat's first sight of `name`'s spell entry on the stack."""
    for seat in (1, 2):
        for e in g.state.get(seat, {}).get("stack") or []:
            if e.get("name") == name and e.get("kind") == "spell":
                st.setdefault("seen", {}).setdefault(seat, {k: e.get(k) for k in ("modes", "extra", "x")})
    return True


def choices(st, count, chosen, extra):
    """Spec 0100, F-0100-A: every mode in printed order, the chosen ones
    marked, the extra costs paid -- identical for both seats."""
    seen = st.get("seen") or {}
    if set(seen) != {1, 2}:
        return [f"both seats should see the spell on the stack: {sorted(seen)}"]
    problems = []
    if seen[1] != seen[2]:
        problems.append(f"both seats get identical choices: {seen[1]} / {seen[2]}")
    modes = seen[1].get("modes") or []
    if len(modes) != count:
        problems.append(f"{count} modes, as printed: {modes}")
    lit = [m.get("text") for m in modes if m.get("chosen")]
    if len(lit) != len(chosen) or any(not any(c in (t or "") for t in lit) for c in chosen):
        problems.append(f"the chosen modes {chosen}: {lit}")
    if (seen[1].get("extra") or []) != extra:
        problems.append(f"extra should be {extra}: {seen[1].get('extra')}")
    return problems


def result(problems, ok, found):
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


# --- the scenarios ----------------------------------------------------------


def counted(st, num, least, first_pick, escalate=None, budget=None):
    """Phase 9 Amendment 21: the mode questions carry their count."""
    arr = [a for a in st.get("arr") or [] if a]
    problems = []
    if len(arr) < 2:
        return [f"each mode question carries its count: {st.get('arr')}"]
    one, two = arr[0], arr[1]
    if one.get("num") != num or one.get("min") != least or one.get("chosen") != []:
        problems.append(f"the first question: {num} in all, {least} at least, none chosen: {one}")
    if len(two.get("chosen") or []) != 1 or first_pick not in two["chosen"][0]:
        problems.append(f"the second question names the mode chosen ({first_pick}): {two.get('chosen')}")
    if escalate is not None and escalate not in (one.get("escalate") or ""):
        problems.append(f"escalate's cost in the game's words ({escalate}): {one.get('escalate')}")
    if budget is not None and (one.get("budget") != budget or two.get("spent", 0) < 1
                               or not all(p >= 1 for p in one.get("paws") or [0])):
        problems.append(f"the paw-print budget {budget}, spent so far, each mode's paws: {one} / {two}")
    return problems


def escalate():
    g = game("escalate", [("Swamp", 24), ("Collective Brutality", 36)],
             hand=["Swamp"] * 3 + ["Collective Brutality"] * 4, top=["Swamp"] * 4)
    st = {"cast": False, "modes": [], "before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if len(g.mine(1, name="Swamp")) < 3:
                return g.play_land(f)
            o = cast(g, f, "Collective Brutality")
            if o and not st["cast"] and g.zone(1, "battlefield", owner=2, name="Grizzly Bears") \
                    and len(g.untapped_lands(1)) >= 2:
                st["cast"] = True
                st["before"] = {"hand": g.player(1, 1).get("handCount"), "me": g.player(1, 1).get("life"),
                                "them": g.player(1, 2).get("life"),
                                "grave": len(g.zone(1, "graveyard", owner=1, name="Collective Brutality"))}
                return o
            return None
        if kind == "chooseModeForAbility" and st["cast"]:
            st.setdefault("arr", []).append((f.get("arrange") or {}).get("modes"))
            for text in ("-2/-2", "loses 2 life"):
                if text not in st["modes"]:
                    o = pick(f, text)
                    if o:
                        st["modes"].append(text)
                        return o
            return None
        if kind == "chooseTargetsFor":
            creature = next((o["actionId"] for o in f["options"] if "Grizzly" in o["label"]), None)
            return creature or f["options"][0]["actionId"]
        if kind == "CostDiscard":
            return f["options"][0]["actionId"]
        return DEFAULT

    g.run(policy, until=lambda g: watch(g, st, "Collective Brutality") and st["cast"]
          and resolved(g, 1, "Collective Brutality", st["before"]["grave"])
          and g.zone(1, "graveyard", owner=2, name="Grizzly Bears"), max_turn=28)
    b = st["before"] or {}
    found = {"modes": st["modes"], "before": b, "after": {
        "hand": g.player(1, 1).get("handCount"), "me": g.player(1, 1).get("life"), "them": g.player(1, 2).get("life")},
        "bears_dead": bool(g.zone(1, "graveyard", owner=2, name="Grizzly Bears")), "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never cast with a creature to shrink", found
    a = found["after"]
    problems = []
    if found["stopped"]:
        problems.append(found["stopped"])
    if len(st["modes"]) != 2:
        problems.append(f"two modes should have been chosen: {st['modes']}")
    problems += counted(st, 3, 1, "-2/-2", escalate="Discard")
    problems += choices(st, 3, ["-2/-2", "loses 2 life"], ["escalated"])
    if not found["bears_dead"]:
        problems.append("the creature did not die to -2/-2")
    if (b.get("me"), b.get("them")) != (a["me"] - 2, a["them"] + 2):
        problems.append(f"2 life should have moved: me {b.get('me')}->{a['me']}, them {b.get('them')}->{a['them']}")
    # -1 the spell, -1 the escalate discard.
    if b.get("hand") is not None and b["hand"] - a["hand"] != 2:
        problems.append(f"escalate's discard did not happen: hand {b['hand']}->{a['hand']}")
    return result(problems, "two modes, one card discarded for escalate; the creature died and 2 life moved", found)


def cryptic():
    g = game("cryptic", [("Island", 24), ("Cryptic Command", 36)],
             hand=["Island"] * 4 + ["Cryptic Command"] * 3, top=["Island"] * 4)
    st = {"cast": False, "modes": [], "before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if len(g.mine(1, name="Island")) < 4:
                return g.play_land(f)
            o = cast(g, f, "Cryptic Command")
            if o and not st["cast"] and g.zone(1, "battlefield", owner=2, name="Grizzly Bears") \
                    and len(g.untapped_lands(1)) >= 4:
                st["cast"] = True
                st["before"] = {"hand": g.player(1, 1).get("handCount"), "their_hand": g.player(1, 2).get("handCount"),
                                "bears": len(g.zone(1, "battlefield", owner=2, name="Grizzly Bears")),
                                "grave": len(g.zone(1, "graveyard", owner=1, name="Cryptic Command"))}
                return o
            return None
        if kind == "chooseModeForAbility" and st["cast"]:
            st.setdefault("arr", []).append((f.get("arrange") or {}).get("modes"))
            for text in ("Return target permanent", "Draw a card"):
                if text not in st["modes"]:
                    o = pick(f, text)
                    if o:
                        st["modes"].append(text)
                        return o
            return None
        if kind == "chooseTargetsFor":
            return next((o["actionId"] for o in f["options"] if "Grizzly" in o["label"]), f["options"][0]["actionId"])
        return DEFAULT

    g.run(policy, until=lambda g: watch(g, st, "Cryptic Command") and st["cast"]
          and resolved(g, 1, "Cryptic Command", st["before"]["grave"]),
          max_turn=28)
    b = st["before"] or {}
    found = {"modes": st["modes"], "before": b, "after": {
        "hand": g.player(1, 1).get("handCount"), "their_hand": g.player(1, 2).get("handCount"),
        "bears": len(g.zone(1, "battlefield", owner=2, name="Grizzly Bears"))}, "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never cast with a creature to bounce", found
    a = found["after"]
    problems = [found["stopped"]] if found["stopped"] else []
    if len(st["modes"]) != 2:
        problems.append(f"two modes should have been chosen: {st['modes']}")
    problems += counted(st, 2, 2, "Return target permanent")
    problems += choices(st, 4, ["Return target permanent", "Draw a card"], [])
    # Spec 0258 item 2: nothing on the stack, so the counter mode stands first, left out, with why.
    first = (st.get("arr") or [None])[0] or {}
    if first.get("cant") != [{"at": 0, "text": "Counter target spell.", "why": "No spell to counter"}]:
        problems.append(f"the counter mode is left out in its place with why: {first.get('cant')}")
    if a["bears"] != b["bears"] - 1 or a["their_hand"] != b["their_hand"] + 1:
        problems.append(f"the creature was not returned to its owner's hand: {b} -> {a}")
    if a["hand"] != b["hand"]:  # -1 the spell, +1 drawn
        problems.append(f"Cryptic Command's draw did not happen: hand {b['hand']}->{a['hand']}")
    return result(problems, "choose two: the creature returned to its owner's hand, and a card drawn", found)


def entwine():
    g = game("entwine", [("Forest", 40), ("Tooth and Nail", 10), ("Grizzly Bears", 10)],
             hand=["Forest"] * 5 + ["Tooth and Nail", "Grizzly Bears"], top=["Forest"] * 10)
    st = {"cast": False, "entwined": False, "before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if len(g.mine(1, name="Forest")) < 11:
                return g.play_land(f)
            o = cast(g, f, "Tooth and Nail")
            in_hand = len(g.mine(1, "hand", name="Grizzly Bears"))
            if o and not st["cast"] and in_hand >= 1 and len(g.untapped_lands(1)) >= 11:
                st["cast"] = True
                st["before"] = {"bears": len(g.mine(1, name="Grizzly Bears")),
                                "grave": len(g.zone(1, "graveyard", owner=1, name="Tooth and Nail"))}
                return o
            return None
        if kind == "chooseOptionalCosts" and st["cast"]:
            o = pick(f, "Entwine")
            if o:
                st["entwined"] = True
            return o
        if kind == "chooseEntitiesForEffect" and st["cast"]:
            # "up to two" from the library, then "up to two" from hand onto
            # the battlefield: take what is offered.
            bears = [o["actionId"] for o in f["options"] if "Grizzly" in o["label"]]
            return bears[0] if bears else None
        return DEFAULT

    g.run(policy, until=lambda g: watch(g, st, "Tooth and Nail") and st["cast"]
          and resolved(g, 1, "Tooth and Nail", st["before"]["grave"]),
          max_turn=46)
    b = st["before"] or {}
    found = {"entwined": st["entwined"], "before": b, "after_bears": len(g.mine(1, name="Grizzly Bears")),
             "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never had eleven Forests and a creature in hand", found
    problems = [found["stopped"]] if found["stopped"] else []
    if not st["entwined"]:
        problems.append("entwine was not offered as an optional cost")
    problems += choices(st, 2, ["Search", "Put"], ["entwined"])
    if found["after_bears"] - b.get("bears", 0) != 2:
        problems.append(f"two creatures should have entered from hand: {b.get('bears')} -> {found['after_bears']}")
    return result(problems, "entwine paid: creatures searched for, and two put onto the battlefield", found)


def spree():
    g = game("spree", [("Island", 24), ("Ornithopter", 12), ("Three Steps Ahead", 24)],
             hand=["Ornithopter"] + ["Island"] * 5 + ["Three Steps Ahead"], top=["Island"] * 4)
    st = {"cast": False, "modes": [], "before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if not g.mine(1, name="Ornithopter"):
                o = cast(g, f, "Ornithopter")
                if o:
                    return o
            if len(g.mine(1, name="Island")) < 6:
                return g.play_land(f)
            o = cast(g, f, "Three Steps Ahead")
            if o and not st["cast"] and g.mine(1, name="Ornithopter") and len(g.untapped_lands(1)) >= 6:
                st["cast"] = True
                st["before"] = {"hand": g.player(1, 1).get("handCount"),
                                "thopters": len(g.mine(1, name="Ornithopter")),
                                "grave": len(g.zone(1, "graveyard", owner=1, name="Three Steps Ahead"))}
                return o
            return None
        if kind in ("chooseModeForAbility", "chooseOptionalCosts") and st["cast"]:
            for text in ("copy of target", "Draw two"):
                if text not in st["modes"]:
                    o = pick(f, text)
                    if o:
                        st["modes"].append(text)
                        return o
            return None
        if kind == "chooseTargetsFor":
            return next((o["actionId"] for o in f["options"] if "Ornithopter" in o["label"]), f["options"][0]["actionId"])
        return DEFAULT

    g.run(policy, until=lambda g: st["cast"] and resolved(g, 1, "Three Steps Ahead", st["before"]["grave"]),
          max_turn=32)
    b = st["before"] or {}
    found = {"modes": st["modes"], "before": b, "after": {
        "hand": g.player(1, 1).get("handCount"), "thopters": len(g.mine(1, name="Ornithopter"))},
        "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never had six Islands and an artifact", found
    a = found["after"]
    problems = [found["stopped"]] if found["stopped"] else []
    if len(st["modes"]) != 2:
        problems.append(f"two spree modes should have been chosen: {st['modes']}")
    if a["thopters"] != b["thopters"] + 1:
        problems.append(f"the copy mode made no token: {b['thopters']} -> {a['thopters']}")
    if a["hand"] - b["hand"] != 0:  # -1 spell, +2 drawn, -1 discarded
        problems.append(f"draw two then discard one: hand {b['hand']}->{a['hand']}")
    return result(problems, "two spree modes, each cost paid: a token copy, two drawn and one discarded", found)


def pawprint():
    g = game("pawprint", [("Island", 30), ("Season of Weaving", 30)],
             hand=["Island"] * 5 + ["Season of Weaving"] * 2, top=["Island"] * 4)
    st = {"cast": False, "chosen": 0, "offered_after_budget": None, "before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if len(g.mine(1, name="Island")) < 6:
                return g.play_land(f)
            o = cast(g, f, "Season of Weaving")
            if o and not st["cast"] and len(g.untapped_lands(1)) >= 6:
                st["cast"] = True
                st["before"] = {"hand": g.player(1, 1).get("handCount"),
                                "grave": len(g.zone(1, "graveyard", owner=1, name="Season of Weaving"))}
                return o
            return None
        if kind == "chooseModeForAbility" and st["cast"]:
            st.setdefault("arr", []).append((f.get("arrange") or {}).get("modes"))
            draw = pick(f, "Draw a card")
            if st["chosen"] >= 5:
                st["offered_after_budget"] = [o["label"][:40] for o in f["options"]]
                return None
            if draw:
                st["chosen"] += 1
                return draw
            return None
        return DEFAULT

    g.run(policy, until=lambda g: st["cast"] and resolved(g, 1, "Season of Weaving", st["before"]["grave"]),
          max_turn=32)
    b = st["before"] or {}
    found = {"draw_modes_chosen": st["chosen"], "offered_after_budget": st["offered_after_budget"],
             "before": b, "after_hand": g.player(1, 1).get("handCount"), "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never had six Islands", found
    problems = [found["stopped"]] if found["stopped"] else []
    if st["chosen"] != 5:
        problems.append(f"five one-pawprint draws should fit the budget: {st['chosen']}")
    problems += counted(st, 5, 0, "Draw a card", budget=5)
    if st["offered_after_budget"]:
        problems.append(f"a mode was offered with the budget spent: {st['offered_after_budget']}")
    if found["after_hand"] - b.get("hand", 0) != 4:  # -1 spell, +5 drawn
        problems.append(f"five draws: hand {b.get('hand')}->{found['after_hand']}")
    return result(problems, "five one-pawprint modes chosen, nothing offered past the budget, five drawn", found)


# --- spec 0180: Cancel at a spell's first "Choose one" (Decision 55) -----------


def facts(g, card_id, watcher=None):
    """What a Cancel must leave as it was: the card in hand, the lands, the
    stack, the spells cast this turn, a prowess watcher's power."""
    me = g.player(1, 1)
    w = g.mine(1, name=watcher) if watcher else []
    return {"in_hand": any(c.get("id") == card_id for c in g.mine(1, "hand")),
            "untapped": len(g.untapped_lands(1)), "stack": len(g.state.get(1, {}).get("stack") or []),
            "spells": (me.get("thisTurn") or {}).get("spells"), "life": me.get("life"),
            "watcher": w[0].get("power") if w else None}


def mode_frame(f):
    """The parts of a mode question the Cancel rests on."""
    return {"seat": f["authorisedSeat"], "mandatory": f.get("mandatory"),
            "about": {k: (f.get("about") or {}).get(k) for k in ("name", "kind", "cancel", "from", "untap", "kept")},
            "chosen": ((f.get("arrange") or {}).get("modes") or {}).get("chosen")}


def cancel_then_cast(name, deck, hand, top, card, lands, picks, target=None, watcher=None,
                     one_then_pass=False, seat2=BEARS, max_turn=30):
    """Cast `card`, Cancel at its first "Choose one"; then cast the same card
    again and pick `picks` (passing after the first when `one_then_pass`)."""
    g = game(name, deck, seat2=seat2, hand=hand, top=top)
    st = {"phase": "wait", "id": None, "before": None, "after": None, "asked": [], "offered_again": False,
          "picked": [], "grave": 0}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if watcher and not g.mine(1, name=watcher):
                o = cast(g, f, watcher)
                if o:
                    return o
            o = cast(g, f, card)
            if st["phase"] == "cancelled":
                st["after"] = facts(g, st["id"], watcher)
                st["offered_again"] = bool(o) and card_of(o) == st["id"]
                st["phase"] = "recast"
                st["grave"] = len(g.zone(1, "graveyard", owner=1, name=card))
                st["recast_hand"] = g.player(1, 1).get("handCount")
                st["recast_library"] = g.player(1, 1).get("libraryCount")
                return o
            if st["phase"] != "wait":
                return None
            if len(g.untapped_lands(1)) < lands:
                return g.play_land(f)
            ready = o and (seat2 is not BEARS or g.zone(1, "battlefield", owner=2, name="Grizzly Bears"))
            if ready and (not watcher or g.mine(1, name=watcher)):
                st["id"] = card_of(o)
                st["before"] = facts(g, st["id"], watcher)
                st["phase"] = "cast"
                return o
            return g.play_land(f)
        if kind == "chooseModeForAbility" and st["phase"] in ("cast", "recast"):
            st["asked"].append((st["phase"], mode_frame(f)))
            if st["phase"] == "cast":
                st["phase"] = "cancelled"
                return CANCEL
            if one_then_pass and st["picked"]:
                return None
            for text in picks:
                if text not in st["picked"]:
                    o = pick(f, text)
                    if o:
                        st["picked"].append(text)
                        return o
            return None
        if kind == "chooseTargetsFor" and target:
            return next((o["actionId"] for o in f["options"] if target in (o.get("label") or "")), DEFAULT)
        return DEFAULT

    g.run(policy, until=lambda g: st["phase"] == "recast" and st["id"]
          and any(c.get("id") == st["id"] for c in g.mine(1, "graveyard"))
          and not g.state.get(1, {}).get("stack"), max_turn=max_turn)
    found = {"before": st["before"], "after": st["after"], "asked": st["asked"], "picked": st["picked"],
             "offered_again": st["offered_again"], "stopped": g.stopped_badly(),
             "hand": [st.get("recast_hand"), g.player(1, 1).get("handCount")],
             "library": [st.get("recast_library"), g.player(1, 1).get("libraryCount")],
             "resolved": bool(st["id"]) and any(c.get("id") == st["id"] for c in g.mine(1, "graveyard"))}
    if st["before"] is None:
        return g, st, found, ["inconclusive"]
    problems = [found["stopped"]] if found["stopped"] else []
    first = st["asked"][0][1] if st["asked"] else None
    if not first:
        problems.append("the mode was never asked")
    else:
        if first["mandatory"] is not False or first["about"]["cancel"] != "cast":
            problems.append(f"the first Choose one can be cancelled (not mandatory, cancel 'cast'): {first}")
        if first["about"]["from"] != "hand" or first["about"]["untap"] or first["about"]["kept"]:
            problems.append(f"Cancel says it goes back to the hand and nothing is spent: {first['about']}")
    b, a = st["before"], st["after"]
    if a is None:
        problems.append("never asked again after the Cancel")
    else:
        if not a["in_hand"]:
            problems.append(f"{card} is back in the hand (same card): {a}")
        for key in ("untapped", "stack", "spells", "life", "watcher"):
            if a[key] != b[key]:
                problems.append(f"Cancel changed nothing ({key}): {b[key]} -> {a[key]}")
        if not st["offered_again"]:
            problems.append(f"{card} is still offered after the Cancel (not declined)")
    if not found["resolved"]:
        problems.append(f"{card} cast again and resolved")
    return g, st, found, problems


def drew(found, count):
    """The recast did draw: that many cards off the library (the hand says
    less, both cards here discard after they draw)."""
    before, after = found["library"]
    if None in (before, after) or before - after != count:
        return [f"cast again, it should draw {count}: library {before} -> {after}"]
    return []


def cancel_abrade():
    g, st, found, problems = cancel_then_cast(
        "cancel-abrade", [("Mountain", 34), ("Abrade", 13), ("Monastery Swiftspear", 13)],
        hand=["Mountain"] * 3 + ["Monastery Swiftspear", "Abrade", "Abrade"], top=["Mountain"] * 4,
        card="Abrade", lands=2, picks=["3 damage"], target="Grizzly", watcher="Monastery Swiftspear")
    if problems == ["inconclusive"]:
        return "inconclusive", "never cast Abrade with the Bears out", found
    if not g.zone(1, "graveyard", owner=2, name="Grizzly Bears"):
        problems.append("the recast Abrade dealt 3 damage to the Bears")
    return result(problems, "Abrade: Cancel at Choose one -- back in hand, lands untapped, no prowess, no cast "
                            "counted, still offered; cast again it killed the Bears", found)


def cancel_charm():
    g, st, found, problems = cancel_then_cast(
        "cancel-charm", [("Island", 17), ("Mountain", 17), ("Izzet Charm", 26)],
        hand=["Island", "Mountain", "Island", "Izzet Charm", "Izzet Charm", "Mountain"], top=["Island", "Mountain"] * 3,
        card="Izzet Charm", lands=2, picks=["Draw two"])
    if problems == ["inconclusive"]:
        return "inconclusive", "never cast Izzet Charm", found
    problems += drew(found, 2)
    return result(problems, "Izzet Charm: Cancel at Choose one changed nothing; cast again it drew two", found)


def cancel_escalate():
    g, st, found, problems = cancel_then_cast(
        "cancel-escalate", [("Swamp", 24), ("Collective Brutality", 36)],
        hand=["Swamp"] * 3 + ["Collective Brutality"] * 4, top=["Swamp"] * 4,
        card="Collective Brutality", lands=2, picks=["-2/-2"], target="Grizzly", one_then_pass=True)
    if problems == ["inconclusive"]:
        return "inconclusive", "never cast Collective Brutality with the Bears out", found
    later = [m for phase, m in st["asked"] if phase == "recast" and m["chosen"]]
    if not later:
        problems.append("escalate asked a second mode after the first")
    elif later[0]["about"]["cancel"] is not None or later[0]["mandatory"] is not False:
        problems.append(f"a later pick keeps Pass ('no more modes'), no Cancel: {later[0]}")
    if st["picked"] != ["-2/-2"]:
        problems.append(f"one mode, then Pass: {st['picked']}")
    if not g.zone(1, "graveyard", owner=2, name="Grizzly Bears"):
        problems.append("the one mode (-2/-2) killed the Bears")
    before, after = found["hand"]
    if None in (before, after) or after != before - 1:  # the spell alone: no escalate discard
        problems.append(f"no escalate discard with one mode: hand {before} -> {after}")
    return result(problems, "Collective Brutality: Cancel at the first pick changed nothing; cast again, one mode "
                            "then Pass -- no Cancel there, no escalate cost", found)


def cancel_spree():
    g, st, found, problems = cancel_then_cast(
        "cancel-spree", [("Island", 30), ("Three Steps Ahead", 30)],
        hand=["Island"] * 4 + ["Three Steps Ahead"] * 3, top=["Island"] * 6,
        card="Three Steps Ahead", lands=3, picks=["Draw two"], one_then_pass=True)
    if problems == ["inconclusive"]:
        return "inconclusive", "never cast Three Steps Ahead", found
    problems += drew(found, 2)
    return result(problems, "Three Steps Ahead: Cancel at the first mode changed nothing, no mode cost charged; "
                            "cast again with one mode, it drew two", found)


def trigger_modes(name, deck, hand, top, cast_first, lands, trigger_of, pick_text, seat2=BEARS, spell=None,
                  spell_lands=0, target=None, max_turn=30, seat2_answers=False, also=None):
    """A modal TRIGGER (or a mode another player picks): its question has no
    Cancel -- required, no cancel mark. `also`, if given, is one more thing
    the game plays on for in the same run (a Game plays once: lab.py)."""
    g = game(name, deck, seat2=seat2, hand=hand, top=top)
    st = {"asked": [], "cast": False, "spell": False}

    def policy(g, f):
        kind = f.get("kind")
        if kind == "chooseModeForAbility" and (f.get("about") or {}).get("name") == trigger_of:
            st["asked"].append(mode_frame(f))
            return pick(f, pick_text) or DEFAULT
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        if kind == "chooseSpellAbilityToPlay":
            if not st["cast"]:
                if len(g.untapped_lands(1)) < lands:
                    return g.play_land(f)
                o = cast(g, f, cast_first)
                st["cast"] = bool(o)
                return o or g.play_land(f)
            if spell and not st["spell"] and g.mine(1, name=cast_first):
                if len(g.untapped_lands(1)) < spell_lands:
                    return g.play_land(f)
                o = cast(g, f, spell)
                st["spell"] = bool(o)
                return o or g.play_land(f)
            return g.play_land(f)
        if kind == "chooseTargetsFor" and target:
            return next((o["actionId"] for o in f["options"] if target in (o.get("label") or "")), DEFAULT)
        return DEFAULT

    g.run(policy, until=lambda g: st["asked"] and not g.state.get(1, {}).get("stack") and (also is None or also(g)),
          max_turn=max_turn)
    found = {"asked": st["asked"], "stopped": g.stopped_badly()}
    if not st["asked"]:
        return g, found, None
    problems = [found["stopped"]] if found["stopped"] else []
    q = st["asked"][0]
    if q["mandatory"] is not True or q["about"]["cancel"] is not None:
        problems.append(f"no Cancel on {trigger_of}'s modes (required, no cancel mark): {q}")
    return g, found, problems


def prince():
    g, found, problems = trigger_modes(
        "trigger-prince", [("Plains", 30), ("Charming Prince", 30)],
        hand=["Plains"] * 3 + ["Charming Prince"] * 2, top=["Plains"] * 4,
        cast_first="Charming Prince", lands=2, trigger_of="Charming Prince", pick_text="gain 3 life")
    if problems is None:
        return "inconclusive", "Charming Prince's trigger was never asked", found
    if g.player(1, 1).get("life") != 23:
        problems.append(f"the trigger's mode happened (gain 3): life {g.player(1, 1).get('life')}")
    return result(problems, "Charming Prince's enter trigger: modes required, no Cancel; 3 life gained", found)


def gandalf():
    g, found, problems = trigger_modes(
        "trigger-gandalf", [("Island", 15), ("Mountain", 17), ("Gandalf the Grey", 14), ("Lightning Bolt", 14)],
        hand=["Island", "Mountain", "Island", "Mountain", "Island", "Gandalf the Grey", "Lightning Bolt"],
        top=["Mountain"] * 6, cast_first="Gandalf the Grey", lands=5, trigger_of="Gandalf the Grey",
        pick_text="3 damage to each opponent", spell="Lightning Bolt", spell_lands=1, target="Grizzly", max_turn=34)
    if problems is None:
        return "inconclusive", "Gandalf's cast trigger was never asked", found
    if g.player(1, 2).get("life", 20) > 17:
        problems.append(f"Gandalf's mode happened (3 to each opponent): {g.player(1, 2).get('life')}")
    return result(problems, "Gandalf the Grey's cast trigger, asked while a spell is cast: required, no Cancel", found)


def depth_defiler():
    # The spell's OWN "when you cast this spell" modal trigger: the same card
    # as the cast. Forge 2.0.16 asks its modes after the cast has returned
    # (the "not being cast now" guard already stops it); the "not a trigger"
    # guard keeps it required should a Forge update ask it inside the cast.
    g, found, problems = trigger_modes(
        "trigger-depth-defiler", [("Island", 30), ("Depth Defiler", 30)],
        hand=["Island"] * 5 + ["Depth Defiler"] * 2, top=["Island"] * 6,
        cast_first="Depth Defiler", lands=5, trigger_of="Depth Defiler",
        pick_text="draws two cards", max_turn=36,
        # The Defiler on the battlefield is waited for in the SAME run: a
        # second g.run() on this game read the killed worker's last queued
        # frames into the closed trace (CI run 48840692181, "I/O operation
        # on closed file"; locally the queue was empty, so it passed).
        also=lambda g: g.mine(1, name="Depth Defiler"))
    if problems is None:
        return "inconclusive", "Depth Defiler's cast trigger was never asked", found
    if not g.mine(1, name="Depth Defiler"):
        problems.append("Depth Defiler is on the battlefield (its cast went on)")
    return result(problems, "Depth Defiler's own cast trigger, asked inside its cast: required, no Cancel", found)


def lat_nam():
    g, found, problems = trigger_modes(
        "chooser-lat-nam", [("Island", 30), ("Library of Lat-Nam", 30)],
        hand=["Island"] * 5 + ["Library of Lat-Nam"] * 2, top=["Island"] * 6,
        cast_first="Library of Lat-Nam", lands=5, trigger_of="Library of Lat-Nam", pick_text="draw three")
    if problems is None:
        return "inconclusive", "Library of Lat-Nam's modes were never asked", found
    q = found["asked"][0]
    if q["seat"] != 2:
        problems.append(f"the opponent chooses the mode: asked seat {q['seat']}")
    return result(problems, "Library of Lat-Nam: the opponent's choice of mode is required, no Cancel for anyone",
                  found)


def up_to():
    g = game("upto", [("Island", 30), ("Season of Weaving", 30)],
             hand=["Island"] * 5 + ["Season of Weaving"] * 2, top=["Island"] * 4)
    st = {"cast": None, "asked": [], "hand": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if st["cast"] is None and len(g.untapped_lands(1)) >= 6:
                o = cast(g, f, "Season of Weaving")
                if o:
                    st["cast"] = card_of(o)
                    st["hand"] = g.player(1, 1).get("handCount")
                    return o
            return g.play_land(f) if st["cast"] is None else None
        if kind == "chooseModeForAbility" and st["cast"]:
            st["asked"].append(mode_frame(f))
            return None  # "up to": no mode at all
        return DEFAULT

    g.run(policy, until=lambda g: st["cast"] and any(c.get("id") == st["cast"] for c in g.mine(1, "graveyard"))
          and not g.state.get(1, {}).get("stack"), max_turn=32)
    found = {"asked": st["asked"], "hand": [st["hand"], g.player(1, 1).get("handCount")],
             "stopped": g.stopped_badly()}
    if not st["cast"]:
        return "inconclusive", "never had six Islands", found
    problems = [found["stopped"]] if found["stopped"] else []
    if len(st["asked"]) != 1 or st["asked"][0]["about"]["cancel"] is not None \
            or st["asked"][0]["mandatory"] is not False:
        problems.append(f"one question, Pass allowed, no Cancel mark: {st['asked']}")
    if not any(c.get("id") == st["cast"] for c in g.mine(1, "graveyard")):
        problems.append("the spell was cast with no mode and went to the graveyard")
    if st["hand"] is not None and found["hand"][1] != st["hand"] - 1:
        problems.append(f"nothing drawn with no mode: hand {found['hand']}")
    return result(problems, "Season of Weaving (choose up to): Pass at the first pick still casts it with no mode",
                  found)


SCENARIOS = {"escalate": escalate, "cryptic": cryptic, "entwine": entwine, "spree": spree, "pawprint": pawprint,
             "cancel-abrade": cancel_abrade, "cancel-charm": cancel_charm, "cancel-escalate": cancel_escalate,
             "cancel-spree": cancel_spree, "trigger-prince": prince, "trigger-gandalf": gandalf, "trigger-depth-defiler": depth_defiler,
             "chooser-lat-nam": lat_nam, "upto": up_to}

if __name__ == "__main__":
    play_scenarios(SCENARIOS, ONLY, show=700)
