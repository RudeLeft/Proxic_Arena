#!/usr/bin/env python3
"""Mechanics Lab: taking back one permanent tapped for mana while paying
(spec 0183, Phase 12 Decision 54).

Usage: check-mana-take-back.py <worker-jar> <forge-res> [trace-dir|trace.jsonl] [scenario...]

While a spell is paid for, each permanent tapped for it is sent back on the
payment question as a pick (`picking`, the TAP sign) whose take-back answer
is "unpick:card:N". Answering it untaps the permanent, takes its mana out of
what was paid, and asks the same cost again. One that can't be taken back
is not a pick, and says why (`unavailable`).

Every scenario: seat 1 casts the spell, taps one permanent first, and at
the next payment question either takes it back or finds the reason:

  basic       Lightning Strike {1}{R}: a Mountain tapped first, taken back.
              The next question owes {1}{R} again, the Mountain is untapped,
              and both seats' payment records carry a record that takes that
              step back (the page's symbols count back down). The spell
              then resolves.
  dual        the same, a Taiga (red or green) tapped first.
  creature    Grizzly Bears {1}{G}: a Llanowar Elves (cast a turn before:
              not summoning sick) tapped first, taken back, untapped.
  hybrid      Manamorphose {1}{R/G}: a Forest tapped first pays the hybrid
              symbol; taken back, {1}{R/G} is owed again.
  phyrexian   Vault Skirge {1}{B/P}: a Swamp tapped first; taken back,
              {1}{B/P} is owed again.
  x           Blaze with X = 2: a Mountain tapped first; taken back, {2}{R}
              is owed again.
  pain        Lightning Strike: a Shivan Reef tapped first (its red deals
              1 damage to its controller, which a take-back could not
              undo): no take-back, and the Reef's reason says tapping it
              did more than make mana.
  sacrificed  Lightning Strike: a Lotus Petal tapped first (sacrificed for
              its mana, as a Treasure is): it is gone, so there is nothing
              to take back; no pick and no reason names it.
  convoke     Stoke the Flames {2}{R}{R}: two Raging Goblins tapped for
              convoke, then a Mountain: the Mountain is taken back; each
              Goblin is no pick and says it was tapped for convoke.

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its moment.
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
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]
BEARS_DEAL = {"hand": ["Forest", "Forest", "Forest", "Grizzly Bears", "Grizzly Bears"]}

NOT_UNDOABLE = "tapping it did more than make mana"
CONVOKED = "It was tapped for convoke. Cancel to start over."


def game(name, seat1, hand, top):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"mana-take-back-{name}.jsonl")
    deal = {1: {"hand": hand, "top": top}, 2: BEARS_DEAL}
    return Game(seat1, BEARS, jar=JAR, res=RES, trace=trace, deal=deal)


def backs_of(g, seat, step):
    """Seat [seat]'s payment records that take step [step] back."""
    return [p for p in g.state.get(seat, {}).get("payments") or [] if p.get("back") == step]


