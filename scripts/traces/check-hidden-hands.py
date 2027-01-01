"""No opponent's hand on the wire, over whole games.

    python -I scripts/traces/check-hidden-hands.py <trace.jsonl>...

"Opponent hand identities do not leak through:
snapshot, event, available actions, decision payload, asset URLs,
logs returned to browser." Required evidence: a run.

Reads worker protocol traces (every Mechanics Lab scenario script writes
one when given a trace path, as CI gives it) and compares, round by
round, what each seat was sent with what was in every OTHER seat's hand
at that moment -- read from that seat's own snapshot of the same
revision, the one place a hand is legitimately named. A hidden card's id
is never sent (an id on the wire is a card that can be followed), so the
test is by id:

  snapshot    no card in another seat's hand appears in this seat's
              snapshot, under ANY key -- a zone's `id`, a stack `source`
              or target, a move's `card`, a payment's
              `for` or mana `from`, a roll's `source`, a play
              log line's card: every string that is a card id,
              wherever it sits, and as text in Forge's own wording ("Name
              (48)", a stack entry's description, 2026-11-16) -- except `otherHands`, which is Forge's own
              permission (Mindslaver, a revealed hand). A card that was
              public a moment ago (Krark, the Thumbless returning a
              Lightning Bolt from the stack to its owner's hand,
              2026-11-08) is no exception: its name is history, but its id
              is a live handle on a card now hidden
  seen        a card Forge revealed from another
              seat's hand stays in this seat's otherHands marked `seen` --
              but only while it is in that hand, in the same round (never
              after it has left, even if it comes back unseen); the public
              (spectator) view carries no otherHands and no `seen` at all;
              and a seat's own hand card carries `seen` exactly when another
              seat's board of that round shows it seen
  questions   no option offered to this seat names such a card, by its
              action, its object, or its id as text in its label -- except
              one Forge has revealed to it (Blackmail: Bob's hand shown,
              then "choose one of them"): a card in this seat's otherHands
  events      no notice to this seat names a card that is ONLY in an
              opponent's hand: no copy of that name is anywhere this
              seat can see, and none was revealed to it in otherHands

A reveal was once also a "Looking at Bob's hand: ..." notice
(Reveals.tellRevealed), and this check counted the names in it as
shown. A reveal is a tray or a report window,
never such a notice (check-multiface, check-cost-kinds and check-polish
hold that none comes), so the exceptions come from otherHands alone and
the notice match was removed (2026-12-06).

Asset URLs are attached by the server to cards a snapshot names, and
logs (the worker's stderr) are never sent to a browser at all; both
follow from the first line, and are held by MatchArtTest and the
routes respectively.

Exit 0 when nothing leaked, 1 when something did, 2 when the traces
held no hands to protect.
"""
import json
import re
import sys
from collections import Counter

CARD = re.compile(r"card:(\d+)")
# A card's id in Forge's wording: "Name (48)" -- a word, a space, the number.
TEXT_ID = re.compile(r"[\w'] \((\d+)\)")


def ids_in(node, skip=("otherHands",)):
    """Every card id anywhere in [node], under any key: {id: [where, ...]}."""
    found = {}

    def walk(n, where):
        if isinstance(n, dict):
            for key, child in n.items():
                if key not in skip:
                    walk(child, f"{where}.{key}" if where else key)
        elif isinstance(n, list):
            for child in n:
                walk(child, f"{where}[]")
        elif isinstance(n, str) and CARD.fullmatch(n):
            found.setdefault(n, []).append(where)
        elif isinstance(n, str):
            # Forge's own wording names a card by its id as text ("Sensei's
            # Divining Top (48) - Look at..."): the same handle.
            for m in TEXT_ID.finditer(n):
                found.setdefault(f"card:{m.group(1)}", []).append(f"{where} (text)")

    walk(node, "")
    return found


def names_in(state):
    """Every card name this seat can see, anywhere -- including hands it was shown."""
    names = set()
    for zone in ("hand", "battlefield", "graveyard", "exile", "stack", "otherHands"):
        for c in state.get(zone, []) or []:
            if isinstance(c, dict) and c.get("name"):
                names.add(c["name"])
    return names


