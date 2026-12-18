"""Spec 0208 (Phase 12 Decision 81): the 17 costs that ended the game, paid. Mechanics Lab, Layer B.

    python -I scripts/check-cost-forms.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is its own small game, dealt with the cards its moment
needs (the Lab's deal, spec 0195's battlefield), pays the cost the way
Forge's own screen asks it (HumanCostDecision), and checks the board:

  top-library    Arc-Slogger ({R}, exile the top ten cards of your library):
                 a yes or no, "Exile the top ten cards of your library?";
                 yes -- ten cards exiled from the library, 2 damage to the
                 Bears (it dies), the game goes on
  same-grave     Night Soil (exile two creature cards from a single
                 graveyard): "from whose graveyard?" then the two, one at a
                 time -- both exiled, a Saproling made
  top-grave      Spinning Darkness by its alternative cost (exile the top
                 three black cards of your graveyard): nothing asked; the
                 three topmost black cards exiled, the fourth (bottom) one
                 stays; 3 damage to the Bears, 3 life gained
  total-eq       Fabrication Foundry, X = 3 (exile other artifacts you
                 control with total mana value exactly 3): Millstone (2)
                 first, then Platinum Angel (7) is refused with the reason
                 and not offered, Bonesplitter (1) makes 3 and Done pays;
                 the Ornithopter comes back from the graveyard
  total-ge       The Capitoline Triad (historic cards from your graveyard,
                 total mana value 30 or more): no Done at 28, Done at 35;
                 the five Angels exiled
  symbols        Baron Helmut Zemo, after attacking (black cards from your
                 graveyard with fifteen or more black mana symbols): no Done
                 at 12, Done at 16
  types          Nethergoyf's escape (other cards from your graveyard with
                 four or more card types): Ornithopter (artifact, creature),
                 Island (land), Opt (instant) -- Done at four; it is cast
                 from the graveyard and lands on the battlefield
  shared-type    Eye of Ojer Taq's craft (two permanents that share a card
                 type): Grizzly Bears, then a land is refused with the reason,
                 Savannah Lions pays; the Eye turns over, both creatures exiled
  different-names  Transmutation Font (sacrifice three artifact tokens with
                 different names): a Clue, then the other Clue refused with
                 the reason, a Blood and a Food pay; the second Clue stays
  same-name      Sphinx of the Chimes (discard two nonland cards with the
                 same name): an Opt, then Duress refused with the reason, the
                 other Opt pays; four cards drawn
  cumulative     Jotun Grunt's cumulative upkeep (two cards from a single
                 graveyard on the bottom of their owner's library): paid from
                 the other player's graveyard -- two cards fewer there, the
                 Grunt stays
  cant-pay-yet   The safety net (spec 0208, Decision 81 A), forced by the
                 test deal's cantPayYet: Royal Herbalist's ability is taken
                 back -- no match failure, the {2} back (the lands untap),
                 nothing exiled, no life gained, the report "Proxic can't do
                 this yet: ..." to seat 1 alone, nothing to seat 2
  rd-001         RD-001, fixed by forge_patches/0003 (spec 0217, Phase 12
                 Decision 82): Propaganda, Mogg Flunkies (can't attack alone)
                 and Grizzly Bears attack; the Flunkies' tax paid, the Bears'
                 declined, so the attack is illegal and starts over -- the
                 {2} paid for the Flunkies is given back: both Mountains
                 untapped when the declaration is asked again, no mana left
                 floating, and still untapped when nobody attacks. Without
                 the patch the two Mountains stay tapped (WRONG).
  rd-001-block   The block half (payRequiredBlockCosts): Archangel of Tithes
                 (blocking costs {1} per creature) and Grizzly Bears attack;
                 Mogg Flunkies (can't block alone) and Grizzly Bears block the
                 Bears; one Mountain: the Flunkies' {1} paid, the Bears' not
                 (no mana left, or declined), so the
                 Flunkies may not block alone and leave the block -- the {1}
                 is given back: the Mountain untapped, no mana floating.
                 Without the patch it stays tapped (WRONG).

Only the paying player is asked; the cross-game checks read these traces
in CI. A scenario whose game never reached its moment is played again, up
to three games in all; a wrong answer is final. Exit 0 when every scenario
held, 1 when one did not, 2 when one never reached its moment.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]

P, I, S, M, F = "Plains", "Island", "Swamp", "Mountain", "Forest"
BEARS = "Grizzly Bears"


def deal(hand=(), top=(), battlefield=(), cant=()):
    # An Opt leads the dealt top: seat 1 on the draw draws it, on the play
    # mills it (Glimpse mills ten) -- either way the cards a scenario needs
    # reach the graveyard. Every deck that deals a top holds Opts.
    top = ["Opt"] + list(top) if top else []
    out = {"hand": list(hand), "top": top, "battlefield": list(battlefield)}
    if cant:
        out["cantPayYet"] = list(cant)
    return out


def game(name, seat1, seat2, deal1, deal2):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"cost-forms-{name}.jsonl")
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal={1: deal1, 2: deal2})


def stack_empty(g):
    return not g.state.get(1, {}).get("stack") and not g.state.get(2, {}).get("stack")


def outcome(problems, ok, found):
    if found.get("stopped"):
        problems = problems + [found["stopped"]]
    if found.get("failed"):
        problems = problems + [f"the match failed: {found['failed']}"]
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def failed(g):
    """The game ended as a failure (a refused cost stops the match), or None."""
    end = g.ended or {}
    if end.get("result") in ("FAILED", "FAILED_RUNTIME") or end.get("failure") or end.get("error"):
        return end
    if g.error:
        return g.error
    return None


def names(g, seat, zone, owner=None):
    return sorted(c.get("name") for c in g.zone(seat, zone, owner=owner if owner else seat))


def count(g, seat, zone, name=None, owner=None):
    return len(g.zone(seat, zone, owner=owner if owner else seat, name=name))


def library(g, seat):
    return (g.player(seat, seat) or {}).get("libraryCount")


def life(g, seat):
    return (g.player(seat, seat) or {}).get("life")


def option_named(f, text):
    return next((o["actionId"] for o in f.get("options", []) if text in (o.get("label") or "")), None)


def offered_names(g, f):
    out = []
    for o in f.get("options", []):
        cid = card_of(o.get("actionId"))
        if cid:
            out.append(o.get("label"))
    return out


def me(f):
    """Seat 1 (Alice) as a target or a choice, by the board's id or the name."""
    return next((o["actionId"] for o in f.get("options", [])
                 if o.get("objectId") == "player:1" or o["actionId"] == "player:1" or o.get("label") == "Alice"), None)


