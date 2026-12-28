"""Spec 0243 (Phase 12 Decision 106, S7 A and S8 D) -- whose vote it is, and the damage that kills.

    python -I -X utf8 scripts/lab/check-votes-and-kill.py <worker.jar> <res> [trace.jsonl] [game ...]   (CI's Lab list: votes-and-kill)

Votes (CR 701.38): every vote says whose it is -- the player who chooses, or with Illusion of
Choice the other player; one extra vote is a yes or no, two or more a number, each naming the
cards that give it; a player's extra votes stay that player's to take.

Damage to kill (Zilortha, Strength Incarnate; CR 704.5g as it changes it): each creature it covers
whose power and toughness differ is sent with the damage it dies at and what is left, to both
players alike; a creature it does not cover, or an even one, with nothing. The games then deal
that damage, or one less.

A game is its steps in order, as in check-worked-cards.py, whose player this borrows: who is
asked, what, and with which options, and a question no step names is wrong. The games are
played three at a time (LAB_JOBS sets how many).

Exit 0 when every game held, 1 when one did not.
"""
import importlib.util
import os
import sys
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lab import chosen, verdict  # noqa: E402

spec = importlib.util.spec_from_file_location("worked_cards", os.path.join(HERE, "check-worked-cards.py"))
wc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(wc)
VOTE, ONE, NUMBER, AIM, DONE, STACKED = wc.VOTE, wc.ONE, wc.NUMBER, wc.AIM, wc.DONE, wc.STACKED
lands, turn, hand, life, count, have = wc.lands, wc.turn, wc.hand, wc.life, wc.count, wc.have
MAYBE = "confirmAction"
GAMES = {}


def game(name, seat1, seat2, steps, max_turn=4):
    GAMES[name] = (seat1, seat2, steps, max_turn)


def whose(of, *labels):
    """The vote is seat [of]'s, and offers these."""
    def check(g, frame):
        about = frame.get("about") or {}
        if str(about.get("vote")) != str(of):
            return f"the vote asked of seat {frame['authorisedSeat']} is said to be seat {about.get('vote')}'s, not {of}'s"
        return wc.offered(*labels)(g, frame) if labels else None
    return check


def once(prompt):
    def check(g, frame):
        got = (frame.get("prompt"), sorted(g.labels(frame)), (frame.get("about") or {}).get("vote"))
        return None if got == (prompt, ["No", "Vote again"], None) else f"one extra vote is asked as {got}"
    return check


def times(says, *numbers):
    def check(g, frame):
        n = (frame.get("arrange") or {}).get("number") or {}
        got = (frame.get("prompt"), n.get("counts"), n.get("says"), sorted(g.labels(frame)))
        return None if got == ("How many extra votes?", "votes", says, sorted(numbers)) else f"extra votes asked as {got}"
    return check


def dies(want, why):
    """{(seat, card): the fact sent, or None}, on both players' boards."""
    def check(g):
        for viewer in (1, 2):
            for (seat, name), fact in want.items():
                cards = have(g, seat, name, viewer=viewer)
                got = [c.get("dies") for c in cards]
                if not cards or any(x != fact for x in got):
                    return f"{why}: seat {viewer} is shown {name} with {got}, not {fact}"
        return None
    return ("check", check)


PLEA = ("Time", "Knowledge")
ISLANDS = lands(4, "Island")
FOREST = dict(battlefield=["Forest"], fill="Forest")
BROKER = "Vote one more time? Ballot Broker lets you vote an additional time."


def vote(seat, pick, of=None, labels=PLEA, kind=VOTE):
    return ("ask", seat, kind, pick, whose(of or seat, *labels))


def plea(*more):
    return dict(hand=["Plea for Power"], battlefield=[*more, *ISLANDS])


CAST = ("do", 1, "Plea for Power")
game("one-extra", plea("Ballot Broker"), FOREST,
     [CAST, ("ask", 1, MAYBE, "Vote again", once(BROKER)), vote(1, "Time"), vote(1, "Time"), vote(2, "Knowledge"), DONE,
      hand(1, 6), turn(2), wc.active(1)])
