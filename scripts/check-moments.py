"""Phase 11 P11-B6 -- moments never seen live: a Class, a Treasure, the
monarch passing back (Mechanics Lab, Layer B).

    python -I scripts/check-moments.py <worker.jar> <res-root> [trace-dir|trace.jsonl] [scenario...]

Each scenario is a real game against the worker, dealt (protocol/README.md,
"the Lab's deal") so the shuffle cannot leave it short. What it checks is
read from the snapshots both seats were sent, never inferred:

  class    Ranger Class (the corpus card): cast, its Wolf made; Level 2
           and Level 3 each offered only once the level before it is
           reached, each an ability of the Class on the stack, both seats;
           at Level 2 Alice's attack puts a +1/+1 counter on the attacking
           Wolf; at Level 3 she sees her library's top card and casts the
           Grizzly Bears there (library -> stack), while Bob is never sent
           its name before it is cast
  dispute  Deadly Dispute (the corpus card): Typhoid Rats sacrificed as its
           cost, two cards drawn and a Treasure token made, both seats;
           the Treasure then pays for a second Rats: its mana is from the
           Treasure and its move off the battlefield says `spent`, both
           seats; Bob never learns the two cards drawn
  jailer   Palace Jailer (the corpus card): Alice becomes the monarch and
           exiles one of Bob's Grizzly Bears; Bob's other Bears hits her,
           the monarch passes to Bob and the exiled Bears comes back to his
           battlefield, both seats

Exit 0 when every scenario held, 1 when one did not, 2 when one never
reached its point.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lab import DEFAULT, Game, card_of  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
ARG = sys.argv[3] if len(sys.argv) > 3 else ""
TRACES = ARG if ARG and (os.path.isdir(ARG) or ARG.endswith(".jsonl")) else None
ONLY = [a for a in sys.argv[3:] if a != TRACES]
CARD_ID = re.compile(r"card:\d+")
BEARS = [("Forest", 30), ("Grizzly Bears", 30)]
BEARS_DEAL = {"hand": ["Forest"] * 3 + ["Grizzly Bears"] * 4, "top": ["Forest", "Grizzly Bears"] * 4}


def game(name, seat1, seat2=BEARS, deal=None):
    if not TRACES:
        trace = ""
    elif TRACES.endswith(".jsonl"):
        trace = TRACES[: -len(".jsonl")] + f"-{name}.jsonl"
    else:
        trace = os.path.join(TRACES, f"moments-{name}.jsonl")
    deal = dict(deal or {})
    if seat2 is BEARS and 2 not in deal:
        deal[2] = BEARS_DEAL
    return Game(seat1, seat2, jar=JAR, res=RES, trace=trace, deal=deal)


class Watch:
    """Every snapshot each seat was sent, once each, in order."""

    def __init__(self, g):
        self.g = g
        self.seen = {1: {}, 2: {}}

    def see(self):
        for seat in (1, 2):
            s = self.g.state.get(seat)
            if s and s.get("stateRevision") not in self.seen[seat]:
                self.seen[seat][s.get("stateRevision")] = s

    def boards(self, seat):
        return list(self.seen[seat].values())

    def moves(self, seat):
        return [m for s in self.boards(seat) for m in (s.get("moves") or [])]

    def stack(self, seat):
        """Every stack entry this seat was sent, once each by id, in order."""
        out = {}
        for s in self.boards(seat):
            for e in s.get("stack") or []:
                out.setdefault(e.get("id"), e)
        return list(out.values())


def result(problems, ok, found):
    return ("wrong", "; ".join(problems), found) if problems else ("ok", ok, found)


def stack_empty(g):
    return not g.state.get(1, {}).get("stack") and not g.state.get(1, {}).get("casting")


def cast(g, f, name, seat=1):
    """The option casting `name` from `seat`'s hand, when it can be paid."""
    return next((o["actionId"] for o in f["options"]
                 if o.get("payable") is not False and "Play land" not in (o.get("label") or "")
                 and any(c.get("id") == card_of(o.get("actionId")) and c.get("name") == name
                         for c in g.zone(seat, "hand"))), None)


