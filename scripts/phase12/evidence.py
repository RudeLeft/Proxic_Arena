"""Phase 12 Gate 9 -- the behaviour-group evidence records and their gate (Decisions 8, 66, 67).

Source of truth: docs/phase-12/register/group-evidence/batch-1..5.json, one entry per
behaviour group (keyed by its code), every one of behaviour-groups.json's groups in
exactly one batch, by family (local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md):

    1  BASE FACE COST SPELL ACT KW      2  TGT CH TR      3  EF
    4  SA RP ST CNT DUR GRANT           5  ZM ZMALL MECH

Generated from them (never edit by hand):
    docs/phase-12/register/group-verification.json   every group, the counts, the card rollup
    docs/phase-12/inventory/group-verification.md    the same, to read

    python -I -X utf8 scripts/phase12/evidence.py             write the generated files
    python -I -X utf8 scripts/phase12/evidence.py --check     fail on a bad record or a stale file (CI)
    python -I -X utf8 scripts/phase12/evidence.py --check --shots   also each shot file and its sha256 (local only:
                                                              shots stay on the owner's PC, Decision 14)
    python -I -X utf8 scripts/phase12/evidence.py --self-test planted faults, each must be caught
    python -I -X utf8 scripts/phase12/evidence.py --init      write the five batch files, every group
                                                              NOT_RUN (refuses one that exists)

--check fails on: a group missing, listed twice or unknown, or in the wrong batch; a bad
status or kind; a machine PASS without a Lab scenario in ci.yml's Lab list or an existing
e2e spec, or (Lab) without its witness; a seen shot without its path, sha256, seat or line;
a "replay" shot for a group that asks a question, aims or costs something -- by its family,
the register's screen column, or (spec 0226) its own recipe: a step of the group's own card
that targets, answers a question or activates an ability (a cost paid by clicking), or a
special cast (plot); a "replay" recipe for such a group too; "verified"
without a machine PASS AND a seen shot; any other disposition without its decisionRef (a
defect without its defectRef); stale generated files.

The card rollup (a card is verified only when ALL its groups are) reads the local
card-to-group register (local/notes/phase-12/register/coverage-register.jsonl, 22 MB, not
in git). Where it is missing (CI), the committed rollup stands only while its digest of the
verified groups still matches the records; otherwise rerun this locally.
"""
import copy
import hashlib
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
REGISTER = ROOT / "docs" / "phase-12" / "register"
EVIDENCE = REGISTER / "group-evidence"
GROUPS = REGISTER / "behaviour-groups.json"
OUT_JSON = REGISTER / "group-verification.json"
OUT_MD = ROOT / "docs" / "phase-12" / "inventory" / "group-verification.md"
CI = ROOT / ".github" / "workflows" / "ci.yml"
RECIPES = ROOT / "scripts" / "phase12" / "recipes"
SHOTS_DIR = "local/notes/phase-12/shots/gate-9-groups/"

BATCHES = {
    1: ("BASE", "FACE", "COST", "SPELL", "ACT", "KW"),
    2: ("TGT", "CH", "TR"),
    3: ("EF",),
    4: ("SA", "RP", "ST", "CNT", "DUR", "GRANT"),
    5: ("ZM", "ZMALL", "MECH"),
}
STACKS = {1: "B (8081)", 2: "C (8082)", 3: "D (8083)", 4: "E (8084)", 5: "B (8081), in turns with batch 1"}
MACHINE = ("NOT_RUN", "PASS", "FAIL")
SCREEN = ("NOT_RUN", "SEEN", "FAIL")
KINDS = ("live", "replay")
# Never counted as verified; each needs the owner's decisionRef (the plan's "Dispositions").
DISPOSITIONS = ("excluded-unreachable", "unsupported-pending-stickers", "no-screen-piece",
                "partial-backlog", "run-first", "indirect-showable")
