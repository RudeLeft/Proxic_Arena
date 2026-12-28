"""Did the Lab's games really show each credited behaviour group? (the owner's choice)

    python -I -X utf8 scripts/traces/check-group-witness.py --summarise <trace.jsonl>...  > witness-N.txt
    python -I -X utf8 scripts/traces/check-group-witness.py <witness-N.txt or trace.jsonl>...
    python -I -X utf8 scripts/traces/check-group-witness.py --credit [--write] [--status _status.txt] <traces>...
    python -I -X utf8 scripts/traces/check-group-witness.py --self-test

A group's machine PASS needs a WITNESS in a Lab game's trace: the group's screen piece, as
the worker sent it (local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md, "Machine PASS").
The trace is read into FACTS, one line each, `scenario <TAB> type <TAB> key <TAB> card <TAB> seats`:

    Q  a DECISION_REQUEST of kind `key` about `card` (its `about`, a card on the asking seat's stack,
       or a card it offers), to `seats`
    R  an action report of kind `key` (read from its sentence) whose source is `card`
    F  a field on `card` as a seat's board shows it: counters, states:<state>, tapped, attacking,
       blocking, attachedTo, faceDown, phasedOut, token, copy, keywords, givenBy, ward, shields
    K  `card` on the stack (`stack`), with targets (`stack+targets`)
    M  a card moved `from>to` (zones) in a game where `card` was played (the mover's game)
    P  a player state or counter `key` (`card` is the card that gave it, or "-")

--summarise writes a Lab machine's facts (CI: each Lab part, beside questions-asked); the
plain run reads every part's facts and fails when a group the evidence records
(docs/register/group-evidence/batch-N.json) credit to a Lab scenario
(machine.status PASS, machine.lab) has no fact matching its machine.witness from that
scenario -- a scenario that stopped showing its group fails here, as questions-asked does.

--credit maps facts to groups (local only: it needs the 22 MB card-to-group register in
local/notes/phase-12/register/) by the group's screen piece, in this order: its question
kinds (camelCase names in its screen column) -> Q; else its report kind -> R; else an
arrow -> K with targets; else a zone move (ZM / ZMALL codes) -> M; else a mark it names ->
F. A group with none of these has no automatic witness (its batch writes a recipe). A
card counts for a group only when the register puts it there. With --write it records
machine PASS (source "local") with the witness in the batch files, only for scenarios that
exited 0 (--status: lines "<scenario> <exit>"), and never over a FAIL or a recipe's result.
Report kinds are read from the report's sentence by its verb (THINK: the worker sends no
kind); a co-occurring move (M) is the weakest witness and is labelled so.
"""
import collections
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
EVIDENCE = ROOT / "docs" / "register" / "group-evidence"
GROUPS = ROOT / "docs" / "register" / "behaviour-groups.json"

# The report's verb -> ActionReports.Kind (forge-worker .../ActionReports.java, enum Kind).
REPORT_VERBS = [
    # "Bob changed your Lightning Bolt's target to Spellskite.", "Bob restarted the game."
    ("RETARGET", r"\bchanged your .*'s target to\b"), ("RESTART", r"\brestarted the game\b"),
    # "Burning Wish found nothing: this deck has no sideboard.", "Lurrus ... can't be your companion: ..."
    # "... found nothing: your sideboard has no card it can take.", "Pat's companion is Lurrus of the Dream-Den."
    ("FOUND_NOTHING", r"\bfound nothing: (?:this deck has no sideboard|your sideboard has no card it can take)\b"),
    ("NO_COMPANION", r"\bcan't be your companion\b"), ("COMPANION", r"'s companion is\b"),
    ("SCRY", r"\bscried\b"), ("SURVEIL", r"\bsurveilled\b"), ("MILL", r"\bmilled\b"),
    ("SEARCH", r"\bsearched\b"), ("LOOK_HAND", r"\blooked at (?:your|their|\w+'s) hand\b"),
    ("CHOOSE_DISCARD", r"\bchose .* to discard\b"), ("DISCARD", r"\bdiscarded\b"),
    ("CYCLE", r"\bcycled\b"), ("COUNTER", r"\bcountered\b"), ("FIZZLE", r"\bdid nothing\b|\bno target\b"),
    ("EXTRA_TURN", r"\bextra turn\b"), ("PHASE", r"\bphased\b"), ("REVEAL_TOP", r"\brevealed the top\b"),
    ("REVEAL", r"\brevealed\b"), ("DIG", r"\blooked at the top\b"), ("PUT_BACK", r"\bput .* on (?:top|the bottom)\b|\bshuffled .* hand into\b"),
    ("RETURN", r"\breturned\b|\bshuffled .* into\b"), ("CHOICE", r"\bchose\b"), ("COIN", r"\bflipped a coin\b"), ("DICE", r"\brolled\b"),
    ("DUNGEON", r"\bventured\b|\bdungeon\b"), ("DRAW", r"\bdrew\b"),
]
CARD_FLAGS = ("cantBeCountered", "splitSecond", "tapped", "attacking", "blocking", "attachedTo", "faceDown", "phasedOut", "token", "copy",
              "givenBy", "ward", "shields", "indestructible", "ringBearer", "merged", "prepared")
