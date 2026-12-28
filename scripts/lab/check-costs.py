"""Unusual costs, paid the way the rules allow. P6-AN, §6.92.

    python -I scripts/lab/check-costs.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is its own small game (Mechanics Lab, Layer B): focused
decks so the card is reached on purpose, a policy that pays the way the
card allows, and a check of the result on the board -- never of the
fact that a question was asked.

  dismember      Phyrexian mana: one Swamp for {1}, 4 life for {B/P}{B/P}
  force-of-will  alternative cost: no lands; exile a blue card, pay 1 life
  delve          Treasure Cruise: graveyard cards exiled pay generic mana
  convoke        Venerated Loxodon: creatures tapped pay, then get counters
  improvise      Reverse Engineer: artifacts tapped pay generic mana
                 (delve, convoke, improvise: and their question is asked only
                 while the card is being cast -- never while Forge only checks
                 whether it can be paid -- and the card is dimmed exactly when
                 lands and those cards together cannot pay it; 2026-11-08)
  affinity       Thoughtcast: artifacts reduce the cost, nothing tapped
  warchief       spec 0058, item 2: with Goblin Warchief out, a Goblin Piker
                 in hand carries costNow {R} and costWhy "Costs {1} less (Goblin
                 Warchief)" on its owner's snapshots -- on their own
                 turn and the other player's -- and none before; never on
                 the other seat's; then it is cast for {R}

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its card.
"""
import copy
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of, play_scenarios, settle  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
# A trace DIRECTORY, or a trace FILE path as CI passes every check one
# (each scenario then writes <file stem>-<scenario>.jsonl beside it).
# Anything else is a scenario name to run alone.
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]
# The Lab's deal (lab.py, protocol/README.md): seat 2 has two lands and a
# Bear on its second turn, every game -- something to aim at.
BEARS_DEAL = {"hand": ["Forest"] * 3 + ["Grizzly Bears"] * 4, "top": ["Forest", "Grizzly Bears", "Forest"]}


def game(name, seat1, seat2=BEARS, hand=None, top=None):
    """`hand` / `top`: seat 1's deal -- the scenario's moment on the first
    game, not when the shuffle allows (CI 2026-11-08). The INCONCLUSIVE
    branches stay as the safety net."""
    deal = {}
    if hand or top:
        deal[1] = {"hand": hand or [], "top": top or []}
    if seat2 is BEARS:
        deal[2] = BEARS_DEAL
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"costs-{name}.jsonl")
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


def seat2_bears(g, frame):
    """Seat 2: lands, then Grizzly Bears -- something to aim at."""
    if frame.get("kind") == "chooseSpellAbilityToPlay":
        return g.play_land(frame) or (g.option(frame, name="Grizzly Bears")
                                      if len(g.untapped_lands(2)) >= 2 else None)
    return DEFAULT


def cast(g, frame, name, contains=None):
    return g.option(frame, name=name, zone="hand", contains=contains, land=False)


def graveyard(g, seat, name=None):
    return g.zone(seat, "graveyard", owner=seat, name=name)


class Asks:
    """Convoke, improvise and delve questions belong to a spell being CAST.

    Forge asks them while only checking a cost too (can it be paid? what
    does it cost now?); the worker must answer those itself (CHECKING),
    and count what the cards could pay. Before that fix Venerated
    Loxodon in hand asked "tap a creature for Convoke" twice before every
    priority, and Treasure Cruise about ten delve questions (2026-11-08).

    `casting` is set by the policy when it casts the card and cleared when
    the card's questions are done; a question outside that is a stray.
    `offered` records, at each priority that offers the card, whether
    Forge called it payable and whether the board could pay it.
    """

    def __init__(self):
        self.casting = False
        self.strays = []
        self.offers = []

    def stray(self, f):
        self.strays.append(f.get("prompt"))

    def offered(self, g, f, action_id, could):
        if action_id:
            o = next(o for o in f["options"] if o["actionId"] == action_id)
            self.offers.append({"payable": o.get("payable", True), "could": could})

    def problems(self, card):
        out = []
        if self.strays:
            out.append(f"{len(self.strays)} {card} question(s) asked with nothing being cast: {self.strays[:2]}")
        wrong = [o for o in self.offers if o["payable"] != o["could"]]
        if wrong:
            out.append(f"{card} dimmed wrongly at {len(wrong)} of {len(self.offers)} offers: {wrong[:3]}")
        return out

    def both_seen(self):
        """Both kinds of offer seen -- or the dimming was not tested. Not
        seeing both is the shuffle's doing (CI 2026-11-08: improvise only
        ever affordable), so it is inconclusive (one more game), never
        WRONG."""
        return any(o["could"] for o in self.offers) and not all(o["could"] for o in self.offers)


