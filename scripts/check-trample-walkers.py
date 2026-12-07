"""Trample over planeswalkers: the split is the attacking player's to change. Spec 0162 (CR 702.19c).

    python -I scripts/check-trample-walkers.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is its own small game (Mechanics Lab, Layer B). Seat 1 casts
Thrasta, Tempest's Roar (7/7 trample, haste, trample over planeswalkers) for
{G}{G} plus one, after three Ornithopters the same turn (it costs {3} less for
each other spell cast this turn), and attacks seat 2's planeswalker with it at
once. Seat 1 follows the stops rule, so it is asked at declare blockers only
when there is something to do there.

  walker-usual    A: Thrasta attacks Liliana of the Veil (3 loyalty), nobody
                  blocks. Seat 1 is stopped at declare blockers with "Change
                  split" (its fight: 7, Liliana needing 3, the usual 3 and 4)
                  and passes: no damage question, Liliana takes 3 and dies,
                  seat 2 loses 4, nobody is told anything. Before spec 0162:
                  no "Change split" for an unblocked attacker.
  walker-all      B: the same, "Change split" chosen and all 7 put on Liliana
                  (seat 2 offered only once she has 3): asked at declare
                  blockers, never at damage; seat 2 loses nothing, and seat 2
                  alone is told none trampled over (spec 0107's Q5c report).
                  Before spec 0162: no button, so no way to do it.
  walker-blocked  C: Thrasta blocked by a Hill Giant (3/3), attacking Tibalt,
                  the Fiend-Blooded (2 loyalty). "Change split" chosen; the
                  window's fight is the Giant needing 3, then Tibalt needing
                  2, the usual 3, 2 and 2 (Wizards' Thrasta ruling); the
                  player answers it as filled in: asked ONCE, at declare
                  blockers -- never again at damage. Before spec 0162 the
                  window held the Giant alone and the plan never fit, so the
                  player was asked a second time at damage.
  walker-short    the same block, attacking Chandra Nalaar (6 loyalty): nothing
                  can get past her, and the planeswalker is not a second
                  blocker, so the usual split (3 to the Giant, 4 to Chandra)
                  is still made with no question when seat 1 passes at the
                  stop. Before spec 0162 the two were counted as two blockers
                  with no excess, and the player was asked at damage.
  walker-no-over  D: Pelakka Wurm (7/7 trample, no trample over planeswalkers)
                  attacks Liliana, nobody blocks: no "Change split", no
                  question, all 7 to Liliana, 0 to seat 2 (CR 702.19f).

Only the attacking player is asked; the cross-game checks read these traces
in CI.

A scenario whose game never reached its moment is played again, up to three
games in all; a wrong answer is final. Exit 0 when every scenario held, 1
when one did not, 2 when one never reached its moment.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]

THRASTA = "Thrasta, Tempest's Roar"
WURM = "Pelakka Wurm"
LILIANA = "Liliana of the Veil"
TIBALT = "Tibalt, the Fiend-Blooded"
GIANT = "Hill Giant"

THRASTA_DECK = [("Forest", 30), ("Ornithopter", 20), (THRASTA, 10)]
# Three Ornithopters and Thrasta in the opening hand: three Forests cast it.
THRASTA_DEAL = {"hand": ["Forest"] * 3 + ["Ornithopter"] * 3 + [THRASTA], "top": ["Forest"] * 8}
WURM_DECK = [("Forest", 40), (WURM, 20)]
WURM_DEAL = {"hand": ["Forest"] * 4 + [WURM] * 3, "top": ["Forest"] * 6}
LILIANA_DECK = [("Swamp", 40), (LILIANA, 20)]
LILIANA_DEAL = {"hand": ["Swamp"] * 4 + [LILIANA] * 3, "top": ["Swamp"] * 6}
TIBALT_DECK = [("Mountain", 36), (TIBALT, 12), (GIANT, 12)]
TIBALT_DEAL = {"hand": ["Mountain"] * 4 + [TIBALT, GIANT, GIANT], "top": ["Mountain"] * 6}
CHANDRA = "Chandra Nalaar"
CHANDRA_DECK = [("Mountain", 36), (CHANDRA, 12), (GIANT, 12)]
CHANDRA_DEAL = {"hand": ["Mountain"] * 4 + [CHANDRA, GIANT, GIANT], "top": ["Mountain"] * 6}


def game(name, seat1, seat2, deal):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"trample-walkers-{name}.jsonl")
    g = Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)
    g.stops = {1: True}
    return g


def stack_empty(g):
    return not g.state.get(1, {}).get("stack") and not g.state.get(2, {}).get("stack")


def cast(g, f, name):
    o = g.option(f, name=name, zone="hand", land=False)
    if o and any(x["actionId"] == o and x.get("payable") is False for x in f["options"]):
        return None
    return o


def outcome(problems, ok, found):
    if found.get("stopped"):
        problems = problems + [found["stopped"]]
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def hits_of(wave, source):
    return sorted((json.dumps(h.get("target"), sort_keys=True), h.get("amount"))
                  for h in wave.get("hits", []) if h.get("source") == source)


def to_card(card):
    return json.dumps({"object": card}, sort_keys=True)


def to_player(seat):
    return json.dumps({"player": seat}, sort_keys=True)


class Seen:
    """What one game showed: every "Change split" stop (seat, phase, its
    options), every damage question (seat, phase, fight, the player
    offered?), every combat damage wave per seat, and every report."""

    def __init__(self, g):
        self.g = g
        self.stops = []
        # The board's combat at each stop: the window's line names the
        # planeswalker when the attacker's target is a row (spec 0162, owner
        # 2026-12-07, CardTrays.DamageTray), so the page needs it there.
        self.attacks = []
        self.questions = []
        self.waves = {1: [], 2: []}
        self.reports = {1: [], 2: []}

    def phase(self):
        return self.g.state.get(1, {}).get("phase")

    def see(self):
        for seat in (1, 2):
            board = self.g.state.get(seat) or {}
            d = board.get("damage")
            if d and d.get("combat") and d.get("key") not in [x.get("key") for x in self.waves[seat]]:
                self.waves[seat].append(d)
            a = board.get("action")
            for r in ([a] + list(a.get("gathered") or [])) if a else []:
                if r.get("said") and r["said"] not in self.reports[seat]:
                    self.reports[seat].append(r["said"])

    def splits(self, f):
        out = [o for o in f["options"] if o["actionId"].startswith("split:")]
        if f.get("kind") == "chooseSpellAbilityToPlay" and out:
            seat = f["authorisedSeat"]
            combat = (self.g.state.get(seat) or {}).get("combat") or {}
            self.stops.append((seat, self.phase(), out))
            self.attacks.append(combat.get("attackers") or [])
        return out

    def question(self, f):
        ids = [o["actionId"] for o in f["options"]]
        self.questions.append((f["authorisedSeat"], self.phase(), (f.get("arrange") or {}).get("damage"),
                               "damage:defender" in ids))
        return ids

    def kept(self, seat):
        return [r for r in self.reports[seat] if "trampled over" in r]

    def same_waves(self):
        """Damage is public: both seats are sent the same combat waves."""
        if self.waves[1] != self.waves[2]:
            return [f"both seats should be sent the same combat waves: {self.waves[1]} vs {self.waves[2]}"]
        return []

    def settled(self):
        later = self.phase() in ("END_OF_TURN", "CLEANUP")
        return later or (bool(self.waves[1]) and len(self.waves[1]) == len(self.waves[2]))


def play(name, attacker, seat1, deal1, walker_name, seat2, deal2, blocker=None, split=None):
    """One game: seat 1 attacks `walker_name` with `attacker` (seat 2 blocks
    with `blocker` when given). `split` None passes at the stop; otherwise
    "Change split" is chosen and the damage questions are answered from it:
    [(card name or "player", points)], in order."""
    g = game(name, seat1, seat2, {1: deal1, 2: deal2})
    s = Seen(g)
    st = {"attacked": None, "walker": None, "blocker": None, "blocked": False, "life": None, "after": None,
          "changed": False, "given": {}}

    def on_board(seat, card_name):
        return [c for c in g.zone(1, "battlefield", owner=seat, name=card_name)]

    def walker():
        return next((c["id"] for c in on_board(2, walker_name)), None)

    def their_blocker():
        return next((c["id"] for c in on_board(2, blocker) if not c.get("tapped")), None) if blocker else None

    def target_of(what):
        if what == "player":
            return "damage:defender"
        cid = st["walker"] if what == walker_name else st["blocker"]
        return f"damage:{cid}"

    def seat2_ready():
        return walker() and (not blocker or their_blocker())

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        s.see()
        if k == "assignCombatDamage":
            ids = s.question(f)
            for what, points in split or []:
                want = target_of(what)
                if st["given"].get(want, 0) < points and want in ids:
                    st["given"][want] = st["given"].get(want, 0) + 1
                    return want
            return ids[0]
        if k == "declareAttackers":
            if seat != 1 or st["attacked"] or not seat2_ready():
                return None
            o = next((o["actionId"] for o in f["options"] if (o.get("label") or "").startswith(attacker)), None)
            if o:
                st["attacked"], st["walker"], st["blocker"] = card_of(o), walker(), their_blocker()
                st["life"] = (g.player(1, 2) or {}).get("life")
            return o
        if k == "chooseDefender" and seat == 1:
            return next((o["actionId"] for o in f["options"] if o["actionId"] == f"defender:{st['walker']}"), None)
        if k == "declareBlockers":
            if seat != 2 or not blocker or st["blocked"] or not st["attacked"]:
                return None
            o = next((o["actionId"] for o in f["options"] if o["actionId"] == f"blocker:{st['blocker']}"), None)
            st["blocked"] = bool(o)
            return o
        splits = s.splits(f)
        if splits and split is not None and not st["changed"]:
            st["changed"] = True
            return splits[0]["actionId"]
        if k == "chooseSpellAbilityToPlay" and stack_empty(g):
            if seat == 2:
                if g.state.get(2, {}).get("activeSeat") != 2:
                    return None
                return g.play_land(f) or (None if walker() else cast(g, f, walker_name)) \
                    or (cast(g, f, blocker) if blocker and not on_board(2, blocker) else None)
            if st["attacked"] or g.state.get(1, {}).get("activeSeat") != 1:
                return None
            land = g.play_land(f)
            if land:
                return land
            if attacker == THRASTA:
                # All in one turn, once seat 2 is ready and three Forests stand.
                if s.phase() != "MAIN1" or not seat2_ready() or len(g.untapped_lands(1)) < 3:
                    return None
                return cast(g, f, "Ornithopter") or cast(g, f, attacker)
            return None if g.mine(1, name=attacker) else cast(g, f, attacker)
        return DEFAULT

    def until(g):
        s.see()
        if st["attacked"] and stack_empty(g) and st["after"] is None and s.phase() in (
                "COMBAT_END", "MAIN2", "END_OF_TURN", "CLEANUP"):
            grave = [c["id"] for c in g.zone(1, "graveyard", owner=2)]
            st["after"] = {"life": (g.player(1, 2) or {}).get("life"), "grave": grave}
        # Seat 2's report (if any) comes once the damage step is over.
        later = s.phase() in ("END_OF_TURN", "CLEANUP") or (s.phase() == "MAIN2" and (split is None or s.kept(2)))
        return st["after"] is not None and s.settled() and later

    g.run(policy, until=until, max_turn=30)
    s.see()
    found = {"attacked": st["attacked"], "walker": st["walker"], "blocker": st["blocker"], "life": st["life"],
             "after": st["after"], "stops": [(a, b, [o.get("fight") for o in c]) for a, b, c in s.stops],
             "questions": s.questions, "reports": s.reports, "waves": s.waves[1], "stopped": g.stopped_badly()}
    return st, s, found


def split_fight(s):
    return (s.stops[0][2][0].get("fight") or {}) if s.stops else {}


def stop_problems(s, attacker, cards):
    """Seat 1 stopped at declare blockers with "Change split": no object of
    its own, its fight the attacker and `cards` in this order, trample; and
    the board's combat there has the attacker at the planeswalker (`cards`'
    last), which the window's line reads to name the planeswalker."""
    out = []
    if not s.stops:
        return ["seat 1 was never stopped at declare blockers with 'Change split'"]
    for attacks in s.attacks:
        if {"id": attacker, "target": {"object": cards[-1]}} not in attacks:
            out.append(f"the board's combat at the stop has the attacker at the planeswalker {cards[-1]}: {attacks}")
    for seat, phase, options in s.stops:
        if seat != 1 or phase != "COMBAT_DECLARE_BLOCKERS":
            out.append(f"'Change split' offered to seat {seat} at {phase}")
        for o in options:
            fight = o.get("fight") or {}
            if o.get("objectId") or o.get("label") != "Change split" or fight.get("attacker") != attacker \
                    or [b.get("card") for b in fight.get("blockers", [])] != cards or fight.get("trample") is not True:
                out.append(f"the split option carries its fight (the attacker, then {cards}), no object: {o}")
    return out


