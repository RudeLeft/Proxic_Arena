"""A seat the computer plays, in real games (docs/features/0311-computer-opponent.md).

    python -I scripts/lab/check-computer.py <worker.jar> <res> [trace.jsonl] [scenario]

  easy     Seat 1 does nothing. The computer plays lands, casts, attacks and wins. Each card that
           leaves its hand is a board of its own, about a second after the last, and each spell it
           casts shows the coins that paid for it.
  hard     Commander: it casts its commander and hits with it.
  taxed    With seat 1's Sphere of Resistance out, a spell shows the cost the computer really paid, once raised.
           Seat 1 concedes as that board comes, and the game ends at once, not after the computer's pause.
  changed  Seat 1's Thought Partition makes a card in its hand cost {5} for good: it pays 5 mana and plays on.
  guesses  It names a card, a creature type and a color against seat 1, who has shown nothing: it goes by its own
           deck, never by seat 1's.
  slaved   Seat 1 takes its turn with Mindslaver: that turn's questions go to seat 1, and the next
           one it plays itself again.
  slaver   It casts Emrakul and plays seat 1's next turn, and seat 1 is asked nothing in it. Its deck also has
           a card the engine marks as one it can't use (Mindslaver): the game starts as any other.

In each, seat 2 is never asked anything. scripts/traces/check-hidden-hands.py reads the traces too.

Exit 0 when every game holds, 1 when one is WRONG, 2 when one never reached its moment
(INCONCLUSIVE).
"""
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lab import DEFAULT, Game, Watch, play_scenarios, settle, trace_of  # noqa: E402

ARGS = sys.argv[3:]
ONLY = [a for a in ARGS if not a.endswith(".jsonl")]
GREEN = [("Forest", 24), ("Grizzly Bears", 18), ("Centaur Courser", 18)]
IDLE = [("Island", 60)]
KEPT = {"hand": ["Forest", "Forest", "Forest", "Grizzly Bears", "Grizzly Bears", "Centaur Courser", "Forest"],
        "top": ["Forest", "Grizzly Bears", "Centaur Courser", "Forest", "Grizzly Bears", "Centaur Courser"]}
ISAMARU = "Isamaru, Hound of Konda"
SLAVER = "Mindslaver"
PARTITION = "Thought Partition"
# A little under the second it waits: the clock here is this script's, not the worker's.
BEAT_S = 0.9
# A concession that waits for the computer's moves takes 6 s; one that doesn't, half a second on a slow machine.
AT_ONCE_S = 2


class Seen(Watch):
    """The boards of a game, and when the computer's hand gave up a card."""

    def __init__(self, g):
        super().__init__(g)
        self.hand, self.left = None, []

    def see(self):
        super().see()
        mine, its = self.g.state.get(1), self.g.state.get(2)
        if not mine or not its:
            return
        count = next(p for p in mine["players"] if p["seat"] == 2)["handCount"]
        if self.hand is not None and count < self.hand and mine.get("activeSeat") == 2 and mine["phase"] != "CLEANUP":
            self.left.append((time.monotonic(), self.hand - count))
        self.hand = count

    def problems(self):
        out = [f"seat 2 was asked {a[1]}" for a in self.g.asked if a[0] == 2]
        if any(n > 1 for _, n in self.left):
            out.append("two cards left its hand in one board")
        gaps = [round(b - a, 2) for (a, _), (b, _) in zip(self.left, self.left[1:])]
        if any(gap < BEAT_S for gap in gaps):
            out.append(f"its moves came less than a second apart: {gaps}")
        return out


SLAVERS = [(SLAVER, 4)]
EMRAKUL = "Emrakul, the Promised End"
# What Grizzly Bears and Centaur Courser cost under one Sphere of Resistance.
MANA_VALUE = {"{2}{G}": 3, "{3}{G}": 4}


def game(name, seat2, deal, seat1=IDLE, level="HARD", **more):
    g = Game(seat1, seat2, trace=trace_of(__file__, name), deal=deal, stops={1: {}}, **more)
    g.computer = {2: level}
    return g, Seen(g)


