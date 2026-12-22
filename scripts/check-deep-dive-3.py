"""Spec 0236: the game bugs found at Gate 9, each made to happen in a real game and fixed.

    python -I scripts/check-deep-dive-3.py <worker.jar> <res-root> <trace.jsonl | trace-dir> [scenario...]

Every scenario states the CORRECT behaviour (card text, CR, HID-001); each one the spec
calls confirmed failed on the worker before it. Judged by lab.play_scenarios (exit
0 OK, 1 wrong or the moment still never reached after one more game). One trace per game, beside
the one named (CI's Lab list: deep-dive-3), and d26's board in d26.json there. Those in NOT_PLAYED
run only when named.
"""
import json
import os
import sys
import threading
import time
import uuid

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lab  # noqa: E402
from lab import DEFAULT, HOLD, Game  # noqa: E402

JAR, RES, TRACES = sys.argv[1], sys.argv[2], sys.argv[3]
STEM = "dd3"
if TRACES.endswith(".jsonl"):
    TRACES, STEM = os.path.dirname(TRACES) or ".", os.path.basename(TRACES)[: -len(".jsonl")]
# Not played unless named, with why.
NOT_PLAYED = {
    "e11_revealed_then_face_down": "never reaches its moment",
    "e1_watched_spam": "8,219 spectators never broke the old worker: proves nothing",
}
ONLY = sys.argv[4:]
lab.SILENCE_S = 40  # a hung worker ends the scenario, never the run
PLAY = "chooseSpellAbilityToPlay"
BOLT, F, I, M, S, P = "Lightning Bolt", "Forest", "Island", "Mountain", "Swamp", "Plains"
OUT, EVID = {}, {}


def deck(deal, fill):
    counts = {}
    for zone in ("hand", "top", "battlefield"):
        for name in deal.get(zone, []):
            counts[name] = counts.get(name, 0) + 1
    counts[fill] = counts.get(fill, 0) + max(1, 60 - sum(counts.values()))
    return list(counts.items())


class Sc:
    """A game whose steps are (seat, predicate(g, f), answer), each used once, in order."""

    def __init__(self, name, d1, d2=None, fill1=I, fill2=I, first=1, extra2=(), side1=None, side2=None):
        d2 = d2 or {}
        self.name, self.first, self.st = name, first, {}
        self.steps, self.any, self.qs = [], [], []
        self.g = Game(deck(d1, fill1), deck(d2, fill2) + list(extra2), jar=JAR, res=RES,
                      trace=os.path.join(TRACES, f"{STEM}-{name}.jsonl"), deal={1: d1, 2: d2},
                      sideboards={n: x for n, x in ((1, side1), (2, side2)) if x})
        self.g.press_done = False

    def cast(self, seat, card, zone="hand", contains=None, when=lambda g: True):
        def find(g, f):
            return g.option(f, name=card, zone=zone, contains=contains, land=False)
        self.steps.append((seat, lambda g, f: f["kind"] == PLAY and when(g) and find(g, f), find))

    def on(self, seat, kind, answer, when=lambda g, f: True):
        self.steps.append((seat, lambda g, f: f["kind"] == kind and when(g, f), answer))

    def always(self, seat, kind, answer, when=lambda g, f: True):
        self.any.append((seat, lambda g, f: f["kind"] == kind and when(g, f), answer))

    def policy(self, g, f):
        seat = f["authorisedSeat"]
        self.qs.append({k: f.get(k) for k in ("authorisedSeat", "kind", "prompt", "mandatory")}
                       | {"options": [(o["actionId"], o.get("label"), o.get("payable")) for o in f["options"]]})
        if f["kind"] == "chooseStartingPlayer":
            want = "start:play" if seat == self.first else "start:draw"
            return next((o["actionId"] for o in f["options"] if o["actionId"] == want), DEFAULT)
        for s, pred, ans in self.any:
            if s == seat and pred(g, f):
                return ans(g, f) if callable(ans) else ans
        if self.steps:
            s, pred, ans = self.steps[0]
            if s == seat and pred(g, f):
                self.steps.pop(0)
                return ans(g, f) if callable(ans) else ans
        return None if f["kind"] == PLAY else DEFAULT

    def run(self, until=lambda g: False, max_turn=6):
        self.g.run(self.policy, until=until, max_turn=max_turn)
        return self.g

    def tail(self, n=6):
        return [(q["kind"], q["prompt"], q["mandatory"]) for q in self.qs][-n:]


def main_phase(g):
    return "MAIN1" in str((g.state.get(1) or {}).get("phase"))


def opt(word):
    """The first option whose label holds [word]."""
    return lambda g, f: next((o["actionId"] for o in f["options"] if word in (o.get("label") or "")), DEFAULT)


def names(g, seat, zone):
    return sorted(c.get("name", "?") for c in g.mine(seat, zone))


def scenario(fn):
    OUT[fn.__name__] = fn
    return fn


def lands(name, n):
    return [name] * n


# --- E3: conceding while the attack or block is not legal (CR 104.3a) ---------------------

def conceded(name, s, conceder):
    g = s.run(max_turn=3)
    took = round(time.time() - s.st.get("at", time.time()), 1)
    EVID[name] = {"ended": g.ended, "error": g.error, "seconds": took, "questions": s.st.get("n")}
    if "at" not in s.st:
        return "INCONCLUSIVE", "the moment never came"
    if not g.ended:
        return "WRONG", f"seat {conceder} conceded and no GAME_ENDED in {took} s: {g.error}"
    return "OK", f"the game ended {took} s after the concession"


def concede_attack(name, creature):
    s = Sc(name, {"battlefield": [creature]})

    def ans(g, f):
        if "at" not in s.st:
            g.concede(1)
            s.st["at"] = time.time()
        return HOLD
    s.always(1, "declareAttackers", ans)
    return conceded(name, s, 1)


@scenario
def e3_attack_must_attack():
    return concede_attack("e3_attack_must_attack", "Juggernaut")


@scenario
def e3_attack_control():
    """The control: an attack that is legal with nothing chosen."""
    return concede_attack("e3_attack_control", "Grizzly Bears")


def menace(name, conceder):
    s = Sc(name, {"battlefield": ["Boggart Brute"]}, {"battlefield": ["Grizzly Bears", "Grizzly Bears"]})
    s.st["n"] = 0
    s.on(1, "declareAttackers", opt("Boggart Brute"))

    def blocks(g, f):
        s.st["n"] += 1
        if s.st["n"] == 1:
            return f["options"][0]["actionId"]
        if "at" not in s.st:
            g.concede(conceder)
            s.st["at"] = time.time()
        return HOLD
    s.always(2, "declareBlockers", blocks)
    return conceded(name, s, conceder)


@scenario
def e3_block_menace_self():
    return menace("e3_block_menace_self", 2)


@scenario
def e3_block_menace_other():
    """The ATTACKER concedes while the other player has one blocker on a menace creature."""
    return menace("e3_block_menace_other", 1)


# --- E4: Cancel at "which spell do you exile?" --------------------------------------------

@scenario
def e4_nivmagus_cancel():
    s = Sc("e4", {"battlefield": ["Nivmagus Elemental", M], "hand": [BOLT]}, fill1=M)
    s.cast(1, BOLT)
    s.on(1, "chooseTargetsFor", opt("Bob"))
    s.cast(1, "Nivmagus Elemental", zone="battlefield")

    def cancel(g, f):
        s.st["q"] = {k: f.get(k) for k in ("kind", "prompt", "mandatory")}
        return None
    s.any.append((1, lambda g, f: "ExileFromStack" in f["kind"], cancel))
    g = s.run(until=lambda g: g.player(1, 2).get("life") == 17, max_turn=2)
    EVID["e4"] = {"question": s.st.get("q"), "ended": g.ended, "error": g.error, "last": s.tail()}
    if "q" not in s.st:
        return "INCONCLUSIVE", f"never asked which spell: {s.tail()}"
    if g.stopped_badly():
        return "WRONG", g.stopped_badly()
    return ("OK", "backed out; the Bolt resolved") if g.player(1, 2).get("life") == 17 else ("WRONG", "the Bolt never resolved")