def wave_problems(s, attacker, want):
    waves = [w for w in s.waves[1] if any(h.get("source") == attacker for h in w.get("hits", []))]
    if len(waves) != 1:
        return [f"one combat damage wave with the attacker's hits: {s.waves[1]}"]
    if hits_of(waves[0], attacker) != sorted(want):
        return [f"the attacker's hits {sorted(want)}: {waves[0]}"]
    return []


def walker_usual():
    """A -- unblocked, passed at the stop: 3 to Liliana (dies), 4 to seat 2."""
    st, s, found = play("walker-usual", THRASTA, THRASTA_DECK, THRASTA_DEAL, LILIANA, LILIANA_DECK, LILIANA_DEAL)
    if not st["attacked"] or not st["after"]:
        return "inconclusive", "Thrasta never attacked Liliana of the Veil", found
    problems = stop_problems(s, st["attacked"], [st["walker"]])
    fight = split_fight(s)
    if fight.get("damage") != 7 or [b.get("lethal") for b in fight.get("blockers", [])] != [3] \
            or fight.get("usual") != {"blockers": [3], "player": 4}:
        problems.append(f"the split's fight: 7 damage, Liliana needing 3, the usual 3 and 4: {fight}")
    if s.questions:
        problems.append(f"passed at the stop: never a damage question: {s.questions}")
    lost = (st["life"] or 0) - (st["after"]["life"] or 0)
    if lost != 4:
        problems.append(f"the usual split: 4 past Liliana to seat 2, lost {lost}")
    if st["walker"] not in st["after"]["grave"]:
        problems.append(f"Liliana took 3 (her loyalty) and should be in the graveyard: {st['after']}")
    if s.kept(1) or s.kept(2):
        problems.append(f"the usual split: no report: {s.reports}")
    problems += s.same_waves()
    problems += wave_problems(s, st["attacked"], [(to_card(st["walker"]), 3), (to_player(2), 4)])
    return outcome(problems, "unblocked Thrasta at Liliana: 'Change split' offered, passed; no question, 3 to "
                             "Liliana (dead) and 4 to seat 2", found)