def of_card(f, card_id):
    """Every option of this card, as (actionId, label, payable)."""
    return [(o["actionId"], o.get("label") or "", o.get("payable")) for o in f.get("options", [])
            if card_of(o.get("actionId")) == card_id]


def player(board, seat):
    return next((p for p in board.get("players") or [] if p.get("seat") == seat), {})


def bob_casts_bears(g, f):
    """Bob plays his lands and casts his Bears, nothing else; no attacks, no blocks."""
    if f.get("kind") == "chooseSpellAbilityToPlay":
        if not stack_empty(g):
            return None
        return g.play_land(f) or cast(g, f, "Grizzly Bears", 2)
    if f.get("kind") in ("declareAttackers", "declareBlockers"):
        return None
    return DEFAULT


def pay_with(g, f, name, seat=1):
    ids = {c["id"] for c in g.mine(seat) if (c.get("name") or "").startswith(name) and not c.get("tapped")}
    return next((o["actionId"] for o in f.get("options", []) if card_of(o["actionId"]) in ids), None)


def ids_in(board):
    """Every card id anywhere in a board, under any key (HiddenIds' rule: a hidden card's id is nowhere)."""
    return set(CARD_ID.findall(json.dumps(board)))


# --- Ranger Class ---------------------------------------------------------------------------