# The plan's proposals, for the batches to confirm or drop; not a disposition until the owner rules.
PROPOSED = {
    "excluded-unreachable": ["BG-206", "BG-281", "BG-289", "BG-308", "BG-311", "BG-312", "BG-314", "BG-367"],
    # BG-309 and BG-270 left it when spec 0218 built the stickers (Decision 92, 2026-12-17).
    "unsupported-pending-stickers": [],
    "no-screen-piece": ["BG-184", "BG-179", "BG-264"],
    # BG-012, 174, 177, 050, 006 and 086 left this list when specs 0196/0197 built their pieces (2026-12-13);
    # BG-169, 213 and 148 when spec 0213 built speed, the plate's land/hand sigils and perpetual (2026-12-16);
    # BG-183 when Decision 93 re-verified it (dash and blitz fixed by spec 0205; 2026-12-17).
    "partial-backlog": [],
    "run-first": ["BG-316", "BG-344", "BG-361", "BG-343", "BG-355", "BG-356", "BG-357", "BG-317", "BG-326",
                  "BG-327", "BG-328", "BG-338", "BG-362", "BG-366"],
    # BG-278 (Mind Bend's lasting change) left it when spec 0213 built its close-up line (2026-12-16).
    "indirect-showable": ["BG-110", "BG-231", "BG-275", "BG-276", "BG-277", "BG-029", "BG-018"],
}
FAMILIES_WITH_A_CHOICE = ("TGT", "CH", "COST")


def family(code):
    return re.split(r"[-:]", code, maxsplit=1)[0]


def batch_of(code):
    return next(n for n, fams in BATCHES.items() if family(code) in fams)


def no_choice(group):
    """Decision 67: a group with no question, target, cost or click may be seen through a replay."""
    s = group.get("screen") or {}
    return family(group["code"]) not in FAMILIES_WITH_A_CHOICE and not s.get("questionOrWindow") and not s.get("arrow")


# Spec 0226 -- the replay guard's gap (found by Decision 98 S3 A's live reshoot, f616f5ff): CNT, ST, SA,
# DUR and GRANT groups carry neither a choice family nor a flag in the register's screen column, so a
# group whose card targets (Battlegrowth), or whose cost is paid by clicking (Fleecemane Lion's
# monstrosity), passed as "no choice". The recipe says what the game asked: these are read from it.
CHOICE_STEPS = ("target", "answer", "pick")


def recipe_choices(recipe):
    """What the group's own card asks of its player in this recipe: a target, a question's answer or
    a pick after casting or playing it; activating one of its abilities (the cost is paid by clicking,
    BG-125, BG-177, BG-180); or a special cast (castWith: plot). A plain cast or land play is not
    counted (its mana is the routine payment every group has; Decision 67 as the reshoot read it), nor
    is what a helper card asks (Shock's target that fills Tarmogoyf's graveyard)."""
    card = recipe.get("card")
    found, mine = [], False
    for step in recipe.get("steps") or []:
        if "activate" in step:
            mine = step["activate"] == card
            if mine:
                found.append(f"activates {card} (its cost paid by clicking)")
        elif step.get("custom") == "castWith":
            mine = step.get("name") == card
            if mine:
                found.append(f"casts {card} with {step.get('contains')} (a special cast)")
        elif "cast" in step or "play" in step:
            mine = (step.get("cast") or step.get("play")) == card
        elif "pass" in step:
            mine = False
        elif mine:
            found += [f"{k} {step[k]!r} for {card}" for k in CHOICE_STEPS if k in step]
    return found


def load_recipes(root=ROOT):
    """Every recipe, by its group's code: [(file name, recipe)]."""
    out = {}
    for path in sorted((root / "scripts" / "phase12" / "recipes").glob("groups-*.json")):
        for r in json.loads(path.read_text(encoding="utf-8")).get("recipes") or []:
            out.setdefault(r.get("group"), []).append((path.name, r))
    return out


def ci_lab_names(text=None):
    """The scenario names of ci.yml's Mechanics Lab list (the printf ... | lab-shard.py block)."""
    text = CI.read_text(encoding="utf-8") if text is None else text
    m = re.search(r"printf '%s\\n' \\\n(.*?)\|\s*python3 -I ci/lab-shard\.py", text, re.S)
    if not m:
        raise SystemExit("evidence.py: ci.yml has no Mechanics Lab list")
    return set(m.group(1).replace("\\", " ").split())


