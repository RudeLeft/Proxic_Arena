"""Spec 0245 (Decision 107 S9, HID-001): a hand you have seen never says which card left it.

    python -I scripts/lab/check-seen-worlds.py <worker.jar> <res-root> [trace.jsonl|trace-dir] [scenario...]

The two worlds test. Alice (seat 1) looks at Bob's hand with Peek; then Bob
does something nobody can read, once with one card and once with another: the
same two decks, the same hands, the same clicks. Everything the worker sends
for Alice, and for the spectators (seat 0), must be the same in both games,
line by line: any difference is something that tells her which card it was.

Ids: the numbers Arena makes up for a card that came out of a hidden zone
(1,000,001 and up) are compared as they are. The game's own ids differ with
the shuffle, so each is replaced by "the first one seen", "the second one
seen"...: a card sent under an id Alice saw in the hand would still show, as
the same number twice. And no card she may not know is ever sent under the
game's own id.

Each row also says what Alice's list must read in the end (`seenHands`), or
that the hand is still shown face up where everybody can be sure.

Exit 0 when every row held, 1 when one did not, 2 when a game never reached
its moment.
"""
import json
import os
import re
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of, doing, play_scenarios, settle  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
PLAY = "chooseSpellAbilityToPlay"
I, M, U = "Island", "Mountain", "Unsummon"
CRAG, CLOUD = "Battering Craghorn", "Krosan Cloudscraper"
FIRST_WIRE = 1_000_001


def trace_path(name):
    if not TRACES:
        return tempfile.mktemp(suffix=f"-worlds-{name}.jsonl")
    if TRACES.endswith(".jsonl"):
        return TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    return os.path.join(TRACES, f"worlds-{name}.jsonl")


def deck(deal, fill):
    counts = {}
    for zone in ("hand", "top", "battlefield"):
        for name in deal.get(zone, []):
            counts[name] = counts.get(name, 0) + 1
    counts[fill] = counts.get(fill, 0) + 60 - sum(counts.values())
    # One order in both worlds, whatever the deal says.
    return sorted(counts.items())


class World:
    """One game, played by [steps]: (seat, name, pick), each used once and in
    order; pick(game, frame) gives the action id or None to wait."""

    def __init__(self, name, alice, bob, steps, until, max_turn=6, fill1=I, fill2=M):
        self.views = {0: [], 1: []}
        self.steps, self.st = list(steps), {}
        self.until = until
        self.g = Game(deck(alice, fill1), deck(bob, fill2), jar=JAR, res=RES, trace=False,
                      deal={1: alice, 2: bob})
        self.g.trace = Tee(open(trace_path(name), "w", encoding="utf-8", buffering=1), self)
        self.g.st = self.st
        self.g.run(self.policy, until=lambda g: not self.steps and until(g), max_turn=max_turn)

    def heard(self, frame):
        """What the server would hand on for Alice and for the spectators."""
        kind = frame.get("type")
        if kind == "MATCH_SNAPSHOT":
            seat = frame["state"].get("seat")
            if seat in self.views:
                self.views[seat].append(frame["state"])
        elif kind == "DECISION_REQUEST":
            if frame["authorisedSeat"] == 1:
                self.views[1].append({k: v for k, v in frame.items() if k not in ("decisionId", "messageId")})
            else:
                # The waiting line: who is asked, what kind of thing, and about which card.
                about = frame.get("about") or {}
                for seat in self.views:
                    own = (frame.get("subjectFor") or {}).get(str(seat))
                    self.views[seat].append({"asked": frame["authorisedSeat"], "kind": frame.get("kind"),
                                             "subject": own or about.get("seen"), "resolving": frame.get("resolving")})

    def policy(self, g, f):
        seat = f["authorisedSeat"]
        if self.steps and self.steps[0][0] == seat:
            picked = self.steps[0][2](g, f)
            if picked:
                self.steps.pop(0)
                return picked
        if f["kind"] == PLAY:
            return None
        if f["kind"] == "chooseStartingPlayer":  # Alice goes first, whoever won the roll
            return "start:play" if seat == 1 else "start:draw"
        if f["kind"] == "chooseCardsToDiscardToMaximumHandSize":  # a land, the same in both games
            return next((o["actionId"] for o in f["options"] if o.get("label") in (I, M, "Forest")), DEFAULT)
        return DEFAULT

    def last(self):
        return next((s for s in reversed(self.views[1]) if "battlefield" in s), {})