def take_back(name, deck, hand, top, spell, ready, first, expect, reasons=None, on=None):
    """Seat 1 casts [spell] when [ready]; taps the card [first] picks first;
    at the next payment question takes it back ("back") or finds it can't
    be ("reason": its words contain [expect[1]]; "gone": it left the
    battlefield). [reasons]: name -> words every other card of that name
    must show there. [on]: kind -> answer, for the spell's other questions."""
    g = game(name, deck, hand, top)
    st = {"card": None, "step": 0, "tapped": None, "owing0": None, "q1": None, "q2": None, "resolved": False}
    graveyard0 = {}

    def policy(g, f):
        k, seat = f.get("kind"), f["authorisedSeat"]
        if seat == 2:
            return DEFAULT
        if k == "chooseSpellAbilityToPlay":
            if st["card"] is None and ready(g):
                o = g.option(f, name=spell, zone="hand", land=False)
                if o:
                    st["card"] = card_of(o)
                    graveyard0["n"] = len(g.mine(1, "graveyard", name=spell))
                    return o
            land = g.play_land(f)
            if land:
                return land
            if st["card"] is None and on and "precast" in on:
                return on["precast"](g, f)
            return None
        if on and k in on and st["card"]:
            answer = on[k](g, f, st)
            if answer == "pass":
                return None
            if answer is not None:
                return answer
        if k == "applyManaToCost" and st["card"]:
            if st["step"] == 0:
                st["owing0"] = f.get("owing")
                tap = first(g, f)
                if tap is None:
                    return DEFAULT
                st["tapped"] = card_of(tap)
                st["step"] = 1
                return tap
            if st["step"] == 1:
                picking = f.get("picking") or {}
                st["q1"] = {
                    "owing": f.get("owing"),
                    "picked": [p.get("objectId") for p in picking.get("picked", [])],
                    "backs": [p.get("actionId") for p in picking.get("picked", [])],
                    "word": picking.get("word"),
                    "unavailable": f.get("unavailable") or {},
                    "options": [o.get("actionId") for o in f.get("options", [])],
                    "onBoard": any(c.get("id") == st["tapped"] for c in g.mine(1)),
                }
                st["step"] = 2
                if expect[0] == "back":
                    return "unpick:" + st["tapped"]
                return DEFAULT
            if st["step"] == 2 and expect[0] == "back":
                me = next((c for c in g.mine(1) if c.get("id") == st["tapped"]), None)
                steps = [p["n"] for p in g.state.get(1, {}).get("payments") or []
                         if any(m.get("from") == st["tapped"] for m in p.get("mana") or [])]
                st["q2"] = {
                    "owing": f.get("owing"),
                    "tapped": me.get("tapped") if me else "gone",
                    "picked": [p.get("objectId") for p in (f.get("picking") or {}).get("picked", [])],
                    "step": steps[-1] if steps else None,
                    "back1": bool(steps) and bool(backs_of(g, 1, steps[-1])),
                    "back2": bool(steps) and bool(backs_of(g, 2, steps[-1])),
                }
                st["step"] = 3
            return DEFAULT
        return DEFAULT

    def until(g):
        if st["card"] and st["step"] >= 2 and not g.state.get(1, {}).get("stack") \
                and not (g.state.get(1, {}).get("casting") or []):
            gone = len(g.mine(1, "graveyard", name=spell)) > graveyard0.get("n", 0) \
                or any(c.get("id") == st["card"] or c.get("name") == spell for c in g.mine(1))
            st["resolved"] = gone
            return gone
        return False

    g.run(policy, until=until, max_turn=14)
    found = {k: st[k] for k in ("card", "tapped", "owing0", "q1", "q2", "resolved")}
    bad = g.stopped_badly()
    if bad:
        return "wrong", bad, found
    if st["q1"] is None:
        return "inconclusive", f"{spell} was never paid for with a second question", found
    problems = []
    q1, tapped = st["q1"], st["tapped"]
    if any((o or "").startswith("unpick:") for o in q1["options"]):
        problems.append("a take-back was sent as an option")
    if expect[0] == "back":
        if tapped not in q1["picked"] or ("unpick:" + tapped) not in q1["backs"]:
            problems.append(f"{tapped} is not a pick with a take-back: {q1['picked']} {q1['backs']}")
        if q1["word"] != "TAP":
            problems.append(f"the picks say {q1['word']!r}, not TAP")
        q2 = st["q2"]
        if q2 is None:
            problems.append("no payment question after the take-back")
        else:
            if q2["owing"] != st["owing0"]:
                problems.append(f"after the take-back {q2['owing']!r} is owed, not {st['owing0']!r} as before")
            if q2["tapped"] is not False:
                problems.append(f"{tapped} is {q2['tapped']!r} after the take-back, not untapped")
            if tapped in q2["picked"]:
                problems.append("the card taken back is still a pick")
            if not (q2["back1"] and q2["back2"]):
                problems.append(f"no payment record takes step {q2['step']} back (seat 1 {q2['back1']}, "
                                f"seat 2 {q2['back2']})")
    elif expect[0] == "reason":
        if tapped in q1["picked"]:
            problems.append(f"{tapped} is offered as a take-back")
        why = q1["unavailable"].get(tapped) or ""
        if expect[1] not in why:
            problems.append(f"{tapped}'s reason is {why!r}, not about {expect[1]!r}")
    elif expect[0] == "gone":
        if q1["onBoard"]:
            problems.append(f"{tapped} is still on the battlefield")
        if tapped in q1["picked"] or tapped in q1["unavailable"]:
            problems.append(f"{tapped} is named on the question though it is gone")
    for card_name, words in (reasons or {}).items():
        ids = [c["id"] for c in g.mine(1, name=card_name) if c["id"] in q1["unavailable"] or c.get("tapped")]
        if not ids:
            problems.append(f"no {card_name} was tapped to check")
        for cid in ids:
            if cid in q1["picked"]:
                problems.append(f"{card_name} {cid} is offered as a take-back")
            if q1["unavailable"].get(cid) != words:
                problems.append(f"{card_name} {cid} says {q1['unavailable'].get(cid)!r}, not {words!r}")
    if not st["resolved"]:
        problems.append(f"{spell} did not resolve after the payment")
    return ("wrong", "; ".join(problems), found) if problems else ("ok", f"{name} held", found)