@scenario
def e4_dragons_approach_decline():
    """Backing out of Dragon's Approach's exile with all four chosen. Its own exile, from the
    stack, is no question since spec 0243: it is named in the title with the four."""
    d = "Dragon's Approach"
    s = Sc("e4_dragon", {"battlefield": lands(M, 15), "hand": [d] * 5}, fill1=M)
    for _ in range(5):
        s.cast(1, d)
    routine = (PLAY, "applyManaToCost", "declareAttackers", "mulliganKeepHand", "chooseCardsToDiscardToMaximumHandSize")

    def seen(g, f):
        if f["kind"] != "CostExile":
            return f["options"][0]["actionId"] if f["options"] else None
        s.st.setdefault("qs", []).append((f.get("about") or {}).get("title"))
        chosen = any(o["actionId"] == "cost:done" for o in f["options"])
        s.st["backed"] = s.st.get("backed") or chosen
        return None if chosen else f["options"][0]["actionId"]
    s.any.append((1, lambda g, f: f["kind"] not in routine, seen))
    g = s.run(until=lambda g: g.turn >= 2, max_turn=3)
    exiled, left = names(g, 1, "exile"), names(g, 1, "graveyard")
    EVID["e4_dragon"] = {"questions": s.st.get("qs"), "exile": exiled, "graveyard": left, "ended": g.ended, "error": g.error}
    if g.stopped_badly():
        return "WRONG", g.stopped_badly()
    if not s.st.get("backed"):
        return "INCONCLUSIVE", "never had four chosen: " + str(s.st.get("qs"))
    if exiled or left.count(d) != 5:
        return "WRONG", f"backed out, yet exile {exiled}, graveyard {left}"
    if s.st["qs"][0] != "Exile Dragon's Approach and which 4 cards named Dragon's Approach from your graveyard?":
        return "WRONG", f"asked {s.st['qs'][0]!r}"
    return "OK", "backed out with four chosen: all five in the graveyard"


# --- E6: "you must pay" costs (CR 118.12) --------------------------------------------------

def declined(name, s, kinds, done, max_turn, mark=lambda g, f: True, limit=3):
    """Say no to every question of [kinds] that [mark] accepts ([limit] times)."""
    def no(g, f):
        s.st["no"] = s.st.get("no", 0) + 1
        s.st.setdefault("q", []).append((f["kind"], f.get("prompt"), f.get("mandatory")))
        return None if s.st["no"] <= limit else DEFAULT
    s.any.insert(0, (1, lambda g, f: f["kind"] in kinds and mark(g, f), no))
    g = s.run(until=done, max_turn=max_turn)
    EVID[name] = {"asked": s.st.get("q"), "noes": s.st.get("no", 0), "refused": g.refused, "ended": g.ended,
                  "error": g.error, "last": s.tail(), "field": names(g, 1, "battlefield"),
                  "graveyard": names(g, 1, "graveyard"), "hand": names(g, 1, "hand"),
                  "bobHand": len(g.mine(2, "hand"))}
    return g


@scenario
def e6_standstill():
    s = Sc("e6_standstill", {"battlefield": ["Standstill"], "hand": ["Ornithopter"]})
    s.cast(1, "Ornithopter")
    g = declined("e6_standstill", s, {"confirmPayment"}, lambda g: g.mine(1, "battlefield", "Ornithopter"), 2)
    if not g.mine(1, "battlefield", "Ornithopter"):
        return "INCONCLUSIVE", "Ornithopter never resolved"
    if g.mine(1, "battlefield", "Standstill"):
        return "WRONG", f"its controller said no: Standstill stayed, the opponent holds {len(g.mine(2, 'hand'))} cards"
    return "OK", "Standstill was sacrificed"


@scenario
def e6_plague_boiler():
    s = Sc("e6_boiler", {"battlefield": ["Plague Boiler"] + lands(F, 6) + lands(S, 6)}, fill1=F)
    for _ in range(3):
        s.cast(1, "Plague Boiler", zone="battlefield")

    def mana(g, f):
        more = len(g.untapped_lands(1, S)) >= len(g.untapped_lands(1, F))
        return next((o["actionId"] for o in f["options"] if o.get("label") == (S if more else F)), f["options"][0]["actionId"])
    s.always(1, "applyManaToCost", mana)
    s.any.append((1, lambda g, f: f["kind"] != PLAY and any((o.get("label") or "").startswith(("Put", "Add"))
                                                           for o in f["options"]),
                  lambda g, f: next(o["actionId"] for o in f["options"] if (o.get("label") or "").startswith(("Put", "Add")))))
    g = declined("e6_boiler", s, {"confirmPayment"}, lambda g: g.turn >= 2, 2)
    if not s.st.get("no"):
        return ("OK", "sacrificed, no question") if not g.mine(1, "battlefield", "Plague Boiler") else ("INCONCLUSIVE", "no third counter")
    return "WRONG", f"could say no {s.st['no']} time(s)"


@scenario
def e6_dark_depths():
    s = Sc("e6_depths", {"battlefield": ["Dark Depths", "Vampire Hexmage"]}, fill1=S)
    s.any.append((1, lambda g, f: f["kind"] == "chooseTargetsFor", opt("Dark Depths")))
    g = declined("e6_depths", s, {"confirmPayment"}, lambda g: g.turn >= 2, 2,
                 mark=lambda g, f: "Dark Depths" in (f.get("prompt") or ""))
    if not s.st.get("no"):
        return ("OK", "no question") if g.mine(1, "battlefield", "Marit Lage") else ("INCONCLUSIVE", "not reached")
    return "WRONG", f"could say no {s.st['no']} time(s); asked again each time"


@scenario
def e6_energy_rampager():
    s = Sc("e6_energy", {"battlefield": lands(F, 2), "hand": ["Attune with Aether", "Greenbelt Rampager"]}, fill1=F)
    s.cast(1, "Attune with Aether")
    s.cast(1, "Greenbelt Rampager")
    g = declined("e6_energy", s, {"confirmPayment"}, lambda g: g.turn >= 2, 2)
    EVID["e6_energy"]["player"] = g.player(1, 1)
    if not s.st.get("no"):
        return ("OK", "paid with no question") if g.mine(1, "battlefield", "Greenbelt Rampager") else ("INCONCLUSIVE", "not reached")
    return "WRONG", f"could refuse the 2 energy it had; Rampager back in hand: {'Greenbelt Rampager' in names(g, 1, 'hand')}"


@scenario
def e6_exile_egon():
    egon = "Egon, God of Death"
    s = Sc("e6_exile", {"battlefield": lands(S, 4), "hand": [egon, "Corpse Churn"]}, fill1=S)
    s.g.deal[1]["battlefield"] += [S, S]
    s.cast(1, "Corpse Churn")
    s.cast(1, egon)
    s.any.append((1, lambda g, f: f["kind"] == "chooseSingleEntityForEffect", lambda g, f: None))
    g = declined("e6_exile", s, {"chooseCardsForCost", "CostExile", "confirmPayment"},
                 lambda g: g.turn >= 4, 4, mark=lambda g, f: g.turn >= 3)
    if s.st.get("no") and egon not in names(g, 1, "battlefield"):
        return "WRONG", f"refused the exile with cards to exile ({names(g, 1, 'graveyard')}); Egon was sacrificed for a card"
    if s.st.get("no"):
        return "OK", "a no was not accepted"
    return "INCONCLUSIVE", f"never asked: {s.tail()}"