def empty_entry(group):
    proposed = next((k for k, ids in PROPOSED.items() if group["id"] in ids), None)
    return {
        "bg": group["id"], "name": group["name"],
        "representative": None, "reason": None, "spotChecks": [],
        "machine": {"status": "NOT_RUN", "source": None, "lab": None, "recipe": None, "witness": None,
                    "ciRun": None, "e2e": None},
        "screen": {"status": "NOT_RUN", "kind": None, "shots": []},
        "disposition": None, "proposedDisposition": proposed, "decisionRef": None, "defectRef": None, "notes": "",
    }


def load():
    groups = json.loads(GROUPS.read_text(encoding="utf-8"))["groups"]
    batches = {}
    for n in BATCHES:
        path = EVIDENCE / f"batch-{n}.json"
        batches[n] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else None
    return groups, batches


def problems(groups, batches, ci_names, root=ROOT, shots=False, recipes=None):
    """Every fault in the records, as sentences."""
    out = []
    recipes = load_recipes(root) if recipes is None else recipes
    by_code = {g["code"]: g for g in groups}
    seen = {}
    for n, doc in batches.items():
        if doc is None:
            out.append(f"batch-{n}.json is missing")
            continue
        if doc.get("batch") != n:
            out.append(f"batch-{n}.json says it is batch {doc.get('batch')}")
        for code, e in (doc.get("groups") or {}).items():
            where = f"batch-{n} {code}"
            if code in seen:
                out.append(f"{code} is listed twice (batch-{seen[code]} and batch-{n})")
                continue
            seen[code] = n
            g = by_code.get(code)
            if g is None:
                out.append(f"{where}: no such group in behaviour-groups.json")
                continue
            if batch_of(code) != n:
                out.append(f"{where}: its family {family(code)} belongs to batch {batch_of(code)}")
            if e.get("bg") != g["id"]:
                out.append(f"{where}: bg {e.get('bg')} is not {g['id']}")
            m, s = e.get("machine") or {}, e.get("screen") or {}
            if m.get("status") not in MACHINE:
                out.append(f"{where}: machine status {m.get('status')!r}")
            if s.get("status") not in SCREEN:
                out.append(f"{where}: screen status {s.get('status')!r}")
            if m.get("status") == "PASS":
                lab, e2e = m.get("lab"), m.get("e2e")
                if not lab and not e2e:
                    out.append(f"{where}: machine PASS with no Lab scenario and no e2e spec")
                if lab and lab not in ci_names:
                    out.append(f"{where}: machine PASS from Lab scenario {lab!r}, which is not in ci.yml's Lab list")
                if lab and not m.get("witness"):
                    out.append(f"{where}: machine PASS from the Lab with no witness")
                if e2e and not (root / "frontend" / "e2e" / e2e).exists():
                    out.append(f"{where}: machine PASS from e2e {e2e!r}, which does not exist")
            if s.get("status") == "SEEN":
                if s.get("kind") not in KINDS:
                    out.append(f"{where}: seen with kind {s.get('kind')!r}")
                if s.get("kind") == "replay" and not no_choice(g):
                    out.append(f"{where}: a replay shot for a group with a question, target, cost or click "
                               f"(Decision 67: those get a live real-click game)")
                elif s.get("kind") == "replay":
                    for name, r in recipes.get(code) or []:
                        asks = recipe_choices(r)
                        if asks:
                            out.append(f"{where}: a replay shot, but its recipe ({name}) {'; '.join(asks)} "
                                       f"(Decision 67: a live real-click game; spec 0226)")
                if not s.get("shots"):
                    out.append(f"{where}: seen with no shot")
                for i, shot in enumerate(s.get("shots") or []):
                    tag = f"{where} shot {i + 1}"
                    path = shot.get("path") or ""
                    if not path.startswith(SHOTS_DIR):
                        out.append(f"{tag}: path {path!r} is not under {SHOTS_DIR}")
                    if not re.fullmatch(r"[0-9a-f]{64}", shot.get("sha256") or ""):
                        out.append(f"{tag}: no sha256")
                    if shot.get("seat") not in (1, 2):
                        out.append(f"{tag}: seat {shot.get('seat')!r}")
                    if not (shot.get("line") or "").strip():
                        out.append(f"{tag}: no line saying what it shows (TEST-011)")
                    if shots and path.startswith(SHOTS_DIR):
                        f = local_root(root) / path[len("local/"):]
                        if not f.exists():
                            out.append(f"{tag}: {f} is not there")
                        elif hashlib.sha256(f.read_bytes()).hexdigest() != shot.get("sha256"):
                            out.append(f"{tag}: {f} does not match its sha256")
            d = e.get("disposition")
            if d not in (None, "verified", "defect") + DISPOSITIONS:
                out.append(f"{where}: disposition {d!r}")
            if d == "verified" and not (m.get("status") == "PASS" and s.get("status") == "SEEN"):
                out.append(f"{where}: verified without a machine PASS and a seen shot")
            if d in DISPOSITIONS and not e.get("decisionRef"):
                out.append(f"{where}: disposition {d} with no decisionRef (the owner rules on each)")
            if d == "defect" and not e.get("defectRef"):
                out.append(f"{where}: defect with no defectRef")
    for code in by_code:
        if code not in seen:
            out.append(f"{code} ({by_code[code]['id']}) is in no batch")
    for code, rs in sorted(recipes.items(), key=lambda kv: str(kv[0])):
        for name, r in rs:
            asks = recipe_choices(r)
            if r.get("screen") == "replay" and (asks or (code in by_code and not no_choice(by_code[code]))):
                why = "; ".join(asks) or "its group has a question, target, cost or click"
                out.append(f"recipe {code} ({name}) is a replay, but {why} (Decision 67, spec 0226)")
    return out


