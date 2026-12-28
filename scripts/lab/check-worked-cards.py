"""Phase 12 Gate 9 (Decision 8) -- the 24 cards the mapper could not place, worked through by hand.

    python -I -X utf8 scripts/lab/check-worked-cards.py <worker.jar> <res> [trace.jsonl]     (CI's Lab list: worked-cards)
    python -I -X utf8 scripts/lab/check-worked-cards.py --defects <worker.jar> <res> [trace.jsonl]
    python -I -X utf8 scripts/lab/check-worked-cards.py --self-test
    WORKED_ONLY=<game,game> plays only those.

scripts/card-groups/groups.py left 24 deck cards "unknown": their one unusual line is a piece no
other card has, or a Planechase part on a card a deck may hold. Each is played here, in real
two-seat Lab games, until its unusual line has happened, and the result is held to the card's
printed text and the Comprehensive Rules: an extra vote that decides the vote, a vote cast for
another player, a cost paid to ignore an effect, a library searched by another player, lethal
damage read from power, cards from outside the game an opponent chooses among, perpetual lines,
coolness, and what "planeswalk" and "chaos ensues" do where no planar deck is (nothing, and the
game goes on: CR 701.31a).

A game is its steps in order, and strict: who is asked, what, with which options and how many
times. A question no step names is a problem, so an invented one fails as a missing one does.

A game marked `defect` says what the rules ask and fails TODAY: the card is not verified
(docs/register/group-evidence, disposition "defect"). CI does not play those; it names
them. --defects plays them and says which are still wrong: when one passes, take its mark off.

Exit 0 all right, 1 something is wrong. (--defects: 0 when every one still fails, 1 when one passes or crashes.)
"""
import json
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, chosen, verdict  # noqa: E402

ROUTINE = {"mulliganKeepHand", "applyManaToCost", "confirmPayment", "chooseManaAbility", "declareAttackers",
           "declareBlockers", "chooseCardsToDiscardToMaximumHandSize", "chooseStartingPlayer",
           "chooseSpellAbilityToPlay"}


def deck_of(seat):
    counts = {}
    for zone in ("hand", "top", "battlefield", "graveyard"):
        for n in seat.get(zone) or []:
            counts[n] = counts.get(n, 0) + 1
    for n, q in (seat.get("also") or {}).items():
        counts[n] = counts.get(n, 0) + q
    fill = seat.get("fill", "Island")
    deck = [(n, q) for n, q in counts.items() if n != fill]
    deck.append((fill, max(60 - sum(q for _, q in deck), counts.get(fill, 0))))
    return deck


class Play:
    """One game: the steps, in order. A question that is not routine must be the next step's
    ("ask"), from the seat it names: any other is a problem, so who is asked, what, and how many
    times is all part of the check."""

    def __init__(self, name, seat1, seat2, steps, max_turn=6, stops=None):
        self.name, self.steps, self.i = name, [(*s[:2], list(s[2])) if s[0].startswith("declare") else s for s in steps], 0
        self.seats = {1: seat1, 2: seat2}
        self.max_turn = max_turn
        self.stops = stops or {}
        self.problems, self.log = [], []
        self.said = {1: [], 2: []}    # every report window's sentence, by the seat it was told to
        self.game = None

    @property
    def step(self):
        return self.steps[self.i] if self.i < len(self.steps) else None

    def until(self, game):
        for seat in (1, 2):
            told = (game.state.get(seat) or {}).get("action") or {}
            for one in (told, *(told.get("gathered") or [])):
                if one.get("said") and one["said"] not in self.said[seat]:
                    self.said[seat].append(one["said"])
        while self.step is not None and self.step[0] in ("check", "until", "never"):
            kind, fn = self.step[0], self.step[1]
            if not game.state.get(1) or not game.state.get(2):
                return False
            if game.state[1].get("stateRevision") != game.state[2].get("stateRevision"):
                return False
            if kind == "never":
                said = [x for x in self.said[fn] if self.step[2] in x]
                if said:
                    self.problems.append(f"seat {fn} was told {said[0]!r}")
            elif kind == "until":
                if not fn(game):
                    return False
            else:
                p = fn(game)
                if p:
                    self.problems.append(p)
            self.i += 1
        return self.step is None

    def policy(self, game, frame):
        seat, kind = frame["authorisedSeat"], frame.get("kind")
        labels = game.labels(frame)
        s = self.step
        if kind == "chooseStartingPlayer":
            want = "start:play" if seat == 1 else "start:draw"
            return next(o["actionId"] for o in frame["options"] if o["actionId"] == want)
        if kind not in ROUTINE or (s and s[0] == "ask" and s[2] == kind and s[1] == seat):
            self.log.append((game.turn, seat, frame.get("actedForSeat"), kind, frame.get("prompt"), labels[:12]))
        if s is None:
            return DEFAULT
        if s[0] == "ask":
            _, who, want_kind, pick = s[:4]
            if seat == who and kind == want_kind:
                if len(s) > 4:
                    p = s[4](game, frame)
                    if p:
                        self.problems.append(p)
                if callable(pick):
                    pick = pick(game, frame)
                self.i += 1
                if pick is None:
                    return None
                if isinstance(pick, int):
                    return frame["options"][pick]["actionId"]
                o = next((o["actionId"] for o in frame["options"] if pick in (o.get("label") or "")), None)
                if o is None:
                    self.problems.append(f"{kind} to seat {seat} offers no {pick!r}: {labels}")
                    return DEFAULT
                return o
            if kind not in ROUTINE:
                self.problems.append(f"expected {want_kind} to seat {who}, but seat {seat} was asked {kind} "
                                     f"({frame.get('prompt')!r}: {labels})")
                return DEFAULT
        elif kind not in ROUTINE:
            self.problems.append(f"seat {seat} was asked {kind} ({frame.get('prompt')!r}: {labels}), not expected")
            return DEFAULT
        if kind == "chooseSpellAbilityToPlay":
            if s[0] == "do" and s[1] == seat:
                o = game.option(frame, name=s[2], contains=s[3] if len(s) > 3 else None,
                                land=s[4] if len(s) > 4 else None)
                if o:
                    self.i += 1
                    return o
            if s[0] == "offers" and s[1] == seat:
                p = s[2](game, frame)
                if p:
                    self.problems.append(p)
                self.i += 1
                return self.policy(game, frame)
            return None
        if kind in ("declareAttackers", "declareBlockers"):
            if s[0] == kind and s[1] == seat:
                names = {c["id"]: c["name"] for c in game.state[seat]["battlefield"]}
                left = s[2]
                while left:
                    n = left.pop(0)
                    o = next((o["actionId"] for o in frame["options"]
                              if names.get(o.get("objectId")) == n or (o.get("label") or "").startswith(n)), None)
                    if o:
                        return o
                    self.problems.append(f"{kind}: {n} is not offered: {labels}")
                self.i += 1
            return None
        return DEFAULT

    def run(self, jar, res, trace):
        deal = {n: {k: list(s[k]) for k in ("hand", "top", "battlefield", "graveyard") if s.get(k)} for n, s in self.seats.items()}
        for n, s in self.seats.items():
            if s.get("also"):  # its library must still hold them: no chance draw of one, in the first hand or after
                fill = s.get("fill", "Island")
                deal[n]["hand"] = (deal[n].get("hand") or []) + [fill] * (7 - len(deal[n].get("hand") or []))
                deal[n]["top"] = (deal[n].get("top") or []) + [fill] * 3
        side = {n: [(x, s["sideboard"].count(x)) for x in dict.fromkeys(s["sideboard"])]
                for n, s in self.seats.items() if s.get("sideboard")}
        g = Game(deck_of(self.seats[1]), deck_of(self.seats[2]), jar=jar, res=res, trace=trace, deal=deal, sideboards=side)
        g.stops = self.stops
        g.run(self.policy, until=self.until, max_turn=self.max_turn)
        bad = g.stopped_badly()
        if bad:
            self.problems.append(bad)
        if self.step is not None:
            self.problems.append(f"stopped at step {self.i + 1} of {len(self.steps)}: {self.step[:4]} (turn {g.turn})")
        self.game = g
        return self.problems