def check(path, totals, leaks):
    rounds = {}          # revision -> seat -> state
    latest = {}          # seat -> state
    revealed = {}        # seat -> names ever shown to it in otherHands
    for number, line in enumerate(open(path, encoding="utf-8"), 1):
        entry = json.loads(line)
        if entry.get("dir") != "in":
            continue
        frame = entry["frame"]
        kind = frame.get("type")
        if kind == "MATCH_SNAPSHOT":
            state = frame.get("state") or {}
            seat = state.get("seat")
            rev = state.get("stateRevision")
            rounds.setdefault(rev, {})[seat] = state
            latest[seat] = state
            if state.get("spectator") and (state.get("otherHands") or any(
                    c.get("seen") for z in ("hand", "battlefield") for c in state.get(z, []) or [])):
                leaks.append(f"{path}:{number} rev {rev}: the public view carries another hand or a seen mark")
            # Once every player's board of this
            # round is in: each own hand card is marked seen exactly when
            # another seat is shown it seen.
            players = {s for s, v in rounds[rev].items() if not v.get("spectator")}
            if len(players) >= 2 and (rev, "seen") not in totals["_done"] and all(
                    sum(not p.get("out") for p in v.get("players", [])) <= len(players) for v in rounds[rev].values()):
                totals["_done"].add((rev, "seen"))
                for owner in players:
                    marked = {c["id"] for c in rounds[rev][owner].get("hand", []) if c.get("seen")}
                    shown = {i for s2 in players if s2 != owner
                             for i, c in own_ids(rounds[rev][s2], rounds[rev][owner]) if c.get("seen")}
                    # A closed look: the eye stays (until the card leaves the
                    # hand) on a card of the list as it was seen, or of a hand that lies open (Telepathy).
                    closed = {c.get("name") for s2 in players if s2 != owner
                              for look in rounds[rev][s2].get("seenHands", []) if look.get("seat") == owner
                              # Shown later too: a land searched for and revealed (Wanderer's Twig).
                              for c in look.get("cards", []) + [e for e in look.get("since", []) if e.get("what") == "shown"]}
                    mine = {c["id"]: c.get("name") for c in rounds[rev][owner].get("hand", [])}
                    lies_open = {i for s2 in players if s2 != owner
                                 for i, c in own_ids(rounds[rev][s2], rounds[rev][owner]) if c.get("name")}
                    stays = {i for i in marked - shown if mine[i] in closed or i in lies_open}
                    if marked - stays != shown & mine.keys():
                        leaks.append(f"{path}:{number} rev {rev}: seat {owner}'s eye on {sorted(marked)}, "
                                     f"but seen by the others: {sorted(shown)}")
            revealed.setdefault(seat, set()).update(
                c.get("name") for c in state.get("otherHands", []) if c.get("name"))
            round_ = rounds[rev]
            # Compare every pair in the round, once both are in.
            for viewer, view in round_.items():
                for other, theirs in round_.items():
                    if other == viewer or (rev, viewer, other) in totals["_done"]:
                        continue
                    totals["_done"].add((rev, viewer, other))
                    hand = {c["id"] for c in theirs.get("hand", [])}
                    allowed = {c["id"] for c in view.get("otherHands", [])}
                    # A seen card only while it is
                    # in that hand: a seen card of THEIRS that is not in it
                    # now has left it.
                    for i, c in own_ids(view, theirs):
                        if c.get("seen") and c.get("owner") == other and i not in hand:
                            totals["seen cards gone from the hand"] += 1
                            leaks.append(f"{path}:{number} rev {rev}: seat {viewer} still shown {c['id']} "
                                         f"as seen in seat {other}'s hand, which no longer holds it")
                        elif c.get("seen") and c.get("owner") == other:
                            totals["seen cards checked"] += 1
                    totals["snapshots compared"] += 1
                    totals["hand cards protected"] += len(hand)
                    carried = ids_in(view)
                    for card in (carried.keys() & hand) - allowed:
                        totals["leaks by key: " + ", ".join(sorted(set(carried[card])))] += 1
                        leaks.append(f"{path}:{number} rev {rev}: seat {viewer}'s snapshot carries "
                                     f"{card} (in {', '.join(sorted(set(carried[card])))}), "
                                     f"in seat {other}'s hand")
                    if viewer == view.get("seat"):
                        only_hidden = {c["name"] for c in theirs.get("hand", [])} \
                            - names_in(view) - revealed.get(viewer, set())
                        for text in view.get("notices", []):
                            for name in only_hidden:
                                if name and re.search(rf"\b{re.escape(name)}\b", text):
                                    leaks.append(f"{path}:{number} rev {rev}: seat {viewer} told "
                                                 f"{text!r}, naming {name} from seat {other}'s hand")
            continue
        if kind != "DECISION_REQUEST":
            continue
        seat = frame["authorisedSeat"]
        totals["questions"] += 1
        view = latest.get(seat, {})
        allowed = {c["id"] for c in view.get("otherHands", [])}
        for other, theirs in latest.items():
            if other == seat:
                continue
            hand = {c["id"]: c.get("name") for c in theirs.get("hand", [])}
            for option in frame.get("options", []):
                # The object it lights and Forge's own wording too.
                named = CARD.findall(f"{option.get('actionId') or ''} {option.get('objectId') or ''}") \
                    + TEXT_ID.findall(option.get("label") or "")
                for n in dict.fromkeys(named):
                    card = f"card:{n}"
                    if card in hand and card not in allowed:
                        leaks.append(f"{path}:{number} decision {frame.get('decisionId')} "
                                     f"({frame.get('kind')}) to seat {seat} offers {card} "
                                     f"from seat {other}'s hand: {option.get('label')!r}")
            # What the question is about names no card of
            # theirs either (Library of Lat-Nam's subject, asked of the
            # opponent while it is still in its caster's hand).
            for n in CARD.findall(json.dumps(frame.get("about") or {})):
                card = f"card:{n}"
                if card in hand and card not in allowed:
                    leaks.append(f"{path}:{number} decision {frame.get('decisionId')} "
                                 f"({frame.get('kind')}) to seat {seat} is about {card} "
                                 f"from seat {other}'s hand")