def tap(card_name):
    """The payment option that taps a [card_name] of seat 1's."""
    def first(g, f):
        ids = {c["id"] for c in g.mine(1, name=card_name) if not c.get("tapped")}
        return next((o["actionId"] for o in f.get("options", []) if card_of(o["actionId"]) in ids), None)
    return first


def lands(*names):
    """Ready when seat 1 has these lands, untapped."""
    def ready(g):
        need = {}
        for n in names:
            need[n] = need.get(n, 0) + 1
        return all(len(g.untapped_lands(1, name=n)) >= k for n, k in need.items())
    return ready


def strike(name, land, expect, on=None):
    hand = [land, "Mountain", "Mountain", "Lightning Strike", "Lightning Strike"]
    deck = [("Mountain", 30), ("Lightning Strike", 20), (land, 10)]
    return take_back(name, deck, hand, ["Mountain"] * 6, "Lightning Strike",
                     lands(land, "Mountain"), tap(land), expect, on=on)


def basic():
    return strike("basic", "Mountain", ("back",))


def dual():
    return strike("dual", "Taiga", ("back",))


def pain():
    def red(g, f, st):
        # The Reef's colored ability (the one that deals damage), not its {C}.
        return next((o["actionId"] for o in f.get("options", []) if "damage" in (o.get("label") or "")), None)

    return strike("pain", "Shivan Reef", ("reason", NOT_UNDOABLE), on={"chooseManaAbility": red})


def sacrificed():
    hand = ["Mountain", "Mountain", "Lotus Petal", "Lightning Strike", "Lightning Strike"]
    deck = [("Mountain", 30), ("Lightning Strike", 20), ("Lotus Petal", 10)]

    def precast(g, f):
        return g.option(f, name="Lotus Petal", zone="hand", land=False) if not g.mine(1, name="Lotus Petal") else None

    def ready(g):
        return bool(g.mine(1, name="Lotus Petal")) and len(g.untapped_lands(1)) >= 1

    return take_back("sacrificed", deck, hand, ["Mountain"] * 6, "Lightning Strike", ready, tap("Lotus Petal"),
                     ("gone",), on={"precast": precast})


def creature():
    hand = ["Forest", "Forest", "Llanowar Elves", "Grizzly Bears", "Grizzly Bears"]
    deck = [("Forest", 30), ("Llanowar Elves", 15), ("Grizzly Bears", 15)]

    def precast(g, f):
        return g.option(f, name="Llanowar Elves", zone="hand", land=False) \
            if not g.mine(1, name="Llanowar Elves") else None

    def ready(g):
        # The Elves came a turn before (the game offers them only when they can tap).
        return bool(g.mine(1, name="Llanowar Elves")) and len(g.untapped_lands(1)) >= 1

    return take_back("creature", deck, hand, ["Forest"] * 6, "Grizzly Bears", ready, tap("Llanowar Elves"),
                     ("back",), on={"precast": precast})