def walker_all():
    """B -- unblocked, "Change split", all 7 on Liliana: seat 2 loses nothing."""
    st, s, found = play("walker-all", THRASTA, THRASTA_DECK, THRASTA_DEAL, LILIANA, LILIANA_DECK, LILIANA_DEAL,
                        split=[(LILIANA, 7)])
    if not st["attacked"] or not st["after"]:
        return "inconclusive", "Thrasta never attacked Liliana of the Veil", found
    problems = stop_problems(s, st["attacked"], [st["walker"]])
    at_damage = [q for q in s.questions if q[1] != "COMBAT_DECLARE_BLOCKERS"]
    if at_damage:
        problems.append(f"no damage question at damage (the plan is kept): {at_damage}")
    offered = [q[3] for q in s.questions]
    if len(s.questions) != 7 or offered[:3] != [False] * 3 or not all(offered[3:]):
        problems.append(f"seven points asked at declare blockers, seat 2 offered only once Liliana has 3: "
                        f"{s.questions}")
    lost = (st["life"] or 0) - (st["after"]["life"] or 0)
    if lost != 0:
        problems.append(f"all 7 on Liliana: seat 2 loses nothing, lost {lost}")
    if st["walker"] not in st["after"]["grave"]:
        problems.append(f"Liliana took 7 and should be in the graveyard: {st['after']}")
    want = "Alice put all seven on your Liliana of the Veil; none trampled over."
    if s.kept(2) != [want]:
        problems.append(f"seat 2 is told {want!r}: {s.reports[2]}")
    if s.kept(1):
        problems.append(f"the attacker's own seat is never told: {s.reports[1]}")
    problems += s.same_waves()
    problems += wave_problems(s, st["attacked"], [(to_card(st["walker"]), 7)])
    return outcome(problems, "Change split on an unblocked Thrasta: all 7 on Liliana, asked at declare blockers "
                             "only; seat 2 lost nothing and alone was told why", found)


