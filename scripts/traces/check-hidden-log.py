"""The play log names nothing a seat may not see, over whole games.

    python -I scripts/traces/check-hidden-log.py <trace.jsonl>...

Reads worker protocol traces (every Mechanics Lab scenario script writes
one when given a trace path, as CI gives it) and, for every `playLog`
line a seat is sent, checks it against what that SAME seat's own
snapshots show -- the one place Forge's visibility has already been
applied (HID-001, HID-002):

  names     every card a line names is a name that seat's own snapshots
            have named by then (any zone, its own hand, otherHands, the
            stack, the card being cast, what Forge showed it in a reveal
            or a report) -- the log can't be the first to name a card.
            One exception: a card put into a graveyard and
            out again in the same revision (Cantankerous Keepers mills
            four and takes the Elves back) was public in between, yet no
            snapshot showed it there. It may be named when, in that
            revision, a seat's own board names the card whose move into a
            graveyard its `moves` list, and this seat's own `moves` show
            a card going into that graveyard too. Graveyards only: a
            face-down exile is not public (Bottled Cloister, B5-D1).
            And a card the question asked with that board shows this seat
            (`looking`: Delver's "Reveal Opt?"), which no reveal repeats
  ids       every card a line points at (`id`) is a card the board it is
            sent with shows (the name is history; an id is a live handle,
            and a card named while public may be in a hand by now -- Krark,
            the Thumbless, 2026-11-08); none is in another seat's hand at
            that revision, unless Forge let this seat see it (otherHands);
            no card the seat's own snapshot of that revision shows as
            unknown (face down to it) is named by a line
  timing    every line arrives in the snapshot of the revision it carries,
            never in an earlier one: the board shows the event first or
            with it (HID-005); the one exception is the public log (seat 0)
            : its first snapshot to a spectator carries the lines
            kept while nobody watched, each from an earlier revision
  seats     lines are numbered per seat without gaps; the public log
            (seat 0) is checked against seat 0's public snapshots like any
            seat's

Exit 0 when nothing leaked, 1 when something did, 2 when the traces held
no play log at all.
"""
import json
import sys
from collections import Counter

ZONES = ("hand", "battlefield", "graveyard", "exile", "stack", "otherHands", "casting")


def seen_names(state):
    names = set()
    for zone in ZONES:
        for c in state.get(zone, []) or []:
            if not isinstance(c, dict):
                continue
            if c.get("name") and c.get("name") != "Face-down" and (zone == "stack" or c.get("known", True)):
                names.add(c["name"])
            for part in c.get("merged", []) or []:
                if isinstance(part, dict) and part.get("name"):
                    names.add(part["name"])
    for key in ("reveal", "action"):
        shown = state.get(key) or {}
        for c in shown.get("cards", []) or []:
            if isinstance(c, dict) and c.get("name") and c.get("name") != "Face-down":
                names.add(c["name"])
    return names


def board_ids(state):
    """Every card id the snapshot carries (an `id` or a stack `source`), the play log aside."""
    found = set()

    def walk(n):
        if isinstance(n, dict):
            for key, child in n.items():
                if key == "playLog":
                    continue
                if key in ("id", "source") and isinstance(child, str) and child.startswith("card:"):
                    found.add(child)
                walk(child)
        elif isinstance(n, list):
            for child in n:
                walk(child)

    walk(state)
    return found


def own_name(name):
    # A face-down card named to its controller: "Willbender (face down)" in a stack entry.
    return name[: -len(" (face down)")] if name.endswith(" (face down)") else name


def through_graveyard(boards, seat):
    """Names of cards that went into a graveyard in this revision (public there,
    CR 400.2), each as a board of the revision names the card its own `moves` put there, while
    [seat]'s own `moves` show a card going into that same graveyard. Cantankerous Keepers mills
    four and takes the Elves back in one revision: no snapshot shows them in the graveyard."""
    own = boards.get(seat) or {}
    into = {(m.get("to") or {}).get("seat") for m in own.get("moves") or []
            if (m.get("to") or {}).get("zone") == "graveyard"}
    names = set()
    for board in boards.values():
        by_id = {c.get("id"): c.get("name") for zone in ZONES for c in board.get(zone, []) or []
                 if isinstance(c, dict) and c.get("id") and c.get("name") and c.get("known", True)}
        for m in board.get("moves") or []:
            to = m.get("to") or {}
            if to.get("zone") == "graveyard" and to.get("seat") in into and by_id.get(m.get("card")):
                names.add(own_name(by_id[m["card"]]))
    return names