@scenario
def e6_tap_yotia():
    s = Sc("e6_tap", {"battlefield": lands(M, 2) + ["Ornithopter", "Memnite"], "hand": ["Yotia Declares War"]},
           {"battlefield": ["Grizzly Bears"]}, fill1=M)
    s.cast(1, "Yotia Declares War")
    s.any.append((1, lambda g, f: f["kind"] in ("chooseNumber", "chooseNumberForEffect", "chooseNumberFor", "announceRequirements")
                  or "hapter" in (f.get("prompt") or ""),
                  lambda g, f: next((o["actionId"] for o in f["options"] if "2" in (o.get("label") or "")), f["options"][-1]["actionId"])))
    g = declined("e6_tap", s, {"CostTapType", "confirmPayment"}, lambda g: g.turn >= 2, 2)
    if not s.st.get("no"):
        return "INCONCLUSIVE", f"the tap was never asked: {s.tail()}"
    # The Lab answers a mandatory question with its default when told no.
    asked = [q["mandatory"] for q in s.qs if q["kind"] in ("CostTapType", "confirmPayment")]
    return ("OK", "a no was not accepted") if g.refused or all(asked) else ("WRONG", f"could say no after choosing the number: {s.st['q']}")


# --- E7: Cancel with enough picked (Cancel = "pass" never pays) ----------------------------

def picks_one_then(s, kind, then):
    def pick(g, f):
        s.st["n"] = s.st.get("n", 0) + 1
        s.st.setdefault("q", []).append((f.get("prompt"), f.get("mandatory"), [o.get("label") for o in f["options"]]))
        return f["options"][0]["actionId"] if s.st["n"] == 1 else then
    s.always(1, kind, pick)


@scenario
def e7_crew_cancel():
    s = Sc("e7_crew", {"battlefield": ["Smuggler's Copter", "Grizzly Bears", "Grizzly Bears"]})
    s.cast(1, "Smuggler's Copter", zone="battlefield", contains="rew")
    picks_one_then(s, "CostTapType", None)

    def until(g):
        s.st.setdefault("tapped", set()).update(c["name"] for c in g.mine(1) if c.get("tapped") and g.turn == 1)
        s.st.setdefault("stack", set()).update(c.get("name") for c in g.state.get(1, {}).get("stack") or [])
        return g.turn >= 2
    g = s.run(until=until, max_turn=2)
    EVID["e7_crew"] = {"questions": s.st.get("q"), "tapped": s.st["tapped"], "stack": s.st["stack"], "error": g.error}
    if s.st.get("n", 0) < 2:
        return "INCONCLUSIVE", f"no second question: {s.tail()}"
    return ("WRONG", f"Cancel paid: tapped {s.st['tapped']}, went on the stack: {s.st['stack']}") \
        if s.st["tapped"] or s.st["stack"] else ("OK", "backed out")


@scenario
def e7_crew_last_candidate():
    """Decision 37: picking the last creature there is must still wait for Done."""
    s = Sc("e7_last", {"battlefield": ["Smuggler's Copter", "Grizzly Bears", "Grizzly Bears"]})
    s.cast(1, "Smuggler's Copter", zone="battlefield", contains="rew")
    picks_one_then(s, "CostTapType", None)
    s.run(until=lambda g: g.turn >= 2, max_turn=2)
    if not s.st.get("n"):
        return "INCONCLUSIVE", "never asked"
    return ("WRONG", "paid at once with no Done") if s.st["n"] == 1 else ("OK", "waited for Done")


@scenario
def e7_evidence_cancel():
    fat = "Colossal Dreadmaw"
    s = Sc("e7_evidence", {"battlefield": lands(I, 1) + lands(F, 4), "hand": ["Dream Twist", "Vitu-Ghazi Inspector"],
                           "top": [fat] * 3}, fill1=F)
    s.cast(1, "Dream Twist")
    s.on(1, "chooseTargetsFor", opt("Alice"))
    s.cast(1, "Vitu-Ghazi Inspector", when=lambda g: len(g.mine(1, "graveyard")) >= 4)
    picks_one_then(s, "CostCollectEvidence", None)

    def extra(g, f):
        done = next((o["actionId"] for o in f["options"] if "done" in o["actionId"].lower()), None)
        if s.st.get("opt"):
            return done
        s.st["opt"] = True
        return next((o["actionId"] for o in f["options"] if o["actionId"] != done), None)
    s.any.append((1, lambda g, f: "ptionalCost" in f["kind"], extra))
    g = s.run(until=lambda g: g.turn >= 2 or bool(g.mine(1, "exile")), max_turn=2)
    EVID["e7_evidence"] = {"questions": s.st.get("q"), "exile": names(g, 1, "exile"), "hand": names(g, 1, "hand"),
                           "last": s.tail(12)}
    if s.st.get("n", 0) < 2:
        return "INCONCLUSIVE", f"no second question: {s.tail(8)}"
    return ("WRONG", f"Cancel paid: exiled {names(g, 1, 'exile')}") if g.mine(1, "exile") else ("OK", "backed out")


# --- Spec 0236, the card defects found at Gate 9 (H-cards.md) -------------------------------

def offers_of(g, f, seat):
    """The names of the other player's cards a priority question offers [seat] something on."""
    theirs = {c["id"]: c.get("name") for c in g.zone(seat, "battlefield", owner=3 - seat)}
    return [theirs[o["objectId"]] for o in f["options"] if o.get("objectId") in theirs]


def outside(name, card, hand=()):
    """CR 724.4: cards outside the game are the controlled player's alone to see."""
    bob = {"battlefield": lands(F, 3) + lands(P, 2), "hand": [card, *hand]}
    s = Sc(name, {"battlefield": ["Mindslaver"] + lands(M, 4)}, bob, fill1=M, fill2=P,
           side2=[("Savannah Lions", 1), ("Isamaru, Hound of Konda", 1)])
    s.cast(1, "Mindslaver", zone="battlefield")
    s.on(1, "chooseTargetsFor", opt("Bob"))
    s.cast(1, card)
    seen = s.st.setdefault("seen", set())
    s.any.append((1, lambda g, f: seen.update(c for c in ("Savannah Lions", "Isamaru, Hound of Konda")
                                              if c in json.dumps(f)) or False, None))
    g = s.run(until=lambda g: g.turn >= 3, max_turn=3)
    in_play = [c for c in names(g, 2, "battlefield") if c == card]
    EVID[name] = {"seen": sorted(seen), "play": names(g, 2, "battlefield"), "hand": names(g, 2, "hand"), "last": s.tail(12)}
    if not in_play:
        return "INCONCLUSIVE", f"Alice never cast {card}: {s.tail(8)}"
    everything = json.dumps(g.state.get(1))
    if seen or "Isamaru" in everything or "Savannah Lions" in everything:
        return "WRONG", f"Alice is shown Bob's sideboard: {sorted(seen)}"
    return "OK", "nothing from Bob's sideboard reached Alice"


@scenario
def outside_arbiter():
    return outside("outside_arbiter", "Wizened Arbiter")


@scenario
def outside_huntmaster():
    return outside("outside_huntmaster", "Grizzled Huntmaster", ["Grizzly Bears"])


@scenario
def outside_own():
    """The control: nobody controls Alice, so her own Wizened Arbiter offers her sideboard."""
    s = Sc("outside_own", {"battlefield": lands(P, 2), "hand": ["Wizened Arbiter"]}, fill1=P, side1=[("Savannah Lions", 1)])
    s.cast(1, "Wizened Arbiter")
    s.run(until=lambda g: g.turn >= 2, max_turn=2)
    return ("OK", "offered") if any("Savannah Lions" in str(q["options"]) for q in s.qs) else ("WRONG", "never offered")


