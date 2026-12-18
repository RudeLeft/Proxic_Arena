"""Spec 0088 -- a library's top card and the gathered reports, over whole
games: nothing hidden on the wire (AGENTS HID-001, HID-003, HID-005).

    python -I scripts/check-hidden-tops.py <trace.jsonl>...

Reads worker protocol traces (every Mechanics Lab scenario script writes
one when given a trace path, as CI gives it) and compares, round by
round (one stateRevision), what each seat was sent:

  top        a library's top card (`libraryTop`) is sent to a seat other
             than its owner only when it is `public` (Courser of Kruphix's
             "play with the top card revealed"), or when Forge is showing
             that seat the very card in that round's question (Fact or
             Fiction's five, which the other player splits while they are
             still on top of the library); a top card only its owner may
             look at (Bolas's Citadel's) is sent to the owner alone; a top
             card is never sent to a seat that may not identify it
  top id     a top card's id never reaches a seat that was not sent that
             top card, under ANY key (a move, a payment, a play log line, a
             report, or as text in Forge's own wording, "Name (48)", a stack
             entry's description): an id is a live handle on a card in a library
  known top  spec 0103: the cards a player put on top of its own library in
             its own order (`knownTop`) reach that player alone -- never the
             other seat, never the public view (seat 0) -- every one its own
             card, `known`, under a stand-in id ("known:SEAT:I", never a
             card's own: a library card's id is a live handle); and in a round
             that shuffled that library, it has none
  reports    every card a report shows (`action.cards`, and each gathered
             report's), for every seat, carries the report's own id
             ("action:N:I"), never a card's; a card hidden from that seat
             carries nothing that names it (no name, picture, type, cost or
             numbers -- only that it is face down, whose, and where it went,
             in the snapshot's own anonymous shape: "Face-down", "unknown");
             the gathered reports are each their own (distinct keys), oldest
             first, all older than the one in full
  table link spec 0103, items 1-2 (owner option A, 2026-11-18): a report card
             may carry `table`, the id of that card on the table -- only when
             the same snapshot's own board lists (battlefield, hand,
             otherHands, casting, graveyard, exile, command, libraryTop) hold
             that card, and never on a card hidden from the reader; any other
             card id in a report's cards is still a leak
  reasons    spec 0104: a question's `arrange.why` (why each card shown with
             it cannot be chosen: "mana value 1") names only cards in that
             question's own `looking`, each another seat's card the asked
             seat was shown (its last board's otherHands, seen, or Forge's delayed
             reveal in the prompt); no board, for any seat, carries such
             reasons (they travel with the question, to the chooser alone)
  rests      spec 0105: a stack entry's `rest` (the top of the stack resting,
             nobody able to answer it) is {ms, arriveMs} and nothing else --
             no card, no reason, no seat -- only on the top entry, and every
             seat's board of that round carries the same rest on the same
             entry (it does not vary with what any player holds, HID-005)
  trample    spec 0107: a kept trample split's report ("... trampled over.")
             reaches the defending player only -- never the seat that chose
             it (its `by`), never the public view (seat 0); "Change split"
             is offered only to the seat whose turn it is, at declare
             blockers, about no object; and no board, for any seat, carries
             a split's plan or its option (a "split:" id, a `usual` split):
             the plan is the attacker's own until the damage lands

    python -I scripts/check-hidden-tops.py --self-test

checks the rules themselves on made-up boards: the table link (a link to a
card on the table passes; to a card in a library, in no board list, to a
hidden card or to a stack source fails); the reasons (one for a card shown
seen passes, one for a card never shown fails); the rest ({ms, arriveMs} on
the top, the same for both seats, passes; a card in it, or a rest told to
one seat only, fails); and the trample split (a kept split told the
defender passes; told its chooser, or a plan on a board, fails).

Exit 0 when nothing leaked, 1 when something did, 2 when the traces held
no library top card, no known top, no gathered report, no reasons, no
rest, no "Change split" question and no kept trample report to check.
"""
import json
import re
import sys
from collections import defaultdict

CARD = re.compile(r"card:\d+")
# A card's id in Forge's wording: "Name (48)" -- a word, a space, the number.
TEXT_ID = re.compile(r"[\w'] \((\d+)\)")
# What a card hidden from the reader may carry: that it is face down, whose,
# where it went -- and the snapshot's own anonymous card shape (describe():
# "Face-down", kind "unknown", its owner, when it arrived, tapped).
HIDDEN_KEYS = {"faceDown", "known", "seat", "owner", "id", "to", "toSaid", "enteredAt", "tapped", "name", "kind"}