game("one-extra-no", plea("Ballot Broker"), FOREST,
     [CAST, ("ask", 1, MAYBE, "No", once(BROKER)), vote(1, "Time"), vote(2, "Knowledge"), DONE, hand(1, 9)])
TWO = "Your two Ballot Brokers let you vote up to two additional times."
for n in (0, 1, 2):
    game(f"two-extra-{n}", plea("Ballot Broker", "Ballot Broker"), FOREST,
         [CAST, ("ask", 1, NUMBER, str(n), times(TWO, "0", "1", "2")), *[vote(1, "Knowledge")] * (n + 1), vote(2, "Time"),
          DONE, hand(1, 9)])
game("mixed-extra", plea("Ballot Broker", "Ballot Broker", "The Valeyard"), FOREST,
     [CAST, ("ask", 1, NUMBER, "3", times("Your two Ballot Brokers and The Valeyard let you vote up to three additional times.",
                                          "0", "1", "2", "3")),
      *[vote(1, "Time")] * 4, vote(2, "Knowledge"), DONE, hand(1, 6)])
# Alice chooses Bob's vote and his extra one; whether he takes it stays his.
game("their-vote", dict(hand=["Illusion of Choice", "Plea for Power"], battlefield=lands(5, "Island")),
     dict(battlefield=["Ballot Broker"], fill="Plains"),
     [("do", 1, "Illusion of Choice"), STACKED, DONE, CAST, vote(1, "Time"),
      ("ask", 2, MAYBE, "Vote again", once(BROKER)), vote(1, "Knowledge", 2), vote(1, "Knowledge", 2), DONE, hand(1, 9)])
game("their-vote-for-a-card", dict(hand=["Illusion of Choice", "Council's Judgment"], battlefield=["Island", *lands(3, "Plains")]),
     dict(battlefield=["Grizzly Bears", "Ornithopter"], fill="Forest"),
     [("do", 1, "Illusion of Choice"), STACKED, DONE, ("do", 1, "Council's Judgment"),
      vote(1, "Grizzly Bears", labels=("Grizzly Bears", "Ornithopter"), kind=ONE),
      vote(1, "Grizzly Bears", 2, ("Grizzly Bears", "Ornithopter"), ONE), DONE,
      count(2, "Grizzly Bears", 0), count(2, "Ornithopter", 1)])
game("vote-in-the-graveyard", dict(hand=["Custodi Squire"], battlefield=lands(5, "Plains"), graveyard=["Grizzly Bears", "Ornithopter"]),
     FOREST,
     [("do", 1, "Custodi Squire"), vote(1, "Ornithopter", labels=("Grizzly Bears", "Ornithopter"), kind=ONE),
      vote(2, "Ornithopter", labels=("Grizzly Bears", "Ornithopter"), kind=ONE), DONE,
      count(1, "Grizzly Bears", 1, "graveyard"), count(1, "Ornithopter", 0, "graveyard")])
game("vote-for-a-player", dict(hand=["Mob Verdict"], battlefield=lands(4, "Mountain")), FOREST,
     [("do", 1, "Mob Verdict"), vote(1, "Bob", labels=("Bob",), kind=ONE), vote(2, "Alice", labels=("Alice",), kind=ONE),
      DONE, life(2, 18), hand(1, 7)])

Z, CARP = "Zilortha, Strength Incarnate", "Ancient Carp"
SEVEN = dict(at=7, left=7)
DEALT = ("until", lambda g: g.state[1].get("battlefield") and "MAIN1" in str(g.state[1].get("phase")))


def needs(*lethal):
    """The split says what each creature still needs, by its power, as the table does."""
    def check(g, frame):
        got = [t.get("lethal") for t in ((frame.get("arrange") or {}).get("divide") or {}).get("targets") or []]
        return None if got == list(lethal) else f"the split says {got} kills, not {list(lethal)}"
    return check