ZONES = {"battlefield": "Battlefield", "graveyard": "Graveyard", "exile": "Exile", "hand": "Hand",
         "library": "Library", "stack": "Stack", "command": "Command", "sideboard": "Sideboard", "ante": "Ante"}
# A mark named in a group's screen column -> the card field that shows it.
MARKS = [
    # The states the board sends (forge-worker .../game/view/States.java), named first.
    (r"goad", "states:goadedBy"), (r"detain", "states:detained"), (r"exert", "states:exerted"),
    (r"suspect", "states:suspected"), (r"saddled", "states:saddled"), (r"monstrous", "states:monstrous"),
    (r"renown", "states:renowned"), (r"class level", "states:classLevel"), (r"chosen colou?r", "states:chosenColors"),
    (r"chosen name", "states:chosenNames"), (r"case solved", "states:solved"), (r"harnessed", "states:harnessed"),
    (r"protector", "states:protector"), (r"battery", "states:onceOnly"),
    (r"chosen type", "states:chosenType"), (r"untap", "states:noUntap"), (r"leaves at end", "states:leaves"),
    (r"borrow|control", "states:borrowed"), (r"can't attack", "states:cantAttack"),
    (r"cantbecountered", "cantBeCountered"), (r"split ?second", "splitSecond"),
    (r"\bcounters?\b(?!ed)", "counters"), (r"tapped", "tapped"), (r"attach|aura|equip", "attachedTo"),
    (r"face.?down|morph|manifest|disguise", "faceDown"), (r"phas", "phasedOut"), (r"\btoken", "token"),
    (r"copy|copies", "copy"), (r"given|\+ corner|gained", "givenBy"), (r"ward", "ward"),
    (r"shield", "shields"), (r"indestructible", "indestructible"), (r"ring", "ringBearer"),
    (r"keyword|sigil", "keywords"), (r"attack", "attacking"), (r"block", "blocking"),
]


def scenario_of(path, names=None):
    stem = Path(path).name
    stem = stem[: -len(".jsonl")] if stem.endswith(".jsonl") else stem
    if names:
        best = max((n for n in names if stem == n or stem.startswith(n + "-")), key=len, default=None)
        if best:
            return best
    return stem


def report_kind(sentence):
    for kind, pattern in REPORT_VERBS:
        if re.search(pattern, sentence or "", re.I):
            return kind
    return "OTHER"


