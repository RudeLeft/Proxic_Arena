"""Phase 12 Gate 9 -- pick each behaviour group's representative card and its spot checks.

    python -I -X utf8 scripts/phase12/pick-representatives.py [--batch N] [--write] [--force]
    python -I -X utf8 scripts/phase12/pick-representatives.py --self-test

GROUP_VERIFICATION_PLAN.md "Representatives": from the group's members in the card-to-group
register (local/notes/phase-12/register/coverage-register.jsonl, the main checkout's local/
when run in a worktree), take a card that is

  accounted (status), and not flagged noPrintingFound,
  not an "A-" card (an Alchemy rebalance) unless every candidate is one,

preferring, in order: a Mechanics Lab corpus card (Test Deck/Testing Deck/real_cards/), then a
card in few other groups (its game shows less else), then low mana value and one colour (cheap
to deal and cast), then the name, so the pick is the same every run. Two spot checks per group
are drawn seeded-randomly (seed = the group code) from the other candidates: they are run in
the Lab only, and one that does not show what the representative shows goes on the batch's
investigate/split list -- the group may be two behaviours.

Prints a table; --write puts representative, reason and spotChecks into the batch files for the
entries that have none (--force: all of them). A batch builder may replace a pick by hand and
say why in reason; --write without --force keeps it.
"""
import collections
import json
import random
import re
import sys
from importlib import import_module
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
evidence = import_module("evidence")
COLOURS = set("WUBRG")


def mana_value(cost):
    """The mana value of a Forge cost string like '2 G G' or 'X R' (X counts 0, hybrid 1)."""
    if not cost or cost == "no cost":
        return 0
    total = 0
    for part in cost.split():
        if part.isdigit():
            total += int(part)
        elif part not in ("X", "Y", "Z"):
            total += 1
    return total


def colours(cost):
    return {c for c in re.sub(r"[^WUBRG]", "", cost or "")}


def candidates(register_path, population_path):
    """group code -> [card dict], from the register (accounted, with its flags) and population (cost)."""
    costs = {}
    for line in open(population_path, encoding="utf-8"):
        r = json.loads(line)
        faces = r.get("faces") or []
        if faces and faces[0].get("name"):
            costs.setdefault(faces[0]["name"], faces[0].get("cost") or "")
    members = collections.defaultdict(list)
    for line in open(register_path, encoding="utf-8"):
        r = json.loads(line)
        if r.get("kind") != "card" or not r.get("name"):
            continue
        card = {"name": r["name"], "status": r.get("status"), "flags": r.get("flags") or [],
                "groups": sorted(set(r.get("groups") or [])), "cost": costs.get(r["name"], "")}
        for g in card["groups"]:
            members[g].append(card)
    return members


def corpus_names(root):
    folder = root / "Test Deck" / "Testing Deck" / "real_cards"
    if not folder.exists():
        return set()
    return {re.sub(r"\s*\[[^\]]*\]$", "", p.stem) for p in folder.iterdir()}


def pick(code, cards, corpus):
    """(representative, reason, spot checks) for one group, or (None, why, [])."""
    ok = [c for c in cards if c["status"] == "accounted" and "noPrintingFound" not in c["flags"]]
    if not ok:
        return None, "no accounted card with a printing", []
    plain = [c for c in ok if not c["name"].startswith("A-")]
    pool = plain or ok

    def rank(c):
        cost = c["cost"]
        return (c["name"] not in corpus, len(c["groups"]), mana_value(cost), len(colours(cost)) > 1, c["name"])

    pool = sorted(pool, key=rank)
    best = pool[0]
    why = []
    why.append("Lab corpus card" if best["name"] in corpus else "no Lab corpus card")
    why.append(f"{len(best['groups'])} groups")
    why.append(f"mana value {mana_value(best['cost'])}")
    if not plain:
        why.append("only A- cards")
    rest = sorted(c["name"] for c in pool[1:])
    spots = random.Random(code).sample(rest, min(2, len(rest)))
    return best["name"], "; ".join(why), spots