def until_both(base, asks):
    """[base] -- the scenario's own "done" -- and then on until the card has
    been offered both payable and not (a copy offered right after the cast,
    the lands tapped, is the usual unaffordable one). The board is measured
    as it was when [base] first held: `frozen` keeps that snapshot, put
    back after the game (CI 2026-11-08: Reverse Engineer drawn only once
    already affordable, so its dimming was never seen)."""
    frozen = {}

    def until(g):
        if "state" not in frozen and base(g):
            frozen["state"] = copy.deepcopy(g.state)
        return "state" in frozen and asks.both_seen()

    def restore(g):
        if "state" in frozen:
            g.state = frozen["state"]

    return until, restore


def untapped(cards):
    return [c for c in cards if not c.get("tapped")]


# --- the scenarios ----------------------------------------------------------


def dismember():
    g = game("dismember", [("Swamp", 30), ("Dismember", 30)],
             hand=["Swamp"] * 4 + ["Dismember"] * 3)
    done = {"cast": False, "life_before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            if not g.mine(1, name="Swamp"):
                return g.play_land(f)
            bears = [c for c in g.zone(1, "battlefield", owner=2, name="Grizzly Bears")]
            if bears and not done["cast"] and len(g.untapped_lands(1)) == 1:
                # Only once it is really offered: a hand of Swamps offers
                # nothing, and counting that as a cast once made the check
                # read discarded copies as a resolved Dismember (2026-10-21).
                o = cast(g, f, "Dismember")
                if o:
                    done["cast"], done["life_before"] = True, g.player(1, 1).get("life")
                    done["card"] = card_of(o)
                    done["bears_before"] = len(graveyard(g, 2, "Grizzly Bears"))
                return o
            return None
        if kind == "applyManaToCost":
            # Life for both Phyrexian symbols first; then the Swamp for {1}.
            life = [o for o in f["options"] if o["actionId"] == "mana:life:phyrexian"]
            return life[0]["actionId"] if life else f["options"][0]["actionId"]
        return DEFAULT

    # Until the creature is dead, or a turn later: it dies to state-based
    # actions AFTER Dismember resolves, which is a later snapshot.
    done["turn"] = None

    def resolved(g):
        return any(c["id"] == done.get("card") for c in graveyard(g, 1, "Dismember"))

    def until(g):
        if done["cast"] and resolved(g):
            if done["turn"] is None:
                done["turn"] = g.turn
                done["swamps_tapped"] = [c.get("tapped") for c in g.mine(1, name="Swamp")]
            return len(graveyard(g, 2, "Grizzly Bears")) > done["bears_before"] or g.turn > done["turn"] + 1
        return False

    g.run(policy, until=until, max_turn=24)
    found = {"life_before": done["life_before"], "life_after": g.player(1, 1).get("life"),
             "bears_dead": len(graveyard(g, 2, "Grizzly Bears")) - done.get("bears_before", 0),
             "dismember_resolved": resolved(g),
             "swamps_tapped": done.get("swamps_tapped")}
    if not done["cast"]:
        return "inconclusive", "Dismember was never cast", found
    problems = []
    if not found["dismember_resolved"]:
        problems.append("Dismember never resolved")
    if found["bears_dead"] < 1:
        problems.append("the creature did not die to -5/-5")
    if found["swamps_tapped"] != [True]:
        problems.append(f"one Swamp should have paid the {{1}}: tapped {found['swamps_tapped']}")
    if found["life_before"] - found["life_after"] != 4:
        problems.append(f"4 life should have paid {{B/P}}{{B/P}}: {found['life_before']} -> {found['life_after']}")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "{1}{B/P}{B/P} paid with one Swamp and 4 life; the creature died", found)