def ranger_class():
    deck = [("Forest", 24), ("Ranger Class", 12), ("Grizzly Bears", 24)]
    g = game("class", deck,
             deal={1: {"hand": ["Forest", "Forest", "Ranger Class", "Forest", "Forest", "Grizzly Bears",
                                "Grizzly Bears"],
                       "top": ["Forest", "Forest", "Forest", "Forest", "Grizzly Bears", "Grizzly Bears"]}})
    w = Watch(g)
    st = {"class": None, "labels": [], "levels": [], "attacked": False, "from_top": None, "top_named": None}

    def policy(g, f):
        w.see()
        seat, kind = f["authorisedSeat"], f.get("kind")
        if seat == 2:
            return bob_casts_bears(g, f)
        mine = g.mine(1, name="Ranger Class")
        if mine:
            st["class"] = mine[0]["id"]
        if kind == "chooseSpellAbilityToPlay":
            if st["class"]:
                st["labels"].append((g.turn, [lbl for _, lbl, _ in of_card(f, st["class"])], len(st["levels"])))
            land = g.play_land(f)
            if land:
                return land
            if not stack_empty(g):
                return None
            if not st["class"]:
                return cast(g, f, "Ranger Class")
            # A level each turn it can be paid, the next one offered.
            for aid, label, payable in of_card(f, st["class"]):
                if payable is not False and "Level" in label and label not in [lv for _, lv in st["levels"]]:
                    st["levels"].append((g.turn, label))
                    return aid
            # At Level 3: the Grizzly Bears on top of the library (not one from the hand).
            if len(st["levels"]) >= 2 and not st["from_top"] and len(g.untapped_lands(1)) >= 2:
                top = {c["id"] for c in (g.state.get(1) or {}).get("libraryTop") or []
                       if c.get("name") == "Grizzly Bears"}
                for o in f["options"]:
                    cid = card_of(o.get("actionId"))
                    if cid in top and o.get("payable") is not False:
                        st["from_top"] = cid
                        st["top_label"] = o.get("label")
                        return o["actionId"]
            return None
        if kind == "declareAttackers":
            # Attack with the Wolf once, at Level 2.
            if st["levels"] and not st["attacked"]:
                wolf = next((c for c in g.mine(1) if (c.get("name") or "").startswith("Wolf")), None)
                if wolf:
                    o = next((o["actionId"] for o in f["options"] if o["actionId"].startswith("attacker:")
                              and card_of(o["actionId"]) == wolf["id"]), None)
                    if o and not wolf.get("attacking"):
                        st["attacked"] = True
                        return o
            return None
        if kind == "applyManaToCost":
            return pay_with(g, f, "Forest") or DEFAULT
        return DEFAULT

    def until(g):
        w.see()
        return st["from_top"] is not None and stack_empty(g) \
            and any(c.get("id") == st["from_top"] for c in g.mine(1))

    g.run(policy, until=until, max_turn=14)
    w.see()
    found = {"stopped": g.stopped_badly(), "class": st["class"], "levels": st["levels"], "top_label": st.get("top_label"),
             "labels": st["labels"][:12], "from_top": st["from_top"]}
    if not st["class"] or len(st["levels"]) < 2 or not st["from_top"]:
        return "inconclusive", "never reached Level 3 and a Grizzly Bears cast from the top", found
    problems = [found["stopped"]] if found["stopped"] else []
    cls, top = st["class"], st["from_top"]
    # The options Alice was offered for the Class: each level only once the one before it is reached.
    for turn, labels, chosen in st["labels"]:
        if chosen == 0 and any("Level 3" in x for x in labels):
            problems.append(f"turn {turn}: Level 3 offered before Level 2: {labels}")
        if chosen >= 2 and any("Level" in x for x in labels):
            problems.append(f"turn {turn}: a level offered after Level 3: {labels}")
    if "Cast it from the top of your library (Ranger Class)" not in (st.get("top_label") or ""):
        problems.append(f"the top card's option does not say where it is cast from: {st.get('top_label')}")
    for seat in (1, 2):
        boards = w.boards(seat)
        stack = w.stack(seat)
        if not any(c.get("id") == cls and c.get("seat") == 1 for b in boards for c in b.get("battlefield") or []):
            problems.append(f"seat {seat}: Ranger Class never on Alice's battlefield")
        wolves = {c["id"] for b in boards for c in b.get("battlefield") or []
                  if c.get("token") and (c.get("name") or "").startswith("Wolf") and c.get("seat") == 1}
        if len(wolves) != 1:
            problems.append(f"seat {seat}: one Wolf token, Alice's: {sorted(wolves)}")
        levels = [e.get("description") for e in stack if e.get("source") == cls and e.get("kind") == "ability"]
        found[f"levels on the stack, seat {seat}"] = levels
        if levels != ["Level 2", "Level 3"]:
            problems.append(f"seat {seat}: Level 2 then Level 3 on the stack, the Class's abilities: {levels}")
        attack = [e for e in stack if e.get("source") == cls and e.get("kind") == "trigger"
                  and "Whenever you attack" in (e.get("description") or "")]
        if not attack or [t.get("object") for t in attack[0].get("targets") or []] != sorted(wolves):
            problems.append(f"seat {seat}: the attack trigger targets the Wolf: {attack}")
        grown = [c for b in boards for c in b.get("battlefield") or [] if c.get("id") in wolves
                 and any(k.get("name") == "P1P1" and k.get("count") == 1 for k in c.get("counters") or [])]
        if not grown or grown[-1].get("power") != 3:
            problems.append(f"seat {seat}: the Wolf never got its +1/+1 counter (3/3)")
        cast_top = [m for m in w.moves(seat) if m.get("card") == top
                    and m.get("from") == {"zone": "library", "seat": 1} and m.get("to", {}).get("zone") == "stack"]
        if not cast_top:
            problems.append(f"seat {seat}: the Grizzly Bears never moved from Alice's library to the stack")
        # Where the Class's level shows: the Class's own entry, at each level.
        shapes = sorted({json.dumps({k: v for k, v in c.items() if k not in ("tapped", "enteredAt")}, sort_keys=True)
                         for b in boards for c in b.get("battlefield") or [] if c.get("id") == cls})
        found[f"the Class as sent, seat {seat}"] = [json.loads(x) for x in shapes]
        if len(shapes) == 1:
            # P11-B6 finding, reported to the owner, not asserted: the board says nothing of the level.
            found["note"] = "the Class's board entry is the same at Levels 1, 2 and 3: no level is sent"
        # HID: the top card Alice may look at is hers alone.
        if seat == 1:
            mine = [b.get("libraryTop") for b in boards if b.get("libraryTop")]
            if not any(c.get("id") == top and {"seat": 1, "how": "cast"} in (c.get("uses") or [])
                       for t in mine for c in t):
                problems.append("seat 1: Alice is never shown her top card, castable, at Level 3")
        else:
            before = []
            for b in boards:
                if any(e.get("source") == top for e in b.get("stack") or [])                         or any(c.get("id") == top for c in b.get("casting") or []):
                    break
                before.append(b)
            leaks = [b.get("stateRevision") for b in before if b.get("libraryTop") or top in ids_in(b)]
            found["Bob's boards before the cast"] = len(before)
            if leaks or not before:
                problems.append(f"seat 2: Bob was sent Alice's top card before it was cast: revisions {leaks[:5]}")
    return result(problems, "Ranger Class cast, levelled to 2 (the Wolf's counter) and 3 (a Bears cast from the "
                            "top, seen by Alice alone until cast), both seats", found)