def local_root(root):
    """The project's git-ignored local/ folder: here, or the main checkout's when run in a worktree."""
    if (root / "local").exists():
        return root / "local"
    try:
        common = subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=root, capture_output=True,
                                text=True, check=True).stdout.strip()
        return (root / common).resolve().parent / "local"
    except (OSError, subprocess.CalledProcessError):
        return root / "local"


def digest(verified_codes):
    return hashlib.sha256("\n".join(sorted(verified_codes)).encode()).hexdigest()


def card_rollup(groups, entries, root=ROOT, committed=None):
    """Cards verified only when every group of theirs is; from the local register, else the committed rollup."""
    verified = {c for c, e in entries.items() if e.get("disposition") == "verified"}
    want = digest(verified)
    register = local_root(root) / "notes" / "phase-12" / "register" / "coverage-register.jsonl"
    if register.exists():
        counts = {"accounted": 0, "verified": 0, "byStatus": {}}
        for line in register.open(encoding="utf-8"):
            r = json.loads(line)
            if r.get("kind") != "card":
                continue
            counts["byStatus"][r["status"]] = counts["byStatus"].get(r["status"], 0) + 1
            if r["status"] == "accounted":
                counts["accounted"] += 1
                if r.get("groups") and all(g in verified for g in r["groups"]):
                    counts["verified"] += 1
        counts["byStatus"] = dict(sorted(counts["byStatus"].items()))
        return {"source": "local/notes/phase-12/register/coverage-register.jsonl", "evidenceDigest": want, **counts}, None
    if committed and committed.get("evidenceDigest") == want:
        return committed, None
    return committed, ("the card rollup is stale (the verified groups changed) and the card-to-group register "
                       "is not here: rerun scripts/phase12/evidence.py where local/ holds it")