def walker_blocked():
    """C -- blocked by a Hill Giant, at Tibalt (2): 3 / 2 / 2, asked once."""
    st, s, found = play("walker-blocked", THRASTA, THRASTA_DECK, THRASTA_DEAL, TIBALT, TIBALT_DECK, TIBALT_DEAL,
                        blocker=GIANT, split=[(GIANT, 3), (TIBALT, 2), ("player", 2)])
    if not st["attacked"] or not st["blocked"] or not st["after"]:
        return "inconclusive", "Thrasta was never blocked by a Hill Giant while attacking Tibalt", found
    problems = stop_problems(s, st["attacked"], [st["blocker"], st["walker"]])
    fight = split_fight(s)
    if fight.get("damage") != 7 or [b.get("lethal") for b in fight.get("blockers", [])] != [3, 2] \
            or fight.get("usual") != {"blockers": [3, 2], "player": 2}:
        problems.append(f"the split's fight: 7 damage, the Giant needing 3, Tibalt 2, the usual 3, 2 and 2: {fight}")
    at_damage = [q for q in s.questions if q[1] != "COMBAT_DECLARE_BLOCKERS"]
    if at_damage:
        problems.append(f"asked once: no damage question again at damage: {at_damage}")
    if len(s.questions) - len(at_damage) != 7:
        problems.append(f"seven points asked at declare blockers: {s.questions}")
    lost = (st["life"] or 0) - (st["after"]["life"] or 0)
    if lost != 2:
        problems.append(f"3 / 2 / 2: seat 2 loses 2, lost {lost}")
    for what, cid in (("Hill Giant", st["blocker"]), ("Tibalt", st["walker"])):
        if cid not in st["after"]["grave"]:
            problems.append(f"{what} had lethal and should be in the graveyard: {st['after']}")
    if s.kept(1) or s.kept(2):
        problems.append(f"the usual split, made by hand: no report: {s.reports}")
    problems += s.same_waves()
    problems += wave_problems(s, st["attacked"],
                              [(to_card(st["blocker"]), 3), (to_card(st["walker"]), 2), (to_player(2), 2)])
    return outcome(problems, "blocked Thrasta at Tibalt: the window held the Giant and Tibalt, answered once at "
                             "declare blockers; 3 / 2 / 2, both dead, seat 2 lost 2", found)


