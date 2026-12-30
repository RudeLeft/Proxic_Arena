"""The shape of every board a seat is sent, over whole games;
AGENTS HID-001, HID-003.

    python -I scripts/traces/check-hidden-information.py <trace.jsonl>...
    python -I scripts/traces/check-hidden-information.py --self-test

Reads worker protocol traces (every Mechanics Lab scenario script writes
one when given a trace path, as CI gives it) and holds, for EVERY board
sent to every seat -- both players and the public view (seat 0) -- the
rules that need no other seat's board to check:

  own hand    `hand` is the viewer's own: every card in it is the viewer's
              (`seat` and `owner`), and the public view has no hand, no
              otherHands and no knownTop at all; `sideboard` is
              the viewer's own too (every card the viewer's), and the public
              view has none
  no lists    no board carries a library, and no player entry carries a
              hand, a library or a card list: only counts travel
              (`handCount`, `libraryCount`, `life`, each one present)
  no identity a card the viewer may not identify (`known` false), in ANY
              list of the board, is "Face-down" and carries only the public
              facts of a face-down card (UNKNOWN_KEYS: whose, where, tapped,
              in combat, its 2/2 and the like) -- never a printing, a cost,
              rules text, a base P/T, faces or a picture's owner. A new key
              on such a card fails here until someone decides it is public.
              Its `states` only the public
              ones (UNKNOWN_STATES: never a chosen colour, type or name, never a
              Class level), its `keywords` only a face-down creature's titles,
              never one naming how it turns face up
  typed ids   every object a board lists has a typed id: `card:` in
              the card lists, `stack:` on the stack, `known:` in knownTop,
              `copying:` in copying -- a bare number is no object
  revision    each seat's `stateRevision` never goes backwards

The rules that compare one seat's board with another's -- a card in the
other seat's hand, the library's top, the play log, the opening deal, the
question before its board -- are the other hidden checks'
(check-hidden-hands, check-hidden-tops, check-hidden-log,
check-hidden-mulligans, check-snapshot-first). It reads every Lab game's
trace, far wider than any one game it could play itself.

A page receives the boards rewritten (history lists sent once;
deltas). `scripts/traces/as-sent-traces.py` writes a trace folder again
as the page receives it, or as the page rebuilds it; every hidden check
reads either.

Exit 0 when every board held, 1 when one did not, 2 when the traces held no
boards (the check proved nothing, HID-004).
"""
import json
import sys

# The public facts of a card the viewer may not identify (RUN over the 1.75.0
# release run's 432 traces: face-down morphs and manifests on the battlefield
# or being cast, foretold and Gonti/hideaway cards in exile), and what a
# face-down permanent can publicly have on it.
UNKNOWN_KEYS = {
    "id", "known", "name", "seat", "owner", "kind", "types", "faceDown",
    "tapped", "sick", "attacking", "blocking", "damage", "enteredAt",
    "power", "toughness", "pairedWith", "foretold", "uses", "counters",
    "attachedTo", "attachedToPlayer", "phasedOut",
    # (ViewerSnapshot's face-down branch) the keywords of a face-down
    # creature's face-down state and what effects gave it (a disguised card's
    # ward {2}, a pump's trample), and its public states. Both are checked
    # further by unknown_card_problems: only the public parts may travel.
    "keywords", "states",
}
# The states a card the viewer may not identify may carry (States.of with
# `known` false): each is announced or seen as it happens to a permanent on
# the battlefield. Not here, so failing: a Class's level,
# a chosen colour, creature type or card name, a Case solved,
# harnessed, a battle's protector or a used exhaust / power-up,
# a perpetual change or a text change (sent only to who may look
# at the card, HID-003), and any new state until someone decides it is public.
# Must block (Hunt Down's targets, announced) is public.
UNKNOWN_STATES = {
    "cantAttack", "cantBlock", "mustAttack", "lure", "goadedBy", "detained",
    "exerted", "noUntap", "borrowed", "monstrous", "renowned", "suspected",
    "saddled", "leaves", "mustBlock",
}
# The parts of the two states that are objects (States.borrowed, States.leaves).
STATE_PARTS = {"borrowed": {"until", "from"}, "leaves": {"at", "to"},
               "mustBlock": {"attackers", "from", "each"}}