def others(name, card, d2, then, cost_lands=4, want=1, extra=(), hand=()):
    """Alice, not its controller, may use [card]'s ability (CR 602.2; the printed "only your opponents")."""
    s = Sc(name, {"battlefield": lands(M, cost_lands) + list(extra), "hand": list(hand)}, {"battlefield": [card, *d2]}, fill1=M)
    s.st["others"], s.st["phases"], s.st["bob"] = set(), set(), 0

    def look(g, f):
        if f["kind"] == PLAY:
            found = offers_of(g, f, f["authorisedSeat"])
            s.st["others"].update(x for x in found if x != card)
            s.st["bob"] += f["authorisedSeat"] == 2 and any(card == c.get("name") for c in g.mine(2, "battlefield")
                                                            for o in f["options"] if o.get("objectId") == c["id"])
        return False
    for seat in (1, 2):
        s.any.append((seat, look, None))
    return then(s)


@scenario
def others_clergy():
    """Only opponents may use it: Alice pays {1}, then her Doom Blade destroys Clergy of the Holy Nimbus."""
    def then(s):
        s.cast(1, "Clergy of the Holy Nimbus", zone="battlefield")
        s.cast(1, "Doom Blade", when=lambda g: not g.state[1].get("stack"))
        s.on(1, "chooseTargetsFor", opt("Clergy"))
        g = s.run(until=lambda g: g.turn >= 2, max_turn=2)
        if s.st["others"] or s.st["bob"]:
            return "WRONG", f"offered wrongly: {s.st['others']}, its controller {s.st['bob']} times"
        dead = "Clergy of the Holy Nimbus" in names(g, 2, "graveyard")
        return ("OK", "used, and it was destroyed") if dead else ("WRONG", f"still alive: {s.tail()}")
    return others("others_clergy", "Clergy of the Holy Nimbus", ["Prodigal Sorcerer", "Serrated Arrows"], then, 2,
                  extra=lands(S, 2), hand=["Doom Blade"])


@scenario
def others_knight():
    def then(s):
        s.cast(1, "Knight of the Holy Nimbus", zone="battlefield")
        s.cast(1, "Doom Blade", when=lambda g: not g.state[1].get("stack"))
        s.on(1, "chooseTargetsFor", opt("Knight"))
        g = s.run(until=lambda g: g.turn >= 2, max_turn=2)
        if s.st["others"] or s.st["bob"]:
            return "WRONG", f"offered wrongly: {s.st['others']}, its controller {s.st['bob']} times"
        return ("OK", "used, and it was destroyed") if "Knight of the Holy Nimbus" in names(g, 2, "graveyard") \
            else ("WRONG", f"still alive: {s.tail()}")
    return others("others_knight", "Knight of the Holy Nimbus", ["Prodigal Sorcerer"], then, 3,
                  extra=lands(S, 2), hand=["Doom Blade"])


@scenario
def others_goat():
    """Oft-Nabbed Goat: Alice draws and takes it; then Bob may take it back on his turn."""
    def then(s):
        s.cast(1, "Oft-Nabbed Goat", zone="battlefield")
        s.cast(2, "Oft-Nabbed Goat", zone="battlefield")
        g = s.run(until=lambda g: g.turn >= 3, max_turn=3)
        if s.st["others"]:
            return "WRONG", f"offered wrongly: {s.st['others']}"
        got = [c for c in g.mine(2, "battlefield") if c.get("name") == "Oft-Nabbed Goat"]
        ok = got and got[0].get("toughness") == 3 and not s.steps
        return ("OK", "each took it in turn") if ok else ("WRONG", f"left {len(s.steps)}, Bob's Goat {got}")
    return others("others_goat", "Oft-Nabbed Goat", ["Prodigal Sorcerer", *lands(S, 2)], then, 1)


@scenario
def others_lightning_storm():
    """Any player may discard a land to it while it is on the stack: Bob does, at Alice's Storm."""
    s = Sc("others_storm", {"battlefield": lands(M, 3), "hand": ["Lightning Storm"]}, {"hand": lands(I, 4)}, fill1=M)
    s.cast(1, "Lightning Storm")
    s.on(1, "chooseTargetsFor", opt("Bob"))
    s.steps.append((2, lambda g, f: f["kind"] == PLAY and g.option(f, name="Lightning Storm"),
                    lambda g, f: g.option(f, name="Lightning Storm")))
    s.on(2, "CostDiscard", lambda g, f: f["options"][0]["actionId"])
    g = s.run(until=lambda g: g.turn >= 2, max_turn=2)
    life = next(p["life"] for p in g.state[1]["players"] if p["seat"] == 2)
    if s.steps:
        return "WRONG", f"Bob was never offered it: {s.tail()}"
    return ("OK", f"Bob used it; Bob is at {life}") if life != 20 or g.mine(2, "graveyard") else ("WRONG", "nothing happened")


@scenario
def others_pace():
    """With one stops rule, an ability of the opponent's permanent stops nobody but at their own main phases."""
    where = {}
    for card in ("Leonin Arbiter", "Grizzly Bears"):
        s = Sc("pace_" + card.split()[0], {"battlefield": ["Darksteel Citadel", "Darksteel Citadel"]}, {"battlefield": [card]},
               fill1=I)
        s.g.stops = {1: True, 2: True}
        asked = where.setdefault(card, set())

        def look(g, f):
            if f["kind"] == PLAY and f["authorisedSeat"] == 1:
                now = g.state[1]
                asked.add((now.get("turn"), now.get("phase")))
            return False
        s.any.append((1, look, None))
        s.run(until=lambda g: g.turn >= 6, max_turn=6)
    more = sorted(where["Leonin Arbiter"] - where["Grizzly Bears"], key=str)
    EVID["others_pace"] = {k: sorted(v, key=str) for k, v in where.items()} | {"more": more}
    bad = [w for w in more if not (w[0] % 2 == 1 and str(w[1]).startswith("MAIN"))]
    return ("WRONG", f"also stops at {bad}") if bad else ("OK", f"only at her own main phases besides: {more}")


@scenario
def coolness_order():
    """Rainbow Dash starting over asks nothing: her badges are a number, not cards in an order."""
    crow = "Storm Crow"
    s = Sc("coolness", {"battlefield": ["Rainbow Dash"] + [crow] * 5}, fill1=P)
    s.st["hand"] = []
    s.any.append((1, lambda g, f: f["kind"] == "declareAttackers" and g.turn == 1 and f["options"]
                  and any(o["actionId"].startswith("all") or "All attack" in (o.get("label") or "") for o in f["options"]),
                  lambda g, f: next(o["actionId"] for o in f["options"] if "All attack" in (o.get("label") or ""))))
    s.cast(1, "Rainbow Dash", zone="battlefield", when=lambda g: g.turn == 3)
    g = s.run(until=lambda g: g.turn >= 4, max_turn=4)
    asked = [q for q in s.qs if q["kind"] == "orderMoveToZoneList"]
    drew = len(g.mine(1, "hand"))
    if s.steps:
        return "INCONCLUSIVE", "she was never tapped"
    return ("WRONG", f"asked {len(asked)} order questions") if asked else ("OK", f"nothing asked; hand {drew}")


# --- D-26: "Yes to both" and the card's other trigger --------------------------------------