# --- what a step reads off the boards -------------------------------------------------

def have(game, seat, name, zone="battlefield", viewer=None):
    """The cards named [name] seat [seat] controls (or has) in [zone], as [viewer] is shown them."""
    return [c for c in game.state[viewer or seat][zone] if c.get("name") == name and c["seat"] == seat]


def player(game, seat):
    return next(p for p in game.state[1]["players"] if p["seat"] == seat)


def empty(game):
    return not game.state[1]["stack"] and not game.state[1].get("casting")


STACKED = ("until", lambda g: bool(g.state[1]["stack"]))
DONE = ("until", empty)


def turn(n):
    return ("until", lambda g: g.state[1]["turn"] >= n)


def active(seat):
    return ("check", lambda g: None if g.state[1]["activeSeat"] == seat else
            f"turn {g.state[1]['turn']} is seat {g.state[1]['activeSeat']}'s, not seat {seat}'s")


def is_(what, want, read):
    """One value read off the board must be exactly [want]."""
    def check(g):
        got = read(g)
        return None if got == want else f"{what} is {got!r}, not {want!r}"
    return ("check", check)


def life(seat, n):
    return is_(f"seat {seat}'s life", n, lambda g: player(g, seat)["life"])


def hand(seat, n):
    return is_(f"seat {seat}'s hand", n, lambda g: player(g, seat)["handCount"])


def count(seat, name, n, zone="battlefield"):
    return is_(f"seat {seat}'s {name} in {zone}", n, lambda g: len(have(g, seat, name, zone)))


def lands(n, *names):
    return [x for x in names for _ in range(n)]


def offered(*labels):
    """The question offers exactly these, in any order."""
    def check(game, frame):
        got = sorted(game.labels(frame))
        return None if got == sorted(labels) else f"{frame['kind']} offers {got}, not {sorted(labels)}"
    return check


def acted_for(seat):
    return lambda game, frame: None if frame.get("actedForSeat") == seat else \
        f"{frame['kind']} is asked for seat {frame.get('actedForSeat')}, not {seat}"


VOTE, ONE, MANY, NUMBER, AIM = ("chooseSpellAbilitiesForEffect", "chooseSingleEntityForEffect",
                                "chooseEntitiesForEffect", "chooseNumber", "chooseTargetsFor")


def vote(seat, pick, *choices):
    return ("ask", seat, VOTE, pick, offered(*(choices or ("Time", "Knowledge"))))


def extra(seat, n):
    """One extra vote is a yes or no (spec 0243)."""
    return ("ask", seat, "confirmAction", "Vote again" if n else "No", offered("No", "Vote again"))


BOB = dict(battlefield=["Forest"], fill="Forest")
PLEA = dict(hand=["Plea for Power"])
WALK, CHAOS = "Planeswalk", "Chaos"


def will(one, two):
    """Will of the Planeswalkers: each player's one vote, the caster first (CR 701.38a)."""
    return [vote(1, one, WALK, CHAOS), vote(2, two, WALK, CHAOS), DONE]


def goes_on(n=2):
    """The game has no planar deck: after the vote nothing more is asked, and the next turn is the other
    player's (CR 701.31a, 901.2: planeswalking and chaos belong to a Planechase game)."""
    return [turn(n), active(2 if n % 2 == 0 else 1)]


GAMES = {}


def game(name, cards, seat1, seat2, steps, max_turn=6, defect=None, stops=None):
    GAMES[name] = dict(cards=cards, seat1=seat1, seat2=seat2, steps=steps, max_turn=max_turn, defect=defect, stops=stops)


# --- votes (CR 701.38) ------------------------------------------------------------------

def plea(*more):
    return dict(hand=["Plea for Power"], battlefield=[*more, *lands(4, "Island")])


# Time 2-1 only because the extra vote counted: a 1-1 tie draws three cards instead.
game("ballot-broker", ["Ballot Broker"], plea("Ballot Broker"), BOB,
     [("do", 1, "Plea for Power"), extra(1, 1), vote(1, "Time"), vote(1, "Time"), vote(2, "Knowledge"), DONE,
      hand(1, 6), turn(2), active(1)])
game("ballot-broker-no", ["Ballot Broker"], plea("Ballot Broker"), BOB,
     [("do", 1, "Plea for Power"), extra(1, 0), vote(1, "Time"), vote(2, "Knowledge"), DONE,
      hand(1, 9), turn(2), active(2)])
game("bragos-representative", ["Brago's Representative"], plea("Brago's Representative"), BOB,
     [("do", 1, "Plea for Power"), vote(1, "Time"), vote(1, "Time"), vote(2, "Knowledge"), DONE,
      hand(1, 6), turn(2), active(1)])
COUNCIL = ("Evidence", "Bribery")
game("tivit", ["Tivit, Seller of Secrets"],
     dict(hand=["Tivit, Seller of Secrets"], battlefield=lands(2, "Island", "Swamp", "Plains")), BOB,
     [("do", 1, "Tivit, Seller of Secrets"), extra(1, 1), vote(1, "Evidence", *COUNCIL), vote(1, "Bribery", *COUNCIL),
      vote(2, "Evidence", *COUNCIL), DONE, count(1, "Clue Token", 2), count(1, "Treasure Token", 1),
      turn(3), ("declareAttackers", 1, ["Tivit, Seller of Secrets"]), extra(1, 0), vote(1, "Bribery", *COUNCIL),
      vote(2, "Bribery", *COUNCIL), DONE, life(2, 14), count(1, "Clue Token", 2), count(1, "Treasure Token", 3)])