def build(groups, batches, root=ROOT, committed_rollup=None):
    """The two generated files' text, and a rollup problem if any."""
    entries = {}
    for n, doc in sorted(batches.items()):
        for code, e in ((doc or {}).get("groups") or {}).items():
            entries.setdefault(code, dict(e, batch=n))
    rollup, rollup_problem = card_rollup(groups, entries, root, committed_rollup)
    rows = []
    for g in groups:
        e = entries.get(g["code"], {})
        m, s = e.get("machine") or {}, e.get("screen") or {}
        d = e.get("disposition")
        state = "verified" if d == "verified" else "defect" if d == "defect" else \
            "disposition" if d in DISPOSITIONS else "open"
        rows.append({"code": g["code"], "bg": g["id"], "name": g["name"], "batch": e.get("batch"),
                     "family": family(g["code"]), "noChoice": no_choice(g),
                     "machine": m.get("status"), "lab": m.get("lab"), "e2e": m.get("e2e"),
                     "screen": s.get("status"), "kind": s.get("kind"), "shots": len(s.get("shots") or []),
                     "representative": e.get("representative"), "disposition": d,
                     "proposedDisposition": e.get("proposedDisposition"), "state": state})
    count = lambda key, value: sum(1 for r in rows if r[key] == value)  # noqa: E731
    totals = {"groups": len(rows),
              "verified": count("state", "verified"), "defect": count("state", "defect"),
              "dispositions": count("state", "disposition"), "open": count("state", "open"),
              "machinePass": count("machine", "PASS"), "machineFail": count("machine", "FAIL"),
              "seen": count("screen", "SEEN"), "seenLive": sum(1 for r in rows if r["kind"] == "live"),
              "seenReplay": sum(1 for r in rows if r["kind"] == "replay")}
    by_batch = {}
    for n in BATCHES:
        mine = [r for r in rows if r["batch"] == n]
        by_batch[str(n)] = {"families": list(BATCHES[n]), "stack": STACKS[n], "groups": len(mine),
                            "machinePass": sum(1 for r in mine if r["machine"] == "PASS"),
                            "seen": sum(1 for r in mine if r["screen"] == "SEEN"),
                            "verified": sum(1 for r in mine if r["state"] == "verified")}
    by_family = {}
    for r in rows:
        f = by_family.setdefault(r["family"], {"groups": 0, "machinePass": 0, "seen": 0, "verified": 0})
        f["groups"] += 1
        f["machinePass"] += r["machine"] == "PASS"
        f["seen"] += r["screen"] == "SEEN"
        f["verified"] += r["state"] == "verified"
    doc = {"what": "Phase 12 Gate 9: each behaviour group's machine check and on-screen check (Decisions 8, 66, 67). "
                   "Made by scripts/phase12/evidence.py from register/group-evidence/batch-N.json; do not edit by hand.",
           "rule": "verified + defect + dispositions + open = groups; verified only with a machine PASS and a seen shot",
           "totals": totals, "byBatch": by_batch, "byFamily": dict(sorted(by_family.items())),
           "cards": rollup, "groups": rows}
    text_json = json.dumps(doc, indent=1, ensure_ascii=False) + "\n"
    md = ["# Gate 9: behaviour groups checked (generated)", "",
          "Made by `scripts/phase12/evidence.py` from `docs/phase-12/register/group-evidence/batch-N.json` "
          "(Phase 12 Decisions 8, 66 and 67). Do not edit by hand.", "",
          f"**{totals['groups']} groups:** {totals['verified']} verified, {totals['defect']} defects, "
          f"{totals['dispositions']} with an owner's disposition, {totals['open']} open. "
          f"Machine PASS {totals['machinePass']} (FAIL {totals['machineFail']}); seen on screen {totals['seen']} "
          f"({totals['seenLive']} live, {totals['seenReplay']} replay).", ""]
    if rollup:
        md += [f"**Cards** (accounted, from the card-to-group register): {rollup.get('verified', 0)} of "
               f"{rollup.get('accounted', 0)} verified (a card counts only when all its groups are).", ""]
    md += ["| Batch | Families | Stack | Groups | Machine PASS | Seen | Verified |", "|---|---|---|---|---|---|---|"]
    for n, b in by_batch.items():
        md.append(f"| {n} | {' '.join(b['families'])} | {b['stack']} | {b['groups']} | {b['machinePass']} | "
                  f"{b['seen']} | {b['verified']} |")
    md += ["", "| Family | Groups | Machine PASS | Seen | Verified |", "|---|---|---|---|---|"]
    for f, b in sorted(by_family.items()):
        md.append(f"| {f} | {b['groups']} | {b['machinePass']} | {b['seen']} | {b['verified']} |")
    md += ["", "## Every group", "",
           "| Group | Code | Name | Batch | Machine | Lab / e2e | Screen | Representative | State | Proposed |",
           "|---|---|---|---|---|---|---|---|---|---|"]
    cell = lambda x: str(x if x is not None else "").replace("|", "/")  # noqa: E731
    for r in rows:
        md.append("| " + " | ".join(cell(x) for x in [
            r["bg"], r["code"], r["name"], r["batch"], r["machine"], r["lab"] or r["e2e"],
            f"{r['screen']}{' (' + r['kind'] + ')' if r['kind'] else ''}", r["representative"],
            r["disposition"] or r["state"], r["proposedDisposition"]]) + " |")
    return text_json, "\n".join(md) + "\n", rollup_problem