@scenario
def d26_two_triggers():
    """Dire Undercurrents, blue and black creature then a blue one in answer: what the page is told
    (kept in tr/d26.json for triggers.test.ts). Two draws with a discard between them."""
    s = Sc("d26", {"battlefield": ["Dire Undercurrents"] + lands(I, 3) + lands(S, 4),
                   "hand": ["Dimir Guildmage", "Brineborn Cutthroat"]}, fill1=I)
    s.cast(1, "Dimir Guildmage")
    s.cast(1, "Brineborn Cutthroat", when=lambda g: len(g.state[1].get("stack") or []) == 2)
    s.always(1, "chooseTargetsFor", opt("Alice"))
    got = s.st["got"] = []

    def order(g, f):
        # The discard resolves first, then the draw: one of each between the two draws.
        return next((o["actionId"] for o in f["options"] if "discard" in (o.get("label") or "").lower()), DEFAULT)
    s.always(1, "orderSimultaneousAbilities", order)

    def confirm(g, f):
        got.append({"decision": f, "stack": g.state[1].get("stack")})
        return f["options"][0]["actionId"]
    s.always(1, "confirmTrigger", confirm)
    s.run(until=lambda g: g.turn >= 2 or len(got) >= 3, max_turn=2)
    with open(os.path.join(TRACES, "d26.json"), "w", encoding="utf-8") as out:
        json.dump(got, out, indent=1)
    if len(got) < 3:
        return "INCONCLUSIVE", f"{len(got)} questions: {s.tail(12)}"
    effects = [(x["decision"].get("about") or {}).get("effect") for x in got]
    if "discard" not in (effects[1] or ""):
        return "INCONCLUSIVE", f"not a discard between two draws: {effects}"
    return "OK", str([((x["decision"].get("about") or {}).get("effect"), len(x["stack"])) for x in got])


# --- E16: wording slips, each seen in a real game ------------------------------------------

def told(name, d1, d2, play, good, bad=(), always=(), fills=(S, S), turns=2):
    """Play [play] (steps of Sc); [good] must be sent to somebody, [bad] to nobody."""
    s = Sc(name, d1, d2, fill1=fills[0], fill2=fills[1])
    play(s)
    for seat, kind, pick in always:
        s.always(seat, kind, pick)
    s.run(until=lambda g: g.turn >= turns, max_turn=turns)
    heard = []

    def walk(x):
        if isinstance(x, str):
            heard.append(x)
        elif isinstance(x, list):
            # A play-log line: words, cards and players in turn.
            heard.append("".join(p if isinstance(p, str) else str(p.get("name") or p.get("player") or "")
                                 for p in x if isinstance(p, (str, dict))))
            for y in x:
                walk(y)
        elif isinstance(x, dict):
            for y in x.values():
                walk(y)
    with open(os.path.join(TRACES, f"{STEM}-{name}.jsonl"), encoding="utf-8") as lines:
        for line in lines:
            one = json.loads(line)
            if one["dir"] == "in":
                walk(one["frame"])
    missing = [x for x in good if not any(x in h for h in heard)]
    wrong = [x for x in bad if any(x in h for h in heard)]
    EVID[name] = {"missing": missing, "wrong": wrong, "last": s.tail(10),
                  "heard": sorted({h for h in heard if h.endswith(".") and (" Alice" in h or "Bob" in h or "You " in h)})[:60]}
    if s.steps:
        return "INCONCLUSIVE", f"{len(s.steps)} steps left: {s.tail()}"
    return ("OK", "; ".join(good)) if not missing and not wrong else ("WRONG", f"missing {missing}, said {wrong}")


@scenario
def e16_thought_erasure():
    """Bob discards; Alice, not Bob, surveils."""
    def play(s):
        s.cast(1, "Thought Erasure")
        s.on(1, "chooseTargetsFor", opt("Bob"))
    return told("e16_erasure", {"battlefield": [I, S], "hand": ["Thought Erasure"]}, {"hand": ["Grizzly Bears"] * 7}, play,
                ["Alice surveilled 1"], ["Bob surveilled", "You surveilled"])


@scenario
def e16_duress_exiled():
    """With Rest in Peace the chosen card is exiled, and was chosen all the same."""
    def play(s):
        s.cast(1, "Duress")
        s.on(1, "chooseTargetsFor", opt("Bob"))
    return told("e16_duress", {"battlefield": [S, "Rest in Peace"], "hand": ["Duress"]}, {"hand": ["Dark Ritual"] + [S] * 6}, play,
                ["and chose Dark Ritual"], ["chose nothing"])


@scenario
def e16_time_stop():
    """Time Stop ends the turn: the spells are exiled, none was countered."""
    def play(s):
        s.cast(1, "Lightning Bolt")
        s.on(1, "chooseTargetsFor", opt("Bob"))
        s.cast(2, "Time Stop", when=lambda g: g.state[2].get("stack"))
    return told("e16_time_stop", {"battlefield": [M], "hand": ["Lightning Bolt"]}, {"battlefield": [I] * 6, "hand": ["Time Stop"]},
                play, ["exiled Lightning Bolt"], ["countered"])


@scenario
def e16_all_graveyards():
    """Relic of Progenitus empties both graveyards: not only Alice's, not only Bob's."""
    def play(s):
        for seat in (1, 2):
            s.cast(seat, "Lightning Bolt")
            s.on(seat, "chooseTargetsFor", opt("Alice"))
        s.cast(1, "Relic of Progenitus", zone="battlefield", contains="xile all",
               when=lambda g: not g.state[1].get("stack") and g.mine(1, "graveyard") and g.mine(2, "graveyard"))
    return told("e16_relic", {"battlefield": [M, M, "Relic of Progenitus"], "hand": ["Lightning Bolt"]},
                {"battlefield": [M], "hand": ["Lightning Bolt"]}, play, ["from both graveyards"])


@scenario
def e16_borrowed_twice():
    """Act of Treason, then (after it ended) Control Magic: the mark names what holds it now."""
    def play(s):
        s.cast(1, "Act of Treason")
        s.on(1, "chooseTargetsFor", opt("Grizzly Bears"))
        s.cast(1, "Control Magic", when=lambda g: g.turn == 3)
        s.on(1, "chooseTargetsFor", opt("Grizzly Bears"))
        s.any.append((1, lambda g, f: s.st.update(bear=[c.get("borrowed") for c in g.mine(1, "battlefield")
                                                         if c.get("name") == "Grizzly Bears"] or s.st.get("bear"),
                                                  all=s.st.get("all", []) + [c for c in g.state[1]["battlefield"]
                                                                             if c.get("name") == "Grizzly Bears"][:1])
                      or False, None))
        s.g.stops = {1: True}
        play.s = s
    got = told("e16_borrowed", {"battlefield": [M] * 3 + [I] * 4, "hand": ["Act of Treason", "Control Magic"]},
               {"battlefield": ["Grizzly Bears"]}, play, [], turns=4)
    last = play.s.st.get("all", [{}])[-1].get("states") or play.s.st["all"][-1]
    EVID["e16_borrowed"]["card"] = last
    if got[0] != "OK":
        return got
    text = json.dumps(last)
    return ("OK", "names Control Magic") if "Control Magic" in text and "Act of Treason" not in text else ("WRONG", text[:400])


# --- E8: life paid, then Cancel (CR 601.2h: no partial payments) ---------------------------

@scenario
def e8_fetch_cancel():
    """Spec 0243 (Decision 106, S3 C): one window for the whole cost, and Cancel there has paid nothing."""
    s = Sc("e8", {"battlefield": ["Polluted Delta"]})
    s.cast(1, "Polluted Delta", zone="battlefield")

    def pay(g, f):
        about = f.get("about") or {}
        s.st.setdefault("q", []).append((f.get("prompt"), about.get("act")))
        return None
    s.always(1, "confirmPayment", pay)

    def until(g):
        if g.turn == 1:
            s.st["life"] = g.player(1, 1).get("life")
            s.st["delta"] = [c.get("tapped") for c in g.mine(1, "battlefield", "Polluted Delta")]
        return g.turn >= 2
    g = s.run(until=until, max_turn=2)
    EVID["e8"] = {"questions": s.st.get("q"), "life": s.st.get("life"), "deltaTapped": s.st.get("delta"), "refused": g.refused}
    if not s.st.get("q"):
        return "INCONCLUSIVE", "never asked to pay"
    if s.st["q"] != [("Pay 1 life and sacrifice Polluted Delta?", "Pay both")]:
        return "WRONG", f"asked {s.st['q']}"
    if s.st["life"] != 20 or s.st["delta"] != [False]:
        return "WRONG", f"cancelled, yet life {s.st['life']} and Delta tapped {s.st['delta']}"
    return "OK", "asked once; after Cancel life 20, Delta there and untapped"