# --- Deadly Dispute and its Treasure ----------------------------------------------------------


def dispute():
    deck = [("Swamp", 24), ("Deadly Dispute", 12), ("Typhoid Rats", 24)]
    g = game("dispute", deck,
             deal={1: {"hand": ["Swamp", "Swamp", "Typhoid Rats", "Deadly Dispute", "Swamp", "Typhoid Rats",
                                "Swamp"],
                       "top": ["Swamp", "Swamp", "Swamp", "Swamp", "Swamp", "Swamp"]}})
    w = Watch(g)
    st = {"dispute": None, "rats": None, "second": None, "treasure": None, "paying": False}

    def policy(g, f):
        w.see()
        seat, kind = f["authorisedSeat"], f.get("kind")
        if seat == 2:
            return bob_casts_bears(g, f)
        tr = [c for c in g.mine(1) if c.get("token") and (c.get("name") or "").startswith("Treasure")]
        if tr:
            st["treasure"] = tr[0]["id"]
        if kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            if not stack_empty(g):
                return None
            rats = g.mine(1, name="Typhoid Rats")
            if not rats and not st["dispute"]:
                st["paying"] = False
                return cast(g, f, "Typhoid Rats")
            if rats and not st["dispute"] and len(g.untapped_lands(1)) >= 2:
                o = cast(g, f, "Deadly Dispute")
                if o:
                    st["dispute"], st["rats"], st["paying"] = card_of(o), rats[0]["id"], False
                    return o
            if st["treasure"] and not st["second"] and any(not c.get("tapped") for c in tr):
                o = cast(g, f, "Typhoid Rats")
                if o:
                    st["second"], st["paying"] = card_of(o), True
                    return o
            return None
        if kind == "CostSacrifice":
            # Deadly Dispute's cost: the Rats (a cost may be backed out of, so it is named here).
            return next((o["actionId"] for o in f["options"] if card_of(o["actionId"]) == st["rats"]), DEFAULT)
        if kind in ("applyManaToCost", "chooseManaAbility"):
            if st["paying"]:
                return pay_with(g, f, "Treasure") or DEFAULT
            return pay_with(g, f, "Swamp") or DEFAULT
        return DEFAULT

    def until(g):
        w.see()
        return st["second"] is not None and stack_empty(g) \
            and any(c.get("id") == st["second"] for c in g.mine(1))

    g.run(policy, until=until, max_turn=14)
    w.see()
    found = {"stopped": g.stopped_badly(), "dispute": st["dispute"], "rats": st["rats"],
             "treasure": st["treasure"], "second": st["second"]}
    if not (st["dispute"] and st["treasure"] and st["second"]):
        return "inconclusive", "never cast Deadly Dispute and a Rats paid by its Treasure", found
    problems = [found["stopped"]] if found["stopped"] else []
    drawn = set()
    for seat in (1, 2):
        boards = w.boards(seat)
        moves = w.moves(seat)
        sac = [m for m in moves if m.get("card") == st["rats"] and m.get("from", {}).get("zone") == "battlefield"]
        found[f"the Rats' move, seat {seat}"] = sac
        if not sac or sac[0].get("why") != "sacrificed" or sac[0].get("to", {}).get("zone") != "graveyard":
            problems.append(f"seat {seat}: the first Rats sacrificed to the graveyard as Dispute's cost: {sac}")
        tokens = [c for b in boards for c in b.get("battlefield") or [] if c.get("id") == st["treasure"]]
        if not tokens or not tokens[0].get("token") or tokens[0].get("seat") != 1 \
                or "Artifact" not in (tokens[0].get("types") or ""):
            problems.append(f"seat {seat}: the Treasure, Alice's artifact token: {tokens[:1]}")
        paid = [m for p in (b.get("payments") or [] for b in boards) for x in p
                if x.get("for") == st["second"] for m in x.get("mana") or [] if m.get("from") == st["treasure"]]
        if not paid:
            problems.append(f"seat {seat}: the second Rats was never paid with the Treasure's mana")
        gone = [m for m in moves if m.get("card") == st["treasure"] and m.get("from", {}).get("zone") == "battlefield"]
        found[f"the Treasure's move, seat {seat}"] = gone
        if not gone or gone[0].get("spent") is not True or gone[0].get("why") != "sacrificed":
            problems.append(f"seat {seat}: the Treasure's move off the battlefield says spent: {gone}")
        if seat == 1:
            # The two Dispute drew: Alice's hand as it resolved, against her hand while it waited.
            on = [i for i, b in enumerate(boards) if any(e.get("source") == st["dispute"] for e in b.get("stack") or [])]
            hand = lambda b: {c.get("id") for c in b.get("hand") or []}  # noqa: E731
            done = next((b for b in boards[on[-1] + 1:] if any(c.get("id") == st["dispute"]
                                                                for c in b.get("graveyard") or [])), None) if on else None
            drawn = hand(done) - hand(boards[on[-1]]) if done else set()
            found["drawn"] = sorted(drawn)
            if len(drawn) != 2:
                problems.append(f"seat 1: two cards drawn by Deadly Dispute: {sorted(drawn)}")
        else:
            leaks = [b.get("stateRevision") for b in boards if drawn & ids_in(b)]
            if leaks:
                problems.append(f"seat 2: Bob was sent the ids of the two cards Alice drew: revisions {leaks[:5]}")
    return result(problems, "Deadly Dispute: the Rats sacrificed, two drawn (Bob not told which), a Treasure "
                            "made; the Treasure paid for a Rats and was spent, both seats", found)


