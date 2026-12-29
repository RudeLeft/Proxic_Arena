"""A batch's group recipes, each a Mechanics Lab game
(local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md, the owner's git-ignored notes).

    python -I scripts/lab/check-groups.py <batch> <worker.jar> <res> [trace.jsonl]
    python -I scripts/lab/check-groups-<batch>.py <worker.jar> <res> [trace.jsonl]     (CI's Lab list: groups-1..5)
    python -I scripts/lab/check-groups.py --record <batch> <results.json>             machine PASS into the evidence
    python -I scripts/lab/check-groups.py --self-test

Reads scripts/card-groups/recipes/groups-<batch>.json ({"recipes": [...]}, the schema beside it)
and the batch's own steps (scripts/card-groups/steps_batch<batch>.py). Each recipe is one game
(scripts/lab/lab_groups.py), its trace beside the one named: groups-1.jsonl -> groups-1-EF-SCRY.jsonl,
its recorded boards -> groups-1-EF-SCRY.moments.json, and every result in groups-1.results.json.
GROUPS_ONLY=<code,code> plays only those. GROUPS_PART=k/n plays every n-th from the k-th
(check-groups-5.py and -5b.py, a half of batch 5 each; both name their traces groups-5).

Exit 0 when every recipe passes (or the batch has none yet), 1 when one is WRONG, 2 when
one never reached its steps (INCONCLUSIVE), as every Lab check does.

--record writes each PASS into docs/register/group-evidence/batch-<batch>.json:
machine PASS, source "lab-recipe", lab "groups-<batch>", the recipe's witness -- and a
WRONG as machine FAIL. CI's witness job then holds every credited group to its witness.
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lab_groups  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
RECIPES = os.path.join(ROOT, "scripts", "card-groups", "recipes")
EVIDENCE = os.path.join(ROOT, "docs", "register", "group-evidence")


def safe(code):
    return re.sub(r"[^A-Za-z0-9-]+", "_", code)


def recipes_of(batch):
    path = os.path.join(RECIPES, f"groups-{batch}.json")
    if not os.path.exists(path):
        return []
    return json.load(open(path, encoding="utf-8")).get("recipes", [])


def run(batch, jar, res, trace):
    custom = lab_groups.load_steps(batch)
    recipes = recipes_of(batch)
    only = {c for c in os.environ.get("GROUPS_ONLY", "").split(",") if c}
    part = os.environ.get("GROUPS_PART")
    if only:
        recipes = [r for r in recipes if r.get("group") in only]
    elif part:
        at, of = map(int, part.split("/"))
        recipes = recipes[at - 1::of]
    bad = {r.get("group"): lab_groups.validate(r, custom) for r in recipes}
    bad = {k: v for k, v in bad.items() if v}
    if bad:
        print(json.dumps(bad, indent=2))
        print(f"WRONG: {len(bad)} recipes are not valid")
        return 1
    seen = [r["group"] for r in recipes]
    if len(set(seen)) != len(seen):
        print("WRONG: a group has two recipes")
        return 1
    if not recipes:
        print(f"OK: batch {batch} has no recipes yet (scripts/card-groups/recipes/groups-{batch}.json)")
        return 0
    base = trace[: -len(".jsonl")] if trace and trace.endswith(".jsonl") else trace
    results = []
    for recipe in recipes:
        t = f"{base}-{safe(recipe['group'])}.jsonl" if base else None
        result = lab_groups.play(recipe, jar, res, t, custom)
        results.append(result)
        print(f"{recipe['group']} ({recipe['card']}): {result['status']}"
              + (f" -- {'; '.join(result['problems'])}" if result.get("problems") else ""))
    if base:
        with open(base + (f"-part-{part[0]}" if part else "") + ".results.json", "w", encoding="utf-8") as fh:
            json.dump({"batch": batch, "results": results}, fh, indent=1)
    statuses = {r["status"] for r in results}
    passed = sum(1 for r in results if r["status"] == "PASS")
    if "WRONG" in statuses:
        print(f"WRONG: {len(results) - passed} of {len(results)} recipes did not pass")
        return 1
    if "INCONCLUSIVE" in statuses:
        print(f"INCONCLUSIVE: {len(results) - passed} of {len(results)} recipes never reached their steps")
        return 2
    print(f"OK: all {len(results)} recipes of batch {batch}{f' part {part}' if part else ''} passed with their witness")
    return 0


def members_of(cards):
    """card name -> its groups, from the local card-to-group register (None when there is none here)."""
    from importlib import import_module
    sys.path.insert(0, os.path.join(ROOT, "scripts", "card-groups"))
    reg = import_module("evidence").local_root(__import__("pathlib").Path(ROOT))
    reg = reg / "notes" / "phase-12" / "register" / "coverage-register.jsonl"
    if not reg.exists():
        return None
    found = {}
    for line in open(reg, encoding="utf-8"):
        r = json.loads(line)
        if r.get("name") in cards:
            found[r["name"]] = set(r.get("groups") or [])
    return found


def record(batch, results_path):
    results = json.load(open(results_path, encoding="utf-8"))["results"]
    # A PASS is the group's only when the recipe's card is one of its members.
    members = members_of({r["card"] for r in results})
    if members is None:
        sys.exit("--record: no local card-to-group register to check the recipes' cards against")
    strangers = [f"{r['card']} is not in {r['group']}" for r in results
                 if r["group"] not in members.get(r["card"], set())]
    if strangers:
        sys.exit("--record: " + "; ".join(strangers))
    path = os.path.join(EVIDENCE, f"batch-{batch}.json")
    doc = json.load(open(path, encoding="utf-8"))
    changed = 0
    for r in results:
        entry = doc["groups"].get(r["group"])
        if entry is None:
            sys.exit(f"--record: {r['group']} is not in batch-{batch}.json")
        m = entry["machine"]
        old = m.get("witness") or {}
        if r["status"] == "PASS" and r.get("witness") and r["witness"].get("type") == "P" \
                and r["witness"].get("card") == "-" and old.get("type") == "P" \
                and old.get("key") == r["witness"].get("key") and old.get("card") not in (None, "-"):
            # A player witness keeps the card it was credited under (a rerun from an older
            # results file, written before lab_groups read it from the trace, says "-").
            r = dict(r, witness=dict(r["witness"], card=old["card"]))
        if r["status"] == "PASS":
            m.update(status="PASS", source="lab-recipe", lab=f"groups-{batch}", recipe=r["group"], witness=r["witness"])
        elif r["status"] == "WRONG":
            m.update(status="FAIL", source="lab-recipe", lab=f"groups-{batch}", recipe=r["group"], witness=None)
        else:
            continue
        if entry.get("representative") != r["card"]:
            entry["notes"] = (entry.get("notes") or "") + (
                f" The recipe plays {r['card']} (picked: {entry.get('representative')})."
                if entry.get("representative") else "")
            entry["representative"] = r["card"]
            entry["reason"] = None
        entry["reason"] = entry.get("reason") or "the recipe's card"
        changed += 1
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(doc, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print(f"recorded {changed} results into batch-{batch}.json")
    return 0


def main(argv):
    if argv[:1] == ["--self-test"]:
        lab_groups.self_test()
        for n in range(1, 6):
            for r in recipes_of(n):
                problems = lab_groups.validate(r, lab_groups.load_steps(n))
                assert not problems, f"groups-{n}.json {r.get('group')}: {problems}"
        print("check-groups self-test passed (every committed recipe is valid)")
        return 0
    if argv[:1] == ["--record"]:
        return record(int(argv[1]), argv[2])
    batch, rest = int(argv[0]), argv[1:]
    jar, res = rest[0], rest[1]
    trace = rest[2] if len(rest) > 2 else None
    return run(batch, jar, res, trace)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