def ids_in(node, skip=("libraryTop",)):
    found = set()

    def walk(n, key=None):
        if isinstance(n, dict):
            for k, v in n.items():
                if k not in skip:
                    walk(v, k)
        elif isinstance(n, list):
            for v in n:
                walk(v, key)
        elif isinstance(n, str) and CARD.fullmatch(n):
            found.add(n)
        elif isinstance(n, str):
            # Forge's own wording names a card by its id as text ("Sensei's
            # Divining Top (48) - Look at..."): the same handle (2026-11-16).
            found.update(f"card:{m.group(1)}" for m in TEXT_ID.finditer(n))

    walk(node)
    return found


# Spec 0215: the viewer's own sideboard and the companions beside the plates are board lists too
# (HiddenIds.BOARD): a companion's report card may link it while it waits there.
BOARD = ("battlefield", "hand", "otherHands", "casting", "graveyard", "exile", "command", "libraryTop",
         "sideboard", "companions")


def board_ids(state):
    """The ids of the cards a snapshot's own board lists hold (each entry's own id)."""
    return {c.get("id") for z in BOARD for c in (state.get(z) or []) if isinstance(c, dict)}


def public_face(card):
    """What a card shows, without which card it is or where the report says it went.

    A face-down permanent shows everyone its face-down size and types (CR 708.2a: Missy brings a
    creature back as a 2/2 Cyberman). A report may say exactly that of it, and nothing the board doesn't.
    """
    return {k: v for k, v in card.items() if k not in ("id", "to", "toSaid", "table")}


def report_problems(state, r):
    """What is wrong with one report's cards in [state] (a reader's snapshot)."""
    problems = []
    shown = board_ids(state)
    lying = [public_face(c) for c in state.get("battlefield") or []
             if c.get("known") is False and c.get("name") == "Face-down"]
    for c in r.get("cards") or []:
        if not str(c.get("id", "")).startswith(f"{r.get('key')}:"):
            problems.append(f"report card id {c.get('id')} is not the report's")
        if c.get("known") is False and public_face(c) not in lying and (
                set(c) - HIDDEN_KEYS or c.get("name", "Face-down") != "Face-down"
                or c.get("kind", "unknown") != "unknown"):
            problems.append(f"a hidden report card carries {sorted(set(c) - HIDDEN_KEYS)} name {c.get('name')!r}")
        # Spec 0103 (owner option A): `table` only to a card this board shows.
        link = c.get("table")
        if link is not None and (link not in shown or c.get("known") is not True):
            problems.append(f"a report card links {link!r}, which this board does not show")
        rest = {k: v for k, v in c.items() if k != "table"}
        if CARD.search(json.dumps(rest)):
            problems.append("a report's cards name a card id")
    return problems


def why_problems(question, before):
    """Spec 0104 -- a question's `arrange.why` (why each shown card cannot be
    chosen) names only cards in the question's own `looking`, each another
    seat's card the asked seat was shown: in its last board's otherHands
    (Forge revealed it), or named in the question's prompt (Forge's delayed
    reveal, Castigate)."""
    why = (question.get("arrange") or {}).get("why")
    if not why:
        return []
    seat = question.get("authorisedSeat")
    looking = {c.get("id"): c for c in question.get("looking") or []}
    # Revealed to it (SeenHands marks them `seen`), not merely looked at for this very question.
    seen = {c.get("id") for c in (before or {}).get("otherHands") or [] if c.get("seen") is True}
    prompt = question.get("prompt") or ""
    problems = []
    for cid in why:
        c = looking.get(cid)
        if c is None:
            problems.append(f"a reason for {cid}, which the question does not show")
            continue
        if c.get("owner", c.get("seat")) == seat:
            problems.append(f"a reason for {cid}, the asked seat's own card")
        if cid not in seen and (c.get("name") or "\0") not in prompt:
            problems.append(f"a reason for {cid} ({c.get('name')}), a card Forge did not show seat {seat}")
    return problems