class Tee:
    """The trace file, and the frames as the game sees them."""

    def __init__(self, file, world):
        self.file, self.world = file, world

    def write(self, line):
        self.file.write(line)
        row = json.loads(line)
        if row["dir"] == "in":
            self.world.heard(row["frame"])

    def close(self):
        self.file.close()


# --- steps ---------------------------------------------------------------------------------

def empty(g):
    return not any(g.state.get(s, {}).get("stack") for s in (1, 2))


def play(seat, card, turn, contains=None, down=False, newest=None):
    """[seat] plays [card] from its hand on [turn] or later, with the stack empty;
    [newest]: of two copies the one drawn last (True) or the one held longer."""
    def pick(g, f):
        if f["kind"] != PLAY or g.turn < turn or not empty(g) or g.state[seat].get("activeSeat") != seat \
                or g.state[seat].get("phase") != "MAIN1":
            return None
        mine = [c for c in g.mine(seat, "hand") if c.get("name") == card]
        held = g.st.setdefault("held", {})
        for c in mine:
            held.setdefault(c["id"], g.turn)
        if newest is not None:
            mine = sorted(mine, key=lambda c: held[c["id"]], reverse=newest)[:1]
        ids = {c["id"] for c in mine}
        return next((o["actionId"] for o in f["options"] if card_of(o["actionId"]) in ids
                     and ("face down" in (o.get("label") or "").lower()) == down
                     and (contains is None or contains in (o.get("label") or ""))), None)
    return seat, f"play {card}", pick


def note_hand(seat, card):
    """Remember since when each [card] is held (for `newest`)."""
    def pick(g, f):
        held = g.st.setdefault("held", {})
        for c in g.mine(seat, "hand", name=card):
            held.setdefault(c["id"], g.turn)
        return None
    return pick


def use(seat, source, turn, contains=""):
    """[seat] uses an ability of [source] on the battlefield."""
    def pick(g, f):
        if f["kind"] != PLAY or g.turn < turn or not empty(g) or g.state[seat].get("activeSeat") != seat \
                or g.state[seat].get("phase") != "MAIN1":
            return None
        ids = {c["id"] for c in g.mine(seat) if c.get("name") == source}
        return next((o["actionId"] for o in f["options"] if card_of(o["actionId"]) in ids
                     and contains.lower() in (o.get("label") or "").lower()), None)
    return seat, f"use {source}", pick


def target(seat, what):
    """[seat]'s target: a player's name, or "face down" for the face-down creature."""
    def pick(g, f):
        if f["kind"] != "chooseTargetsFor":
            return None
        if what == "face down":
            ids = {c["id"] for c in g.zone(seat, "battlefield") if c.get("faceDown")}
            return next((o["actionId"] for o in f["options"] if o.get("objectId") in ids), None)
        return next((o["actionId"] for o in f["options"] if what in (o.get("label") or "")), None)
    return seat, f"target {what}", pick


def choose(seat, card):
    """[seat] picks [card] (its own hand or library) in whatever question offers it."""
    def pick(g, f):
        if f["kind"] in (PLAY, "applyManaToCost", "chooseTargetsFor", "chooseCardsToDiscardToMaximumHandSize"):
            return None
        return next((o["actionId"] for o in f["options"]
                     if card in (o.get("label") or "") and card_of(o["actionId"])), None)
    return seat, f"choose {card}", pick