def walker_short():
    """C2 -- blocked by a Hill Giant, at Chandra Nalaar (6): not enough to get
    past her, so the usual split is 3 to the Giant and 4 to Chandra, made
    for the player with no question (the planeswalker is not a second
    blocker: spec 0107's "two or more blockers, no excess" question is not
    asked)."""
    st, s, found = play("walker-short", THRASTA, THRASTA_DECK, THRASTA_DEAL, CHANDRA, CHANDRA_DECK, CHANDRA_DEAL,
                        blocker=GIANT)
    if not st["attacked"] or not st["blocked"] or not st["after"]:
        return "inconclusive", "Thrasta was never blocked by a Hill Giant while attacking Chandra Nalaar", found
    problems = stop_problems(s, st["attacked"], [st["blocker"], st["walker"]])
    fight = split_fight(s)
    if fight.get("damage") != 7 or [b.get("lethal") for b in fight.get("blockers", [])] != [3, 6] \
            or fight.get("usual") != {"blockers": [3, 4], "player": 0}:
        problems.append(f"the split's fight: 7 damage, the Giant needing 3, Chandra 6, the usual 3, 4 and 0: {fight}")
    if s.questions:
        problems.append(f"passed at the stop: never a damage question: {s.questions}")
    lost = (st["life"] or 0) - (st["after"]["life"] or 0)
    if lost != 0:
        problems.append(f"nothing gets past Chandra: seat 2 loses nothing, lost {lost}")
    if st["blocker"] not in st["after"]["grave"]:
        problems.append(f"the Giant had lethal and should be in the graveyard: {st['after']}")
    if st["walker"] in st["after"]["grave"]:
        problems.append(f"Chandra took 4 of her 6 and should still be on the battlefield: {st['after']}")
    problems += s.same_waves()
    problems += wave_problems(s, st["attacked"], [(to_card(st["blocker"]), 3), (to_card(st["walker"]), 4)])
    return outcome(problems, "blocked Thrasta at Chandra Nalaar: passed at the stop; no question, 3 to the Giant "
                             "(dead) and 4 to Chandra, nothing to seat 2", found)