def facts_of(path, names=None):
    """Every fact one trace holds: {(scenario, type, key, card): set(seats)}."""
    scenario = scenario_of(path, names)
    out = collections.defaultdict(set)
    named = {}       # card id -> name, from any board
    boards = {}      # seat -> last board
    played = set()   # names cast or activated in this game
    moves = []       # (from, to) zone pairs
    for line in open(path, encoding="utf-8"):
        try:
            record = json.loads(line)
        except ValueError:
            continue
        if record.get("dir") != "in":
            continue
        frame = record.get("frame") or {}
        kind = frame.get("type")
        if kind == "MATCH_SNAPSHOT":
            s = frame.get("state") or {}
            seat = s.get("seat")
            boards[seat] = s
            for zone in ("battlefield", "hand", "graveyard", "exile", "stack"):
                for c in s.get(zone) or []:
                    if c.get("id") and c.get("name"):
                        named[c["id"]] = c["name"]
            for c in s.get("battlefield") or []:
                name = c.get("name")
                if not name:
                    continue
                for counter in c.get("counters") or []:
                    out[(scenario, "F", "counters:" + str(counter.get("name")), name)].add(seat)
                    out[(scenario, "F", "counters", name)].add(seat)
                for state in (c.get("states") or {}):
                    out[(scenario, "F", "states:" + state, name)].add(seat)
                for flag in CARD_FLAGS:
                    if c.get(flag):
                        out[(scenario, "F", flag, name)].add(seat)
                if c.get("keywords"):
                    out[(scenario, "F", "keywords", name)].add(seat)
            for e in s.get("stack") or []:
                name = e.get("name")
                if name:
                    played.add(name)
                    out[(scenario, "K", "stack", name)].add(seat)
                    if e.get("targets"):
                        out[(scenario, "K", "stack+targets", name)].add(seat)
            a = s.get("action")
            if isinstance(a, dict) and a.get("source"):
                out[(scenario, "R", report_kind(a.get("said")), a["source"])].add(seat)
            for p in s.get("players") or []:
                for st in p.get("states") or []:
                    out[(scenario, "P", "state:" + str(st.get("kind")), st.get("from") or "-")].add(seat)
                for counter in p.get("counters") or []:
                    key = counter.get("name") if isinstance(counter, dict) else counter
                    out[(scenario, "P", "counter:" + str(key), "-")].add(seat)
                if p.get("coolness"):
                    out[(scenario, "P", "coolness", "-")].add(seat)
            for m in s.get("moves") or []:
                f, t = (m.get("from") or {}).get("zone"), (m.get("to") or {}).get("zone")
                if f and t:
                    moves.append((f, t))
        elif kind == "DECISION_REQUEST":
            seat = frame.get("authorisedSeat")
            about = (frame.get("about") or {}).get("name")
            cards = {about} if about else set()
            # A question asked while something resolves (a scry, a target) is that
            # card's too: the asking seat's stack names it.
            cards |= {e["name"] for e in (boards.get(seat) or {}).get("stack") or [] if e.get("name")}
            for o in frame.get("options") or []:
                oid = o.get("objectId")
                if oid and oid in named:
                    cards.add(named[oid])
            if (frame.get("about") or {}).get("kind") in ("spell", "ability") and about:
                played.add(about)
            for name in cards or {"-"}:
                out[(scenario, "Q", frame.get("kind"), name)].add(seat)
    for f, t in set(moves):
        for name in played or {"-"}:
            out[(scenario, "M", f"{ZONES.get(f, f)}>{ZONES.get(t, t)}", name)].add(0)
    return out


def summarise(paths, names=None):
    merged = collections.defaultdict(set)
    for p in paths:
        for k, seats in facts_of(p, names).items():
            merged[k] |= seats
    return merged


def write_facts(merged):
    for (scenario, typ, key, card), seats in sorted(merged.items(), key=lambda kv: tuple(map(str, kv[0]))):
        print("\t".join([scenario, typ, str(key), card, ",".join(str(s) for s in sorted(seats, key=str))]))


def read_facts(paths, names=None):
    merged = collections.defaultdict(set)
    for p in paths:
        if str(p).endswith(".jsonl"):
            for k, seats in facts_of(p, names).items():
                merged[k] |= seats
            continue
        for line in open(p, encoding="utf-8"):
            parts = line.rstrip("\n").split("\t")
            if len(parts) != 5:
                continue
            scenario, typ, key, card, seats = parts
            merged[(scenario, typ, key, card)] |= {int(s) if s.isdigit() else s for s in seats.split(",") if s}
    return merged