BURN, DRAW = ("Each artifact creature you control deals 1 damage to that opponent.", "You draw a card and chaos ensues.")
# Every villainous choice Bob faces he faces twice (CR 701.55c): one of each, so both happened.
game("the-valeyard", ["The Valeyard", "Missy"],
     dict(hand=["Plea for Power"], battlefield=["The Valeyard", "Missy", "Ornithopter", *lands(4, "Island")]), BOB,
     [("do", 1, "Plea for Power"), extra(1, 1), vote(1, "Knowledge"), vote(1, "Knowledge"), vote(2, "Time"), DONE,
      hand(1, 9), ("ask", 2, VOTE, BURN, offered(BURN, DRAW)), ("ask", 2, VOTE, DRAW, offered(BURN, DRAW)), DONE,
      life(2, 19), life(1, 20), hand(1, 10), turn(2), active(2)])
# Alice votes for Bob, his extra vote too; whether he takes it stays his. Next turn Bob votes himself.
game("illusion-of-choice", ["Illusion of Choice"],
     dict(hand=["Illusion of Choice", "Plea for Power", "Plea for Power"], battlefield=lands(5, "Island")),
     dict(battlefield=["Ballot Broker"], fill="Plains"),
     [("do", 1, "Illusion of Choice"), STACKED, DONE, hand(1, 7), ("do", 1, "Plea for Power"),
      vote(1, "Time"), extra(2, 1), vote(1, "Time"), vote(1, "Time"), DONE, hand(1, 6),
      turn(2), active(1), ("do", 1, "Plea for Power"), vote(1, "Time"), extra(2, 0), vote(2, "Knowledge"), DONE,
      hand(1, 9), turn(3), active(2)])

# --- another player's library (CR 701.23, 724) --------------------------------------------


def agent_sees(game, frame):
    p = acted_for(2)(game, frame)
    if p:
        return p
    if len(game.state[1].get("otherHands") or []) != 7:
        return "Alice, searching as Bob, is not shown his hand (CR 724.4)"
    return "Bob is shown Alice's hand" if game.state[2].get("otherHands") else None


HELD = "Alice controls you while you search your library."
FOR_YOU = "Alice searched your library for you"


def open_now(game, seat):
    """Every sentence in this seat's open report window."""
    told = (game.state.get(seat) or {}).get("action") or {}
    return [x["said"] for x in (*(told.get("gathered") or []), told) if x.get("said")]


def held(game, frame):
    """Spec 0242: while Alice searches for Bob, Bob is told so, and Alice is not."""
    p = agent_sees(game, frame)
    if p:
        return p
    if open_now(game, 2).count(HELD) != 1:
        return f"Bob is not told once that Alice controls his search: {open_now(game, 2)}"
    return f"Alice is told it too: {open_now(game, 1)}" if HELD in open_now(game, 1) else None


def searched_for(ending, cards=()):
    """Spec 0242: the search is over. Bob is told once what came of it, with the cards; "controls you" is gone."""
    def check(game):
        mine = [x for x in open_now(game, 2) if x.startswith((FOR_YOU, HELD))]
        if mine != [FOR_YOU + ending]:
            return f"Bob is told {open_now(game, 2)}, not once {FOR_YOU + ending!r}"
        told = game.state[2]["action"]
        one = next(x for x in (*(told.get("gathered") or []), told) if x.get("said") == mine[0])
        if [c.get("name") for c in one.get("cards") or []] != list(cards):
            return f"Bob is shown {one.get('cards')}, not {cards}"
        hers = [x for x in open_now(game, 1) if "for you" in x or "controls you" in x]
        return f"Alice is told {hers}" if hers else None
    return ("check", check)


def hears(seat, *words):
    """Exactly these sentences in this seat's open window."""
    return is_(f"seat {seat}'s open window", sorted(words), lambda g: sorted(open_now(g, seat)))


def sight_over(game):
    for seat in (1, 2):
        for key in ("otherHands", "libraryTop"):
            if game.state[seat].get(key):
                return f"after the search seat {seat} still sees {key}"
    return None


game("opposition-agent", ["Opposition Agent"],
     dict(battlefield=["Opposition Agent", "Swamp", "Swamp"], fill="Swamp"),
     dict(hand=["Demonic Tutor"], battlefield=["Swamp", "Swamp"], fill="Swamp", also={"Grizzly Bears": 4}),
     [turn(2), ("do", 2, "Demonic Tutor"), ("ask", 1, ONE, "Grizzly Bears", held), DONE,
      ("check", sight_over), searched_for(" and exiled Grizzly Bears.", ["Grizzly Bears"]), count(2, "Grizzly Bears", 1, "exile"),
      turn(3), ("do", 1, "Grizzly Bears"), STACKED, DONE, count(1, "Grizzly Bears", 1)], 5)
game("opposition-agent-own-search", ["Opposition Agent"],
     dict(hand=["Demonic Tutor"], battlefield=["Opposition Agent", "Swamp", "Swamp"], fill="Swamp",
          also={"Grizzly Bears": 4}), BOB,
     [("do", 1, "Demonic Tutor"), ("ask", 1, ONE, "Grizzly Bears", acted_for(1)), DONE, hand(1, 7),
      count(1, "Grizzly Bears", 1, "hand"), ("never", 1, "controls you"), ("never", 2, "controls you")], 3)
# A search may find nothing (CR 701.23b): the window says so and shows no card.
game("opposition-agent-nothing", ["Opposition Agent"],
     dict(battlefield=["Opposition Agent"], fill="Swamp"),
     dict(hand=["Rampant Growth"], battlefield=["Forest", "Forest"], fill="Forest"),
     [turn(2), ("do", 2, "Rampant Growth"), ("ask", 1, ONE, lambda game, frame: None, held), ("ask", 1, "confirmAction", "Yes"), DONE,
      searched_for(" and found nothing."), count(2, "Forest", 0, "exile"), turn(3)], 3)
# Bob searches because of Alice's own spell: the same words, and what else the spell did is told apart.
game("opposition-agent-path", ["Opposition Agent"],
     dict(hand=["Path to Exile"], battlefield=["Opposition Agent", "Plains"], fill="Plains"),
     dict(battlefield=["Grizzly Bears"], fill="Forest"),
     [("do", 1, "Path to Exile"), ("ask", 1, AIM, "Grizzly Bears"), STACKED,
      ("ask", 2, "confirmAction", "Yes"), ("ask", 1, ONE, "Forest", held), DONE,
      searched_for(" and exiled a Forest.", ["Forest"]), hears(1, "Bob searched their library, putting a Forest into exile, then shuffled."),
      count(2, "Forest", 1, "exile"), turn(2)], 3)