def rest_problems(seats):
    """Spec 0105 -- what is wrong with the rests in one round's boards, {seat: state}."""
    problems = []
    said = {}
    for seat, s in seats.items():
        for i, e in enumerate(s.get("stack") or []):
            rest = e.get("rest")
            if rest is None:
                continue
            if set(rest) != {"ms", "arriveMs"} or not all(isinstance(rest[k], int) for k in ("ms", "arriveMs")):
                problems.append(f"seat {seat}: a rest carries {sorted(rest)}: only ms and arriveMs may be sent")
            if i != 0:
                problems.append(f"seat {seat}: {e.get('id')} rests below the top of the stack")
            said[seat] = (e.get("id"), json.dumps(rest, sort_keys=True))
    if len(set(said.values())) > 1:
        problems.append(f"the seats' boards say different rests: {said}")
    if said and len(said) != len([s for s in seats.values() if s.get("stack")]):
        problems.append(f"only seats {sorted(said)} were told of the rest")
    return problems, len(said)


def self_test():
    """The table-link rule on made-up boards: on the table passes, in a library fails."""
    card = {"id": "action:1:0", "known": True, "name": "Island", "seat": 2, "to": "battlefield"}
    ok = {"battlefield": [{"id": "card:5"}]}
    good = report_problems(ok, {"key": "action:1", "cards": [dict(card, table="card:5")]})
    # A Brainstorm put back: the card is in a library -- in no board list.
    library = report_problems({"battlefield": []}, {"key": "action:1", "cards": [dict(card, table="card:30", to="top")]})
    hidden = report_problems(ok, {"key": "action:1", "cards": [
        {"id": "action:1:0", "known": False, "faceDown": True, "seat": 2, "table": "card:5"}]})
    stack = report_problems({"stack": [{"id": "stack:1", "source": "card:9"}]},
                            {"key": "action:1", "cards": [dict(card, table="card:9")]})
    # Spec 0104: a reason for a card Bob's hand showed Alice passes; for one it never showed, fails.
    bolt = {"id": "card:7", "owner": 2, "seat": 2, "name": "Lightning Bolt", "known": True}
    asked = {"authorisedSeat": 1, "prompt": "Exile ...", "looking": [bolt],
             "arrange": {"zone": "hand", "why": {"card:7": "mana value 1"}}}
    shown_ok = why_problems(asked, {"otherHands": [dict(bolt, seen=True)]})
    unshown = why_problems(asked, {"otherHands": [bolt]})
    # Spec 0105: a rest of {ms, arriveMs} on the top, the same for both, passes; a card in it fails.
    top = {"id": "stack:3", "source": "card:9", "rest": {"ms": 4500, "arriveMs": 2000}}
    rest_ok, _ = rest_problems({1: {"stack": [top]}, 2: {"stack": [dict(top)]}})
    rest_card, _ = rest_problems({1: {"stack": [dict(top, rest={"ms": 4500, "arriveMs": 2000, "card": "card:9"})]}})
    rest_one, _ = rest_problems({1: {"stack": [top]}, 2: {"stack": [dict(top, rest=None)]}})
    # Spec 0107: a kept split's report to the defender passes; to the seat that chose it fails.
    said = {"key": "action:9", "by": 1, "said": "Alice put all six on your Grizzly Bears; none trampled over."}
    kept_ok, _ = trample_problems(2, {"action": said})
    kept_bad, _ = trample_problems(1, {"action": said})
    plan_bad, _ = trample_problems(2, {"battlefield": [], "x": {"usual": {"blockers": [2], "player": 4}}})
    # A face-down creature on the table: its face-down size is everyone's to see; anything more is not.
    lies = {"id": "card:8", "known": False, "faceDown": True, "name": "Face-down", "kind": "creature", "seat": 1,
            "power": 2, "toughness": 2, "types": "Artifact Creature - Cyberman"}
    told = dict(lies, id="action:2:0", to="battlefield")
    down = {"battlefield": [lies]}
    down_ok = report_problems(down, {"key": "action:2", "cards": [told]})
    down_bad = [report_problems(down, {"key": "action:2", "cards": [dict(told, **more)]})
                for more in ({"power": 4}, {"name": "Grizzly Bears"}, {"manaCost": "{1}{G}"})]
    down_gone = report_problems({"battlefield": []}, {"key": "action:2", "cards": [told]})
    results = {"a kept split told the defender passes": not kept_ok,
               "a kept split told its chooser fails": bool(kept_bad), "a plan on a board fails": bool(plan_bad),
               "a plain rest passes": not rest_ok, "a rest naming a card fails": bool(rest_card),
               "a rest told to one seat fails": bool(rest_one),
               "on the table passes": not good, "a library card fails": bool(library),
               "a hidden card's link fails": bool(hidden),
               "a face-down creature's public size passes": not down_ok,
               "more than its public size fails": all(down_bad),
               "a size the board doesn't show fails": bool(down_gone),
               "a stack source fails": bool(stack),
               "a reason for a shown card passes": not shown_ok, "a reason for an unshown card fails": bool(unshown)}
    print(json.dumps(results, indent=1))
    return 0 if all(results.values()) else 1