def ci_names():
    sys.path.insert(0, str(ROOT / "scripts" / "card-groups"))
    from importlib import import_module
    return import_module("evidence").ci_lab_names()


def batches():
    return {n: json.loads((EVIDENCE / f"batch-{n}.json").read_text(encoding="utf-8")) for n in range(1, 6)}


def witnessed(facts, witness, lab):
    """Whether a credited group's witness is among the facts, from its own scenario."""
    for (scenario, typ, key, card), seats in facts.items():
        if scenario != lab or typ != witness.get("type") or key != witness.get("key"):
            continue
        if witness.get("card") not in (None, card):
            continue
        need = witness.get("seats")
        if need and not set(need) <= seats:
            continue
        return True
    return False


def check(facts):
    missing, credited = [], 0
    for n, doc in batches().items():
        for code, e in doc["groups"].items():
            m = e.get("machine") or {}
            if m.get("status") != "PASS" or not m.get("lab"):
                continue
            credited += 1
            if not witnessed(facts, m.get("witness") or {}, m["lab"]):
                missing.append(f"batch-{n} {code} ({e.get('bg')}): {m['lab']} no longer shows {m.get('witness')}")
    scenarios = {k[0] for k in facts}
    print(f"{len(facts)} facts from {len(scenarios)} scenarios; {credited} groups credited to a Lab scenario")
    if missing:
        print("WRONG: credited, but not witnessed in this run's games:\n  " + "\n  ".join(missing))
        return 1
    print("OK: every credited group was witnessed in this run's games")
    return 0


# ------------------------------------------------------------------ credit (local)

def group_rule(group):
    """The witness a group needs, as (type, keys) or None when there is no automatic one."""
    s = group.get("screen") or {}
    code = group["code"]
    if code in EXACT:
        return EXACT[code]
    asks = re.findall(r"\b[a-z]+[A-Z]\w+", s.get("questionOrWindow") or "")
    if asks:
        return ("Q", asks)
    reports = re.findall(r"\b[A-Z][A-Z_]{2,}\b", s.get("report") or "")
    if reports:
        return ("R", reports)
    if s.get("arrow"):
        return ("K", ["stack+targets"])
    if code.startswith(("ZM:", "ZMALL:")):
        f, t = code.split(":", 1)[1].split(">")
        return ("M", [f"{f}>{t}"])
    marks = (s.get("marksOrState") or "").lower().replace("\u2019", "'")
    for pattern, field in MARKS:
        if re.search(pattern, marks):
            return ("F", [field])
    return None


# Groups whose witness is one particular value the screen column does not spell out.
EXACT = {"CNT-P1P1": ("F", ["counters:P1P1"]), "CNT-M1M1": ("F", ["counters:M1M1"])}


def register_members(path):
    members = collections.defaultdict(set)
    for line in open(path, encoding="utf-8"):
        r = json.loads(line)
        for face in r.get("faces") or []:
            if face.get("name"):
                for g in face.get("groups") or r.get("groups") or []:
                    members[face["name"]].add(g)
        if r.get("name"):
            for g in r.get("groups") or []:
                members[r["name"]].add(g)
    return members


def matches(rule, fact):
    typ, keys = rule
    scenario, ftyp, key, card = fact
    if ftyp != typ:
        return False
    if typ == "M":
        f, t = keys[0].split(">")
        mf, mt = key.split(">")
        return mt == t and (f in ("Several", "Chosen") or mf == f)
    if typ == "F":
        return key == keys[0] or (":" not in keys[0] and key.startswith(keys[0] + ":"))
    return key in keys


def credit(facts, groups, members, ok_scenarios):
    """group code -> (scenario, fact, seats) of its first witness."""
    found = {}
    for g in groups:
        rule = group_rule(g)
        if not rule:
            continue
        best = None
        for fact, seats in sorted(facts.items(), key=lambda kv: tuple(map(str, kv[0]))):
            scenario, typ, key, card = fact
            if ok_scenarios is not None and scenario not in ok_scenarios:
                continue
            if g["code"] not in members.get(card, ()):
                continue
            if not matches(rule, fact):
                continue
            # A public field counts when both seats' boards show it.
            if typ == "F" and len({s for s in seats if s in (1, 2)}) < 2:
                continue
            best = (scenario, fact, seats)
            break
        if best:
            found[g["code"]] = best
    return found