def force_of_will():
    # Seat 1 has no lands at all: only the alternative cost can cast it.
    g = game("force-of-will", [("Force of Will", 60)])
    done = {"cast": False, "life_before": None, "bears_cast": False}

    def policy(g, f):
        kind = f.get("kind")
        if f["authorisedSeat"] == 2:
            if kind == "chooseSpellAbilityToPlay":
                bears = g.option(f, name="Grizzly Bears", zone="hand", land=False)
                if bears and len(g.untapped_lands(2)) >= 2 and not done["bears_cast"]:
                    done["bears_cast"] = True
                    return bears
                return g.play_land(f)
            return DEFAULT
        if kind == "chooseSpellAbilityToPlay":
            # A stack entry carries Forge's description, not a name.
            on_stack = [c for c in g.state.get(1, {}).get("stack", []) if "Grizzly Bears" in str(c)]
            if on_stack and not done["cast"]:
                alt = [o for o in f["options"] if "Force of Will" in o["label"] and "life" in o["label"].lower()]
                if alt:
                    # P7-S: the alternative cost CAN be paid (a blue card, 1
                    # life) with no lands, so that offer is not dimmed; the
                    # mana cost cannot, so that one is.
                    done["alt_payable"] = alt[0].get("payable", True)
                    normal = [o for o in f["options"] if "Force of Will" in o["label"] and o not in alt]
                    done["mana_payable"] = [o.get("payable", True) for o in normal]
                    done["cast"], done["life_before"] = True, g.player(1, 1).get("life")
                    done["fow_in_grave"] = len(graveyard(g, 1, "Force of Will"))
                    return alt[0]["actionId"]
            return None
        if kind == "CostExile" and f["options"]:
            return f["options"][0]["actionId"]  # the blue card to exile
        return DEFAULT

    # Discards put copies in the graveyard first: wait for ONE MORE than
    # were there when it was cast.
    g.run(policy, until=lambda g: done["cast"]
          and len(graveyard(g, 1, "Force of Will")) > done.get("fow_in_grave", 99)
          and not g.state.get(1, {}).get("stack"), max_turn=24)
    exiled = [c for c in g.zone(1, "exile", owner=1) if c.get("name") == "Force of Will"]
    found = {"bears_cast": done["bears_cast"], "fow_cast": done["cast"],
             "bears_countered": bool(g.zone(1, "graveyard", owner=2, name="Grizzly Bears")),
             "bears_on_battlefield": bool(g.zone(1, "battlefield", owner=2, name="Grizzly Bears")),
             "life": (done["life_before"], g.player(1, 1).get("life")), "exiled": len(exiled),
             "lands": len(g.mine(1, name=None)),
             "alt_payable": done.get("alt_payable"), "mana_payable": done.get("mana_payable")}
    if not done["cast"]:
        return "inconclusive", "Force of Will's alternative cost was never offered against a spell", found
    problems = []
    if not found["bears_countered"] or found["bears_on_battlefield"]:
        problems.append("Grizzly Bears was not countered")
    if found["life"][0] - found["life"][1] != 1:
        problems.append(f"the alternative cost is 1 life: {found['life']}")
    if found["alt_payable"] is not True:
        problems.append("the alternative cost can be paid with no lands, so it must not be dimmed (P7-S)")
    if not found["mana_payable"]:
        problems.append("the mana cost was never offered beside it, so its dimming was not seen (P7-S)")
    if any(found["mana_payable"] or []):
        problems.append(f"with no lands the mana cost cannot be paid, so it is dimmed: {found['mana_payable']}")
    if found["exiled"] < 1:
        problems.append("no blue card was exiled to pay")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "cast with no mana: a blue card exiled and 1 life paid, and the spell was countered", found)