def easy():
    g, w = game("easy", GREEN, {2: KEPT}, level="EASY")
    g.run(lambda *_: None if _[1]["kind"] == "chooseSpellAbilityToPlay" else DEFAULT,
          until=lambda _: w.see(), max_turn=24)
    paid = [p for p in w.listed(1, "payments") if p.get("seat") == 2 and p.get("mana")]
    found = {"end": g.ended, "turn": g.turn, "left": len(w.left), "paid": paid[:2]}
    problems = w.problems()
    if g.ended and g.ended.get("winningSeat") != 2:
        problems.append("the computer did not win against a player who does nothing")
    if g.ended and not paid:
        problems.append("no coins for its spells")
    return settle(problems, f"won on turn {g.turn}, {len(w.left)} cards played one at a time", found,
                  None if g.ended else "the game did not end")


def hard():
    g, w = game("hard", [("Plains", 99)], {}, seat1=[("Island", 99)], commanders={1: ["Thassa, God of the Sea"], 2: [ISAMARU]})

    def hit(_):
        w.see()
        life = next((p["life"] for p in (g.state.get(1) or {}).get("players", []) if p["seat"] == 1), 40)
        return life < 40

    g.run(lambda *_: None if _[1]["kind"] == "chooseSpellAbilityToPlay" else DEFAULT, until=hit, max_turn=12)
    return settle(w.problems(), f"cast {ISAMARU} and hit with it by turn {g.turn}", {"turn": g.turn},
                  None if hit(None) else "its commander never hit")


def taxed():
    g, w = game("taxed", GREEN, {1: {"hand": [], "battlefield": ["Sphere of Resistance"]}, 2: KEPT},
                seat1=IDLE + [("Sphere of Resistance", 1)])
    said, seen = [], []

    def see(_):
        w.see()
        paid = [p for p in w.listed(2, "payments") if p.get("mana")]
        if paid and not said:
            seen.append(paid[0])
            said.append(time.monotonic())
            g.concede(1)
        return False

    g.run(lambda *_: None, until=see, max_turn=12)
    took = round(time.monotonic() - said[0], 2) if said else None
    found = {"payment": seen, "took": took, "end": g.ended}
    problems = w.problems()
    coins, cost = (len(seen[0]["mana"]), seen[0]["cost"]) if seen else (0, None)
    if seen and (coins != MANA_VALUE.get(cost) or seen[0].get("owing") != "0"):
        problems.append(f"{coins} coins shown against {cost}")
    if said and (not g.ended or g.ended.get("concededSeat") != 1):
        problems.append("the concession did not end the game")
    if said and took > AT_ONCE_S:
        problems.append(f"the concession waited {took} s")
    return settle(problems, f"{cost} paid with {coins} coins; conceded in {took} s", found,
                  None if said else "it never cast a spell")


def changed():
    # A hand it keeps, its only Courser, and too few lands to cast it before seat 1's first turn, whoever begins.
    g, w = game("changed", [("Forest", 30), ("Grizzly Bears", 29), ("Centaur Courser", 1)],
                {1: {"hand": [PARTITION], "battlefield": ["Plains"]},
                 2: {"hand": ["Centaur Courser"] + ["Forest"] * 4 + ["Grizzly Bears"] * 2, "battlefield": ["Forest"]}},
                seat1=[("Plains", 59), (PARTITION, 1)])
    seen = []

    def answer(_, f):
        wanted = PARTITION if f["kind"] == "chooseSpellAbilityToPlay" else "Centaur Courser"
        found = next((o["actionId"] for o in f["options"] if wanted in (o.get("label") or "")), None)
        return found if found or f["kind"] == "chooseSpellAbilityToPlay" else DEFAULT

    def see(_):
        w.see()
        seen.extend(p for p in w.listed(1, "payments") if p.get("seat") == 2 and p.get("mana") and p not in seen)
        return cast()

    def cast():
        return any(c.get("name") == "Centaur Courser" for c in g.zone(1, "battlefield"))

    g.run(answer, until=see, max_turn=10)
    five = [p for p in seen if len(p["mana"]) == 5]
    problems = w.problems()
    if g.ended:
        problems.append(f"the game ended: {g.ended.get('detail')}")
    if cast() and not five:
        problems.append("it did not pay 5 mana")
    return settle(problems, "its card was made to cost {5}, and it paid 5 mana", {"payments": seen, "end": g.ended},
                  None if cast() or g.ended else "it never cast the card")