def run_credit(argv):
    write = "--write" in argv
    status = None
    if "--status" in argv:
        status = argv[argv.index("--status") + 1]
    paths = [a for a in argv if a.endswith((".jsonl", ".txt")) and a != status and not a.endswith("_status.txt")]
    names = ci_names()
    ok = None
    if status:
        ok = set()
        for line in open(status, encoding="utf-8"):
            parts = line.split()
            if len(parts) >= 2 and parts[1] == "0":
                ok.add(parts[0])
    sys.path.insert(0, str(ROOT / "scripts" / "card-groups"))
    from importlib import import_module
    local = import_module("evidence").local_root(ROOT)
    register = local / "notes" / "phase-12" / "register" / "coverage-register.jsonl"
    if not register.exists():
        print(f"--credit needs the card-to-group register: {register}")
        return 2
    groups = json.loads(GROUPS.read_text(encoding="utf-8"))["groups"]
    facts = read_facts(paths, names)
    found = credit(facts, groups, register_members(register), ok)
    by_family = collections.Counter(re.split(r"[-:]", c, maxsplit=1)[0] for c in found)
    no_rule = [g["code"] for g in groups if not group_rule(g)]
    print(f"{len(found)} of {len(groups)} groups witnessed by {len({v[0] for v in found.values()})} scenarios; "
          f"{len(no_rule)} groups have no automatic witness rule")
    print("by family: " + ", ".join(f"{f} {n}" for f, n in sorted(by_family.items())))
    for code, (scenario, fact, seats) in sorted(found.items()):
        print(f"  {code}\t{scenario}\t{fact[1]} {fact[2]} {fact[3]}\tseats {sorted(seats, key=str)}")
    if write:
        docs = batches()
        changed = 0
        for n, doc in docs.items():
            for code, e in doc["groups"].items():
                if code not in found or (e["machine"].get("status") == "FAIL") or e["machine"].get("recipe"):
                    continue
                scenario, fact, seats = found[code]
                witness = {"type": fact[1], "key": fact[2], "card": fact[3]}
                if fact[1] == "F":
                    witness["seats"] = [1, 2]
                if fact[1] == "M":
                    witness["note"] = "co-occurrence: a card moved this way in a game where this card was played"
                e["machine"].update(status="PASS", source="local", lab=scenario, witness=witness)
                changed += 1
            with open(EVIDENCE / f"batch-{n}.json", "w", encoding="utf-8", newline="\n") as fh:
                json.dump(doc, fh, indent=1, ensure_ascii=False)
                fh.write("\n")
        print(f"wrote {changed} machine PASS entries into batch-1..5.json")
    return 0


# ------------------------------------------------------------------ self-test