# --- E9: ways to pay (CR 605.3a) -----------------------------------------------------------

def paying(name, d1, card, want, fill, pre=None):
    """Cast [card] on turn 1; while paying, take the first option that holds [want], if any."""
    s = Sc(name, d1, fill1=fill)
    if pre:
        pre(s)
    s.st["pay"] = []

    def offered(g, f):
        o = g.option(f, name=card, zone="hand", land=False)
        row = next(x for x in f["options"] if x["actionId"] == o)
        s.st["offer"] = {k: row.get(k) for k in ("label", "payable")}
        return o
    s.on(1, PLAY, offered, when=lambda g, f: main_phase(g) and bool(g.option(f, name=card, zone="hand", land=False)))

    def pay(g, f):
        labels = [(o["actionId"], o.get("label")) for o in f["options"]]
        s.st["pay"].append(labels)
        return next((a for a, b in labels if want in (b or "") or want in a), labels[0][0])
    s.any.append((1, lambda g, f: f["kind"] == "applyManaToCost" and "offer" in s.st, pay))

    def until(g):
        if g.turn == 1:
            s.st["life"] = g.player(1, 1).get("life")
        return g.turn >= 2
    g = s.run(until=until, max_turn=2)
    EVID[name] = {"offer": s.st.get("offer"), "payQuestions": s.st["pay"], "field": names(g, 1, "battlefield"),
                  "graveyard": names(g, 1, "graveyard"), "hand": names(g, 1, "hand"), "life": s.st.get("life"),
                  "error": g.error, "ended": g.ended,
                  "playOptions": [q["options"] for q in s.qs if q["kind"] == PLAY and q["authorisedSeat"] == 1][:6]}
    return s, EVID[name]


def spirit(name, guide, bear, land, big):
    s, e = paying(name, {"battlefield": [land], "hand": [guide, bear] + [big] * 5}, bear, guide, land)
    if not s.st.get("offer"):
        return "INCONCLUSIVE", f"{bear} not offered with one land and a Spirit Guide"
    if bear in e["field"]:
        return "OK", "the Spirit Guide paid"
    return "WRONG", f"{bear} offered ({s.st['offer']}); the Spirit Guide never offered while paying; the cast came undone"


@scenario
def e9_elvish_spirit_guide():
    return spirit("e9_esg", "Elvish Spirit Guide", "Grizzly Bears", F, "Colossal Dreadmaw")


@scenario
def e9_simian_spirit_guide():
    return spirit("e9_ssg", "Simian Spirit Guide", "Goblin Piker", M, "Shivan Dragon")


@scenario
def e9_spirit_guide_first():
    """The way round it: exile the Spirit Guide first, then cast with the floating mana."""
    s, e = paying("e9_first", {"battlefield": [F], "hand": ["Elvish Spirit Guide", "Grizzly Bears"] + ["Colossal Dreadmaw"] * 5},
                  "Grizzly Bears", "pool", F, pre=lambda s: s.cast(1, "Elvish Spirit Guide", contains="Add {G}", when=main_phase))
    return ("OK", "floating mana first works") if "Grizzly Bears" in e["field"] else \
        ("WRONG", "not even by making the mana first")


@scenario
def e9_channel():
    s, e = paying("e9_channel", {"battlefield": lands(F, 2), "hand": ["Channel", "Ornithopter of Paradise"] + ["Colossal Dreadmaw"] * 5},
                  "Ornithopter of Paradise", "Channel", F, pre=lambda s: s.cast(1, "Channel"))
    if not s.st.get("offer"):
        return "INCONCLUSIVE", "the 2-mana artifact was not offered after Channel"
    return ("OK", "Channel paid") if "Ornithopter of Paradise" in e["field"] else \
        ("WRONG", f"offered ({s.st['offer']}); Channel never offered while paying")


@scenario
def e9_restricted_floating():
    s, e = paying("e9_floating", {"battlefield": ["Ancient Ziggurat", M], "hand": [BOLT] + ["Shivan Dragon"] * 6},
                  BOLT, "pool", M, pre=lambda s: s.cast(1, "Ancient Ziggurat", zone="battlefield", when=main_phase))
    stuck = [r for r in s.st["pay"] if any("pool" in a for a, _ in r)]
    if not s.st.get("offer"):
        return "INCONCLUSIVE", "Bolt not offered"
    if not s.st["pay"]:
        return "INCONCLUSIVE", "no payment question"
    if not stuck:
        return "OK", "creature-only mana not offered for a Bolt"
    return "WRONG", f"creature-only mana offered for a Bolt; clicking it did nothing {len(stuck)} time(s) ({e['error'] or e['ended']})"


@scenario
def e9_krrik():
    s, e = paying("e9_krrik", {"battlefield": ["K'rrik, Son of Yawgmoth", S], "hand": ["Dark Ritual"]
                               + ["Colossal Dreadmaw"] * 6}, "Dark Ritual", "life", S)
    if not s.st.get("offer"):
        return "INCONCLUSIVE", "Dark Ritual not offered"
    return ("OK", "2 life offered") if any("life" in (b or "") for r in e["payQuestions"] for _, b in r) else \
        ("WRONG", f"2 life never offered for {{B}}: {e['payQuestions']}")


@scenario
def e9_krrik_no_land():
    s, e = paying("e9_krrik0", {"battlefield": ["K'rrik, Son of Yawgmoth"], "hand": ["Dark Ritual"]
                                + ["Colossal Dreadmaw"] * 6}, "Dark Ritual", "life", "Wastes")
    if not s.st.get("offer"):
        return "WRONG", "not offered at all, though K'rrik lets 2 life pay for {B}"
    if s.st["offer"].get("payable") is False:
        return "WRONG", "offered, but marked as if it could not be paid"
    return ("OK", "cast for life") if e["life"] == 18 else ("WRONG", f"offered ({s.st['offer']}) but not payable; life {e['life']}")


# --- E10: several cards discarded at once, graveyard order matters (CR 404.3) --------------

def discard(name, d1, card, fill, want):
    s = Sc(name, d1, fill1=fill)
    s.cast(1, card, zone="battlefield")

    def order(g, f):
        s.st["order"] = s.st.get("order", 0) + 1
        return f["options"][-1]["actionId"]
    s.always(1, "orderMoveToZoneList", order)
    g = s.run(until=lambda g: len(g.mine(1, "graveyard")) >= want or g.turn >= 2, max_turn=2)
    EVID[name] = {"graveyard": [c.get("name") for c in g.mine(1, "graveyard")], "orderQuestions": s.st.get("order", 0),
                  "last": s.tail()}
    if len(g.mine(1, "graveyard")) < want:
        return "INCONCLUSIVE", f"nothing was discarded: {s.tail()}"
    return ("OK", "asked for the order") if s.st.get("order") else \
        ("WRONG", "cards discarded together with no order question, in a deck where graveyard order matters")


@scenario
def e10_discard_hand():
    return discard("e10_hand", {"battlefield": ["Lion's Eye Diamond"], "hand": ["Nether Shadow", BOLT, "Grizzly Bears"]},
                   "Lion's Eye Diamond", S, 4)


@scenario
def e10_discard_random():
    return discard("e10_random", {"battlefield": lands(M, 2) + lands(F, 2) + ["Meteor Storm"],
                                  "hand": ["Nether Shadow", BOLT, "Shivan Dragon"]}, "Meteor Storm", M, 2)