game("opposition-agent-quarter", ["Opposition Agent"],
     dict(battlefield=["Opposition Agent", "Ghost Quarter"], fill="Plains"),
     dict(battlefield=["Forest"], fill="Forest"),
     [("do", 1, "Ghost Quarter", "estroy"), ("ask", 1, AIM, "Forest"), STACKED,
      ("ask", 2, "confirmAction", "Yes"), ("ask", 1, ONE, "Forest", held), DONE,
      searched_for(" and exiled a Forest.", ["Forest"]), count(2, "Forest", 1, "exile"), turn(2)], 3)


# And with no Opposition Agent: Bob searched, so Alice is told, and never "Alice searched"; a "may" refused is no search.
for word, found in (("Yes", True), ("No", False)):
    game(f"path-to-exile-{word.lower()}", [], dict(hand=["Path to Exile"], battlefield=["Plains"], fill="Plains"),
         dict(battlefield=["Grizzly Bears"], fill="Forest"),
         [("do", 1, "Path to Exile"), ("ask", 1, AIM, "Grizzly Bears"), STACKED, ("ask", 2, "confirmAction", word),
          *([("ask", 2, ONE, "Forest")] if found else []), DONE, ("never", 2, "searched"),
          hears(1, *(["Bob searched their library, putting a Forest onto the battlefield, then shuffled."] if found else [])), turn(2)], 3)


def only_named(name):
    """Nothing but cards of this name is offered."""
    def check(game, frame):
        other = sorted({x for x in game.labels(frame) if name not in x})
        return f"also offered {other}" if other else None
    return check


# The same rule under a whole turn's control (CR 724.4): what Alice, playing Bob's turn, is offered of his cards
# outside the game. A Wish and learn offer none; Wizened Arbiter's choice (ChoiceZone Sideboard) does.
SLAVER = dict(battlefield=["Mindslaver", *lands(4, "Mountain")], fill="Mountain")
SLAVED = [("do", 1, "Mindslaver"), ("ask", 1, AIM, "Bob"), STACKED, DONE, turn(2)]
game("mindslaver-wish", [], SLAVER,
     dict(hand=["Burning Wish"], battlefield=lands(3, "Mountain"), fill="Mountain", sideboard=["Duress"]),
     [*SLAVED, ("do", 1, "Burning Wish"), STACKED, DONE, hand(2, 7), turn(3)], 4)
game("mindslaver-learn", [], SLAVER,
     dict(hand=["Cram Session"], battlefield=lands(3, "Swamp"), fill="Swamp", sideboard=["Environmental Sciences"]),
     [*SLAVED, ("do", 1, "Cram Session"), STACKED, ("ask", 1, ONE, "Swamp", only_named("Swamp")), DONE, turn(3)], 4)
game("mindslaver-arbiter", [], SLAVER,
     dict(hand=["Wizened Arbiter"], battlefield=lands(3, "Plains"), fill="Plains", sideboard=["Savannah Lions"]),
     [*SLAVED, ("do", 1, "Wizened Arbiter"), STACKED, DONE, turn(3)], 4)


def no_sideboard_shown(game, frame):
    """CR 724.4: a controlled player's cards outside the game are theirs alone to see."""
    names = {c.get("name") for c in (frame.get("looking") or [])} | set(game.labels(frame))
    return f"Alice is shown Bob's sideboard: {sorted(n for n in names if n)}" \
        if "Isamaru, Hound of Konda" in names else None


LEGENDS = {"Thalia, Guardian of Thraben": 1, "Rhys the Redeemed": 1, "Kiki-Jiki, Mirror Breaker": 1,
           "Krenko, Mob Boss": 1}
game("opposition-agent-sideboard", ["Opposition Agent"],
     dict(battlefield=["Opposition Agent"], fill="Swamp"),
     dict(hand=["Turtles Forever"], battlefield=lands(4, "Plains"), fill="Plains", also=LEGENDS,
          sideboard=["Isamaru, Hound of Konda"]),
     [turn(2), ("do", 2, "Turtles Forever"), ("ask", 1, ONE, "Kiki", no_sideboard_shown), ("ask", 1, ONE, "Krenko"),
      ("ask", 1, ONE, "Rhys"), ("ask", 1, ONE, "Thalia"), ("ask", 2, ONE, "Alice"),
      ("ask", 1, MANY, "Kiki"), ("ask", 1, MANY, "Krenko"), DONE], 3)
game("opposition-agent-words", ["Opposition Agent"],
     dict(battlefield=["Opposition Agent"], fill="Swamp"),
     dict(hand=["Demonic Tutor"], battlefield=["Swamp", "Swamp"], fill="Swamp", also={"Grizzly Bears": 4}),
     [turn(2), ("do", 2, "Demonic Tutor"), ("ask", 1, ONE, "Grizzly Bears", held), DONE, turn(3),
      ("never", 2, "is playing your turn")], 3)
# Alice already plays Bob's whole turn (Mindslaver): he was told that, and is not told it again for one search.
game("mindslaver-agent", [], dict(battlefield=["Mindslaver", "Opposition Agent", *lands(4, "Mountain")], fill="Mountain"),
     dict(hand=["Demonic Tutor"], battlefield=["Swamp", "Swamp"], fill="Swamp", also={"Grizzly Bears": 4}),
     [*SLAVED, ("do", 1, "Demonic Tutor"), ("ask", 1, ONE, "Grizzly Bears"), DONE,
      searched_for(" and exiled Grizzly Bears.", ["Grizzly Bears"]), ("never", 2, "controls you"), turn(3)], 4)

# --- lethal damage by power ---------------------------------------------------------------


def four_to_kill(game, frame):
    """Seven power, three damage already: lethal is four, so eleven of fifteen trample over (CR 702.19b)."""
    fight = next((o["fight"] for o in frame["options"] if o.get("fight")), None)
    got = fight and ([b["lethal"] for b in fight["blockers"]], fight["usual"])
    return None if got == ([4], {"blockers": [4], "player": 11}) else f"the split offered is {got}"


game("zilortha", ["Zilortha, Strength Incarnate"],
     dict(hand=["Shock"], battlefield=["Zilortha, Strength Incarnate", "Wall of Frost", "Fugitive Wizard", "Mountain"]),
     dict(hand=["Lightning Bolt"], battlefield=["Worldspine Wurm", "Mountain"], fill="Forest"),
     [("do", 1, "Shock"), ("ask", 1, AIM, "Wall of Frost"), STACKED, DONE,
      count(1, "Wall of Frost", 0),
      turn(2), ("do", 2, "Lightning Bolt"), ("ask", 2, AIM, "Zilortha"), STACKED, DONE,
      count(1, "Zilortha, Strength Incarnate", 1),
      is_("Zilortha's damage", 3, lambda g: have(g, 1, "Zilortha, Strength Incarnate")[0]["damage"]),
      ("declareAttackers", 2, ["Worldspine Wurm"]), ("declareBlockers", 1, ["Zilortha"]),
      ("until", lambda g: g.state[2]["phase"] == "COMBAT_DECLARE_BLOCKERS" and any(c["blocking"] for c in g.state[2]["battlefield"])),
      ("offers", 2, four_to_kill), turn(3), life(1, 9), count(1, "Zilortha, Strength Incarnate", 0)], 3, stops={2: True})