def rounds(paths):
    """{(trace, revision): {seat: state}}, and {(trace, revision, seat): card ids
    Forge put in that seat's questions after that board (its options and the
    cards it is looking at), until that seat's next board."""
    out = defaultdict(dict)
    asked = defaultdict(set)
    WHY.clear()
    SPLITS.clear()
    for path in paths:
        last = {}
        board = {}
        for line in open(path, encoding="utf-8"):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            f = r.get("frame") or {}
            if f.get("type") == "DECISION_REQUEST":
                seat = f.get("authorisedSeat")
                # Spec 0104: the reasons sent with this question, against the board before it.
                if (f.get("arrange") or {}).get("why"):
                    WHY.append((path, f.get("stateVersion"), len(f["arrange"]["why"]),
                                why_problems(f, board.get(seat))))
                # Spec 0107: "Change split", against the board before it.
                if any(str(o.get("actionId", "")).startswith("split:") for o in f.get("options") or []):
                    SPLITS.append((path, f.get("stateVersion"), split_problems(f, board.get(seat))))
                if seat in last:
                    ids = {o.get("objectId") for o in f.get("options") or []}
                    ids |= {c.get("id") for c in f.get("looking") or []}
                    asked[(path, last[seat], seat)] |= {i for i in ids if i}
                continue
            if f.get("type") != "MATCH_SNAPSHOT":
                continue
            s = f.get("state") or {}
            out[(path, s.get("stateRevision"))][f.get("seat")] = s
            last[f.get("seat")] = s.get("stateRevision")
            board[f.get("seat")] = s
    return out, asked


# Spec 0104: (trace, version, reasons, problems) for every question that sent reasons.
WHY = []
# Spec 0107: (trace, version, problems) for every question that offered "Change split".
SPLITS = []


def split_problems(question, before):
    """Spec 0107 -- "Change split" goes to the seat whose turn it is, at
    declare blockers, as an option about no object."""
    out = []
    seat = question.get("authorisedSeat")
    for o in question.get("options") or []:
        if not str(o.get("actionId", "")).startswith("split:"):
            continue
        if before is None or before.get("activeSeat") != seat or before.get("phase") != "COMBAT_DECLARE_BLOCKERS":
            out.append(f"'Change split' offered to seat {seat} at {(before or {}).get('phase')}, "
                       f"active seat {(before or {}).get('activeSeat')}")
        if o.get("objectId") or not o.get("fight"):
            out.append(f"'Change split' must carry its fight and no object: {o}")
    return out


def trample_problems(seat, state):
    """Spec 0107 -- [state] is [seat]'s board: a kept split's report only for
    the defender; no plan and no split option on any board. (problems, reports)."""
    out = []
    a = state.get("action")
    told = 0
    for r in ([a] + list(a.get("gathered") or [])) if a else []:
        if "trampled over" not in (r.get("said") or ""):
            continue
        told += 1
        if seat == 0 or r.get("by") == seat:
            out.append(f"a kept trample split told to seat {seat} (chosen by seat {r.get('by')})")
    blob = json.dumps(state)
    if '"split:' in blob or '"usual":' in blob:
        out.append("a board carries a trample split's plan or option")
    return out, told


def reasons_in(node):
    """A reasons map (`why` holding card ids) anywhere in a board: never sent there."""
    if isinstance(node, dict):
        for k, v in node.items():
            if k == "why" and isinstance(v, dict) and any(CARD.fullmatch(str(x)) for x in v):
                return True
            if reasons_in(v):
                return True
    elif isinstance(node, list):
        return any(reasons_in(v) for v in node)
    return False