def self_test():
    corpus = {"Opt"}
    cards = [
        {"name": "Opt", "status": "accounted", "flags": [], "groups": ["EF-SCRY", "EF-DRAW"], "cost": "U"},
        {"name": "Preordain", "status": "accounted", "flags": [], "groups": ["EF-SCRY"], "cost": "U"},
        {"name": "A-Opt", "status": "accounted", "flags": [], "groups": ["EF-SCRY"], "cost": "U"},
        {"name": "Gone", "status": "accounted", "flags": ["noPrintingFound"], "groups": ["EF-SCRY"], "cost": ""},
        {"name": "Out", "status": "excluded", "flags": [], "groups": ["EF-SCRY"], "cost": ""},
        {"name": "Big", "status": "accounted", "flags": [], "groups": ["EF-SCRY"], "cost": "5 U R"},
    ]
    bad = []
    rep, _, spots = pick("EF-SCRY", cards, corpus)
    if rep != "Opt":
        bad.append(f"corpus card first: got {rep}")
    rep, _, spots = pick("EF-SCRY", cards, set())
    if rep != "Preordain":
        bad.append(f"fewest groups, then cheapest: got {rep}")
    if "Gone" in spots or "Out" in spots or "A-Opt" in spots:
        bad.append(f"spot checks from refused cards: {spots}")
    if spots != pick("EF-SCRY", cards, set())[2]:
        bad.append("spot checks not the same each run")
    rep, why, _ = pick("X", [dict(cards[2])], set())
    if rep != "A-Opt" or "only A-" not in why:
        bad.append("an A- card when it is the only one")
    if pick("X", [cards[3], cards[4]], set())[0] is not None:
        bad.append("a refused card picked")
    if mana_value("2 G G") != 4 or mana_value("X R") != 1:
        bad.append("mana value")
    if bad:
        print("pick-representatives self-test FAILED:\n  " + "\n  ".join(bad))
        return 1
    print("pick-representatives self-test passed: 7 cases")
    return 0


def main(argv):
    if "--self-test" in argv:
        return self_test()
    only = int(argv[argv.index("--batch") + 1]) if "--batch" in argv else None
    if only is not None and only not in evidence.BATCHES:
        # --batch 0 used to mean every batch, and with --write --force overwrote them all.
        print(f"WRONG: no batch {only}; they are {', '.join(map(str, evidence.BATCHES))}")
        return 1
    local = evidence.local_root(ROOT) / "notes" / "phase-12" / "register"
    members = candidates(local / "coverage-register.jsonl", local / "population.jsonl")
    corpus = corpus_names(evidence.local_root(ROOT).parent) or corpus_names(ROOT)
    paths = sorted((ROOT / "docs" / "phase-12" / "register" / "group-evidence").glob("batch-*.json"))
    picked = 0
    for path in paths:
        data = json.loads(path.read_text(encoding="utf-8"))
        if only is not None and data["batch"] != only:
            continue
        for code, entry in data["groups"].items():
            rep, why, spots = pick(code, members.get(code, []), corpus)
            print(f"{code}\t{rep}\t{why}\tspot: {', '.join(spots)}")
            if "--write" in argv and (entry.get("representative") is None or "--force" in argv):
                entry["representative"], entry["reason"], entry["spotChecks"] = rep, why, spots
                picked += 1
            elif "--write" in argv and not entry.get("spotChecks"):
                # A hand-picked representative keeps its pick; its spot checks are drawn without it.
                ok = [c for c in members.get(code, []) if c["name"] != entry["representative"]]
                other, _, more = pick(code, ok, corpus)
                entry["spotChecks"] = [n for n in more + [other] if n][:2]
        if "--write" in argv:
            path.write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    if "--write" in argv:
        print(f"wrote {picked} picks")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