def delve():
    # Four Islands in hand, played on turns 1-7 (Cruise offered, not yet
    # affordable); from turn 11 each draw past seven is discarded, so the
    # graveyard holds four by turn 17 and the Cruise is affordable.
    g = game("delve", [("Island", 24), ("Treasure Cruise", 36)],
             hand=["Island"] * 4 + ["Treasure Cruise"] * 3, top=["Treasure Cruise"] * 12)
    done = {"cast": False, "before": None, "delved": 0}
    asks = Asks()

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            asks.casting = False
            o = cast(g, f, "Treasure Cruise")
            # {7}{U}: an Island for {U}; Islands and graveyard cards for the {7}.
            islands = len(g.untapped_lands(1))
            asks.offered(g, f, o, islands >= 1 and islands + min(len(graveyard(g, 1)), 7) >= 8)
            if len(g.mine(1, name="Island")) < 4:
                return g.play_land(f)
            if o and not done["cast"] and len(graveyard(g, 1)) >= 4 and len(g.untapped_lands(1)) >= 4:
                done["cast"] = True
                asks.casting = True
                done["before"] = {"grave": len(graveyard(g, 1)), "hand": g.player(1, 1).get("handCount"),
                                  "exile": len(g.zone(1, "exile", owner=1)),
                                  "cruise": len(graveyard(g, 1, "Treasure Cruise"))}
                return o
            return None
        if kind == "chooseEntitiesForEffect" and "Delve" in (f.get("prompt") or ""):
            if not asks.casting:
                asks.stray(f)
                return None
            if done["delved"] < 4 and f["options"]:
                done["delved"] += 1
                # Forge asks one card at a time, up to min({7}, graveyard).
                asks.casting = done["delved"] < min(7, done["before"]["grave"])
                return f["options"][0]["actionId"]
            asks.casting = False
            return None
        return DEFAULT

    until, restore = until_both(lambda g: done["cast"]
                                and len(g.zone(1, "exile", owner=1)) > done["before"]["exile"]
                                and not g.state.get(1, {}).get("stack"), asks)
    g.run(policy, until=until, max_turn=40)
    restore(g)
    found = {"before": done["before"], "delved": done["delved"],
             "islands_tapped": sum(1 for c in g.mine(1, name="Island") if c.get("tapped")),
             "after": {"grave": len(graveyard(g, 1)), "hand": g.player(1, 1).get("handCount"),
                       "exile": len(g.zone(1, "exile", owner=1))}}
    found["strays"], found["offers"] = asks.strays, asks.offers
    if not done["cast"]:
        return settle(asks.problems("delve"), "", found, "the graveyard never held four cards with four Islands up")
    b, a = found["before"], found["after"]
    problems = asks.problems("delve")
    if not problems and not asks.both_seen():
        return "inconclusive", f"delve was never offered both payable and not: {asks.offers[:6]}", found
    if found["islands_tapped"] != 4:
        problems.append(f"four Islands should have paid the rest: {found['islands_tapped']} tapped")
    if done["delved"] != 4:
        problems.append(f"delve was offered {done['delved']} times, not 4")
    if a["exile"] - b["exile"] != 4:
        problems.append(f"4 graveyard cards should be in exile: {b['exile']} -> {a['exile']}")
    # Hand: -1 (Cruise cast) +3 drawn.
    if a["hand"] - b["hand"] != 2:
        problems.append(f"Treasure Cruise draws three: hand {b['hand']} -> {a['hand']}")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "four graveyard cards exiled for {4} of {7}{U}, four Islands paid the rest, three drawn; no delve question while not casting, dimmed only when unaffordable", found)


def discard_spare(f, spare):
    """At hand size, a spare land goes first, not the card under test."""
    o = next((o["actionId"] for o in f["options"] if spare in o["label"]), None)
    return o or f["options"][0]["actionId"]


def cast_again(g, card):
    """Not yet cast, or Forge undid the cast (the card is back in hand)."""
    return card is None or any(c["id"] == card for c in g.zone(1, "hand", owner=1))