def check(path, totals, problems):
    known = {}        # seat -> names its snapshots have named so far
    numbers = {}      # seat -> last line number
    rounds = {}       # revision -> seat -> state
    asked = {}        # (seat, revision) -> names a question asked with that board showed the seat
    last = {}         # seat -> revision of its last board
    unseen = []       # names no snapshot of the seat named: judged once every board of the revision is read
    for number, raw in enumerate(open(path, encoding="utf-8"), 1):
        entry = json.loads(raw)
        if entry.get("dir") != "in":
            continue
        frame = entry["frame"]
        if frame.get("type") == "DECISION_REQUEST":
            to = frame.get("authorisedSeat")
            asked.setdefault((to, last.get(to)), set()).update(
                own_name(c["name"]) for c in frame.get("looking") or [] if c.get("name") and c.get("known", True))
            continue
        if frame.get("type") != "MATCH_SNAPSHOT":
            continue
        state = frame.get("state") or {}
        seat = state.get("seat")
        rev = state.get("stateRevision")
        rounds.setdefault(rev, {})[seat] = state
        last[seat] = rev
        names = known.setdefault(seat, set())
        names.update(own_name(n) for n in seen_names(state))
        lines = state.get("playLog") or []
        backlog = seat == 0 and numbers.get(seat) is None
        unknown = {c.get("id") for zone in ZONES for c in state.get(zone, []) or []
                   if isinstance(c, dict) and c.get("known") is False}
        on_board = board_ids(state)
        for line in lines:
            totals["lines"] += 1
            n = line.get("n")
            if numbers.get(seat) is not None and n != numbers[seat] + 1:
                problems.append(f"{path}:{number}: seat {seat} line {n} after {numbers[seat]}")
            numbers[seat] = n
            late = backlog and isinstance(line.get("rev"), int) and isinstance(rev, int) and line["rev"] < rev
            if line.get("rev") != rev and not late:
                problems.append(f"{path}:{number}: seat {seat} line {n} carries rev {line.get('rev')}, "
                                f"sent in the snapshot of rev {rev}")
            for part in line.get("parts", []) or []:
                if not isinstance(part, dict) or not part.get("name"):
                    continue
                totals["cards named"] += 1
                if part["name"] not in names:
                    unseen.append((number, seat, rev, n, part["name"], line))
                if part.get("id") is not None and part["id"] not in on_board:
                    problems.append(f"{path}:{number}: seat {seat} line {n} points at {part['id']}, which "
                                    f"this seat's board of the same revision does not show: {line}")
                if part.get("id") in unknown:
                    problems.append(f"{path}:{number}: seat {seat} line {n} names {part.get('id')}, which "
                                    f"its own board shows face down to it: {line}")
            if line.get("private"):
                totals["private lines"] += 1
        # Ids against the other seats' hands, once the round is complete.
        for viewer, view in rounds[rev].items():
            for other, theirs in rounds[rev].items():
                if other == viewer or ("ids", rev, viewer, other) in totals["_done"]:
                    continue
                totals["_done"].add(("ids", rev, viewer, other))
                hand = {c.get("id") for c in theirs.get("hand", []) or []}
                allowed = {c.get("id") for c in view.get("otherHands", []) or []}
                for line in view.get("playLog") or []:
                    for part in line.get("parts", []) or []:
                        if isinstance(part, dict) and part.get("id") in hand - allowed:
                            # A card named while public and in a hand by the time the
                            # round is sent (bounced in the same round) is no exception:
                            # the line keeps its name, never its id.
                            problems.append(f"{path}:{number}: seat {viewer} line {line.get('n')} points "
                                            f"at {part['id']}, in seat {other}'s hand: {line}")
    for number, seat, rev, n, name, line in unseen:
        if name not in asked.get((seat, rev), ()) and name not in through_graveyard(rounds.get(rev) or {}, seat):
            problems.append(f"{path}:{number}: seat {seat} line {n} names {name!r}, which "
                            f"no snapshot of seat {seat} has named: {line}")


def main():
    totals, problems = Counter(), []
    for path in sys.argv[1:]:
        # Each game's own rounds, not the first game's for all of them.
        totals["_done"] = set()
        check(path, totals, problems)
    totals.pop("_done", None)
    for key in sorted(totals):
        print(f"{key}: {totals[key]}")
    if not totals["lines"]:
        print("INCONCLUSIVE: no play log lines in the traces")
        sys.exit(2)
    if problems:
        for problem in problems[:20]:
            print("WRONG:", problem)
        print(f"WRONG: {len(problems)} problem(s)")
        sys.exit(1)
    print(f"OK: {totals['lines']} play log lines, {totals['cards named']} cards named, "
          f"each one a card that seat's own snapshots named")


main()