# --- E11: an open window follows the card (HID-001, both seats) ----------------------------

def windows(g, seat):
    """Every report and reveal window in a seat's board."""
    out = []

    def walk(node):
        if isinstance(node, dict):
            if isinstance(node.get("cards"), list) and str(node.get("key", "")).split(":")[0] in ("action", "reveal"):
                out.append({"key": node["key"], "said": node.get("said"), "title": node.get("title"),
                            "cards": [{k: c.get(k) for k in ("name", "faceDown", "known", "to", "toSaid", "table")
                                       if c.get(k) is not None} for c in node["cards"]]})
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)
    walk(g.state.get(seat, {}))
    return out


class Watch:
    """The windows each seat was sent, each time they changed."""

    def __init__(self):
        self.rows, self.last = [], {}

    def __call__(self, g):
        for seat in (1, 2):
            now = json.dumps(windows(g, seat), sort_keys=True)
            if now != self.last.get(seat):
                self.last[seat] = now
                self.rows.append({"seat": seat, "turn": g.turn, "phase": g.state.get(seat, {}).get("phase"),
                                  "windows": json.loads(now)})


def finds(s, secret):
    """Seat 2 takes [secret] from a search."""
    s.any.append((2, lambda g, f: f["kind"] not in (PLAY, "chooseTargetsFor", "declareAttackers", "declareBlockers",
                                                    "chooseCardsToDiscardToMaximumHandSize", "applyManaToCost")
                  and any((o.get("label") or "").startswith(secret) for o in f["options"]),
                  lambda g, f: s.st.update(found=f["kind"]) or opt(secret)(g, f)))


@scenario
def e11_fizzled_target_drawn():
    """The target is already back in Bob's hand, unseen, when Bolt does nothing (Oblation, Vampiric Tutor,
    Ancestral Recall): Alice's window, first told then, must not say so."""
    secret = "Serra Angel"
    s = Sc("e11_drawn", {"battlefield": [M], "hand": [BOLT]},
           {"battlefield": [secret, P, P, P, S, I], "hand": ["Oblation", "Vampiric Tutor", "Ancestral Recall"]},
           fill1=M, fill2=S)
    s.cast(1, BOLT)
    s.on(1, "chooseTargetsFor", opt(secret))
    s.cast(2, "Oblation", when=lambda g: g.state[2].get("stack"))
    s.on(2, "chooseTargetsFor", opt(secret))
    # Oblation first, then the tutor over Bolt, then the draw over Bolt.
    alone = lambda g: len(g.state[2].get("stack") or []) == 1 and secret not in names(g, 2, "battlefield")  # noqa: E731
    s.cast(2, "Vampiric Tutor", when=alone)
    s.cast(2, "Ancestral Recall", when=alone)
    s.on(2, "chooseTargetsFor", opt("Bob"))
    s.any.append((2, lambda g, f: f["kind"] == "applyManaToCost", lambda g, f: next(
        (o["actionId"] for o in f["options"] if o.get("label") == P), f["options"][0]["actionId"])))
    finds(s, secret)
    w = Watch()
    g = s.run(until=lambda g: w(g) or g.turn >= 2, max_turn=2)
    EVID["e11_drawn"] = {"rows": w.rows, "bobHand": names(g, 2, "hand"), "error": g.error}
    if secret not in names(g, 2, "hand"):
        return "INCONCLUSIVE", f"the Angel is not in Bob's hand: {s.tail()}"
    told = [c for r in w.rows if r["seat"] == 1 for x in r["windows"] for c in x["cards"]]
    leak = [c for c in told if c.get("name") == secret and "hand" in str(c.get("toSaid"))]
    return ("WRONG", f"Alice's window says {leak[0]}") if leak else ("OK", "Alice was not told it is in Bob's hand")


@scenario
def e11_fizzled_target_tutored():
    """Bolt fizzles (Oblation shuffled its target away); later Bob takes that very card, unseen."""
    secret = "Serra Angel"
    s = Sc("e11_fizzle", {"battlefield": [M], "hand": [BOLT]},
           {"battlefield": [secret, P, P, P, S, S], "hand": ["Oblation", "Demonic Tutor"]}, fill1=M, fill2=S)
    s.cast(1, BOLT)
    s.on(1, "chooseTargetsFor", opt(secret))
    s.cast(2, "Oblation", when=lambda g: g.state[2].get("stack"))
    s.on(2, "chooseTargetsFor", opt(secret))
    s.cast(2, "Demonic Tutor", when=lambda g: g.turn == 2)
    s.any.append((2, lambda g, f: f["kind"] == "applyManaToCost", lambda g, f: next(
        (o["actionId"] for o in f["options"] if o.get("label") == P), f["options"][0]["actionId"])))
    finds(s, secret)
    w = Watch()
    g = s.run(until=lambda g: w(g) or g.turn >= 3, max_turn=3)
    EVID["e11_fizzle"] = {"rows": w.rows, "found": s.st.get("found"), "bobHand": names(g, 2, "hand"), "error": g.error}
    if not s.st.get("found") and secret not in names(g, 2, "hand"):
        return "INCONCLUSIVE", f"the Angel never came back to the hand: {s.tail()}"
    leak = [c for r in w.rows if r["seat"] == 1 for x in r["windows"] for c in x["cards"]
            if c.get("name") == secret and "hand" in str(c.get("toSaid"))]
    return ("WRONG", f"Alice's open window now says {leak[0]}") if leak else ("OK", "Alice was told nothing new")


@scenario
def e11_revealed_then_face_down():
    """Duress shows Alice two morphs (nothing to take); Bob casts one face down: her window must not say which."""
    a, b = "Battering Craghorn", "Krosan Cloudscraper"
    s = Sc("e11_morph", {"battlefield": [S], "hand": ["Duress"]},
           {"battlefield": lands(M, 3), "hand": [a, b]}, fill1=S, fill2=M)
    s.cast(1, "Duress", when=main_phase)
    s.on(1, "chooseTargetsFor", opt("Bob"))

    def morph(g, f):
        mine = {c["id"] for c in g.mine(2, "hand") if c.get("name") == a}
        return next((o["actionId"] for o in f["options"] if lab.card_of(o["actionId"]) in mine
                     and "face" in (o.get("label") or "").lower()), None)
    s.on(2, PLAY, lambda g, f: s.st.update(cast=True) or morph(g, f), when=lambda g, f: g.turn == 2 and bool(morph(g, f)))
    w = Watch()
    s.run(until=lambda g: w(g) or g.turn >= 3, max_turn=3)
    rows = [r for r in w.rows if r["seat"] == 1]
    EVID["e11_morph"] = {"rows": rows, "cast": s.st.get("cast"),
                         "bobOptions": [q["options"] for q in s.qs if q["authorisedSeat"] == 2 and q["kind"] == PLAY][:2]}
    if not s.st.get("cast"):
        return "INCONCLUSIVE", "no face-down cast"
    first = next((r for r in rows if any(len(x["cards"]) > 1 for x in r["windows"])), None)
    if not first:
        return "INCONCLUSIVE", "Duress opened no window"
    before = [c.get("name") for x in first["windows"] for c in x["cards"]]
    leak = [[c.get("name") for c in x["cards"]] for r in rows for x in r["windows"] if x["key"].startswith("reveal")
            and [c.get("name") for c in x["cards"]] != before and len(x["cards"]) > 1]
    return ("WRONG", f"first {before}; after the face-down cast {leak[0]}") if leak else \
        ("OK", "the window still shows the hand as it was seen")