def guesses():
    traps = {"Booby Trap": ("chosenNames", ["Child of Night"]), "Curse of Wizardry": ("chosenColors", ["black"]),
             "An-Zerrin Ruins": ("chosenType", "Vampire")}
    # Lands for all three in one turn: Booby Trap makes seat 1 reveal what it draws, and then a Goblin has been seen.
    lands = ["Swamp"] * 12 + ["Mountain"] * 12
    g, w = game("guesses", [("Child of Night", 30), ("Swamp", 20), ("Mountain", 20)] + [(t, 1) for t in traps],
                {2: {"hand": list(traps) + ["Swamp"] * 4, "battlefield": lands}}, seat1=[("Raging Goblin", 60)])

    def chosen(_=None):
        w.see()
        return {c["name"]: c.get("states") or {} for c in g.zone(1, "battlefield") if c.get("name") in traps}

    g.run(lambda *_: None if _[1]["kind"] == "chooseSpellAbilityToPlay" else DEFAULT,
          until=lambda _: len(chosen()) == len(traps), max_turn=2)
    said = {name: states.get(traps[name][0]) for name, states in chosen().items()}
    wrong = [f"{name} chose {said[name]}, not its own deck's {traps[name][1]}" for name in said
             if said[name] != traps[name][1]]
    return settle(w.problems() + wrong, f"it chose {list(said.values())}", {"said": said},
                  None if len(said) == len(traps) else "it did not cast all three in one turn")


def slaved():
    g, w = game("slaved", GREEN, {1: {"hand": [], "battlefield": [SLAVER] + ["Island"] * 4}, 2: KEPT}, seat1=IDLE + SLAVERS)
    turns = {}

    def answer(_, f):
        if f["kind"] == "chooseSpellAbilityToPlay" and f.get("actedForSeat", 1) == 1:
            use = next((o["actionId"] for o in f["options"] if "Sacrifice" in (o.get("label") or "")), None)
            return use
        if f["kind"] == "chooseTargetsFor":
            return next((o["actionId"] for o in f["options"] if o.get("objectId") == "player:2" or "Bob" in o["label"]),
                        DEFAULT)
        if f.get("actedForSeat") == 2:
            turns.setdefault(g.turn, []).append(f["authorisedSeat"])
            return None if not f.get("mandatory") else DEFAULT
        return DEFAULT

    def done(_):
        w.see()
        return bool(turns) and g.turn > max(turns) + 2

    g.run(answer, until=done, max_turn=10)
    after = [n for _, n in w.left]
    problems = w.problems()
    if len(turns) > 1:
        problems.append(f"seat 1 played for it in more than one turn: {turns}")
    if turns and not after:
        problems.append("it never played again after its turn was taken")
    return settle(problems, f"seat 1 played its turn {list(turns)}, then it went on", {"turns": turns, "after": after},
                  None if turns else "its turn was never taken")


def slaver():
    # A hand it keeps, with nothing in it that it would rather cast.
    g, w = game("slaver", [("Forest", 60)] + SLAVERS + [(EMRAKUL, 1)],
                {2: {"hand": [EMRAKUL, SLAVER, SLAVER] + ["Forest"] * 4, "battlefield": ["Forest"] * 14}}, seat1=[("Mountain", 40), ("Raging Goblin", 20)])
    taken, asked = [], []

    def see(_):
        w.see()
        s = g.state.get(1) or {}
        mine = next((p for p in s.get("players", []) if p["seat"] == 1), {})
        if mine.get("controlledBy") == 2 and s.get("activeSeat") == 1 and s["turn"] not in taken:
            taken.append(s["turn"])
        return bool(taken) and g.turn > taken[0]

    def answer(_, f):
        if g.turn in taken and (g.state.get(1) or {}).get("activeSeat") == 1:
            asked.append(f["kind"])
        return DEFAULT

    g.run(answer, until=see, max_turn=14)
    problems = w.problems()
    if asked:
        problems.append(f"seat 1 was asked in the turn the computer played: {asked}")
    return settle(problems, f"it played seat 1's turn {taken}", {"taken": taken},
                  None if taken else f"it never cast {EMRAKUL}")


SCENARIOS = {"easy": easy, "hard": hard, "taxed": taxed, "changed": changed, "guesses": guesses, "slaved": slaved, "slaver": slaver}

if __name__ == "__main__":
    play_scenarios(SCENARIOS, ONLY)