# A keyword that turns a face-down card face up names the real card's own cost
# (CR 702.37, 702.168): never a public keyword of the face-down 2/2.
TURN_UP_KEYWORDS = ("Morph", "Megamorph", "Disguise")
ID_PREFIX = {"stack": "stack:", "knownTop": "known:", "copying": "copying:"}
PRIVATE_LISTS = ("hand", "otherHands", "knownTop", "sideboard")


def card_lists(state):
    """Every top-level list in a board whose entries are objects with an id."""
    for key, value in state.items():
        if isinstance(value, list) and any(isinstance(c, dict) and "id" in c for c in value):
            yield key, [c for c in value if isinstance(c, dict)]


def unknown_card_problems(card):
    """What the `states` and `keywords` of a card the viewer may not identify
    give away: anything past the public states, or a keyword that is not a
    public one of a face-down creature."""
    problems = []
    if "states" in card:
        states = card["states"]
        if not isinstance(states, dict):
            problems.append(f"states that are not an object: {states!r}")
        else:
            extra = sorted(set(states) - UNKNOWN_STATES)
            if extra:
                problems.append(f"states only who may look at it may know: {extra}")
            for part, allowed in STATE_PARTS.items():
                value = states.get(part)
                if value is None:
                    continue
                if not isinstance(value, dict):
                    problems.append(f"a {part} state that is not an object: {value!r}")
                elif set(value) - allowed:
                    problems.append(f"a {part} state carrying {sorted(set(value) - allowed)}")
    if "keywords" in card:
        keywords = card["keywords"]
        if card.get("kind") != "creature":
            # The worker sends keywords only for a face-down CREATURE.
            problems.append(f"keywords on a {card.get('kind')!r} card: {keywords!r}")
        elif not isinstance(keywords, list) or not all(isinstance(k, str) for k in keywords):
            problems.append(f"keywords that are not a list of titles: {keywords!r}")
        else:
            turn_up = [k for k in keywords if k.split(" ", 1)[0] in TURN_UP_KEYWORDS]
            if turn_up:
                problems.append(f"a keyword naming how it turns face up: {turn_up}")
    return problems


