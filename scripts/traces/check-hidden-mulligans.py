"""Spec 0089 (F-0089-B) -- the opening hand and mulligans show the other
player card backs only, over whole games.

    python -I scripts/traces/check-hidden-mulligans.py <trace.jsonl>...
    python -I scripts/traces/check-hidden-mulligans.py --self-test

Before the first turn each player is dealt seven, may sweep them back into
the library and be dealt seven again, and puts cards on the bottom. The page
deals, sweeps and puts back the other player's cards as backs (spec 0089
item 2), from the round's moves. Reads worker protocol traces (every
Mechanics Lab scenario script writes one when given a trace path, as
CI gives it) and holds, for every board sent before the
first turn, from BOTH seats (HID-003):

  backs       every move into or out of another seat's hand that this seat
              is told carries no card and no name -- a back going or coming --
              unless it lands face up in a public zone of that same board
              (a Leyline begun on the battlefield): counted as "revealed"
  no ids      no id of a card in another seat's hand (read from that seat's
              own board of the same round) appears anywhere in this seat's
              board, under any key (otherHands, Forge's own permission, is
              never sent before the game: it is checked to be empty)
  revealed draws
              the one exception to both: a card Forge itself revealed to
              this seat as it was drawn -- a deal drawn with the top of the
              library revealed (Future Sight dealt onto the battlefield by
              the Lab, spec 0195; Forge's Player.doDraw reveals each drawn
              card another player could look at). It may be in otherHands
              only with `seen` (Forge's reveal, SeenHands) AND named by a
              `reveal` report BY that hand's owner that this seat was sent,
              at this or an earlier board before the game, with the same
              name and enteredAt. Anything else in otherHands still fails.
  the same    this seat is told as many of the other seat's hand moves as
              that seat is told of its own: every back goes and comes
  own cards   the other half (HID-003): a seat's own deal names its own
              cards -- some move library -> its hand carries a card that is
              in its hand

Exit 0 when nothing leaked, 1 when something did, 2 when the traces held no
opening moves to check, or none of a seat's own deal named to it (the guard
never fired, HID-004).
"""
import json
import re
import sys

CARD = re.compile(r'"(card:\d+)"')
# Zones every seat sees. A hand card moving into one of them, and shown
# there in the same board, is revealed: naming it is not a leak.
PUBLIC = ("battlefield", "graveyard", "exile", "stack", "casting")


def boards(path):
    """Each seat's boards sent before the first turn, in order."""
    out = {}
    for line in open(path, encoding="utf-8"):
        try:
            r = json.loads(line)
        except ValueError:
            continue
        f = r.get("frame") or {}
        if r.get("dir") != "in" or f.get("type") != "MATCH_SNAPSHOT":
            continue
        s = f.get("state") or {}
        if s.get("turn") != 0 or s.get("spectator"):
            continue
        out.setdefault(s.get("seat"), []).append(s)
    return out


def hand_moves(board, owner):
    return [m for m in board.get("moves") or []
            if (m["from"]["zone"] == "hand" and m["from"].get("seat") == owner)
            or (m["to"]["zone"] == "hand" and m["to"].get("seat") == owner)]


def revealed_by(board, owner):
    """(name, enteredAt) of each card a `reveal` report BY [owner] shows."""
    r = board.get("reveal") or {}
    if r.get("by") != owner:
        return set()
    return {(c.get("name"), c.get("enteredAt")) for c in r.get("cards") or []
            if c.get("owner", owner) == owner and c.get("name")}