def own_ids(view, theirs):
    """Each card of another hand [view] shows, with the id its owner's board
    gives it. One that came out of a library is sent under a number
    made up for the viewer (1,000,001 and up), so it is paired by its name with
    a hand card no other one stands for, one with the eye first; with none
    left, it keeps its own."""
    # A game for 3 or 4 has several other hands: this owner's alone.
    theirs_shown = [o for o in view.get("otherHands", []) if o.get("owner", theirs.get("seat")) == theirs.get("seat")]
    shown = {o["id"] for o in theirs_shown}
    left = sorted((c for c in theirs.get("hand", []) if c["id"] not in shown), key=lambda c: not c.get("seen"))
    for c in theirs_shown:
        mine = next((h for h in left if h.get("name") == c.get("name")), None) \
            if int(c["id"].rsplit(":", 1)[-1]) > 1_000_000 else None
        if mine:
            left.remove(mine)
        yield (mine or c)["id"], c


def main():
    totals, leaks = Counter(), []
    for path in sys.argv[1:]:
        # Each game's own rounds: kept across games, a revision was compared in the first of them only.
        totals["_done"] = set()
        check(path, totals, leaks)
    totals.pop("_done", None)
    for key in sorted(totals):
        print(f"{key}: {totals[key]}")
    if not totals["hand cards protected"]:
        print("INCONCLUSIVE: no hands in the traces")
        sys.exit(2)
    if leaks:
        for leak in leaks[:20]:
            print("WRONG:", leak)
        print(f"WRONG: {len(leaks)} leak(s)")
        sys.exit(1)
    print(f"OK: {totals['hand cards protected']} hand-card sightings, compared round by round, "
          f"and no other seat was sent one it was not shown by Forge")


main()