# --- outside the game (CR 400.11) -----------------------------------------------------------

EXTRA = dict(hand=["Extrapolate the Impossible"], battlefield=lands(2, "Swamp"), fill="Swamp")
game("extrapolate", ["Extrapolate the Impossible"],
     dict(EXTRA, sideboard=["Shock", "Shock", "Opt", "Naturalize"]), BOB,
     [("do", 1, "Extrapolate the Impossible"), ("ask", 1, ONE, "Shock"),
      ("ask", 1, ONE, "Opt", offered("Naturalize", "Opt")), ("ask", 1, ONE, "Bob", offered("Bob")),
      ("ask", 2, ONE, "Opt", offered("Opt", "Shock")), DONE, count(1, "Opt", 1, "hand"),
      count(1, "Shock", 0, "hand"), hand(1, 7), count(1, "Extrapolate the Impossible", 1, "graveyard")], 3)
game("extrapolate-one-name", ["Extrapolate the Impossible"], dict(EXTRA, sideboard=["Opt", "Opt"]), BOB,
     [("do", 1, "Extrapolate the Impossible"), ("ask", 1, ONE, "Opt", offered("Opt", "Opt")), ("ask", 1, ONE, "Bob"),
      DONE, hand(1, 6), count(1, "Opt", 0, "hand"), *goes_on()], 3)
game("extrapolate-nothing", ["Extrapolate the Impossible"], EXTRA, BOB,
     [("do", 1, "Extrapolate the Impossible"), ("ask", 1, ONE, "Bob", offered("Bob")), DONE, hand(1, 6), *goes_on()], 3)
# A search that came up short, told to the opponent as "this deck has no sideboard": both decks have what it denies.
SHORT = [("never", 2, "this deck has no sideboard")]
game("extrapolate-words", ["Extrapolate the Impossible"], dict(EXTRA, sideboard=["Opt", "Opt"]), BOB,
     [("do", 1, "Extrapolate the Impossible"), ("ask", 1, ONE, "Opt"), ("ask", 1, ONE, "Bob"), DONE, turn(2), *SHORT], 3)
TURTLES = dict(hand=["Turtles Forever"], battlefield=lands(4, "Plains"), fill="Plains")
FOUR = ["Isamaru, Hound of Konda", "Kiki-Jiki, Mirror Breaker", "Rhys the Redeemed", "Thalia, Guardian of Thraben"]
game("turtles-forever", ["Turtles Forever"],
     dict(TURTLES, sideboard=FOUR[:2], also={FOUR[2]: 2, FOUR[3]: 1, "Savannah Lions": 2}), BOB,
     [("do", 1, "Turtles Forever"), ("ask", 1, ONE, "Isamaru"), ("ask", 1, ONE, "Rhys"), ("ask", 1, ONE, "Kiki"),
      ("ask", 1, ONE, "Thalia", offered("Thalia, Guardian of Thraben")), ("ask", 1, ONE, "Bob", offered("Bob")),
      ("ask", 2, MANY, "Isamaru", offered(*FOUR)), ("ask", 2, MANY, "Thalia", offered(*FOUR[1:])), DONE,
      count(1, FOUR[0], 1, "hand"), count(1, FOUR[3], 1, "hand"), count(1, FOUR[1], 0, "hand"), hand(1, 8),
      is_("Alice's library", 60 - 7 - 4 - 1 + 1, lambda g: player(g, 1)["libraryCount"])], 3)
game("turtles-forever-nothing", ["Turtles Forever"], dict(TURTLES, also={"Savannah Lions": 2}), BOB,
     [("do", 1, "Turtles Forever"), ("ask", 1, ONE, "Bob", offered("Bob")), DONE, hand(1, 6),
      is_("Alice's library", 49, lambda g: player(g, 1)["libraryCount"]), *goes_on()], 3)
game("turtles-forever-three", ["Turtles Forever"],
     dict(TURTLES, also={FOUR[2]: 1, FOUR[3]: 1}, sideboard=FOUR[:1]), BOB,
     [("do", 1, "Turtles Forever"), ("ask", 1, ONE, "Isamaru"), ("ask", 1, ONE, "Rhys"), ("ask", 1, ONE, "Thalia"),
      ("ask", 1, ONE, "Bob"), DONE, hand(1, 6), is_("Alice's library", 49, lambda g: player(g, 1)["libraryCount"]),
      *goes_on()], 3)

game("turtles-forever-words", ["Turtles Forever"],
     dict(TURTLES, also={FOUR[2]: 1, FOUR[3]: 1}, sideboard=FOUR[:1]), BOB,
     [("do", 1, "Turtles Forever"), ("ask", 1, ONE, "Isamaru"), ("ask", 1, ONE, "Rhys"), ("ask", 1, ONE, "Thalia"),
      ("ask", 1, ONE, "Bob"), DONE, turn(2), *SHORT], 3)

# --- Alchemy and My Little Pony ----------------------------------------------------------------


def purged(seat, name):
    def check(g):
        for viewer in (1, 2):
            cards = [c for c in g.state[viewer]["exile"] if c.get("name") == name]
            if len(cards) != 1 or "costs {2} more" not in cards[0].get("rulesText", "") \
                    or "enters tapped" not in cards[0]["rulesText"]:
                return f"seat {viewer} does not see {name} exiled with its two new lines: {cards}"
            if [u["seat"] for u in cards[0].get("uses") or []] != [seat]:
                return f"{name} in exile is not its owner's alone to play: {cards[0].get('uses')}"
        return None
    return ("check", check)


def tapped_now(seat, name, want=True):
    return is_(f"{name} tapped", [want], lambda g: [c["tapped"] for c in have(g, seat, name)])


def untapped_lands(g, seat, name):
    return sum(1 for c in have(g, seat, name) if not c["tapped"])