def ability_of(g, f, name, contains=None):
    return g.option(f, name=name, zone="battlefield", contains=contains)


def target(f, name):
    return next((o["actionId"] for o in f.get("options", []) if (o.get("label") or "").startswith(name)), None)


# ---------------------------------------------------------------------------------------------

def top_library():
    g = game("top-library", [(M, 30), ("Arc-Slogger", 4), ("Opt", 26)], [(F, 30), (BEARS, 30)],
             deal(battlefield=["Arc-Slogger", M]), deal(battlefield=[BEARS]))
    st = {"used": False, "asked": [], "before": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "confirmPayment" and st["used"]:
            st["asked"].append((f.get("prompt"), (f.get("about") or {}).get("act")))
            return f["options"][0]["actionId"]
        if seat == 1 and k == "chooseTargetsFor" and st["used"]:
            return target(f, BEARS) or DEFAULT
        if seat == 1 and k == "chooseSpellAbilityToPlay" and not st["used"] and g.turn >= 1:
            o = ability_of(g, f, "Arc-Slogger")
            if o:
                st["used"] = True
                st["before"] = {"library": library(g, 1), "exile": count(g, 1, "exile")}
                return o
        return DEFAULT

    def until(g):
        if st["asked"] and stack_empty(g) and st["after"] is None and not g.mine(2, name=BEARS):
            st["after"] = {"library": library(g, 1), "exile": count(g, 1, "exile"),
                           "bears_grave": count(g, 1, "graveyard", BEARS, owner=2)}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"asked": st["asked"], "before": st["before"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["asked"]:
        return "inconclusive", "Arc-Slogger's cost was never asked", found
    problems = []
    if st["asked"][0][0] != "Exile the top 10 cards of your library?":
        problems.append(f"the question should be Forge's yes or no in our words: {st['asked'][0]}")
    if st["asked"][0][1] != "Exile 10":
        problems.append(f"the yes button reads 'Exile 10' (Canvas 32 v2, spec 0232 digits): {st['asked'][0]}")
    a, b = st["after"], st["before"]
    if not a:
        problems.append("the Bears never died")
    else:
        if b["library"] - a["library"] != 10 or a["exile"] - b["exile"] != 10:
            problems.append(f"ten cards should leave the library for exile: before {b}, after {a}")
        if a["bears_grave"] != 1:
            problems.append(f"2 damage should kill the Bears: {a}")
    return outcome(problems, "Arc-Slogger: asked 'Exile the top 10 cards of your library?', ten cards exiled, "
                             "the Bears dealt 2 and died, the game went on", found)


GLIMPSE = "Glimpse the Unthinkable"


def same_grave():
    milled = [BEARS, "Opt", BEARS, "Opt", "Opt", "Opt", "Opt", "Opt", "Opt", "Opt"]
    g = game("same-grave", [(I, 20), (S, 10), (F, 10), ("Night Soil", 2), (GLIMPSE, 2), (BEARS, 4), ("Opt", 16)],
             [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE], top=milled, battlefield=["Night Soil", I, S, F]), deal())
    st = {"milled": False, "used": False, "whose": [], "picks": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor" and not st["used"]:
            # Glimpse: seat 1 mills itself.
            return me(f) or DEFAULT
        if seat == 1 and k == "CostExile" and st["used"]:
            ids = [o["actionId"] for o in f["options"]]
            if any(i.startswith("player:") for i in ids):
                st["whose"].append((f.get("prompt"), [o.get("label") for o in f["options"]]))
                return next(o["actionId"] for o in f["options"] if o.get("label") == "Alice")
            st["picks"].append((f.get("prompt"), offered_names(g, f)))
            return next((o["actionId"] for o in f["options"] if card_of(o["actionId"])), None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif not st["used"] and count(g, 1, "graveyard", BEARS) >= 2:
                o = ability_of(g, f, "Night Soil")
                if o:
                    st["used"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and g.mine(1, name="Saproling Token"):
            st["after"] = {"grave_bears": count(g, 1, "graveyard", BEARS), "exile": names(g, 1, "exile"),
                           "saprolings": len(g.mine(1, name="Saproling Token"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"whose": st["whose"], "picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["whose"]:
        return "inconclusive", "Night Soil's cost was never asked", found
    problems = []
    if "whose graveyard" not in (st["whose"][0][0] or ""):
        problems.append(f"Night Soil should first ask whose graveyard: {st['whose'][0]}")
    a = st["after"]
    if not a:
        problems.append("no Saproling was made")
    elif a["grave_bears"] != 0 or a["exile"].count(BEARS) != 2 or a["saprolings"] != 1:
        problems.append(f"both creature cards should be exiled and one Saproling made: {a}")
    return outcome(problems, "Night Soil: whose graveyard, then two creature cards from it, exiled; a Saproling",
                   found)


def top_grave():
    milled = ["Duress", "Opt", "Opt", "Duress", "Opt", "Duress", "Opt", "Duress", "Opt", "Opt"]
    sd = "Spinning Darkness"
    g = game("top-grave", [(I, 20), (S, 10), (sd, 2), (GLIMPSE, 2), ("Duress", 8), ("Opt", 18)],
             [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE, sd], top=milled, battlefield=[I, S]), deal(battlefield=[BEARS]))
    st = {"milled": False, "cast": None, "asked": [], "life": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor":
            if st["cast"] is None:
                return me(f) or DEFAULT
            return target(f, BEARS) or DEFAULT
        if seat == 1 and st["cast"] is not None and k not in ("chooseSpellAbilityToPlay", "chooseTargetsFor"):
            st["asked"].append((k, f.get("prompt")))
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif st["cast"] is None and count(g, 1, "graveyard", "Duress") >= 4:
                o = next((o["actionId"] for o in f["options"]
                          if (o.get("label") or "").startswith(sd) and "xile" in (o.get("label") or "")), None)
                if o:
                    st["cast"] = o
                    st["life"] = life(g, 1)
                    return o
        return DEFAULT

    def until(g):
        if st["cast"] and stack_empty(g) and st["after"] is None and not g.mine(2, name=BEARS):
            st["after"] = {"grave_duress": count(g, 1, "graveyard", "Duress"),
                           "exile": names(g, 1, "exile"), "life": life(g, 1),
                           "lands_tapped": sum(1 for c in g.mine(1) if c.get("kind") == "land" and c.get("tapped"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"cast": st["cast"], "asked": st["asked"], "life_before": st["life"], "after": st["after"],
             "stopped": g.stopped_badly(), "failed": failed(g)}
    if not st["cast"]:
        return "inconclusive", "Spinning Darkness's alternative cost was never offered", found
    problems = []
    a = st["after"]
    if not a:
        problems.append("the Bears never died")
    else:
        # Glimpse the Unthinkable ({U}{B}) is the topmost black card, then
        # the two Duress milled last; the two milled first stay.
        if a["exile"] != ["Duress", "Duress", GLIMPSE] or a["grave_duress"] != 2:
            problems.append(f"the top three black cards (Glimpse, then two Duress) should be exiled, "
                            f"the two bottom Duress kept: {a}")
        if a["life"] != st["life"] + 3:
            problems.append(f"3 life should be gained: {st['life']} -> {a['life']}")
    return outcome(problems, "Spinning Darkness: the top three black cards of the graveyard exiled (nothing asked: "
                             "Glimpse and the two Duress milled last), the two bottom Duress kept; 3 damage, 3 life",
                   found)


def total_eq():
    milled = ["Ornithopter"] + ["Opt"] * 9
    fab = "Fabrication Foundry"
    g = game("total-eq", [(I, 10), (S, 10), (P, 10), (fab, 1), (GLIMPSE, 2), ("Millstone", 1), ("Bonesplitter", 1),
                          ("Platinum Angel", 1), ("Ornithopter", 2), ("Opt", 22)],
             [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE], top=milled,
                  battlefield=[fab, "Millstone", "Bonesplitter", "Platinum Angel", I, S, P, P, P, P]), deal())
    st = {"milled": False, "used": False, "x": [], "picks": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor":
            if not st["used"]:
                return me(f) or DEFAULT
            return target(f, "Ornithopter") or DEFAULT
        if seat == 1 and st["used"] and k in ("chooseNumber", "announceRequirements", "chooseX"):
            st["x"].append((k, f.get("prompt"), [o.get("label") for o in f["options"]]))
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "") == "X = 3"), None) or DEFAULT
        if seat == 1 and k == "CostExile" and st["used"]:
            offered = offered_names(g, f)
            st["picks"].append({"prompt": f.get("prompt"), "offered": offered,
                                "unavailable": f.get("unavailable") or {},
                                "done": any(o["actionId"] == "cost:done" for o in f["options"])})
            want = ["Millstone", "Bonesplitter"]
            for name in want:
                o = next((o["actionId"] for o in f["options"] if (o.get("label") or "") == name), None)
                if o:
                    return o
            return "cost:done" if any(o["actionId"] == "cost:done" for o in f["options"]) else None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif not st["used"] and count(g, 1, "graveyard", "Ornithopter"):
                o = ability_of(g, f, fab, contains="Return")
                if o:
                    st["used"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and g.mine(1, name="Ornithopter"):
            st["after"] = {"exile": names(g, 1, "exile"), "angel": bool(g.mine(1, name="Platinum Angel"))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    g.press_done = True
    found = {"x": st["x"], "picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Fabrication Foundry's cost was never asked", found
    problems = []
    first = st["picks"][0]
    if first["done"]:
        problems.append("Done should not be offered before the total is 3")
    second = st["picks"][1] if len(st["picks"]) > 1 else {}
    if "Platinum Angel" in second.get("offered", []):
        problems.append(f"after Millstone (2), Platinum Angel (7) would make 9 and must be refused: {second}")
    reasons = list((second.get("unavailable") or {}).values())
    if not any("must be 3" in r for r in reasons):
        problems.append(f"the refused Angel should carry the reason: {second.get('unavailable')}")
    if "so far" not in (first.get("prompt") or ""):
        problems.append(f"the question should keep count: {first.get('prompt')!r}")
    a = st["after"]
    if not a:
        problems.append("the Ornithopter never came back")
    elif sorted(x for x in a["exile"] if x in ("Millstone", "Bonesplitter")) != ["Bonesplitter", "Millstone"] \
            or not a["angel"]:
        problems.append(f"Millstone and Bonesplitter should be exiled, the Angel kept: {a}")
    return outcome(problems, "Fabrication Foundry X=3: the count kept, Platinum Angel refused with its reason, "
                             "Millstone + Bonesplitter paid exactly 3; the Ornithopter returned", found)


def total_ge():
    angel = "Platinum Angel"
    milled = [angel] * 5 + ["Opt"] * 5
    triad = "The Capitoline Triad"
    g = game("total-ge", [(I, 10), (S, 10), (triad, 1), (GLIMPSE, 2), (angel, 6), ("Opt", 21)],
             [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE], top=milled, battlefield=[triad, I, S]), deal())
    st = {"milled": False, "used": False, "picks": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor" and not st["used"]:
            return me(f) or DEFAULT
        if seat == 1 and k == "CostExile" and st["used"]:
            done = any(o["actionId"] == "cost:done" for o in f["options"])
            st["picks"].append({"prompt": f.get("prompt"), "done": done, "offered": len(offered_names(g, f))})
            if done:
                return "cost:done"
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "") == angel), None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif not st["used"] and count(g, 1, "graveyard", angel) >= 5:
                o = ability_of(g, f, triad)
                if o:
                    st["used"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and count(g, 1, "exile", angel):
            st["after"] = {"exile_angels": count(g, 1, "exile", angel), "grave_angels": count(g, 1, "graveyard", angel)}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(), "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "The Capitoline Triad's cost was never asked", found
    problems = []
    dones = [p["done"] for p in st["picks"]]
    # 0, 7, 14, 21, 28 -> no Done; at 35 the question holds Done alone
    # (the Lab presses a lone Done itself, lab.py only_done).
    if dones[:5] != [False] * 5 or dones[5:] not in ([], [True]):
        problems.append(f"no Done below 30, five Angels picked one at a time: {dones}")
    if len(st["picks"]) < 5 or "28 of 30" not in (st["picks"][4]["prompt"] or ""):
        problems.append(f"the question should keep count: {[p['prompt'] for p in st['picks']]}")
    a = st["after"]
    if not a or a["exile_angels"] != 5 or a["grave_angels"] != 0:
        problems.append(f"the five Angels should be exiled: {a}")
    return outcome(problems, "The Capitoline Triad: no Done at 28, Done at 35, the five Angels exiled", found)


def symbols():
    ob = "Phyrexian Obliterator"
    zemo = "Baron Helmut Zemo"
    # A second Opt ahead: Glimpse is a black spell, so Zemo connives (draws
    # one) before the mill, as well as seat 1 perhaps drawing for the turn.
    milled = ["Opt"] + [ob] * 4 + ["Opt"] * 5
    g = game("symbols", [(I, 10), (S, 10), (zemo, 1), (GLIMPSE, 2), (ob, 6), ("Opt", 21)], [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE], top=milled, battlefield=[zemo, I, S]), deal())
    st = {"milled": False, "attacked": False, "used": False, "picks": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor" and not st["used"]:
            return me(f) or DEFAULT
        if seat == 1 and k == "declareAttackers":
            if not st["attacked"] and st["milled"]:
                o = next((o["actionId"] for o in f["options"] if zemo in (o.get("label") or "")), None)
                if o:
                    st["attacked"] = True
                    return o
            return None
        if seat == 1 and k == "CostExile" and st["used"]:
            done = any(o["actionId"] == "cost:done" for o in f["options"])
            st["picks"].append({"prompt": f.get("prompt"), "done": done})
            if done:
                return "cost:done"
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "") == ob), None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif st["attacked"] and not st["used"]:
                o = ability_of(g, f, zemo)
                if o:
                    st["used"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and count(g, 1, "exile", ob):
            st["after"] = {"grave": count(g, 1, "graveyard", ob), "exile": count(g, 1, "exile", ob)}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(), "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Baron Helmut Zemo's cost was never asked", found
    problems = []
    dones = [p["done"] for p in st["picks"]]
    # 0, 4, 8, 12 -> no Done; at 16 Done (alone, which the Lab presses
    # itself, or beside a fifth Obliterator when seat 1 drew none).
    if dones[:4] != [False] * 4 or dones[4:] not in ([], [True]):
        problems.append(f"no Done below 15 black symbols, four picked one at a time: {dones}")
    if "so far" not in (st["picks"][0]["prompt"] or ""):
        problems.append(f"the question should keep count: {st['picks'][0]['prompt']!r}")
    a = st["after"]
    if not a or a["grave"] != 0 or a["exile"] != 4:
        problems.append(f"the four Obliterators should leave the graveyard: {a}")
    return outcome(problems, "Baron Helmut Zemo: no Done at 12 black symbols, Done at 16, the four exiled", found)


def types():
    goyf = "Nethergoyf"
    milled = [goyf, "Ornithopter", I, "Opt", "Opt", "Opt", "Opt", "Opt", "Opt", "Opt"]
    g = game("types", [(I, 10), (S, 14), (goyf, 2), (GLIMPSE, 2), ("Ornithopter", 2), ("Opt", 20)],
             [(F, 30), (BEARS, 30)],
             deal(hand=[GLIMPSE], top=milled, battlefield=[I, S, S, S, S]), deal())
    st = {"milled": False, "cast": False, "picks": [], "after": None}
    order = ["Ornithopter", I, "Opt"]

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor" and not st["cast"]:
            return me(f) or DEFAULT
        if seat == 1 and k == "CostExile" and st["cast"]:
            done = any(o["actionId"] == "cost:done" for o in f["options"])
            st["picks"].append({"prompt": f.get("prompt"), "done": done})
            if done:
                return "cost:done"
            name = order[min(len(st["picks"]) - 1, 2)]
            return next((o["actionId"] for o in f["options"] if (o.get("label") or "") == name), None)
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["milled"]:
                o = g.option(f, name=GLIMPSE, zone="hand")
                if o:
                    st["milled"] = True
                    return o
            elif not st["cast"] and count(g, 1, "graveyard", goyf):
                o = g.option(f, name=goyf, zone="graveyard")
                if o:
                    st["cast"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and g.mine(1, name=goyf):
            st["after"] = {"exile": names(g, 1, "exile")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(), "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Nethergoyf's escape cost was never asked", found
    problems = []
    dones = [p["done"] for p in st["picks"]]
    # 0, 2 (artifact creature), 3 (+land) -> no Done; 4 (+instant) -> Done.
    if dones[:3] != [False] * 3 or len(dones) < 4 or not dones[3]:
        problems.append(f"Done only once four card types are chosen (the fourth question): {dones}")
    a = st["after"]
    if not a or sorted(x for x in a["exile"] if x in order) != sorted(order):
        problems.append(f"the three chosen cards should be exiled and Nethergoyf on the battlefield: {a}")
    return outcome(problems, "Nethergoyf's escape: no Done at three types, Done at four; cast from the graveyard",
                   found)


def shared_type():
    eye = "Eye of Ojer Taq"
    lions = "Savannah Lions"
    g = game("shared-type", [(M, 20), (eye, 1), (BEARS, 2), (lions, 2), ("Opt", 35)], [(F, 30), (BEARS, 30)],
             deal(battlefield=[eye, BEARS, lions] + [M] * 7), deal())
    st = {"used": False, "picks": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "CostExile" and st["used"]:
            st["picks"].append({"prompt": f.get("prompt"), "offered": offered_names(g, f),
                                "unavailable": f.get("unavailable") or {}})
            for name in (BEARS, lions):
                o = next((o["actionId"] for o in f["options"] if (o.get("label") or "") == name), None)
                if o:
                    return o
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay":
            if not stack_empty(g):
                return None
            if not st["used"]:
                o = ability_of(g, f, eye, contains="raft")
                if o:
                    st["used"] = True
                    return o
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and not g.mine(1, name=eye) \
                and (count(g, 1, "exile", BEARS) or count(g, 1, "exile", lions)):
            st["after"] = {"exile": names(g, 1, "exile"), "battlefield": names(g, 1, "battlefield")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(), "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Eye of Ojer Taq's craft was never asked", found
    problems = []
    second = st["picks"][1] if len(st["picks"]) > 1 else {}
    if any(n == M for n in second.get("offered", [])):
        problems.append(f"after Grizzly Bears, a Mountain shares no card type and must be refused: {second}")
    if not any("shares no card type" in r for r in (second.get("unavailable") or {}).values()):
        problems.append(f"the refused cards should carry the reason: {second.get('unavailable')}")
    a = st["after"]
    if not a or BEARS not in a["exile"] or lions not in a["exile"]:
        problems.append(f"Grizzly Bears and Savannah Lions should be exiled and the Eye crafted: {a}")
    return outcome(problems, "Eye of Ojer Taq's craft: after Grizzly Bears the lands refused with the reason, "
                             "Savannah Lions paid; the Eye turned over", found)


def different_names():
    font = "Transmutation Font"
    g = game("different-names", [(I, 20), (font, 1), ("Ornithopter", 4), ("Opt", 35)], [(F, 30), (BEARS, 30)],
             deal(battlefield=[font, I, I, I, I]), deal())
    plan = ["Blood", "Clue", "Food", "Clue"]
    st = {"made": 0, "used": False, "picks": [], "after": None, "made_turn": set()}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and st["made"] <= len(plan) and not st["used"] and k not in (
                "chooseSpellAbilityToPlay", "CostSacrifice", "applyManaToCost", "mulliganKeepHand",
                "chooseStartingPlayer", "declareAttackers", "declareBlockers") and f.get("options"):
            want = plan[st["made"] - 1] if st["made"] else None
            o = next((o["actionId"] for o in f["options"] if want and want in (o.get("label") or "")), None)
            if o:
                return o
        if seat == 1 and k == "CostSacrifice" and st["used"]:
            st["picks"].append({"prompt": f.get("prompt"), "offered": offered_names(g, f),
                                "unavailable": f.get("unavailable") or {}})
            for name in ("Clue", "Blood", "Food"):
                o = next((o["actionId"] for o in f["options"] if (o.get("label") or "").startswith(name)), None)
                if o:
                    return o
            return None
        if seat == 1 and k == "chooseSpellAbilityToPlay" and stack_empty(g):
            fonts = g.mine(1, name=font)
            if fonts and not fonts[0].get("tapped"):
                if st["made"] < len(plan) and g.turn not in st["made_turn"]:
                    o = ability_of(g, f, font, contains="your choice")
                    if o:
                        st["made"] += 1
                        st["made_turn"].add(g.turn)
                        return o
                elif st["made"] >= len(plan) and not st["used"] and g.turn not in st["made_turn"]:
                    o = ability_of(g, f, font, contains="Search")
                    if o:
                        st["used"] = True
                        return o
            return None
        return DEFAULT

    def until(g):
        if st["picks"] and stack_empty(g) and st["after"] is None and len(st["picks"]) >= 3 \
                and not any(c.get("name", "").startswith("Blood") for c in g.mine(1)):
            st["after"] = {"tokens": names(g, 1, "battlefield")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=12)
    found = {"made": st["made"], "picks": st["picks"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Transmutation Font's sacrifice was never asked", found
    problems = []
    second = st["picks"][1] if len(st["picks"]) > 1 else {}
    if any((n or "").startswith("Clue") for n in second.get("offered", [])):
        problems.append(f"after a Clue, the other Clue must be refused: {second}")
    if not any("names must be different" in r for r in (second.get("unavailable") or {}).values()):
        problems.append(f"the other Clue should carry the reason: {second.get('unavailable')}")
    a = st["after"]
    kinds = [t.split(" ")[0] for t in (a or {}).get("tokens", [])]
    if not a or kinds.count("Clue") != 1 or "Blood" in kinds or "Food" in kinds:
        problems.append(f"a Clue, the Blood and the Food sacrificed, one Clue left: {a}")
    return outcome(problems, "Transmutation Font: the second Clue refused with the reason; a Clue, the Blood and "
                             "the Food sacrificed", found)


def same_name():
    sphinx = "Sphinx of the Chimes"
    g = game("same-name", [(I, 38), (sphinx, 1), ("Opt", 20), ("Duress", 1)], [(F, 30), (BEARS, 30)],
             deal(hand=["Opt", "Opt", "Duress", I, I], battlefield=[sphinx, I]), deal())
    st = {"used": False, "picks": [], "hand": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "CostDiscard" and st["used"]:
            st["picks"].append({"prompt": f.get("prompt"), "offered": offered_names(g, f),
                                "unavailable": f.get("unavailable") or {}})
            o = next((o["actionId"] for o in f["options"] if (o.get("label") or "") == "Opt"), None)
            return o
        if seat == 1 and k == "chooseSpellAbilityToPlay" and stack_empty(g) and not st["used"]:
            o = ability_of(g, f, sphinx)
            if o:
                st["used"] = True
                st["hand"] = count(g, 1, "hand")
                return o
            return None
        return DEFAULT

    def until(g):
        if len(st["picks"]) >= 2 and stack_empty(g) and st["after"] is None \
                and count(g, 1, "graveyard", "Opt") >= 2:
            st["after"] = {"hand": count(g, 1, "hand"), "grave_opt": count(g, 1, "graveyard", "Opt")}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"picks": st["picks"], "hand_before": st["hand"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["picks"]:
        return "inconclusive", "Sphinx of the Chimes' discard was never asked", found
    problems = []
    first = st["picks"][0]
    if "Duress" in first.get("offered", []):
        problems.append(f"Duress has no namesake in hand and should not be offered: {first}")
    second = st["picks"][1] if len(st["picks"]) > 1 else {}
    a = st["after"]
    if not a or a["grave_opt"] != 2 or a["hand"] != st["hand"] - 2 + 4:
        problems.append(f"both Opts discarded and four drawn: before {st['hand']}, after {a}")
    return outcome(problems, "Sphinx of the Chimes: only the Opts offered, both discarded, four cards drawn", found)


def cumulative():
    grunt = "J\u00f6tun Grunt"  # Forge's name, with the umlaut
    milled = ["Opt"] * 10
    g = game("cumulative", [(I, 10), (S, 10), (GLIMPSE, 2), ("Opt", 38)], [(P, 30), (grunt, 2), (BEARS, 28)],
             deal(hand=[GLIMPSE], top=milled, battlefield=[I, S]), deal(battlefield=[grunt]))
    st = {"milled": False, "asked": [], "grave": None, "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseTargetsFor":
            return me(f) or DEFAULT
        if seat == 2 and g.turn == 2 and k not in ("chooseSpellAbilityToPlay", "declareAttackers", "declareBlockers"):
            st["asked"].append((k, f.get("prompt"), f.get("mandatory"), [o.get("label") for o in f.get("options", [])][:6]))
            if st["grave"] is None:
                st["grave"] = count(g, 2, "graveyard", owner=1)
            o = next((o["actionId"] for o in f.get("options", []) if o.get("label") == "Alice"), None)
            if o:
                return o
            return DEFAULT
        if seat == 1 and k == "chooseSpellAbilityToPlay" and not st["milled"] and stack_empty(g):
            o = g.option(f, name=GLIMPSE, zone="hand")
            if o:
                st["milled"] = True
                return o
        return DEFAULT

    def until(g):
        if g.turn >= 2 and st["asked"] and stack_empty(g) and st["after"] is None:
            phase = (g.state.get(2) or {}).get("phase") or ""
            if "upkeep" not in phase.lower():
                st["after"] = {"grave": count(g, 2, "graveyard", owner=1), "grunt": bool(g.mine(2, name=grunt))}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=4)
    found = {"asked": st["asked"], "grave_before": st["grave"], "after": st["after"], "stopped": g.stopped_badly(),
             "failed": failed(g)}
    if not st["asked"]:
        return "inconclusive", "Jotun Grunt's upkeep was never asked", found
    problems = []
    cards = [q for q in st["asked"] if q[0] == "chooseCardsForCost"]
    if not cards or not all(q[2] for q in cards):
        # A pass here crashed the match inside the engine (spec 0208):
        # the "no" is at "from whose graveyard?", before it.
        problems.append(f"once a graveyard is chosen, the cards are required (no pass): {cards}")
    a = st["after"]
    if not a or not a["grunt"] or a["grave"] != st["grave"] - 2:
        problems.append(f"two cards from seat 1's graveyard should pay, the Grunt stays: before {st['grave']}, "
                        f"after {a}")
    return outcome(problems, "Jotun Grunt's cumulative upkeep: paid with two cards from the other player's "
                             "graveyard; it stays", found)


def cant_pay_yet():
    herb = "Royal Herbalist"
    g = game("cant-pay-yet", [(P, 30), (herb, 4), ("Opt", 26)], [(F, 30), (BEARS, 30)],
             deal(battlefield=[herb, P, P], cant=[herb]), deal())
    st = {"used": False, "before": None, "after": None, "turn": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 1 and k == "chooseSpellAbilityToPlay" and stack_empty(g):
            if not st["used"]:
                o = ability_of(g, f, herb)
                if o:
                    st["used"] = True
                    st["turn"] = g.turn
                    st["before"] = {"library": library(g, 1), "life": life(g, 1)}
                    return o
            return None
        return DEFAULT

    def until(g):
        if st["used"] and st["after"] is None:
            action1 = (g.state.get(1) or {}).get("action") or {}
            if "can't do this yet" in (action1.get("said") or ""):
                tapped = [c for c in g.mine(1, name=P) if c.get("tapped")]
                action2 = (g.state.get(2) or {}).get("action") or {}
                st["after"] = {"said": action1.get("said"), "cards": [c.get("name") for c in action1.get("cards", [])],
                               "by": action1.get("by"), "tapped": len(tapped), "library": library(g, 1),
                               "life": life(g, 1), "exile": count(g, 1, "exile"),
                               "seat2": action2.get("said")}
        return st["after"] is not None and g.turn > st["turn"]

    g.run(policy, until=until, max_turn=4)
    found = {"before": st["before"], "after": st["after"], "stopped": g.stopped_badly(), "failed": failed(g),
             "turn": g.turn}
    if not st["used"]:
        return "inconclusive", "Royal Herbalist's ability was never offered", found
    problems = []
    a, b = st["after"], st["before"]
    if not a:
        problems.append("no 'Proxic can't do this yet' report reached seat 1")
    else:
        want = "Proxic can't do this yet: "
        if not a["said"].startswith(want) or not a["said"].endswith("Nothing happened, and your {W}{W} is back."):
            problems.append(f"the report's words: {a['said']!r}")
        if a["cards"] != [herb]:
            problems.append(f"the report shows the card: {a['cards']}")
        if a["tapped"] != 0:
            problems.append(f"the {{2}} should be back (the Plains untapped): {a['tapped']} tapped")
        if a["library"] != b["library"] or a["exile"] != 0 or a["life"] != b["life"]:
            problems.append(f"nothing should happen: before {b}, after {a}")
        if a["seat2"] and "can't do this yet" in a["seat2"]:
            problems.append(f"the other player is told nothing: {a['seat2']!r}")
    if g.turn <= (st["turn"] or 0):
        problems.append("the game should go on to the next turn")
    return outcome(problems, "the safety net: Royal Herbalist's ability taken back, the {2} back, nothing exiled, "
                             "the report to seat 1 alone, the game went on", found)


def rd_001():
    flunk = "Mogg Flunkies"
    g = game("rd-001", [(M, 30), (flunk, 4), (BEARS, 26)], [(I, 30), ("Propaganda", 4), ("Opt", 26)],
             deal(battlefield=[flunk, BEARS, M, M, M, M]), deal(battlefield=["Propaganda"]))
    st = {"declared": 0, "taxes": [], "after": None, "restarted": False}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        # Seat 1's first attack, on turn 1 or (seat 2 played first) turn 2.
        if seat == 1 and k == "declareAttackers" and g.turn == st.setdefault("turn", g.turn):
            st["declared"] += 1
            if st["taxes"]:
                # Asked again after the taxes: the declaration started over
                # (Forge's PhaseHandler: the Bears' tax declined left the
                # Flunkies attacking alone, which is illegal). Record the
                # Mountains, then take the Flunkies out and attack with
                # nobody, so the turn goes on.
                if not st["restarted"]:
                    st["restarted"] = True
                    st["at_restart"] = {
                        "tapped": sum(1 for c in g.mine(1, name=M) if c.get("tapped")),
                        "pool": (g.player(1, 1) or {}).get("manaPool"),
                        "options": [o.get("label") for o in f["options"]]}
                if st["declared"] > 12:
                    # A guard: a declaration refused over and over never
                    # ends by itself (no snapshot comes, so no turn limit).
                    st["looped"] = True
                    g.proc.kill()
                    return None
                o = next((o["actionId"] for o in f["options"] if o["actionId"].startswith("unattack:")), None)
                return o
            labels = [o.get("label") or "" for o in f["options"]]
            st.setdefault("labels", labels)
            for name in (flunk, BEARS):
                if name not in st.setdefault("chosen", []):
                    o = next((o["actionId"] for o in f["options"] if (o.get("label") or "").startswith(name)), None)
                    if o:
                        st["chosen"].append(name)
                        return o
            return next((o["actionId"] for o in f["options"] if o["actionId"] in ("attackers:done", "done")),
                        None)
        if seat == 1 and k == "applyManaToCost" and (f.get("about") or {}).get("kind") == "tax":
            creature = (f.get("about") or {}).get("creature")
            st["taxes"].append({"creature": creature, "prompt": f.get("prompt"),
                                "tapped": sum(1 for c in g.mine(1, name=M) if c.get("tapped"))})
            paid_for = [t for t in st["taxes"] if t.get("paid")]
            if creature == flunk and not paid_for:
                st["taxes"][-1]["paid"] = True
                return DEFAULT
            if st["taxes"][-1]["creature"] != flunk and any(t["creature"] == flunk and t.get("paid")
                                                            for t in st["taxes"][:-1]):
                return None
            # Mid-payment of the Flunkies' {2}: keep paying.
            if creature == flunk:
                return DEFAULT
            return None
        return DEFAULT

    def until(g):
        if g.turn == st.get("turn") and st["taxes"] and st["after"] is None:
            step = ((g.state.get(1) or {}).get("phase") or "").lower()
            if step in ("main2", "end_of_turn", "cleanup") or "combat_end" in step:
                st["after"] = {"tapped": sum(1 for c in g.mine(1, name=M) if c.get("tapped")),
                               "attacking": [c.get("name") for c in g.mine(1) if c.get("attacking")],
                               "pool": (g.player(1, 1) or {}).get("manaPool"),
                               "life2": life(g, 2), "step": step}
        if st.get("turn") and g.turn > st["turn"] and st["taxes"] and st["after"] is None:
            st["after"] = {"tapped_turn2": "unknown (turn moved on)", "life2": life(g, 2)}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=3)
    found = {"declared": st["declared"], "labels": st.get("labels"), "chosen": st.get("chosen"),
             "taxes": st["taxes"], "restarted": st["restarted"], "at_restart": st.get("at_restart"), "looped": st.get("looped"),
             "after": st["after"],
             "stopped": g.stopped_badly(), "failed": failed(g)}
    flunk_paid = any(t["creature"] == flunk and t.get("paid") for t in st["taxes"])
    if not st["taxes"] or not flunk_paid or not st["restarted"]:
        return "inconclusive", "the restart case was not reached (the Flunkies' tax first, then the Bears')", found
    a, r = st["after"] or {}, st.get("at_restart") or {}
    problems = []
    if r.get("tapped") != 0 or r.get("pool"):
        problems.append(f"RD-001: when the declaration started over the {{2}} paid for the Flunkies was not given "
                        f"back ({r.get('tapped')} Mountains tapped, pool {r.get('pool')}) -- is forge_patches/0003 "
                        f"applied?")
    if a.get("tapped") != 0 or a.get("attacking") or a.get("pool"):
        problems.append(f"after attacking with nobody: {a} (expected no Mountain tapped, nothing attacking, "
                        f"no mana floating)")
    return outcome(problems, "RD-001 fixed: the attack started over and the {2} paid for the Flunkies came back "
                             "(both Mountains untapped, no mana floating); nobody attacked", found)


def rd_001_block():
    flunk, angel = "Mogg Flunkies", "Archangel of Tithes"
    # Seat 2 attacks with the Archangel (blocking costs {1} per creature
    # while it attacks) and a Bear; seat 1 blocks the Bear with the Flunkies
    # and a Bear. One Mountain: the Flunkies' {1} is paid, the Bear's can't
    # be, so the Bear leaves, the Flunkies would block alone and leave too.
    g = game("rd-001-block", [(M, 30), (flunk, 4), (BEARS, 26)], [(P, 30), (angel, 4), (BEARS, 26)],
             deal(battlefield=[flunk, BEARS, M]), deal(battlefield=[angel, BEARS, P, P]))
    st = {"attacked": False, "blocks": [], "taxes": [], "after": None}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 2 and k == "declareAttackers" and not st["attacked"]:
            if not any(c.get("name") == angel and not c.get("sick") for c in g.mine(2)):
                return None
            ids = [c["id"] for c in g.zone(2, "battlefield", owner=2) if c.get("name") in (angel, BEARS)
                   and not c.get("sick")]
            for cid in ids:
                if cid not in st.setdefault("picked", []):
                    o = next((o["actionId"] for o in f["options"] if o["actionId"] == f"attacker:{cid}"), None)
                    if o:
                        st["picked"].append(cid)
                        return o
            st["attacked"] = True
            st["turn"] = g.turn
            return next((o["actionId"] for o in f["options"] if o["actionId"] in ("attackers:done", "done")), None)
        if seat == 1 and k == "declareBlockers" and st["attacked"] and "declared" not in st:
            # Each blocker is picked ("blocker:<id>"); if asked which
            # attacker it blocks, the Bear (the Archangel flies).
            st["choosing"] = False
            for name in (flunk, BEARS):
                if name in st["blocks"]:
                    continue
                me_ = next((c["id"] for c in g.mine(1, name=name)), None)
                o = next((o["actionId"] for o in f["options"] if o["actionId"] == f"blocker:{me_}"), None)
                if o:
                    st["blocks"].append(name)
                    st["choosing"] = True
                    return o
            st["declared"] = True
            return None
        if seat == 1 and st.get("choosing") and k != "applyManaToCost" and f.get("options"):
            bear2 = next((c["id"] for c in g.zone(2, "battlefield", owner=2) if c.get("name") == BEARS
                          and c.get("attacking")), None)
            o = next((o["actionId"] for o in f["options"] if bear2 and o["actionId"].endswith(bear2)
                      and not o["actionId"].endswith(bear2 + "0")), None)
            st.setdefault("asked", []).append({"kind": k, "ids": [o_["actionId"] for o_ in f["options"]][:8]})
            if o:
                st["choosing"] = False
                return o
        if seat == 1 and k == "applyManaToCost" and (f.get("about") or {}).get("kind") == "tax":
            creature = (f.get("about") or {}).get("creature")
            st["taxes"].append({"creature": creature,
                                "tapped": sum(1 for c in g.mine(1, name=M) if c.get("tapped"))})
            if creature == flunk:
                st["taxes"][-1]["paid"] = True
                return DEFAULT
            return None
        if k in ("declareAttackers", "declareBlockers"):
            return None
        return DEFAULT

    def until(g):
        c = (g.state.get(1) or {}).get("combat")
        if st.get("declared") and st["taxes"] and st["after"] is None:
            step = ((g.state.get(1) or {}).get("phase") or "").lower()
            if c and "blocks" in c and step not in ("combat_declare_attackers",):
                st.setdefault("combat_seen", c.get("blocks"))
            if step in ("combat_damage", "combat_end", "main2", "end_of_turn", "cleanup") \
                    or (st.get("turn") and g.turn > st["turn"]):
                st["after"] = {"tapped": sum(1 for cc in g.mine(1, name=M) if cc.get("tapped")),
                               "blocking": [cc.get("name") for cc in g.mine(1) if cc.get("blocking")],
                               "pool": (g.player(1, 1) or {}).get("manaPool"), "step": step}
        return st["after"] is not None

    g.run(policy, until=until, max_turn=6)
    found = {"blocks": st["blocks"], "asked": st.get("asked"), "taxes": st["taxes"],
             "combat": st.get("combat_seen"), "after": st["after"],
             "stopped": g.stopped_badly(), "failed": failed(g)}
    # The Bear's {1} is declined, or not asked at all once the one Mountain
    # is tapped (Forge does not ask a cost that cannot be paid).
    paid = [t for t in st["taxes"] if t.get("paid")]
    if not paid or st["blocks"] != [flunk, BEARS] or st["after"] is None:
        return "inconclusive", "the block case was not reached (the Flunkies' tax paid, the Bear's declined)", found
    a = st["after"]
    problems = []
    if a.get("blocking"):
        problems.append(f"nothing should block (the Flunkies can't block alone): {a.get('blocking')}")
    if a.get("tapped") != 0 or a.get("pool"):
        problems.append(f"RD-001 blocks: the {{1}} paid for the Flunkies was not given back when they left the block "
                        f"({a.get('tapped')} Mountain tapped, pool {a.get('pool')}) -- is forge_patches/0003 applied?")
    return outcome(problems, "RD-001 blocks fixed: the Flunkies left the block and their {1} came back (the Mountain "
                             "untapped, no mana floating)", found)


SCENARIOS = {
    "top-library": top_library,
    "same-grave": same_grave,
    "top-grave": top_grave,
    "total-eq": total_eq,
    "total-ge": total_ge,
    "symbols": symbols,
    "types": types,
    "shared-type": shared_type,
    "different-names": different_names,
    "same-name": same_name,
    "cumulative": cumulative,
    "cant-pay-yet": cant_pay_yet,
    "rd-001": rd_001,
    "rd-001-block": rd_001_block,
}


def main():
    names_ = ONLY or list(SCENARIOS)
    unknown = [n for n in names_ if n not in SCENARIOS]
    if unknown:
        print(f"unknown scenario(s): {unknown}")
        return 1
    worst = 0
    for name in names_:
        for attempt in range(3):
            status, said, found = SCENARIOS[name]()
            if status != "inconclusive":
                break
        mark = {"ok": "OK", "wrong": "WRONG", "inconclusive": "INCONCLUSIVE"}[status]
        print(f"{mark:13} {name}: {said}")
        if status != "ok":
            print(f"              {found}")
        worst = max(worst, {"ok": 0, "inconclusive": 2, "wrong": 1}[status])
    return 1 if worst == 1 else worst


if __name__ == "__main__":
    sys.exit(main())