def answer(seat, words):
    def pick(g, f):
        if f["kind"] == PLAY:
            return None
        return next((o["actionId"] for o in f["options"] if words.lower() in (o.get("label") or "").lower()), None)
    return seat, f"answer {words}", pick


def peek(turn=1):
    return [play(1, "Peek", turn), target(1, "Bob")]


# --- the comparison ------------------------------------------------------------------------

NOISE = {"stateRevision", "stateVersion", "messageId", "enteredAt", "t", "stamp", "gameEpoch"}


def plain(value, ids):
    """[value] without clocks, the game's own ids by order of first sight."""
    if isinstance(value, dict):
        return {plain(k, ids): plain(v, ids) for k, v in value.items() if k not in NOISE}
    if isinstance(value, list):
        return [plain(v, ids) for v in value]
    if isinstance(value, str):
        # The game's numbers for a card's abilities follow the shuffle too.
        value = re.sub(r"^action:\d+:", "action:", value)
        return re.sub(r"card:(\d+)", lambda m: m.group() if int(m.group(1)) >= FIRST_WIRE
                      else ids.setdefault(m.group(), f"own#{len(ids)}"), value)
    return value


def unknowns(value):
    """Every card sent as unknown under the game's own id."""
    if isinstance(value, dict):
        if value.get("known") is False and re.fullmatch(r"card:\d+", str(value.get("id"))) \
                and int(value["id"][5:]) < FIRST_WIRE:
            yield value["id"]
        for v in value.values():
            yield from unknowns(v)
    elif isinstance(value, list):
        for v in value:
            yield from unknowns(v)


def played(rows):
    start = next((i for i, r in enumerate(rows) if r.get("turn")), len(rows))
    return rows[start:]


def first_difference(a, b, path=""):
    if type(a) is not type(b):
        return f"{path}: {a!r} / {b!r}"
    if isinstance(a, dict):
        for k in sorted(set(a) | set(b)):
            if a.get(k) != b.get(k):
                return first_difference(a.get(k), b.get(k), f"{path}.{k}")
    if isinstance(a, list):
        for i, (x, y) in enumerate(zip(a, b)):
            if x != y:
                return first_difference(x, y, f"{path}[{i}]")
        return f"{path}: {len(a)} / {len(b)} long: {json.dumps((a if len(a) > len(b) else b)[min(len(a), len(b))])[:300]}"
    return f"{path}: {a!r} / {b!r}"


def said(state):
    """Alice's list as the page words it, shortly."""
    hands = [h for h in state.get("seenHands", []) if h["seat"] == 2]
    if not hands:
        return None
    return [" ".join(str(x) for x in (r["count"], r["what"], r.get("then"), r.get("name")) if x) for r in hands[0]["since"]]


def worlds(name, play_one, since, same=True, names=None, shown=None, open_hand=False):
    """Both games; [since] is what the list must say at the end of each
    (None: no list), [names] the cards on it, [shown] the hand's faces;
    [open_hand]: the game shows her the hand itself, so she may know."""
    with ThreadPoolExecutor(2) as both:
        a, b = both.map(play_one, (0, 1))
    found = {"Alice's list": [said(a.last()), said(b.last())], "frames": [len(a.views[1]), len(b.views[1])]}
    left = [w.steps[0][1] for w in (a, b) if w.steps]
    if left:
        return settle([], "", found, f"never got to: {left}")
    problems = []
    for seat in (1, 0):
        ids_a, ids_b = {}, {}
        # From turn 1 on: before it, the roll for who goes first is the dice's.
        rows_a = [plain(s, ids_a) for s in played(a.views[seat])]
        rows_b = [plain(s, ids_b) for s in played(b.views[seat])]
        if same and rows_a != rows_b:
            problems.append(f"{'Alice' if seat else 'the spectators'} can tell the two games apart: "
                            f"{first_difference(rows_a, rows_b)}")
        for world in (a, b):
            bad = sorted({i for s in world.views[seat] for i in unknowns(s)})
            if bad and not open_hand:
                problems.append(f"seat {seat} is sent the game's own id of a card it may not know: {bad}")
    if any(s.get("seenHands") or s.get("otherHands") for w in (a, b) for s in w.views[0]):
        problems.append("the spectators are sent a hand")
    for i, world in enumerate((a, b)):
        want = since[i] if isinstance(since, tuple) else since
        if said(world.last()) != want:
            problems.append(f"game {i + 1}: the list says {said(world.last())}, expected {want}")
        hand = [c["name"] for c in world.last().get("otherHands", []) if c["seat"] == 2]
        want_hand = shown[i] if isinstance(shown, tuple) else shown
        if sorted(hand) != sorted(want_hand or []):
            problems.append(f"game {i + 1}: Bob's hand is shown as {hand}, expected {want_hand}")
        if names and [c["name"] for h in world.last().get("seenHands", []) for c in h["cards"]] != names:
            problems.append(f"game {i + 1}: the list is {world.last().get('seenHands')}, expected {names}")
    return settle(problems, f"the same for Alice and the spectators in both games: {said(a.last())}" if same
                  else f"as everybody saw it: {found['Alice' + chr(39) + 's list']}", found)