game("divine-purge", ["Divine Purge"],
     dict(hand=["Divine Purge"], battlefield=["Savannah Lions", *lands(9, "Plains")], fill="Plains"),
     dict(battlefield=["Grizzly Bears", "Colossal Dreadmaw", *lands(5, "Forest")], fill="Forest"),
     [("do", 1, "Divine Purge"), STACKED, DONE, purged(1, "Savannah Lions"), purged(2, "Grizzly Bears"),
      count(2, "Colossal Dreadmaw", 1), ("do", 1, "Savannah Lions"), STACKED, DONE,
      tapped_now(1, "Savannah Lions"), is_("Alice's untapped Plains", 3, lambda g: untapped_lands(g, 1, "Plains")),
      turn(2), ("do", 2, "Grizzly Bears"), STACKED, DONE, tapped_now(2, "Grizzly Bears"),
      is_("Bob's untapped Forests", 1, lambda g: untapped_lands(g, 2, "Forest"))], 3)
CROW = "Storm Crow"


def pool(want):
    return is_("Alice's mana", want, lambda g: player(g, 1).get("manaPool") or {})


MAIN1 = ("until", lambda g: g.state[1]["phase"] == "MAIN1" and g.state[1]["activeSeat"] == 1)
RAINBOW = {"W": 1, "U": 1, "B": 1, "R": 1, "G": 1}


DASHED = ("until", lambda g: have(g, 1, "Rainbow Dash")[0]["tapped"])
# Nothing is asked as it resolves, so the board waited for is the one with her mana.
MADE = ("until", lambda g: player(g, 1).get("manaPool"))
# 40% on turn 1: nothing. 120% on turn 5: the mana and the card. Reset: nothing on turn 7.
DASH = dict(battlefield=["Rainbow Dash", CROW, CROW, CROW, CROW], fill="Plains")


def cool(percent):
    """Spec 0242: Alice's coolness as both players are sent it, absent at 0; Bob has none."""
    def check(game):
        for viewer in (1, 2):
            got = {p["seat"]: p.get("coolness") for p in game.state[viewer]["players"]}
            if got != {1: percent or None, 2: None}:
                return f"seat {viewer} is sent coolness {got}, not {percent} for seat 1"
        return None
    return ("check", check)


def dash():
    return [("declareAttackers", 1, ["Rainbow Dash", CROW]), turn(3), MAIN1, cool(40), ("do", 1, "Rainbow Dash"),
            DASHED, pool({}), hand(1, 8), cool(40), ("declareAttackers", 1, [CROW] * 4), turn(5), MAIN1, hand(1, 8), cool(120),
            ("do", 1, "Rainbow Dash"), MADE, pool(RAINBOW), hand(1, 9), cool(0), turn(7), MAIN1, hand(1, 8), cool(0),
            ("do", 1, "Rainbow Dash"), DASHED, pool({}), hand(1, 8)]


# Resetting coolness has nothing to choose: the six badges it takes off are one number, not six cards in an order.
game("rainbow-dash", ["Rainbow Dash"], DASH, BOB, dash(), 8)
# The score is the player's, not hers: it stays when she is gone.
game("rainbow-dash-leaves", ["Rainbow Dash"],
     dict(hand=["Swords to Plowshares"], battlefield=["Rainbow Dash", CROW, CROW, "Plains"], fill="Plains"), BOB,
     [cool(0), ("declareAttackers", 1, ["Rainbow Dash", CROW, CROW]), ("until", lambda g: g.state[1]["phase"] == "MAIN2"),
      cool(60), ("do", 1, "Swords to Plowshares"), ("ask", 1, AIM, "Rainbow Dash"), STACKED, DONE,
      count(1, "Rainbow Dash", 0), cool(60), turn(3), cool(60)], 4)

# --- Planechase parts with no planar deck (CR 701.31a, 901; 116.2i) ------------------------------

game("fractured-powerstone", ["Fractured Powerstone"], dict(hand=["Sol Ring"], battlefield=["Fractured Powerstone"]), BOB,
     [("do", 1, "Fractured Powerstone", "oll"), STACKED, tapped_now(1, "Fractured Powerstone"), DONE,
      life(1, 20), hand(1, 7), *goes_on(), turn(3), ("do", 1, "Sol Ring"), STACKED, DONE,
      tapped_now(1, "Fractured Powerstone")], 4)
CYBER = "Artifact Creature - Cyberman"


def cyberman(g):
    for viewer in (1, 2):
        down = [c for c in g.state[viewer]["battlefield"] if c.get("faceDown")]
        if len(down) != 1 or (down[0]["seat"], down[0]["tapped"], down[0]["types"], down[0]["power"],
                              down[0]["toughness"]) != (1, True, CYBER, 2, 2):
            return f"seat {viewer} does not see one tapped face-down 2/2 Cyberman of Alice's: {down}"
    name = next(c for c in g.state[2]["battlefield"] if c.get("faceDown")).get("name")
    return None if name == "Face-down" else f"Bob is told the face-down card is {name}"


# The chaos choice both ways round: damage on turn 1, "draw a card and chaos ensues" on turn 3.
game("missy", ["Missy"], dict(hand=["Shock"], battlefield=["Missy", "Mountain"]),
     dict(battlefield=["Grizzly Bears"], fill="Forest"),
     [("do", 1, "Shock"), ("ask", 1, AIM, "Grizzly Bears"), STACKED, DONE, ("check", cyberman), hand(1, 6),
      ("ask", 2, VOTE, BURN, offered(BURN, DRAW)), DONE, life(2, 19), hand(1, 6), *goes_on(), turn(3),
      ("ask", 2, VOTE, DRAW, offered(BURN, DRAW)), DONE, life(2, 19), hand(1, 8), *goes_on(4)], 5)


def path(card, seat1, before, after, votes):
    """One Path: its own effect, then the vote, ended both ways (a tie is chaos by the card)."""
    for tail, one, two in votes:
        game(f"{card.split()[-1].lower()}-{tail}", [card], dict(seat1, hand=[card, *seat1.get("hand", [])]), seat1["bob"],
             [("do", 1, card), *before, *will(one, two), *after, life(1, 20), life(2, 20),
              count(1, card, 1, "graveyard"), *goes_on()], 3)


BOTH = [("walk", WALK, WALK), ("tie", WALK, CHAOS)]
path("Path of the Animist", dict(battlefield=lands(4, "Forest"), fill="Forest", bob=BOB),
     [("ask", 1, MANY, "Forest"), ("ask", 1, MANY, "Forest")],
     [count(1, "Forest", 6), is_("Alice's untapped Forests", 0, lambda g: untapped_lands(g, 1, "Forest")), hand(1, 6)], BOTH)
path("Path of the Enigma", dict(battlefield=lands(5, "Island"), bob=BOB), [("ask", 1, AIM, "Bob")],
     [hand(1, 6), hand(2, 11)], BOTH)
path("Path of the Ghosthunter", dict(battlefield=lands(5, "Plains"), fill="Plains", bob=BOB),
     [("ask", 1, "announceRequirements", "X = 3")], [count(1, "Spirit Token", 3), hand(1, 6)], BOTH)