def hybrid():
    hand = ["Forest", "Mountain", "Mountain", "Manamorphose", "Manamorphose"]
    deck = [("Mountain", 25), ("Forest", 15), ("Manamorphose", 20)]
    return take_back("hybrid", deck, hand, ["Mountain"] * 6, "Manamorphose", lands("Forest", "Mountain"),
                     tap("Forest"), ("back",))


def phyrexian():
    hand = ["Swamp", "Swamp", "Swamp", "Vault Skirge", "Vault Skirge"]
    deck = [("Swamp", 40), ("Vault Skirge", 20)]
    return take_back("phyrexian", deck, hand, ["Swamp"] * 6, "Vault Skirge", lands("Swamp", "Swamp"),
                     tap("Swamp"), ("back",))


def x_cost():
    hand = ["Mountain"] * 4 + ["Blaze", "Blaze"]
    deck = [("Mountain", 40), ("Blaze", 20)]

    def announce(g, f, st):
        two = next((o["actionId"] for o in f.get("options", []) if (o.get("label") or "").strip() == "X = 2"),
                   None)
        return two or f["options"][-1]["actionId"]

    return take_back("x", deck, hand, ["Mountain"] * 6, "Blaze", lands("Mountain", "Mountain", "Mountain"),
                     tap("Mountain"), ("back",), on={"announceRequirements": announce})


def convoke():
    hand = ["Mountain", "Mountain", "Mountain", "Raging Goblin", "Raging Goblin", "Stoke the Flames"]
    deck = [("Mountain", 30), ("Raging Goblin", 15), ("Stoke the Flames", 15)]
    convoked = []

    def precast(g, f):
        return g.option(f, name="Raging Goblin", zone="hand", land=False) \
            if len(g.mine(1, name="Raging Goblin")) < 2 else None

    def ready(g):
        return len(g.mine(1, name="Raging Goblin")) >= 2 and len(g.untapped_lands(1, name="Mountain")) >= 3

    def pick(g, f, st):
        casting = any(c.get("id") == st["card"] for c in g.state.get(1, {}).get("casting") or [])
        goblins = [o["actionId"] for o in f["options"]
                   if any(c["id"] == card_of(o["actionId"]) for c in g.mine(1, name="Raging Goblin"))]
        if casting and goblins and len(convoked) < 2:
            convoked.append(card_of(goblins[0]))
            return goblins[0]
        return "pass"

    return take_back("convoke", deck, hand, ["Mountain"] * 6, "Stoke the Flames", ready, tap("Mountain"),
                     ("back",), reasons={"Raging Goblin": CONVOKED},
                     on={"precast": precast, "chooseCardsForConvokeOrImprovise": pick})


SCENARIOS = {"basic": basic, "dual": dual, "creature": creature, "hybrid": hybrid, "phyrexian": phyrexian,
             "x": x_cost, "pain": pain, "sacrificed": sacrificed, "convoke": convoke}

if __name__ == "__main__":
    worst = 0
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        verdict_, message, found = scenario()
        if verdict_ == "inconclusive":
            # A fresh shuffle, up to three games in all.
            for _ in range(2):
                verdict_, message, found = scenario()
                if verdict_ != "inconclusive":
                    break
        code = {"ok": 0, "inconclusive": 2, "wrong": 1}[verdict_]
        worst = 1 if 1 in (worst, code) else max(worst, code)
        print(f"{name}: {verdict_.upper()}: {message}")
        if verdict_ != "ok":
            print("  " + json.dumps(found, default=str)[:900])
        sys.stdout.flush()
    sys.exit(worst)