def committed_rollup():
    try:
        return json.loads(OUT_JSON.read_text(encoding="utf-8")).get("cards")
    except (OSError, ValueError):
        return None


def init():
    """Write the five batch files with every group, NOT_RUN (refuses to overwrite one that exists)."""
    groups, batches = load()
    for n in BATCHES:
        path = EVIDENCE / f"batch-{n}.json"
        if path.exists():
            raise SystemExit(f"{path.relative_to(ROOT)} exists: not overwritten")
        doc = {"batch": n, "families": list(BATCHES[n]), "stack": STACKS[n],
               "what": "Gate 9 evidence, one entry per behaviour group of these families. Hand-kept (the batch's "
                       "builder and its tools write it); scripts/phase12/evidence.py --check guards it.",
               "groups": {g["code"]: empty_entry(g) for g in groups if batch_of(g["code"]) == n}}
        write_json(path, doc)
    print("wrote batch-1..5.json")


def write_json(path, doc):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")


def self_test():
    groups, batches = load()
    names = ci_lab_names()
    clean = problems(groups, batches, names)
    assert not clean, f"the records as they are fail: {clean[:5]}"
    choice = next(g for g in groups if family(g["code"]) == "TGT")
    plain = next(g for g in groups if no_choice(g))
    a_lab = sorted(names)[0]
    shot = {"path": SHOTS_DIR + "x.png", "sha256": "0" * 64, "seat": 1, "line": "the card with its sigil"}

    def entry(b, code):
        return b[batch_of(code)]["groups"][code]

    def verified(e, lab=a_lab, kind="live"):
        e["machine"].update(status="PASS", source="local", lab=lab, witness={"report": "SCRY"})
        e["screen"].update(status="SEEN", kind=kind, shots=[dict(shot)])
        e["disposition"] = "verified"

    # A record that should pass: a verified plain group, a replay of a no-choice group.
    good = copy.deepcopy(batches)
    verified(entry(good, plain["code"]), kind="replay")
    assert not problems(groups, good, names), problems(groups, good, names)

    bites = {}

    def bite(name, mutate, expect):
        b = copy.deepcopy(good)
        mutate(b)
        found = problems(groups, b, names)
        bites[name] = any(expect in p for p in found)
        assert bites[name], f"bite {name!r} not caught (wanted {expect!r}): {found[:4]}"

    first = groups[0]["code"]
    bite("missing code", lambda b: b[batch_of(first)]["groups"].pop(first), "is in no batch")
    bite("duplicate code", lambda b: b[5]["groups"].__setitem__(first, copy.deepcopy(entry(b, first))),
         "listed twice")
    bite("unknown code", lambda b: b[1]["groups"].__setitem__("BASE-NOPE", empty_entry({"id": "BG-999", "name": "x",
                                                                                           "code": "BASE-NOPE"})),
         "no such group")
    bite("bad machine status", lambda b: entry(b, first)["machine"].update(status="OK"), "machine status")
    bite("bad screen status", lambda b: entry(b, first)["screen"].update(status="seen"), "screen status")
    bite("verified without machine PASS",
         lambda b: (entry(b, plain["code"])["machine"].update(status="NOT_RUN")), "verified without")
    bite("verified without a shot", lambda b: entry(b, plain["code"])["screen"].update(status="NOT_RUN"),
         "verified without")
    bite("PASS from a scenario CI does not run",
         lambda b: entry(b, plain["code"])["machine"].update(lab="not-in-ci"), "not in ci.yml")
    bite("PASS with no witness", lambda b: entry(b, plain["code"])["machine"].update(witness=None), "no witness")
    bite("PASS from a missing e2e", lambda b: entry(b, plain["code"])["machine"].update(lab=None, e2e="nope.spec.ts"),
         "does not exist")
    bite("shot with no line", lambda b: entry(b, plain["code"])["screen"]["shots"][0].update(line=" "), "no line")
    bite("shot with no sha256", lambda b: entry(b, plain["code"])["screen"]["shots"][0].update(sha256=""), "sha256")
    bite("shot outside the shots folder",
         lambda b: entry(b, plain["code"])["screen"]["shots"][0].update(path="test-results/x.png"), "not under")
    bite("replay for a target group", lambda b: verified(entry(b, choice["code"]), kind="replay"), "a replay shot")

    # Spec 0226 -- the gap the live reshoot found: a state group (no choice family, no screen flag) whose
    # own card targets or pays by clicking, seen by replay. Planted as it was before f616f5ff.
    state = next(g for g in groups if g["code"] == "CNT-P1P1")
    assert no_choice(state), "CNT-P1P1 is a no-choice group by family and register: the gap needs it"
    as_was = {"group": "CNT-P1P1", "card": "Battlegrowth", "screen": "replay",
              "steps": [{"cast": "Battlegrowth"}, {"target": "Grizzly Bears"}, {"pass": "resolved"},
                        {"shoot": "counter"}]}
    monstrous = {"group": "CNT-P1P1", "card": "Fleecemane Lion", "screen": "live",
                 "steps": [{"activate": "Fleecemane Lion", "contains": "{3}"}, {"pass": "resolved"}]}
    plot = {"group": "CNT-P1P1", "card": "Tumbleweed Rising", "screen": "live",
            "steps": [{"custom": "castWith", "name": "Tumbleweed Rising", "contains": "Plot"}]}
    helper = {"group": "CNT-P1P1", "card": "Tarmogoyf", "screen": "replay",
              "steps": [{"cast": "Tarmogoyf"}, {"pass": "resolved"}, {"cast": "Shock"}, {"target": "opponent"},
                        {"pass": "resolved"}, {"shoot": "goyf"}]}
    assert recipe_choices(monstrous) and recipe_choices(plot), "an activation or a plot was not read as a cost"
    assert not recipe_choices(helper), f"a helper card's target was read as the group's: {recipe_choices(helper)}"
    real = load_recipes()
    for name, r, expect in (("replay for a group whose card targets (the reshoot's gap)", as_was, "its recipe"),
                            ("replay for a group whose card pays by clicking", monstrous, "its cost paid"),
                            ("replay for a group whose card is plotted", plot, "a special cast")):
        b = copy.deepcopy(good)
        verified(entry(b, "CNT-P1P1"), kind="replay")
        found = problems(groups, b, names, recipes=dict(real, **{"CNT-P1P1": [("groups-4.json", r)]}))
        bites[name] = any(expect in p for p in found)
        assert bites[name], f"bite {name!r} not caught: {found[:4]}"
    found = problems(groups, good, names, recipes=dict(real, **{"CNT-P1P1": [("groups-4.json", as_was)]}))
    bites["a replay recipe for a group whose card targets"] = any("recipe CNT-P1P1" in p for p in found)
    assert bites["a replay recipe for a group whose card targets"], found[:4]
    b = copy.deepcopy(good)
    verified(entry(b, "CNT-P1P1"), kind="replay")
    found = problems(groups, b, names, recipes=dict(real, **{"CNT-P1P1": [("groups-4.json", helper)]}))
    assert not any("CNT-P1P1" in p for p in found), f"a helper's target refused a replay: {found[:4]}"
    bite("disposition with no decisionRef",
         lambda b: entry(b, first).update(disposition="excluded-unreachable"), "no decisionRef")
    bite("defect with no defectRef", lambda b: entry(b, first).update(disposition="defect"), "no defectRef")
    bite("unknown disposition", lambda b: entry(b, first).update(disposition="fine"), "disposition 'fine'")
    bite("wrong batch", lambda b: b[3]["groups"].__setitem__(first, b[batch_of(first)]["groups"].pop(first)),
         "belongs to batch")
    bite("a batch file missing", lambda b: b.__setitem__(4, None), "batch-4.json is missing")

    # Stale generated files: the records change, the committed text does not.
    text, md, _ = build(groups, batches, committed_rollup=committed_rollup())
    text2, md2, _ = build(groups, good, committed_rollup=committed_rollup())
    bites["stale generated file"] = text != text2 and md != md2
    assert bites["stale generated file"], "a changed record left the generated files the same"
    # The committed card rollup, without the register: stands only while its digest matches.
    old = {"evidenceDigest": digest(set()), "accounted": 1, "verified": 0}
    _, missing = card_rollup(groups, {plain["code"]: {"disposition": "verified"}}, Path("/nonexistent-root"), old)
    bites["stale card rollup"] = missing is not None
    assert bites["stale card rollup"], "a stale card rollup was accepted without the register"
    _, ok = card_rollup(groups, {}, Path("/nonexistent-root"), old)
    assert ok is None, "a current card rollup was refused"
    # The CI list parser reads a real list and refuses a file without one.
    assert "states" in names and len(names) > 50, names
    try:
        ci_lab_names("jobs: {}")
    except SystemExit:
        bites["no Lab list"] = True
    assert bites.get("no Lab list"), "a ci.yml with no Lab list was read as one"
    print(f"evidence self-test passed: {len(bites)} bite cases caught ({', '.join(bites)})")