path("Path of the Pyromancer", dict(hand=["Shock", "Shock"], battlefield=lands(5, "Mountain"), fill="Mountain", bob=BOB), [],
     [count(1, "Shock", 2, "graveyard"), hand(1, 7)], [("walk", WALK, WALK), ("chaos", CHAOS, CHAOS)])
path("Path of the Schemer", dict(battlefield=lands(5, "Swamp"), top=["Opt", "Opt"], fill="Swamp",
                                 bob=dict(battlefield=["Forest"], top=["Grizzly Bears", "Hill Giant"], fill="Forest")),
     [("ask", 1, ONE, "Hill Giant", offered("Grizzly Bears", "Hill Giant"))],
     [is_("Hill Giant", ["Artifact Creature - Giant"], lambda g: [c["types"] for c in have(g, 1, "Hill Giant")]),
      count(1, "Opt", 2, "graveyard"), count(2, "Grizzly Bears", 1, "graveyard")], BOTH)
SURVEIL = "arrangeForSurveil"
game("start-the-tardis", ["Start the TARDIS"], dict(hand=["Start the TARDIS"], battlefield=lands(4, "Island")), BOB,
     [("do", 1, "Start the TARDIS"), ("ask", 1, SURVEIL, 0), ("ask", 1, SURVEIL, 0), DONE, hand(1, 7),
      count(1, "Island", 2, "graveyard"), count(1, "Start the TARDIS", 1, "graveyard"),
      ("do", 1, "Start the TARDIS"), ("ask", 1, "chooseOptionalCosts", "Jump-start"),
      ("ask", 1, "CostDiscard", "Island"), ("ask", 1, SURVEIL, 0), ("ask", 1, SURVEIL, 0), DONE, hand(1, 7),
      count(1, "Start the TARDIS", 1, "exile"), count(1, "Island", 5, "graveyard"), *goes_on()], 3)
# Her own planeswalk replacement has nothing to replace, even when planeswalk wins the vote.
game("susan-foreman", ["Susan Foreman"],
     dict(hand=["Path of the Animist"], battlefield=["Susan Foreman", *lands(3, "Forest")], fill="Forest"), BOB,
     [("do", 1, "Path of the Animist"), ("ask", 1, MANY, "Forest"), ("ask", 1, MANY, "Forest"), *will(WALK, WALK),
      tapped_now(1, "Susan Foreman"), count(1, "Forest", 5), *goes_on()], 3)
CREW = "CostTapType"
SPELLS = dict(battlefield=["TARDIS", "Grizzly Bears", *lands(10, "Forest")], hand=["Craw Wurm", "Hill Giant", "Grizzly Bears"],
              top=["Forest", "Llanowar Elves"], fill="Forest")
MAIN2 = ("until", lambda g: g.state[1]["phase"] == "MAIN2" and empty(g))
game("tardis", ["TARDIS", "Susan Foreman"], dict(SPELLS, battlefield=["Susan Foreman", *SPELLS["battlefield"]]), BOB,
     [("do", 1, "TARDIS"), ("ask", 1, CREW, "Susan"), ("ask", 1, CREW, "Grizzly"),
      ("declareAttackers", 1, ["TARDIS"]), MAIN2, life(2, 18), ("do", 1, "Craw Wurm"),
      ("ask", 1, ONE, "Llanowar Elves", offered("Llanowar Elves")), ("ask", 1, "confirmAction", "Yes"), DONE,
      count(1, "Llanowar Elves", 1), count(1, "Craw Wurm", 1), ("do", 1, "Grizzly Bears"), STACKED,
      is_("what waits on the stack (no second cascade)", 1, lambda g: len(g.state[1]["stack"])), DONE,
      count(1, "Grizzly Bears", 2), *goes_on()], 3)
game("tardis-no-time-lord", ["TARDIS"], SPELLS, BOB,
     [("do", 1, "TARDIS"), ("ask", 1, CREW, "Grizzly"), ("declareAttackers", 1, ["TARDIS"]), MAIN2, life(2, 18),
      ("do", 1, "Craw Wurm"), STACKED, is_("what waits on the stack (no cascade)", 1, lambda g: len(g.state[1]["stack"])),
      DONE, count(1, "Craw Wurm", 1), count(1, "Llanowar Elves", 0), *goes_on()], 3)

# --- a cost paid to ignore an effect (CR 116.2d) -- see DEFECT -----------------------------------------

# The action is offered on a permanent of your own, and never on an opponent's, where these cards matter.
DEFECT = "P12-G9-IGNORE"


def engine_holds(game, frame):
    bad = [x for x in game.labels(frame) if "Play land" in x or x.startswith("Grizzly Bears")]
    return f"under the Engine the player with the most permanents may still play {bad}" if bad else None


game("damping-engine-own", ["Damping Engine"],
     dict(hand=["Grizzly Bears"], battlefield=["Damping Engine", "Ornithopter", *lands(3, "Forest")], fill="Forest"), BOB,
     [("offers", 1, engine_holds),
      ("do", 1, "Damping Engine"), ("ask", 1, "CostSacrifice", "Ornithopter"), ("do", 1, "Grizzly Bears"), STACKED, DONE,
      count(1, "Grizzly Bears", 1), count(1, "Damping Engine", 1), count(1, "Ornithopter", 0)], 3)
game("damping-engine", ["Damping Engine"],
     dict(hand=["Grizzly Bears", "Forest"], battlefield=["Ornithopter", *lands(3, "Forest")], fill="Forest"),
     dict(battlefield=["Damping Engine"], fill="Plains"),
     [("offers", 1, engine_holds),
      ("do", 1, "Damping Engine"), ("ask", 1, "CostSacrifice", "Ornithopter"), ("do", 1, "Grizzly Bears"), STACKED, DONE,
      count(1, "Grizzly Bears", 1), count(2, "Damping Engine", 1), count(1, "Ornithopter", 0)], 3)
TIM = "Prodigal Sorcerer"


def no_ping(game, frame):
    return "the enchanted creature's ability can be used" if game.option(frame, name=TIM) else None


def curse(own):
    """Alice's Sorcerer, cursed by Bob (or by herself): she pays, then may ping again."""
    caster, at = (1, 1) if own else (2, 2)
    seat = dict(hand=["Volrath's Curse"] if own else [], battlefield=[TIM, *lands(3, "Island")])
    return [seat, dict(hand=[] if own else ["Volrath's Curse"], battlefield=lands(3, "Island")),
            [turn(at), ("do", caster, "Volrath's Curse"), ("ask", caster, AIM, TIM), STACKED, DONE, turn(3),
             ("offers", 1, no_ping), ("do", 1, "Volrath's Curse", "acrifice"), ("ask", 1, "CostSacrifice", "Island"),
             ("do", 1, TIM), ("ask", 1, AIM, "Bob"), STACKED, DONE, life(2, 19)], 4]