SCENARIOS = {}


def row(fn):
    SCENARIOS[fn.__name__.replace("_", "-")] = fn
    return fn


ALICE = {"battlefield": [I] * 6, "hand": ["Peek", "Peek", U, U, I, I, I]}
MORPHS = [CRAG, CLOUD]


def bob(hand, top=(), field=(), lands=6):
    return {"battlefield": [M] * lands + list(field), "hand": list(hand) + [M] * (7 - len(hand)), "top": list(top)}


def turn_is(n):
    return lambda g: g.turn >= n


@row
def two_morphs():
    """Two creatures that can be played face down, both seen."""
    return worlds("two-morphs", lambda w: World(
        f"two-morphs-{w}", ALICE, bob(MORPHS, [M, M]),
        peek() + [play(2, MORPHS[w], 2, down=True)], turn_is(3)),
        ["1 faceDown", "1 drawn"], names=[CRAG, CLOUD] + [M] * 5)


@row
def drew_first():
    """One seen, one drawn since: was it the new card?"""
    return worlds("drew-first", lambda w: World(
        f"drew-first-{w}", ALICE, bob([CRAG], [CLOUD, M]),
        peek() + [play(2, MORPHS[w], 2, down=True)], turn_is(3)),
        ["1 faceDown", "1 drawn"])


@row
def second_copy():
    """An Opt seen, a second drawn since: which one is cast?"""
    def one(w):
        step = play(2, "Opt", 2, newest=bool(w))
        return World(f"second-copy-{w}", ALICE, bob(["Opt"], ["Opt", M, M], [I]), peek() + [step], turn_is(3))
    return worlds("second-copy", one, ["1 cast Opt", "1 discarded Mountain", "2 drawn"])


@row
def back_on_the_library():
    """Dream Cache: two cards put back on top of the library."""
    return worlds("back-on-top", lambda w: World(
        f"back-on-top-{w}", ALICE, bob(["Dream Cache", *MORPHS], [M] * 5, [I] * 3),
        peek() + [play(2, "Dream Cache", 2), choose(2, MORPHS[w]), choose(2, M)], turn_is(3)),
        ["1 cast Dream Cache", "1 discarded Mountain", "2 onLibrary", "4 drawn"])


@row
def under_the_library():
    """Dream Cache the other way: both under the library."""
    return worlds("under-library", lambda w: World(
        f"under-library-{w}", ALICE, bob(["Dream Cache", *MORPHS], [M] * 5, [I] * 3),
        peek() + [play(2, "Dream Cache", 2), choose(2, MORPHS[w]), choose(2, M), answer(2, "bottom")], turn_is(3)),
        ["1 cast Dream Cache", "1 discarded Mountain", "2 underLibrary", "4 drawn"])