game("kill-divided", dict(hand=["Arc Lightning"], battlefield=[Z, CARP, "Wall of Frost", *lands(3, "Mountain")]), FOREST,
     [("do", 1, "Arc Lightning"), ("ask", 1, AIM, CARP), ("ask", 1, AIM, Z), ("ask", 1, AIM, None),
      ("ask", 1, "divideAsYouChoose", "2", needs(2, 7)), STACKED, DONE,
      count(1, CARP, 0), count(1, Z, 1), dies({(1, Z): dict(at=7, left=6)}, "after 1 damage")])
game("kill-shown", dict(hand=["Lightning Bolt"], battlefield=[Z, CARP, "Grizzly Bears", "Wall of Frost", "Darksteel Myr", "Mountain"]),
     dict(battlefield=[CARP], fill="Forest"),
     [DEALT, dies({(1, Z): SEVEN, (1, CARP): dict(at=2, left=2), (1, "Grizzly Bears"): None, (1, "Wall of Frost"): dict(at=0, left=1),
            (1, "Darksteel Myr"): dict(at=0), (2, CARP): None}, "no damage yet"),
      ("do", 1, "Lightning Bolt"), ("ask", 1, AIM, Z), STACKED, DONE,
      dies({(1, Z): dict(at=7, left=4)}, "after 3 damage"), turn(2),
      dies({(1, Z): SEVEN}, "the turn after")])
game("kill-by-power", dict(hand=["Shock", "Shock"], battlefield=[Z, CARP, "Mountain", "Mountain"]),
     dict(battlefield=[CARP], fill="Forest"),
     [("do", 1, "Shock"), ("ask", 1, AIM, CARP), STACKED, DONE, ("do", 1, "Shock"), ("ask", 1, AIM, Z), STACKED, DONE,
      count(1, CARP, 0), count(1, Z, 1), dies({(1, Z): dict(at=7, left=5)}, "after 2 damage")])
# Toughness 0 still kills (CR 704.5f), and so does any damage with deathtouch (704.5h).
game("kill-toughness", dict(hand=["Last Gasp"], battlefield=[Z, "Swamp", "Swamp"]), FOREST,
     [("do", 1, "Last Gasp"), ("ask", 1, AIM, Z), STACKED, DONE, count(1, Z, 0)])
game("kill-deathtouch", dict(battlefield=[Z]), dict(battlefield=["Typhoid Rats"], fill="Swamp"),
     [("declareAttackers", 1, [Z]), ("declareBlockers", 2, ["Typhoid Rats"]), turn(2), count(1, Z, 0)])
game("kill-leaves", dict(hand=["Doom Blade"], battlefield=[Z, CARP, "Swamp", "Swamp"]), FOREST,
     [DEALT, dies({(1, CARP): dict(at=2, left=2)}, "with it out"), ("do", 1, "Doom Blade"), ("ask", 1, AIM, Z), STACKED, DONE,
      dies({(1, CARP): None}, "once it is gone")])


def play(name, jar, res, base):
    seat1, seat2, steps, max_turn = GAMES[name]
    p = wc.Play(name, seat1, seat2, steps, max_turn)
    return name, p.run(jar, res, f"{base}-{name}.jsonl" if base else None), p


def main(argv):
    jar, res, trace = argv[1], argv[2], argv[3] if len(argv) > 3 else None
    base = trace[: -len(".jsonl")] if trace and trace.endswith(".jsonl") else trace
    names = list(chosen(GAMES, argv[4:]))
    wrong = {}
    with ThreadPoolExecutor(int(os.environ.get("LAB_JOBS", "3"))) as pool:
        for name, problems, p in pool.map(lambda n: play(n, jar, res, base), names):
            print(f"{'right' if not problems else 'WRONG'}  {name}", flush=True)
            for line in problems:
                print(f"       {line[:700]}")
            if problems:
                wrong[name] = problems
                for q in p.log:
                    print(f"       asked {str(q)[:300]}")
    verdict({"wrong": wrong}, [f"{n}: {p[0][:300]}" for n, p in wrong.items()], f"{len(names)} games")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