def thought(own):
    caster = 1 if own else 2
    return [dict(hand=["Lost in Thought"] if own else [], battlefield=[TIM, *lands(5, "Island")], top=["Opt", "Opt", "Opt"]),
            dict(hand=["Glimpse the Unthinkable", *([] if own else ["Lost in Thought"])],
                 battlefield=["Underground Sea", "Underground Sea", *lands(2, "Island")]),
            [*([("do", 1, "Lost in Thought"), ("ask", 1, AIM, TIM), STACKED, DONE] if own else []),
             turn(2), ("do", 2, "Glimpse the Unthinkable"), ("ask", 2, AIM, "Alice"), STACKED, DONE,
             *([] if own else [("do", 2, "Lost in Thought"), ("ask", 2, AIM, TIM), STACKED, DONE]), turn(3),
             ("offers", 1, no_ping), ("do", 1, "Lost in Thought"), *[("ask", 1, "CostExile", "Opt")] * 3,
             ("do", 1, TIM), ("ask", 1, AIM, "Bob"), STACKED, DONE, life(2, 19), count(1, "Opt", 3, "exile")], 4]


game("volraths-curse-own", ["Volrath's Curse"], *curse(True))
game("volraths-curse", ["Volrath's Curse"], *curse(False))
game("lost-in-thought-own", ["Lost in Thought"], *thought(True))
game("lost-in-thought", ["Lost in Thought"], *thought(False))
# Two of the many cards beyond the 24 the same hole takes in.
game("leonin-arbiter", [], dict(hand=["Demonic Tutor"], battlefield=lands(4, "Swamp"), fill="Swamp"),
     dict(battlefield=["Leonin Arbiter"], fill="Plains"), 
     [("do", 1, "Leonin Arbiter"), ("do", 1, "Demonic Tutor"), ("ask", 1, ONE, "Swamp"), DONE, hand(1, 7)], 3)
game("oonas-prowler", [], dict(hand=["Shock"]), dict(battlefield=["Oona's Prowler"], fill="Swamp"),
     [("do", 1, "Oona's Prowler"), ("ask", 1, "CostDiscard", "Shock"), STACKED, DONE,
      is_("the Prowler's power", [1], lambda g: [c["power"] for c in have(g, 2, "Oona's Prowler")])], 3)


CARDS = {"Ballot Broker", "Tivit, Seller of Secrets", "The Valeyard", "Brago's Representative", "Illusion of Choice",
         "Damping Engine", "Volrath's Curse", "Lost in Thought", "Opposition Agent", "Zilortha, Strength Incarnate",
         "Extrapolate the Impossible", "Turtles Forever", "Divine Purge", "Rainbow Dash", "Fractured Powerstone", "Missy",
         "Path of the Animist", "Path of the Enigma", "Path of the Ghosthunter", "Path of the Pyromancer",
         "Path of the Schemer", "Start the TARDIS", "Susan Foreman", "TARDIS"}


def play(name, jar, res, base):
    g = GAMES[name]
    p = Play(name, g["seat1"], g["seat2"], g["steps"], g["max_turn"], g["stops"])
    return p.run(jar, res, f"{base}-{name}.jsonl" if base else None), p


def self_test():
    """Every card has a game, and a planted fault is caught by the steps themselves."""
    class Board:
        state = {1: {"stack": [], "players": [{"seat": 1, "life": 19, "handCount": 7}], "battlefield": []}, 2: {}}
    bad = []
    missing = CARDS - {c for g in GAMES.values() for c in g["cards"]}
    if missing:
        bad.append(f"no game for {sorted(missing)}")
    if life(1, 20)[1](Board) is None or life(1, 19)[1](Board) is not None:
        bad.append("a wrong life total is not caught")
    if count(1, "Grizzly Bears", 1)[1](Board) is None:
        bad.append("a missing card is not caught")
    asked = {"authorisedSeat": 2, "actedForSeat": 2, "kind": ONE, "prompt": "?", "options": [{"actionId": "a", "label": "x"}]}

    class Lab(Board):
        turn = 1

        @staticmethod
        def labels(frame):
            return [o["label"] for o in frame["options"]]
    for what, step in (("a question to the wrong seat", ("ask", 1, ONE, "x")), ("a question no step names", ("do", 1, "y"))):
        p = Play("planted", {}, {}, [step])
        p.policy(Lab, asked)
        if not p.problems:
            bad.append(f"{what} is not caught")
    p = Play("planted", {}, {}, [("never", 2, "no sideboard")])
    p.said[2].append("this deck has no sideboard")
    Board.state[2] = dict(Board.state[1])
    p.until(Board)
    if not p.problems:
        bad.append("a sentence never to be said is not caught")
    print("\n".join(f"WRONG: {b}" for b in bad) or f"OK: {len(GAMES)} games, all {len(CARDS)} cards, 5 planted faults caught")
    return 1 if bad else 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    defects = "--defects" in argv
    argv = [a for a in argv if a != "--defects"]
    jar, res, trace = argv[1], argv[2], argv[3] if len(argv) > 3 else None
    base = trace[: -len(".jsonl")] if trace and trace.endswith(".jsonl") else trace
    only = [x for x in os.environ.get("WORKED_ONLY", "").split(",") if x]
    names = [n for n in chosen(GAMES, only) if bool(GAMES[n]["defect"]) == defects]
    if not names or (only and len(names) < len(set(only))):
        print(f"WRONG: not all of these are {'recorded defects' if defects else 'games CI plays'}: {', '.join(only)}")
        return 1
    wrong = {}
    for name in names:
        problems, p = play(name, jar, res, base)
        print(f"{'right' if not problems else 'WRONG'}  {name}", flush=True)
        for line in problems:
            print(f"       {line[:700]}")
        if problems:
            wrong[name] = problems
            for q in p.log:
                print(f"       asked {str(q)[:300]}")
    held = {n: g["defect"] for n, g in GAMES.items() if g["defect"]}
    if defects:
        # A crash is never the recorded defect: verdict (lab.py) asks every game whether it stopped badly.
        fixed = [f"{n} is now right, take the mark off" for n in names if n not in wrong]
        verdict({"still wrong": sorted(wrong)}, fixed, f"{len(wrong)} of {len(names)} recorded defects still there")
    print("Not played, each a recorded defect (--defects): " + ", ".join(f"{n} ({d})" for n, d in held.items()))
    # Strict: a step never reached is wrong too, so this check is never "inconclusive" and never replayed.
    verdict({"wrong": wrong}, [f"{n}: {p[0][:300]}" for n, p in wrong.items()], f"{len(names)} games")


if __name__ == "__main__":
    sys.exit(main(sys.argv))