@row
def exiled_face_down():
    """Bane Alley Broker exiles a card from the hand face down."""
    return worlds("exiled-face-down", lambda w: World(
        f"exiled-face-down-{w}", ALICE, bob(MORPHS, [M] * 4, ["Bane Alley Broker"]),
        peek() + [use(2, "Bane Alley Broker", 2), choose(2, MORPHS[w])], turn_is(3)),
        ["1 discarded Mountain", "1 exiledFaceDown", "2 drawn"])


@row
def scroll_rack():
    """Scroll Rack: exiled face down, then onto the library."""
    return worlds("scroll-rack", lambda w: World(
        f"scroll-rack-{w}", ALICE, bob(MORPHS, [M] * 4, ["Scroll Rack"]),
        peek() + [use(2, "Scroll Rack", 2), choose(2, MORPHS[w])], turn_is(3)),
        ["1 discarded Mountain", "1 exiledFaceDown library", "1 drawn", "1 taken"])


@row
def foretold():
    """Foretell: one of two seen cards, exiled face down for {2}."""
    cards = ["Behold the Multiverse", "Saw It Coming"]
    def one(w):
        def pick(g, f):
            if f["kind"] != PLAY or g.turn < 2 or not empty(g) or g.state[2].get("activeSeat") != 2:
                return None
            ids = {c["id"] for c in g.mine(2, "hand", name=cards[w])}
            return next((o["actionId"] for o in f["options"] if card_of(o["actionId"]) in ids
                         and "foretell" in (o.get("label") or "").lower()), None)
        return World(f"foretold-{w}", ALICE, bob(cards, [M] * 3, [I] * 3), peek() + [(2, "foretell", pick)], turn_is(3))
    return worlds("foretold", one, ["1 foretold", "1 drawn"])


@row
def hideaway():
    """Mosswort Bridge hides one of two seen... of the library's cards: nothing to do with the hand."""
    field = {"battlefield": ["Forest"] * 4, "hand": ["Mosswort Bridge"] + ["Forest"] * 6, "top": ["Forest", *MORPHS, "Forest", "Forest"]}
    return worlds("hideaway", lambda w: World(
        f"hideaway-{w}", ALICE, field, peek() + [play(2, "Mosswort Bridge", 2), choose(2, MORPHS[w])],
        turn_is(3), fill2="Forest"), ["1 played Mosswort Bridge", "1 drawn"])


@row
def back_in_hand():
    """The face-down creature goes back to Bob's hand, and he plays one face down again."""
    return worlds("back-in-hand", lambda w: World(
        f"back-in-hand-{w}", ALICE, bob(MORPHS, [M] * 4),
        peek() + [play(2, CRAG, 2, down=True), play(1, U, 3), target(1, "face down"),
                  play(2, MORPHS[w], 4, down=True)], turn_is(5)),
        ["1 discarded Mountain", "1 faceDown hand", "1 faceDown", "2 drawn"])


@row
def a_second_look():
    """Peek again after the face-down creature: the list starts afresh, and the next one is as closed as the first."""
    return worlds("second-look", lambda w: World(
        f"second-look-{w}", ALICE, bob([CRAG, CLOUD, CRAG, CLOUD], [M] * 5),
        peek() + [play(2, CRAG, 2, down=True)] + peek(3) + [play(2, MORPHS[w], 4, down=True)], turn_is(5)),
        ["1 faceDown", "1 drawn"])


# --- where everybody saw it: not two worlds, but the right words ------------------------------

@row
def it_dies():
    """The face-down creature dies: everybody sees what it was."""
    alice = {"battlefield": [I] * 3 + [M] * 3, "hand": ["Peek", "Lightning Bolt", I, I, I, I, I]}
    return worlds("it-dies", lambda w: World(
        f"it-dies-{w}", alice, bob(MORPHS, [M] * 3),
        peek() + [play(2, MORPHS[w], 2, down=True), play(1, "Lightning Bolt", 3), target(1, "face down")],
        turn_is(4)), tuple([f"1 faceDown graveyard {n}", "1 drawn"] for n in MORPHS), same=False)