def convoke():
    # Turn 1: Plains, Lions (the Loxodon offered, unaffordable); turn 3:
    # Plains, two Lions; turn 5: two Plains and three Lions pay {4}{W}.
    g = game("convoke", [("Plains", 24), ("Savannah Lions", 18), ("Venerated Loxodon", 18)],
             hand=["Plains", "Plains", "Plains"] + ["Savannah Lions"] * 3 + ["Venerated Loxodon"],
             top=["Plains"] * 6)
    done = {"card": None, "tapped": []}
    asks = Asks()

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            asks.casting = False
            lions = g.mine(1, name="Savannah Lions")
            o = cast(g, f, "Venerated Loxodon")
            # {4}{W}: every untapped Plains or Lion pays one of it.
            asks.offered(g, f, o, len(g.untapped_lands(1)) + len(untapped(lions)) >= 5)
            if len(g.mine(1, name="Plains")) < 2:
                land = g.play_land(f)
                if land:
                    return land
            if o and len(lions) >= 3 and cast_again(g, done["card"]) and len(g.untapped_lands(1)) >= 2:
                done["card"], done["tapped"] = card_of(o), []
                done["could_tap"] = min(5, len(untapped(g.mine(1, name=None))) - len(g.untapped_lands(1)))
                asks.casting = True
                return o
            if len(lions) < 3 and g.untapped_lands(1):
                return cast(g, f, "Savannah Lions")
            return None
        if kind == "chooseCardsForConvokeOrImprovise":
            if not asks.casting:
                asks.stray(f)
                return None
            lions = [o for o in f["options"] if any(c["id"] == card_of(o["actionId"])
                                                    for c in g.mine(1, name="Savannah Lions"))]
            if lions and len(done["tapped"]) < 3:
                done["tapped"].append(card_of(lions[0]["actionId"]))
                # Forge asks one at a time, up to min({5}, untapped creatures).
                asks.casting = len(done["tapped"]) < done["could_tap"]
                return lions[0]["actionId"]
            asks.casting = False
            return None
        if kind == "chooseCardsToDiscardToMaximumHandSize":
            return discard_spare(f, "Plains")
        return DEFAULT

    until, restore = until_both(lambda g: done["card"] and any(c["id"] == done["card"] for c in g.mine(1))
                                and not g.state.get(1, {}).get("stack"), asks)
    g.run(policy, until=until, max_turn=40)
    restore(g)
    lions = {c["id"]: c for c in g.mine(1, name="Savannah Lions")}
    found = {"convoked": done["tapped"], "loxodon": any(c["id"] == done["card"] for c in g.mine(1)),
             "lions": {i: {"tapped": c.get("tapped"), "counters": c.get("counters")} for i, c in lions.items()}}
    found["strays"], found["offers"] = asks.strays, asks.offers
    if not done["card"]:
        return settle(asks.problems("convoke"), "", found, "never had three Lions and two Plains")
    problems = asks.problems("convoke")
    if not problems and not asks.both_seen():
        return "inconclusive", f"convoke was never offered both payable and not: {asks.offers[:6]}", found
    if not found["loxodon"]:
        problems.append("Venerated Loxodon did not resolve")
    if len(done["tapped"]) != 3:
        problems.append(f"three creatures should have convoked: {done['tapped']}")
    for cid in done["tapped"]:
        lion = lions.get(cid, {})
        if not lion.get("tapped"):
            problems.append(f"{cid} convoked but is untapped")
        if "P1P1" not in str(lion.get("counters")) and "+1/+1" not in str(lion.get("counters")):
            problems.append(f"{cid} convoked but got no +1/+1 counter: {lion.get('counters')}")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "three creatures tapped to convoke {4}{W}, each then got its +1/+1 counter; no convoke question while not casting, dimmed only when unaffordable", found)