def walker_no_over():
    """D -- plain trample at Liliana, unblocked: all 7 to her, 0 to seat 2 (702.19f)."""
    st, s, found = play("walker-no-over", WURM, WURM_DECK, WURM_DEAL, LILIANA, LILIANA_DECK, LILIANA_DEAL)
    if not st["attacked"] or not st["after"]:
        return "inconclusive", "Pelakka Wurm never attacked Liliana of the Veil", found
    problems = []
    if s.stops:
        problems.append(f"no trample over planeswalkers: no 'Change split': {s.stops}")
    if s.questions:
        problems.append(f"no trample over planeswalkers: no damage question: {s.questions}")
    lost = (st["life"] or 0) - (st["after"]["life"] or 0)
    if lost != 0:
        problems.append(f"plain trample at a planeswalker: nothing to seat 2 (702.19f), lost {lost}")
    if st["walker"] not in st["after"]["grave"]:
        problems.append(f"Liliana took 7 and should be in the graveyard: {st['after']}")
    problems += s.same_waves()
    problems += wave_problems(s, st["attacked"], [(to_card(st["walker"]), 7)])
    return outcome(problems, "Pelakka Wurm (plain trample) at Liliana: no stop, no question, all 7 to her, "
                             "0 to seat 2", found)


SCENARIOS = {"walker-usual": walker_usual, "walker-all": walker_all, "walker-blocked": walker_blocked,
             "walker-short": walker_short, "walker-no-over": walker_no_over}

if __name__ == "__main__":
    codes = []
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        # A game that never reached its moment proves nothing either way:
        # up to two more, each a fresh shuffle. A WRONG answer is final.
        for _ in range(3):
            verdict_, message, found = scenario()
            if verdict_ != "inconclusive":
                break
            print(f"{name}: never reached its moment ({message}); one more game")
        codes.append({"ok": 0, "inconclusive": 2, "wrong": 1}[verdict_])
        print(f"{name}: {verdict_.upper()}: {message}")
        if verdict_ != "ok":
            print("  " + json.dumps(found, default=str)[:1500])
        sys.stdout.flush()
    # A wrong answer outranks a game that never got there.
    sys.exit(1 if 1 in codes else max(codes, default=0))