@row
def turned_up():
    """Turned face up: the list says what it was."""
    return worlds("turned-up", lambda w: World(
        f"turned-up-{w}", ALICE, bob(["Battering Craghorn", "Skirk Commando"], [M] * 4),
        peek() + [play(2, ["Battering Craghorn", "Skirk Commando"][w], 2, down=True),
                  use(2, ["Battering Craghorn", "Skirk Commando"][w], 4, "morph")],
        lambda g: g.turn >= 5),
        tuple(["1 discarded Mountain", f"1 faceDown up {n}", "2 drawn"] for n in ("Battering Craghorn", "Skirk Commando")), same=False)


@row
def in_sight():
    """Played, cast and discarded in sight, and nothing drawn: the hand stays shown, less those."""
    alice = {"battlefield": [I] * 4 + ["Swamp"] * 3, "hand": ["Peek", "Raven's Crime", I, I, I, I, I]}
    return worlds("in-sight", lambda w: World(
        f"in-sight-{w}", alice, bob(["Grizzly Bears", "Opt", CRAG], [M] * 4),
        peek() + [play(1, "Raven's Crime", 1), target(1, "Bob"), choose(2, ["Grizzly Bears", "Opt"][w])],
        lambda g: len(g.zone(1, "graveyard", owner=2)) == 1 and empty(g)),
        None, same=False, shown=(["Opt", CRAG] + [M] * 4, ["Grizzly Bears", CRAG] + [M] * 4))


@row
def plotted():
    """Plotted: exiled face up, so everybody sees which it was, and the hand stays shown."""
    cards = ["Slickshot Show-Off", "Highway Robbery"]
    def one(w):
        def pick(g, f):
            if f["kind"] != PLAY or g.turn < 2 or not empty(g) or g.state[2].get("activeSeat") != 2:
                return None
            ids = {c["id"] for c in g.mine(2, "hand", name=cards[w])}
            return next((o["actionId"] for o in f["options"] if card_of(o["actionId"]) in ids
                         and "plot" in doing(o.get("label") or "").lower()), None)
        return World(f"plotted-{w}", ALICE, bob(cards, [M] * 3), peek() + [(2, "plot", pick)],
                     lambda g: any(c.get("name") == cards[w] for c in g.zone(1, "exile", owner=2)) and empty(g))
    return worlds("plotted", one, (["1 exiled Slickshot Show-Off", "1 drawn"], ["1 exiled Highway Robbery", "1 drawn"]), same=False)


@row
def playing_his_turn():
    """Alice plays Bob's whole turn (Mindslaver): his hand is hers to see, as before this spec."""
    alice = {"battlefield": [I] * 6 + ["Mindslaver"], "hand": ["Peek"] + [I] * 6}
    return worlds("playing-his-turn", lambda w: World(
        f"playing-his-turn-{w}", alice, bob(MORPHS, [M] * 3),
        [use(1, "Mindslaver", 1), target(1, "Bob")], lambda g: g.turn == 2 and g.state[2].get("phase") == "MAIN1"),
        None, same=False, open_hand=True, shown=(MORPHS + [M] * 6,) * 2)


@row
def telepathy():
    """A hand revealed for good: as before this spec, its faces as they are, and no list."""
    alice = {"battlefield": [I] * 6, "hand": ["Telepathy", "Peek"] + [I] * 5}
    return worlds("telepathy", lambda w: World(
        f"telepathy-{w}", alice, bob(MORPHS, [M] * 3),
        [play(1, "Telepathy", 1)] + peek() + [play(2, MORPHS[w], 2, down=True)], turn_is(3)),
        None, same=False, open_hand=True, shown=tuple([MORPHS[1 - w]] + [M] * 6 for w in (0, 1)))


if __name__ == "__main__":
    play_scenarios(SCENARIOS, ONLY, show=3000, evidence=True)