def main(paths):
    problems = []
    tops = gathered = cards = known = kept = 0
    boards, asked = rounds(paths)
    for (path, rev), seats in boards.items():
        sent = {seat: {c.get("id"): c for c in (s.get("libraryTop") or [])} for seat, s in seats.items()}
        for seat, s in seats.items():
            for cid, c in sent[seat].items():
                tops += 1
                # Sent only to a seat that may see it: never as a nameless card
                # (that would be a hidden library card's id on the wire).
                if c.get("known") is not True:
                    problems.append(f"{path} r{rev}: seat {seat} sent a library top card it may not see ({cid})")
                owner = c.get("owner", c.get("seat"))
                shown = cid in asked.get((path, rev, seat), set())
                if owner != seat and not c.get("public") and not shown:
                    problems.append(f"{path} r{rev}: seat {seat} sent seat {owner}'s top card, not public, not asked about")
                if owner != seat and c.get("public") and owner in sent and cid not in sent[owner]:
                    problems.append(f"{path} r{rev}: seat {seat} sent a public top card its owner was not")
        for seat, s in seats.items():
            for c in s.get("knownTop") or []:
                known += 1
                owner = c.get("owner", c.get("seat"))
                if seat == 0 or owner != seat:
                    problems.append(f"{path} r{rev}: seat {seat} sent seat {owner}'s known library top ({c.get('name')})")
                if not str(c.get("id", "")).startswith(f"known:{seat}:"):
                    problems.append(f"{path} r{rev}: seat {seat}: a known top card carries id {c.get('id')!r}")
                if c.get("known") is not True:
                    problems.append(f"{path} r{rev}: seat {seat}: a known top card is not known")
            if s.get("knownTop") and seat in (s.get("shuffles") or []):
                problems.append(f"{path} r{rev}: seat {seat}: a known top survived its library's shuffle")
        all_tops = {cid for m in sent.values() for cid in m}
        for seat, s in seats.items():
            found, n = trample_problems(seat, s)
            kept += n
            problems.extend(f"{path} r{rev}: seat {seat}: {p}" for p in found)
            if reasons_in(s):
                problems.append(f"{path} r{rev}: seat {seat}: a board carries a question's reasons (why)")
            leaked = (ids_in(s) & all_tops) - set(sent[seat])
            for cid in sorted(leaked):
                problems.append(f"{path} r{rev}: seat {seat} named library top card {cid} it was not shown")
            a = s.get("action")
            if not a:
                continue
            rows = a.get("gathered") or []
            gathered += len(rows)
            keys = [r.get("key") for r in rows + [a]]
            if len(set(keys)) != len(keys):
                problems.append(f"{path} r{rev}: seat {seat}: two gathered reports share a key: {keys}")
            stamps = [r.get("stamp") or 0 for r in rows + [a]]
            if stamps != sorted(stamps) or len(set(stamps)) != len(stamps):
                problems.append(f"{path} r{rev}: seat {seat}: the window is not oldest first: {stamps}")
            for r in rows + [a]:
                if r is not a and r.get("gathered"):
                    problems.append(f"{path} r{rev}: seat {seat}: a gathered report gathers others")
                cards += len(r.get("cards") or [])
                problems.extend(f"{path} r{rev}: seat {seat}: {p}" for p in report_problems(s, r))
    rested = 0
    for (path, rev), seats in boards.items():
        found, n = rest_problems(seats)
        rested += n
        problems.extend(f"{path} r{rev}: {p}" for p in found)
    for path, version, found in SPLITS:
        problems.extend(f"{path} v{version}: {p}" for p in found)
    reasons = 0
    for path, version, n, found in WHY:
        reasons += n
        problems.extend(f"{path} v{version}: {p}" for p in found)
    print(json.dumps({"library top cards sent": tops, "known top cards sent": known,
                      "gathered reports": gathered, "report cards": cards, "reasons sent (spec 0104)": reasons,
                      "rest boards (spec 0105)": rested,
                      "Change split questions (spec 0107)": len(SPLITS), "kept trample reports (spec 0107)": kept,
                      "problems": problems[:40]}, indent=1))
    if problems:
        return 1
    return 0 if (tops or gathered or known or reasons or rested or SPLITS or kept) else 2


if __name__ == "__main__":
    sys.exit(self_test() if sys.argv[1:] == ["--self-test"] else main(sys.argv[1:]))