def board_problems(seat, state):
    """Everything wrong with one board sent to `seat` (0 = the public view)."""
    problems = []
    if state.get("seat") not in (None, seat):
        problems.append(f"seat {seat} was sent seat {state.get('seat')}'s board")

    for card in state.get("hand") or []:
        if seat == 0:
            break
        if card.get("seat") != seat or card.get("owner") != seat:
            problems.append(f"seat {seat}'s hand holds a card of seat {card.get('seat')}/owner "
                            f"{card.get('owner')}: {card.get('id')}")
    # A sideboard is sent to its owner alone.
    for card in state.get("sideboard") or []:
        if seat == 0:
            break
        if card.get("seat") != seat or card.get("owner") != seat:
            problems.append(f"seat {seat}'s sideboard holds a card of seat {card.get('seat')}/owner "
                            f"{card.get('owner')}: {card.get('id')}")
    if seat == 0:
        for key in PRIVATE_LISTS:
            if state.get(key):
                problems.append(f"the public view was sent {key}")

    for forbidden in ("library", "libraries"):
        if forbidden in state:
            problems.append(f"seat {seat} was sent {forbidden} contents")
    for player in state.get("players") or []:
        for forbidden in ("hand", "library", "cards"):
            if forbidden in player:
                problems.append(f"seat {seat} was sent {forbidden} contents for seat {player.get('seat')}")
        for required in ("life", "handCount", "libraryCount"):
            if required not in player:
                problems.append(f"seat {seat}'s entry for seat {player.get('seat')} is missing {required}")

    # Which card leads a deck is public; where it is in a hand or a library is its owner's alone, and
    # in a library or out of sight it has no id, or it could be followed when it is drawn.
    for c in state.get("commanders") or []:
        place, has_id = c.get("place"), "id" in c
        if place in ("hand", "library") and c.get("seat") != seat:
            problems.append(f"seat {seat} was told that seat {c.get('seat')}'s commander is in its {place}")
        if place in ("hidden", "library") and (has_id or "id" in (c.get("card") or {})):
            problems.append(f"seat {seat} was sent the id of a commander whose place is {place}")
        if place not in ("hidden", "library") and not str(c.get("id")).startswith("card:"):
            problems.append(f"seat {seat}: untyped id in commanders: {c.get('id')!r}")
    for key, cards in card_lists(state):
        if key == "commanders":
            continue
        prefix = ID_PREFIX.get(key, "card:")
        for card in cards:
            if not str(card.get("id", "")).startswith(prefix):
                problems.append(f"seat {seat}: untyped id in {key}: {card.get('id')!r}")
            if card.get("known") is False:
                if card.get("name") not in (None, "Face-down"):
                    problems.append(f"seat {seat} was told the name of a card it may not see, in {key}: "
                                    f"{card.get('id')} {card.get('name')!r}")
                extra = sorted(set(card) - UNKNOWN_KEYS)
                if extra:
                    problems.append(f"seat {seat}: a card it may not see carries {extra}, in {key}: {card.get('id')}")
                for p in unknown_card_problems(card):
                    problems.append(f"seat {seat}: a card it may not see carries {p}, in {key}: {card.get('id')}")
    return problems


def check(paths):
    problems, boards, cards, unknown = [], 0, 0, 0
    for path in paths:
        last = {}
        with open(path, encoding="utf-8") as f:
            for line in f:
                try:
                    o = json.loads(line)
                except ValueError:
                    continue
                frame = o.get("frame") or {}
                if o.get("dir") != "in" or frame.get("type") != "MATCH_SNAPSHOT":
                    continue
                seat = frame.get("seat")
                state = frame.get("state") or {}
                boards += 1
                for _, listed in card_lists(state):
                    cards += len(listed)
                    unknown += sum(1 for c in listed if c.get("known") is False)
                where = path.replace("\\", "/").rsplit("/", 1)[-1]
                problems += [f"{where}: {p}" for p in board_problems(seat, state)]
                revision = state.get("stateRevision")
                if revision is not None:
                    if seat in last and revision < last[seat]:
                        problems.append(f"{where}: seat {seat}'s revision went backwards: {last[seat]} -> {revision}")
                    last[seat] = revision
    return problems, {"traces": len(paths), "boards": boards, "cards": cards, "unknown cards": unknown}