# --- Palace Jailer: the monarch passes back ------------------------------------------------


def jailer():
    deck = [("Plains", 24), ("Palace Jailer", 36)]
    g = game("jailer", deck,
             deal={1: {"hand": ["Plains", "Plains", "Plains", "Plains", "Palace Jailer", "Palace Jailer", "Plains"],
                       "top": ["Plains", "Plains", "Plains", "Plains", "Plains", "Plains"]}})
    w = Watch(g)
    st = {"jailer": None, "exiled": None, "attacked": False}

    def monarch_of(g, viewer):
        return next((p["seat"] for p in (g.state.get(viewer) or {}).get("players") or []
                     if "monarch" in (p.get("designations") or [])), 0)

    def policy(g, f):
        w.see()
        seat, kind = f["authorisedSeat"], f.get("kind")
        if seat == 2:
            if kind == "declareAttackers":
                if monarch_of(g, 2) == 1:
                    attacking = {c["id"] for c in g.mine(2) if c.get("attacking")}
                    o = next((o["actionId"] for o in f["options"] if o["actionId"].startswith("attacker:")
                              and card_of(o["actionId"]) not in attacking), None)
                    if o:
                        st["attacked"] = True
                    return o
                return None
            return bob_casts_bears(g, f)
        if kind == "chooseSpellAbilityToPlay":
            land = g.play_land(f)
            if land:
                return land
            if not stack_empty(g) or st["jailer"]:
                return None
            if len(g.zone(1, "battlefield", owner=2, name="Grizzly Bears")) >= 2:
                o = cast(g, f, "Palace Jailer")
                if o:
                    st["jailer"] = card_of(o)
                return o
            return None
        if kind == "chooseTargetsFor":
            bears = [c["id"] for c in g.zone(1, "battlefield", owner=2, name="Grizzly Bears")]
            o = next((o for o in f["options"] if o.get("objectId") in bears), None)
            if o:
                st["exiled"] = o["objectId"]
                return o["actionId"]
            return DEFAULT
        if kind == "applyManaToCost":
            return pay_with(g, f, "Plains") or DEFAULT
        return DEFAULT

    def until(g):
        w.see()
        return st["exiled"] is not None and monarch_of(g, 1) == 2 and monarch_of(g, 2) == 2 \
            and all(any(c.get("id") == st["exiled"] for c in g.zone(v, "battlefield", owner=2)) for v in (1, 2))

    g.run(policy, until=until, max_turn=16)
    w.see()
    found = {"stopped": g.stopped_badly(), "jailer": st["jailer"], "exiled": st["exiled"], "attacked": st["attacked"]}
    if not (st["jailer"] and st["exiled"] and st["attacked"]):
        return "inconclusive", "never cast Palace Jailer and attacked its monarch", found
    problems = [found["stopped"]] if found["stopped"] else []
    for seat in (1, 2):
        boards = w.boards(seat)
        holders = []
        for b in boards:
            h = next((p["seat"] for p in b.get("players") or [] if "monarch" in (p.get("designations") or [])), 0)
            if not holders or holders[-1] != h:
                holders.append(h)
        found[f"monarch, seat {seat}"] = holders
        if holders[-2:] != [1, 2]:
            problems.append(f"seat {seat}: the monarch should pass from Alice to Bob: {holders}")
        moves = [m for m in w.moves(seat) if m.get("card") == st["exiled"]]
        found[f"the exiled Bears' moves, seat {seat}"] = moves
        out_ = [m for m in moves if m.get("from", {}).get("zone") == "battlefield" and m.get("to", {}).get("zone") == "exile"]
        back = [m for m in moves if m.get("from", {}).get("zone") == "exile" and m.get("to") == {"zone": "battlefield", "seat": 2}]
        if not out_ or not back:
            problems.append(f"seat {seat}: the Bears exiled, then back on Bob's battlefield: {moves}")
        held = [c for b in boards for c in b.get("exile") or [] if c.get("id") == st["exiled"]]
        if not held or held[0].get("exiledBy") != "Palace Jailer":
            problems.append(f"seat {seat}: in exile, exiled by Palace Jailer: {held[:1]}")
        # The Bears came back only after the monarch passed: never on the battlefield with Alice monarch after it left.
        last_out = None
        for i, b in enumerate(boards):
            here = any(c.get("id") == st["exiled"] for c in b.get("battlefield") or [])
            mon = next((p["seat"] for p in b.get("players") or [] if "monarch" in (p.get("designations") or [])), 0)
            if not here and last_out is None and any(c.get("id") == st["exiled"] for c in b.get("exile") or []):
                last_out = i
            if last_out is not None and here and mon != 2:
                problems.append(f"seat {seat}: the Bears back before Bob became the monarch (revision {b.get('stateRevision')})")
                break
    return result(problems, "Palace Jailer: Alice the monarch, Bob's Bears exiled; Bob's attack makes him the "
                            "monarch and the Bears comes back, both seats", found)


SCENARIOS = {"class": ranger_class, "dispute": dispute, "jailer": jailer}

if __name__ == "__main__":
    worst = 0
    for name, scenario in SCENARIOS.items():
        if ONLY and name not in ONLY:
            continue
        result_, message, found = scenario()
        code = {"ok": 0, "inconclusive": 2, "wrong": 1}[result_]
        worst = 1 if 1 in (worst, code) else max(worst, code)
        print(f"{name}: {result_.upper()}: {message}")
        if found.get("note"):
            print(f"  NOTE: {found['note']}")
        if result_ != "ok":
            print("  " + json.dumps(found, default=str)[:3000])
        sys.stdout.flush()
    sys.exit(worst)