def improvise():
    # Turn 1: three Ornithopters and an Island -- Reverse Engineer offered,
    # not affordable; turn 3: the second Island makes it affordable.
    g = game("improvise", [("Island", 20), ("Ornithopter", 20), ("Reverse Engineer", 20)],
             hand=["Island"] * 3 + ["Ornithopter"] * 3 + ["Reverse Engineer"], top=["Island"] * 6)
    done = {"card": None, "tapped": [], "hand_before": None}
    asks = Asks()

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            asks.casting = False
            thopters = g.mine(1, name="Ornithopter")
            islands = len(g.untapped_lands(1))
            # {3}{U}{U}: Islands for {U}{U}; Islands and artifacts for the {3}.
            asks.offered(g, f, cast(g, f, "Reverse Engineer"),
                         islands >= 2 and islands + min(len(untapped(thopters)), 3) >= 5)
            if len(thopters) < 3:
                o = cast(g, f, "Ornithopter")
                if o:
                    return o
            if len(g.mine(1, name="Island")) < 2:
                return g.play_land(f)
            o = cast(g, f, "Reverse Engineer")
            if o and len(thopters) >= 3 and cast_again(g, done["card"]) and len(g.untapped_lands(1)) >= 2:
                done["card"], done["tapped"] = card_of(o), []
                done["hand_before"] = g.player(1, 1).get("handCount")
                # Forge asks one at a time, up to min({5}, untapped artifacts).
                done["could_tap"] = min(5, len(untapped(thopters)))
                asks.casting = True
                return o
            return None
        if kind == "chooseCardsForConvokeOrImprovise":
            if not asks.casting:
                asks.stray(f)
                return None
            if f["options"] and len(done["tapped"]) < 3:
                done["tapped"].append(card_of(f["options"][0]["actionId"]))
                asks.casting = len(done["tapped"]) < done["could_tap"]
                return f["options"][0]["actionId"]
            asks.casting = False
            return None
        if kind == "chooseCardsToDiscardToMaximumHandSize":
            return discard_spare(f, "Island")
        return DEFAULT

    # The copy that was cast, not any copy: a discarded one is in the
    # graveyard too.
    resolved = lambda g: any(c["id"] == done["card"] for c in graveyard(g, 1))  # noqa: E731
    until, restore = until_both(lambda g: done["card"] and resolved(g)
                                and not g.state.get(1, {}).get("stack"), asks)
    g.run(policy, until=until, max_turn=28)
    restore(g)
    thopters = {c["id"]: c.get("tapped") for c in g.mine(1, name="Ornithopter")}
    found = {"improvised": done["tapped"], "thopters_tapped": thopters,
             "hand": (done["hand_before"], g.player(1, 1).get("handCount")),
             "resolved": bool(done["card"] and resolved(g))}
    found["strays"], found["offers"] = asks.strays, asks.offers
    if not done["card"]:
        return settle(asks.problems("improvise"), "", found, "never had three Ornithopters and two Islands")
    problems = asks.problems("improvise")
    if not problems and not asks.both_seen():
        return "inconclusive", f"improvise was never offered both payable and not: {asks.offers[:6]}", found
    if not found["resolved"]:
        problems.append("Reverse Engineer did not resolve")
    if len(done["tapped"]) != 3 or not all(thopters.get(c) for c in done["tapped"]):
        problems.append(f"three artifacts should have been tapped to improvise: {found}")
    if found["hand"][1] - found["hand"][0] != 2:
        problems.append(f"Reverse Engineer draws three: hand {found['hand']}")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "three artifacts tapped for {3}, two Islands for {U}{U}, three cards drawn; no improvise question while not casting, dimmed only when unaffordable", found)


def affinity():
    # Half Ornithopters: four of them is the whole setup, and at a third
    # of the deck a CI run once drew only three in eighteen turns.
    g = game("affinity", [("Island", 15), ("Ornithopter", 30), ("Thoughtcast", 15)],
             hand=["Island", "Island"] + ["Ornithopter"] * 4 + ["Thoughtcast"], top=["Island"] * 4)
    done = {"card": None, "hand_before": None}

    def policy(g, f):
        if f["authorisedSeat"] == 2:
            return seat2_bears(g, f)
        kind = f.get("kind")
        if kind == "chooseSpellAbilityToPlay":
            thopters = g.mine(1, name="Ornithopter")
            if len(thopters) < 4:
                o = cast(g, f, "Ornithopter")
                if o:
                    return o
            if not g.mine(1, name="Island"):
                return g.play_land(f)
            o = cast(g, f, "Thoughtcast")
            if o and len(thopters) >= 4 and cast_again(g, done["card"]) and g.untapped_lands(1):
                done["card"], done["hand_before"] = card_of(o), g.player(1, 1).get("handCount")
                return o
            return None
        if kind == "chooseCardsForConvokeOrImprovise":
            return None  # affinity is not improvise: nothing is tapped
        if kind == "chooseCardsToDiscardToMaximumHandSize":
            return discard_spare(f, "Island")
        return DEFAULT

    # The copy that was cast, not any copy: a discarded one is in the
    # graveyard too.
    resolved = lambda g: any(c["id"] == done["card"] for c in graveyard(g, 1))  # noqa: E731
    g.run(policy, until=lambda g: done["card"] and resolved(g)
          and not g.state.get(1, {}).get("stack"), max_turn=36)
    done["cast"] = bool(done["card"])
    found = {"resolved": bool(done["card"] and resolved(g)),
             "hand": (done["hand_before"], g.player(1, 1).get("handCount")),
             "islands": len(g.mine(1, name="Island")),
             "thopters_tapped": [c.get("tapped") for c in g.mine(1, name="Ornithopter")],
             "turn": g.turn, "stopped": g.stopped_badly()}
    if not done["cast"]:
        return "inconclusive", "never had four Ornithopters and an Island", found
    problems = []
    if not found["resolved"]:
        problems.append("Thoughtcast did not resolve -- {4}{U} reduced by four artifacts is {U}")
    if found["hand"][1] - found["hand"][0] != 1:
        problems.append(f"Thoughtcast draws two: hand {found['hand']}")
    if any(found["thopters_tapped"]):
        problems.append("affinity tapped artifacts; it only counts them")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "{4}{U} cost {U} with four artifacts out, none tapped; two cards drawn", found)