def self_test():
    """Each rule on made-up boards: a clean board passes, each planted leak fails."""
    me = {"id": "card:1", "seat": 1, "owner": 1, "known": True, "name": "Island"}
    morph = {"id": "card:9", "seat": 2, "owner": 2, "known": False, "name": "Face-down",
             "kind": "creature", "types": "Creature", "power": 2, "toughness": 2, "faceDown": True}
    players = [{"seat": 1, "life": 20, "handCount": 1, "libraryCount": 50},
               {"seat": 2, "life": 20, "handCount": 0, "libraryCount": 50}]
    clean = {"seat": 1, "stateRevision": 5, "hand": [me], "battlefield": [morph],
             "stack": [{"id": "stack:3", "source": "card:9"}], "players": players}
    public = {"seat": 0, "stateRevision": 5, "battlefield": [morph], "players": players}

    def fails(viewer, **change):
        board = dict(clean if viewer else public, **change)
        return bool(board_problems(viewer, board))

    def theirs():
        return dict(me, id="card:2", seat=2, owner=2)

    results = {
        "a clean board passes": not board_problems(1, clean),
        "a clean public board passes": not board_problems(0, public),
        "the other seat's card in my hand fails": fails(1, hand=[me, theirs()]),
        "a stolen card in my hand (owner theirs) fails": fails(1, hand=[dict(me, owner=2)]),
        "a hand in the public view fails": fails(0, hand=[me]),
        "otherHands in the public view fails": fails(0, otherHands=[theirs()]),
        # Your own sideboard passes; another seat's card in it, or any in the public view, fails.
        "my own sideboard passes": not board_problems(1, dict(clean, sideboard=[dict(me, id="card:4")])),
        "the other seat's card in my sideboard fails": fails(1, sideboard=[theirs()]),
        "a sideboard in the public view fails": fails(0, sideboard=[me]),
        "a library list fails": fails(1, library=[me]),
        "a player's hand list fails": fails(1, players=[dict(players[0], hand=[me]), players[1]]),
        "a player without libraryCount fails": fails(1, players=[{"seat": 1, "life": 20, "handCount": 1}]),
        "an unknown card's name fails": fails(1, battlefield=[dict(morph, name="Willbender")]),
        "an unknown card's printing fails": fails(1, battlefield=[dict(morph, printing="LGN-58")]),
        "an unknown card in exile with a cost fails": fails(1, exile=[dict(morph, manaCost="{1}{U}")]),
        "an untyped card id fails": fails(1, battlefield=[dict(morph, id=9)]),
        "a card id on the stack fails": fails(1, stack=[{"id": "card:3"}]),
        "another seat's board fails": fails(1, seat=2),
    }

    def leads(place, seat=2, **more):
        return [dict({"seat": seat, "place": place, "name": "Isamaru, Hound of Konda"}, **more)]

    results.update({
        "a commander in its zone passes": not fails(1, commanders=leads("command", id="card:9")),
        "a commander out of sight passes": not fails(1, commanders=leads("hidden")),
        "my own commander in my hand passes": not fails(1, commanders=leads("hand", 1, id="card:1")),
        "a commander out of sight with an id fails": fails(1, commanders=leads("hidden", id="card:9")),
        "one with its card's id fails": fails(1, commanders=leads("hidden", card={"id": "card:9"})),
        "their commander in their hand fails": fails(1, commanders=leads("hand", id="card:9")),
        "a hand's commander in the public view fails": fails(0, commanders=leads("library")),
        "a commander on the battlefield without an id fails": fails(1, commanders=leads("battlefield")),
    })
    # The face-down branch (HID-004): a disguised 2/2 under Pacifism,
    # goaded, borrowed and leaving at end of turn, with its ward -- all public.
    disguised = dict(morph, keywords=["Ward {2}", "Trample"], states={
        "cantAttack": True, "cantBlock": True, "goadedBy": [1], "detained": True,
        "borrowed": {"until": ["EOT"], "from": "Act of Treason"},
        "leaves": {"at": "end", "to": "exile"}, "noUntap": "next"})
    results.update({
        "a face-down card's public states and ward pass": not board_problems(1, dict(clean, battlefield=[disguised])),
        "the same in the public view pass": not board_problems(0, dict(public, battlefield=[disguised])),
        "a face-down card's chosen colour fails": fails(1, battlefield=[
            dict(disguised, states=dict(disguised["states"], chosenColors=["red"]))]),
        "a face-down card's chosen type fails": fails(1, battlefield=[dict(morph, states={"chosenType": "Elf"})]),
        # The card name it named (Meddling Mage) is a choice made for it.
        "a face-down card's chosen name fails": fails(1, battlefield=[
            dict(morph, states={"chosenNames": ["Counterspell"]})]),
        # A face-down card carries none of the five (a Case solved,
        # harnessed, a battle's protector, a used exhaust or power-up): the
        # worker sends them only to who may identify the card.
        "a face-down card's solved Case fails": fails(1, battlefield=[dict(morph, states={"solved": True})]),
        "a face-down card's harnessed fails": fails(1, battlefield=[dict(morph, states={"harnessed": True})]),
        "a face-down card's protector fails": fails(1, battlefield=[dict(morph, states={"protector": 2})]),
        "a face-down card's used ability fails": fails(0, battlefield=[dict(morph, states={
            "onceOnly": [{"kind": "exhaust", "text": "{2}{R}: Draw a card.", "used": True}]})]),
        "a face-down card's chosen name in the public view fails": fails(0, battlefield=[
            dict(disguised, states=dict(disguised["states"], chosenNames=["Counterspell"]))]),
        "a face-down card's Class level fails": fails(1, battlefield=[dict(morph, states={"classLevel": 2})]),
        # Must block is public; a perpetual or a text change is not.
        "a face-down card's must block passes": not board_problems(1, dict(clean, battlefield=[
            dict(morph, states={"mustBlock": {"attackers": ["card:7"], "from": "Hunt Down"}})])),
        "a face-down card's perpetual change fails": fails(1, battlefield=[dict(morph, states={
            "perpetual": [{"kind": "pt", "power": -1, "toughness": -2}]})]),
        "a face-down card's changed text fails": fails(0, battlefield=[dict(morph, states={
            "changed": {"words": [{"was": "White", "now": "Green"}]}})]),
        "a must block with more than its attackers fails": fails(1, battlefield=[
            dict(morph, states={"mustBlock": {"attackers": ["card:7"], "card": "Serra Angel"}})]),
        "a state nobody called public fails": fails(1, battlefield=[dict(morph, states={"realName": "Serra Angel"})]),
        "states that are not an object fail": fails(1, battlefield=[dict(morph, states=["cantAttack"])]),
        "a borrowed state with more than how long and from what fails": fails(1, battlefield=[
            dict(morph, states={"borrowed": {"until": ["EOT"], "card": "Serra Angel"}})]),
        "a face-down card's morph cost fails": fails(1, battlefield=[dict(morph, keywords=["Morph {1}{U}"])]),
        "a face-down card's disguise cost fails": fails(0, battlefield=[dict(morph, keywords=["Disguise {3}{W}"])]),
        "keywords that are not titles fail": fails(1, battlefield=[dict(morph, keywords=[{"name": "Flying"}])]),
        "keywords on an unknown non-creature fail": fails(1, exile=[dict(morph, kind="unknown",
                                                                         keywords=["Flying"])]),
    })
    import os
    import tempfile
    with tempfile.TemporaryDirectory() as tmp:
        def run(revisions):
            p = os.path.join(tmp, "t.jsonl")
            with open(p, "w", encoding="utf-8") as f:
                for r in revisions:
                    board = dict(clean, stateRevision=r)
                    f.write(json.dumps({"dir": "in", "frame": {"type": "MATCH_SNAPSHOT", "seat": 1,
                                                               "state": board}}) + "\n")
            return check([p])[0]
        results["revisions going up pass"] = not run([3, 4, 4, 7])
        results["a revision going backwards fails"] = bool(run([3, 7, 6]))
    print(json.dumps(results, indent=1))
    return 0 if all(results.values()) else 1


def main(paths):
    if not paths:
        sys.exit(__doc__)
    problems, counts = check(paths)
    print(json.dumps(counts))
    if counts["boards"] == 0:
        print("INCONCLUSIVE: the traces held no boards")
        return 2
    if problems:
        print(f"WRONG: {len(problems)} problem(s)")
        for p in list(dict.fromkeys(problems))[:40]:
            print("  ", p)
        return 1
    print(f"OK: {counts['boards']} boards, {counts['cards']} cards ({counts['unknown cards']} the viewer may not "
          "see): every hand its viewer's own, only counts for libraries, nothing naming an unseen card, "
          "every id typed, no revision backwards")
    return 0


if __name__ == "__main__":
    sys.exit(self_test() if sys.argv[1:] == ["--self-test"] else main(sys.argv[1:]))