def main(argv):
    if "--self-test" in argv:
        self_test()
        return 0
    if "--init" in argv:
        init()
        return 0
    groups, batches = load()
    found = problems(groups, batches, ci_lab_names(), shots="--shots" in argv)
    text, md, rollup_problem = build(groups, batches, committed_rollup=committed_rollup())
    if rollup_problem:
        found.append(rollup_problem)
    if "--check" in argv:
        if not OUT_JSON.exists() or OUT_JSON.read_text(encoding="utf-8") != text:
            found.append(f"{OUT_JSON.relative_to(ROOT)} is stale: run python -I -X utf8 scripts/phase12/evidence.py")
        if not OUT_MD.exists() or OUT_MD.read_text(encoding="utf-8") != md:
            found.append(f"{OUT_MD.relative_to(ROOT)} is stale: run python -I -X utf8 scripts/phase12/evidence.py")
        if found:
            print("WRONG:\n  " + "\n  ".join(found[:60]) + (f"\n  ... and {len(found) - 60} more" if len(found) > 60 else ""))
            return 1
        t = json.loads(text)["totals"]
        print(f"group evidence OK: {t['groups']} groups, {t['verified']} verified, {t['machinePass']} machine PASS, "
              f"{t['seen']} seen, {t['open']} open")
        return 0
    if found:
        print("WRONG (generated files not written):\n  " + "\n  ".join(found[:60]))
        return 1
    OUT_JSON.write_text(text, encoding="utf-8", newline="\n")
    OUT_MD.write_text(md, encoding="utf-8", newline="\n")
    print(f"wrote {OUT_JSON.relative_to(ROOT)} and {OUT_MD.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