def warchief():
    """Spec 0058, item 2: a reduced cost rides on every snapshot of the owner's hand."""
    g = game("warchief", [("Mountain", 24), ("Goblin Warchief", 18), ("Goblin Piker", 18)],
             hand=["Mountain"] * 4 + ["Goblin Warchief", "Goblin Piker", "Goblin Piker"], top=["Mountain"] * 4)
    st = {"before": None, "mine": None, "theirs_turn": None, "leak": False, "cast": None}

    def pikers(seat=1):
        return [c for c in g.zone(1, "hand") if c.get("name") == "Goblin Piker"] if seat == 1 else []

    def policy(g, f):
        seat, kind = f["authorisedSeat"], f.get("kind")
        chiefs = g.mine(1, name="Goblin Warchief")
        # Hidden information: seat 2 never sees seat 1's hand, costs or not.
        if any(c.get("costNow") for c in (g.state.get(2, {}).get("otherHands") or [])):
            st["leak"] = True
        if seat == 2:
            if chiefs and pikers() and st["theirs_turn"] is None and g.state.get(1, {}).get("activeSeat") == 2:
                st["theirs_turn"] = pikers()[0]
            return seat2_bears(g, f)
        if kind != "chooseSpellAbilityToPlay":
            return DEFAULT
        if not chiefs and pikers() and st["before"] is None:
            st["before"] = pikers()[0]
        if chiefs and pikers() and st["mine"] is None:
            st["mine"] = pikers()[0]
        land = g.play_land(f)
        if land:
            return land
        if not chiefs and len(g.untapped_lands(1)) >= 3:
            o = cast(g, f, "Goblin Warchief")
            if o:
                return o
        if chiefs and st["theirs_turn"] is not None and st["cast"] is None:
            o = cast(g, f, "Goblin Piker")
            if o and len(g.untapped_lands(1)) >= 1:
                st["cast"] = card_of(o)
                return o
        return None

    def until(g):
        return st["cast"] and any(c["id"] == st["cast"] for c in g.mine(1, name="Goblin Piker"))

    g.run(policy, until=until, max_turn=24)
    found = {k: st[k] for k in st} | {"stopped": g.stopped_badly()}
    problems = ["seat 2 was sent a cost for a card in seat 1's hand"] if st["leak"] else []
    if st["mine"] is None or st["theirs_turn"] is None:
        return settle(problems, "", found, "never had a Goblin Warchief out and a Goblin Piker in hand")
    for when in ("mine", "theirs_turn"):
        c = st[when]
        if c.get("costNow") != "{R}" or c.get("costWhy") != "Costs {1} less (Goblin Warchief)":
            problems.append(f"{when}: Piker should cost {{R}} because of the Warchief: {c}")
    if st["before"] is None:
        problems.append("the Piker in hand before the Warchief was never seen, so there is no printed cost to compare")
    elif st["before"].get("costNow"):
        problems.append(f"before the Warchief the Piker costs what it says: {st['before']}")
    if st["cast"] is None or not until(g):
        problems.append("the Piker was not cast for {R}")
    return ("wrong", "; ".join(problems), found) if problems else \
        ("ok", "Goblin Piker: costNow {R}, 'Costs {1} less (Goblin Warchief)' on both turns; cast for {R}", found)


SCENARIOS = {"dismember": dismember, "force-of-will": force_of_will, "delve": delve,
             "convoke": convoke, "improvise": improvise, "affinity": affinity, "warchief": warchief}

if __name__ == "__main__":
    play_scenarios(SCENARIOS, ONLY, show=600)