@scenario
def e11_seen_hand_then_face_down():
    """NOT in E-worker.md: the hand cards Alice has SEEN (spec 0070's eye) after Bob casts one of two seen
    morphs face down. The other must not be left as the only one still shown: that names the face-down card. The owner's answer
    (spec 0245, Decision 107 S9): the hand is closed, the list stays as it was seen, with what happened since."""
    a, b = "Battering Craghorn", "Krosan Cloudscraper"
    s = Sc("e11_seen", {"battlefield": [I], "hand": ["Peek"]},
           {"battlefield": lands(M, 3), "hand": [a, b]}, fill1=I, fill2=M)
    s.cast(1, "Peek")
    s.on(1, "chooseTargetsFor", opt("Bob"))

    def morph(g, f):
        mine = {c["id"] for c in g.mine(2, "hand") if c.get("name") == a}
        return next((o["actionId"] for o in f["options"] if lab.card_of(o["actionId"]) in mine
                     and "face" in (o.get("label") or "").lower()), None)
    s.on(2, PLAY, lambda g, f: s.st.update(cast=True) or morph(g, f), when=lambda g, f: g.turn == 2 and bool(morph(g, f)))
    seen = []

    def until(g):
        now = sorted(c.get("name") for c in g.zone(1, "otherHands") if c.get("name") in (a, b))
        if not seen or seen[-1] != now:
            seen.append(now)
        for h in g.state.get(1, {}).get("seenHands", []):
            s.st["list"] = [sorted(c["name"] for c in h["cards"] if c["name"] in (a, b)), h["since"]]
        return g.turn >= 3
    s.run(until=until, max_turn=3)
    EVID["e11_seen"] = {"list": s.st.get("list"), "seen": seen, "cast": s.st.get("cast")}
    if not s.st.get("cast") or [a, b] not in seen:
        return "INCONCLUSIVE", f"not reached: {seen}"
    if [b] in seen:
        return "WRONG", f"Alice's view of Bob's hand went {seen}: it names the face-down card"
    want = [[a, b], [{"what": "faceDown", "count": 1}, {"what": "drawn", "count": 1}]]
    return ("OK", f"{seen}, then the list as it was: {want}") if s.st.get("list") == want else (
        "WRONG", f"the list as it was seen reads {s.st.get('list')}, expected {want}")


@scenario
def e11_searched_then_seen():
    """Bob tutors unseen; Alice later Peeks his hand: the old search window must not name the tutored card."""
    secret = "Serra Angel"
    s = Sc("e11_search", {"battlefield": [I], "hand": ["Peek"]},
           {"battlefield": lands(S, 2), "hand": ["Demonic Tutor"], "top": [S] * 3}, fill1=I, fill2=S, first=2,
           extra2=[(secret, 2)])
    s.cast(2, "Demonic Tutor")
    finds(s, secret)
    s.cast(1, "Peek", when=lambda g: s.st.get("found"))
    s.on(1, "chooseTargetsFor", opt("Bob"))
    w = Watch()
    s.run(until=lambda g: w(g) or g.turn >= 3, max_turn=3)
    rows = [r for r in w.rows if r["seat"] == 1]
    EVID["e11_search"] = {"rows": rows, "found": s.st.get("found")}
    if not s.st.get("found"):
        return "INCONCLUSIVE", "no tutor"
    if len(s.steps):
        return "INCONCLUSIVE", "Peek was never cast"
    search = [x for r in rows for x in r["windows"] if x["key"].startswith("action")]
    if not search:
        return "INCONCLUSIVE", "Alice had no search window"
    leak = [x for x in search if any(c.get("name") == secret for c in x["cards"]) or secret in str(x["said"])]
    return ("WRONG", f"first {search[0]}; later {leak[-1]}") if leak else ("OK", "the search window never named it")


# --- E1, E2 -------------------------------------------------------------------------------

@scenario
def e1_watched_spam():
    """FORCED: WATCHED on/off sent every 2 ms while a busy game plays (the server sends one per join or leave)."""
    d = {"battlefield": lands(M, 8) + ["Krenko, Mob Boss"],
         "hand": ["Mogg War Marshal", "Krenko's Command", "Dragon Fodder", "Hordeling Outburst"],
         "top": ["Dragon Fodder"] * 6}
    s = Sc("e1", d, d, fill1=M, fill2=M)
    stop, started = threading.Event(), []
    s.st["sent"] = 0
    lock = threading.Lock()
    plain = s.g.send

    def send(obj):
        with lock:
            plain(obj)
    s.g.send = send

    def spam():
        while not stop.is_set():
            try:
                with lock:
                    for on in (True, False):
                        s.g.proc.stdin.write(json.dumps({"protocolVersion": 1, "type": "WATCHED",
                                                         "messageId": str(uuid.uuid4()), "on": on}) + "\n")
                    s.g.proc.stdin.flush()
                s.st["sent"] += 1
            except (OSError, ValueError):
                return
            time.sleep(0.002)

    def play(g, f):
        if not started:
            started.append(threading.Thread(target=spam, daemon=True))
            started[0].start()
        for o in f["options"]:
            c = g.card(f["authorisedSeat"], lab.card_of(o["actionId"]))
            if c and c.get("name") != M and o.get("payable") is not False:
                return o["actionId"]
        return g.play_land(f)
    for seat in (1, 2):
        s.always(seat, PLAY, play)
    g = s.run(max_turn=9)
    stop.set()
    tail = ""
    if g.error and os.path.exists(g.stderr_path):
        tail = open(g.stderr_path, encoding="utf-8", errors="replace").read()[-3000:]
    EVID["e1"] = {"sent": s.st["sent"], "turn": g.turn, "ended": g.ended, "error": g.error, "stderr": tail}
    if g.stopped_badly():
        return "WRONG", f"after {s.st['sent']} on/off pairs, turn {g.turn}: {g.stopped_badly()}"
    return "OK", f"{s.st['sent']} on/off pairs to turn {g.turn}, nothing broke"


def malformed(name, frame):
    """One bad message on your turn: the worker must refuse it, say so and go on to turn 3."""
    s, refused = Sc(name, {}), []
    lines = s.g._lines

    def past_the_refusal():
        # lab.py stops a game at any worker error; this one is what is asked for.
        for line in lines():
            if '"MALFORMED_MESSAGE"' in line:
                refused.append(line.strip()[:200])
            else:
                yield line
    s.g._lines = past_the_refusal

    def send(g, f):
        g.send(dict(frame, protocolVersion=1, messageId=str(uuid.uuid4())))
        return None
    s.on(1, PLAY, send)
    g = s.run(until=lambda g: g.turn >= 3, max_turn=3)
    EVID[name] = {"sent": frame, "refused": refused, "error": g.error, "turn": g.turn}
    if g.error:
        return "WRONG", f"one bad message ended the game: {g.error}"
    if not refused or g.turn < 3:
        return "WRONG", f"refusals {len(refused)}, the game got to turn {g.turn}"
    return "OK", "the worker refused it and the game went on to turn 3"


@scenario
def e2_response_without_decision():
    return malformed("e2_response", {"type": "DECISION_RESPONSE", "seat": 1, "stateVersion": 1, "actionId": "pass"})


@scenario
def e2_response_wrong_type():
    return malformed("e2_type", {"type": "DECISION_RESPONSE", "decisionId": "x", "seat": 1, "stateVersion": 1})


@scenario
def e2_search_without_seat():
    return malformed("e2_search", {"type": "DECISION_SEARCH", "decisionId": 1, "query": "a"})


@scenario
def e2_concede_without_seat():
    return malformed("e2_concede", {"type": "CONCEDE"})


def judged(name, fn):
    """A scenario as lab.play_scenarios takes it (spec 0237: one verdict order for every check)."""
    def play():
        status, text = fn()
        return status.lower(), text, EVID.get(name, {})
    return play


def main():
    os.makedirs(TRACES, exist_ok=True)
    lab.play_scenarios({n: judged(n, fn) for n, fn in OUT.items() if n in ONLY or n not in NOT_PLAYED}, ONLY, tries=2)


if __name__ == "__main__":
    main()