def main(paths):
    problems, checked, own_named, traces, revealed = [], 0, 0, 0, 0
    drawn_revealed = 0
    for path in paths:
        seats = boards(path)
        if len(seats) < 2:
            continue
        traces += 1
        by_rev = {seat: {b.get("stateRevision"): b for b in bs} for seat, bs in seats.items()}
        told = {}
        for viewer, bs in seats.items():
            # (owner, name, enteredAt) of each card a reveal report by that
            # owner has shown this seat so far, before the game.
            shown = set()
            for b in bs:
                rev = b.get("stateRevision")
                drawn_all = set()
                for other in seats:
                    if other == viewer:
                        continue
                    shown.update((other, name, at) for name, at in revealed_by(b, other))
                    # A card Forge revealed to this seat as it was drawn: seen,
                    # and named by its owner's reveal report (the docstring).
                    drawn = {c.get("id") for c in b.get("otherHands") or []
                             if c.get("seen") is True
                             and (c.get("owner"), c.get("name"), c.get("enteredAt")) in shown}
                    drawn_all |= drawn
                    moves = hand_moves(b, other)
                    told[(viewer, other)] = told.get((viewer, other), 0) + len(moves)
                    public = set()
                    for key in PUBLIC:
                        public.update(c.get("id") for c in b.get(key) or [])
                    for m in moves:
                        checked += 1
                        if not (m.get("card") or m.get("name")):
                            continue
                        if m["to"]["zone"] in PUBLIC and m.get("card") in public:
                            # Revealed: it lands face up in this same board
                            # (a Leyline begun on the battlefield, CI a03a3db).
                            revealed += 1
                            continue
                        problems.append(f"{path}: seat {viewer} was told which card of seat {other}'s hand "
                                        f"moved: {m}")
                    theirs = by_rev.get(other, {}).get(rev)
                    if theirs:
                        hidden = {c["id"] for c in theirs.get("hand") or []}
                        leaked = (hidden - public - drawn) & set(CARD.findall(json.dumps(b)))
                        if leaked:
                            problems.append(f"{path}: seat {viewer}'s board (revision {rev}) names cards of seat "
                                            f"{other}'s hand: {sorted(leaked)[:4]}")
                    drawn_revealed += len(drawn)
                rest = [c for c in b.get("otherHands") or [] if c.get("id") not in drawn_all]
                if rest:
                    problems.append(f"{path}: seat {viewer} is shown another hand before the game: {rest}")
                # The other half: a seat's own deal names its own cards.
                mine = {c["id"] for c in b.get("hand") or []}
                own_named += sum(1 for m in hand_moves(b, viewer)
                                 if m["from"]["zone"] == "library" and m.get("card") in mine)
        for (viewer, other), n in told.items():
            own = told.get((other, other))
            if own is None:
                own = sum(len(hand_moves(b, other)) for b in seats[other])
            if n != own:
                problems.append(f"{path}: seat {viewer} was told {n} of seat {other}'s hand moves, seat {other} "
                                f"was told {own}")
    print(json.dumps({"traces": traces, "moves checked": checked, "own cards named": own_named,
                      "revealed": revealed, "revealed draws": drawn_revealed}))
    if problems:
        for p in problems[:20]:
            print("WRONG:", p)
        return 1
    if checked == 0 or own_named == 0:
        print("INCONCLUSIVE: no opening hand moves to check")
        return 2
    print(f"OK: {checked} opening moves of the other player's hand over {traces} games, every one a back; "
          f"{own_named} of a seat's own deal named to it; {revealed} revealed face up in the same board")
    return 0


def self_test():
    """Made-up games: the clean deal and a revealed draw pass; each planted
    fault in the revealed-draw exception fails (and the plain leak too)."""
    import contextlib
    import io
    import os
    import tempfile

    island = {"id": "card:10", "seat": 1, "owner": 1, "enteredAt": 4, "name": "Island", "known": True}
    plains = {"id": "card:20", "seat": 2, "owner": 2, "enteredAt": 5, "name": "Plains", "known": True}

    def move(seat, card=None):
        m = {"from": {"zone": "library", "seat": seat}, "to": {"zone": "hand", "seat": seat}}
        if card:
            m["card"] = card
        return m

    def game(other_hands=(), reveal=None):
        one = {"stateRevision": 2, "turn": 0, "seat": 1, "hand": [island],
               "moves": [move(1, "card:10"), move(2)]}
        two = {"stateRevision": 2, "turn": 0, "seat": 2, "hand": [plains],
               "moves": [move(1), move(2, "card:20")], "otherHands": list(other_hands)}
        if reveal:
            two["reveal"] = reveal
        return [one, two]

    def seen(card, **change):
        return dict(card, seen=True, **change)

    def report(by=1, **change):
        return {"key": "reveal:1", "by": by,
                "cards": [dict({"id": "revealed:1:0", "owner": 1, "name": "Island", "enteredAt": 4}, **change)]}

    cases = [
        ("a clean deal", game(), 0),
        ("a draw Forge revealed (Future Sight dealt first)", game([seen(island)], report()), 0),
        ("the hand shown with no reveal report", game([seen(island)]), 1),
        ("the hand shown without Forge's seen", game([island], report()), 1),
        ("a reveal report by the wrong seat", game([seen(island)], report(by=2)), 1),
        ("a reveal report of another card (enteredAt)", game([seen(island)], report(enteredAt=9)), 1),
        ("a reveal report of another card (name)", game([seen(island)], report(name="Swamp")), 1),
        ("a reveal report's card of another owner", game([seen(island)], report(owner=2)), 1),
        ("a reveal of one card, two shown",
         game([seen(island), seen(dict(island, id="card:11", enteredAt=6))], report()), 1),
    ]
    failures = 0
    with tempfile.TemporaryDirectory() as tmp:
        for label, boards_, want in cases:
            path = os.path.join(tmp, "case.jsonl")
            with open(path, "w", encoding="utf-8") as f:
                for b in boards_:
                    f.write(json.dumps({"dir": "in", "frame": {"type": "MATCH_SNAPSHOT",
                                                               "seat": b["seat"], "state": b}}) + "\n")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                got = main([path])
            ok = got == want
            failures += not ok
            print(("ok  " if ok else "BAD ") + f"{label}: exit {got}, wanted {want}")
            if not ok:
                print(out.getvalue())
    print("self-test " + ("passed" if failures == 0 else f"FAILED ({failures})"))
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(self_test() if sys.argv[1:] == ["--self-test"] else main(sys.argv[1:]))