def self_test():
    import tempfile
    snap = lambda seat, **kw: {"dir": "in", "frame": {"type": "MATCH_SNAPSHOT", "state": dict(seat=seat, **kw)}}  # noqa: E731
    bears = {"id": "card:1", "name": "Grizzly Bears", "counters": [{"name": "P1P1", "count": 1}], "tapped": False}
    opt = {"id": "card:2", "name": "Opt", "targets": []}
    lines = [snap(1, battlefield=[bears]), snap(2, battlefield=[bears]),
             snap(1, stack=[opt]),
             {"dir": "in", "frame": {"type": "DECISION_REQUEST", "kind": "arrangeForScry", "authorisedSeat": 1,
                                     "about": {"name": "Opt", "kind": "spell"}, "options": []}},
             snap(1, action={"source": "Opt", "said": "Alice scried 1 and kept it on top."}),
             snap(1, moves=[{"card": "card:9", "from": {"zone": "library"}, "to": {"zone": "hand"}}])]
    with tempfile.TemporaryDirectory() as d:
        path = os.path.join(d, "surveil-opt.jsonl")
        with open(path, "w", encoding="utf-8") as fh:
            for x in lines:
                fh.write(json.dumps(x) + "\n")
        facts = summarise([path], {"surveil"})
        keys = {k[1:] for k in facts}
        for want in [("Q", "arrangeForScry", "Opt"), ("R", "SCRY", "Opt"), ("F", "counters:P1P1", "Grizzly Bears"),
                     ("K", "stack", "Opt"), ("M", "Library>Hand", "Opt")]:
            assert want in keys, f"fact {want} not read: {sorted(keys)}"
        assert facts[("surveil", "F", "counters", "Grizzly Bears")] == {1, 2}
        assert ("K", "stack+targets", "Opt") not in keys, "a stack entry without targets read as targeted"
        # The summary round-trips through its text form.
        sfile = os.path.join(d, "w.txt")
        import io
        import contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            write_facts(facts)
        open(sfile, "w", encoding="utf-8").write(buf.getvalue())
        assert read_facts([sfile]) == facts, "the summary did not read back"
        bites = {}
        w = {"type": "R", "key": "SCRY", "card": "Opt"}
        assert witnessed(facts, w, "surveil")
        bites["other scenario"] = not witnessed(facts, w, "moves")
        bites["other report"] = not witnessed(facts, dict(w, key="SURVEIL"), "surveil")
        bites["other card"] = not witnessed(facts, dict(w, card="Consider"), "surveil")
        one_seat = {k: v for k, v in facts.items()}
        one_seat[("surveil", "F", "counters:P1P1", "Grizzly Bears")] = {1}
        one_seat[("surveil", "F", "counters", "Grizzly Bears")] = {1}
        bites["one seat only"] = not witnessed(one_seat, {"type": "F", "key": "counters:P1P1", "card": "Grizzly Bears",
                                                          "seats": [1, 2]}, "surveil")
        # Credit: a card counts only for its own groups, and a one-seat field never.
        groups = [{"code": "EF-SCRY", "screen": {"questionOrWindow": "arrangeForScry", "report": "SCRY"}},
                  {"code": "CNT-P1P1", "screen": {"marksOrState": "counters (+1/+1)"}},
                  {"code": "EF-DRAW", "screen": {"report": "DRAW"}}]
        members = {"Opt": {"EF-SCRY", "EF-DRAW"}, "Grizzly Bears": {"CNT-P1P1"}}
        found = credit(facts, groups, members, None)
        assert set(found) == {"EF-SCRY", "CNT-P1P1"}, found
        bites["not a member"] = "EF-SCRY" not in credit(facts, groups, {"Grizzly Bears": {"CNT-P1P1"}}, None)
        bites["field on one seat"] = "CNT-P1P1" not in credit(one_seat, groups, members, None)
        bites["scenario that failed"] = not credit(facts, groups, members, set())
        assert report_kind("Alice surveilled 2 and kept both on top.") == "SURVEIL"
        # A put-back to the bottom or shuffled in is still PUT_BACK.
        assert report_kind("Alice put a card from their hand on the bottom of their library.") == "PUT_BACK"
        assert report_kind("Bob shuffled a card from your hand into your library.") == "PUT_BACK"
        # A graveyard shuffled in (Feldon's Cane) is a return.
        assert report_kind("Alice shuffled Lightning Bolt into their library.") == "RETURN"
        assert scenario_of("x/cost-kinds-reveal-chosen.jsonl", {"cost-kinds", "cost"}) == "cost-kinds"
    failed = [k for k, v in bites.items() if not v]
    assert not failed, f"bites not caught: {failed}"
    print(f"group-witness self-test passed: {len(bites)} bite cases caught ({', '.join(bites)})")


def main(argv):
    if argv[:1] == ["--self-test"]:
        self_test()
        return 0
    if argv[:1] == ["--summarise"]:
        write_facts(summarise(argv[1:], ci_names()))
        return 0
    if argv[:1] == ["--credit"]:
        return run_credit(argv[1:])
    return check(read_facts(argv, ci_names()))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
