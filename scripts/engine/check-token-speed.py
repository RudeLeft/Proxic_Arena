"""Thousands of tokens at once stay playable. Owner report 2026-10-21 (forge_patches/0002, dropped at 2.0.16).

    python -I scripts/engine/check-token-speed.py <worker.jar> <res-root> [budget-seconds]

Krenko, Mob Boss doubles its controller's Goblins each time it is tapped.
The game is driven until one activation makes 2,048 Goblin tokens (4,095
Goblins afterwards), and that activation -- from Krenko's ability being
chosen to the next question -- must finish within the budget.

Measured on the development machine: 110 s without patch 0002 (Forge looked
every card up in the last-known battlefield by a linear scan, for every
card moved: cubic in the token count), 41 s with it. The default budget, 75 s,
sits between. It is a benchmark: a slower machine needs a larger budget,
given as the third argument (CI gives 100 s).

Spec 0129: at forge-2.0.16 patch 0002 is dropped (owner 2026-11-29; put on
the Phase 12 list, then taken off the same day on this measurement) and the
same activation took 38.9 s without it: Forge's FCollection.get now looks
up by a hash table for a large collection, which is the cost the patch took
away.

Exit 0 within the budget, 1 over it, 2 when the game never got there.
"""
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "lab"))
from lab import DEFAULT, Game, verdict  # noqa: E402

JAR, RES = sys.argv[1], sys.argv[2]
BUDGET = float(sys.argv[3]) if len(sys.argv) > 3 else 75.0
TARGET = 4095

g = Game([("Mountain", 24), ("Krenko, Mob Boss", 36)], [("Forest", 30), ("Grizzly Bears", 30)],
         jar=JAR, res=RES, trace="")
st = {"started": None, "goblins_before": 0, "timings": [], "done": False}


def goblins():
    return len(g.mine(1, name="Goblin Token")) + len(g.mine(1, name="Goblin"))


def policy(g, f):
    now = time.time()
    if st["started"] is not None and goblins() > st["goblins_before"]:
        st["timings"].append((goblins(), round(now - st["started"], 1)))
        print(f"{goblins()} Goblins: {st['timings'][-1][1]} s", flush=True)
        st["done"] = goblins() >= TARGET
        st["started"] = None
    if f["authorisedSeat"] == 2:
        return g.play_land(f) if f.get("kind") == "chooseSpellAbilityToPlay" else DEFAULT
    kind = f.get("kind")
    if kind == "chooseSpellAbilityToPlay":
        land = g.play_land(f)
        if land:
            return land
        for o in f.get("options", []):
            label = o.get("label") or ""
            if label.startswith("Krenko, Mob Boss") and "Create" in label and o.get("payable", True):
                st["started"], st["goblins_before"] = now, goblins()
                return o["actionId"]
        if not g.mine(1, name="Krenko, Mob Boss"):
            for o in f.get("options", []):
                label = o.get("label") or ""
                if label.startswith("Krenko, Mob Boss ·") and "Create" not in label and o.get("payable", True):
                    return o["actionId"]
        return None
    if kind in ("declareAttackers", "declareBlockers"):
        return None
    return DEFAULT


g.run(policy, until=lambda g: st["done"], max_turn=80)
found = {"timings": st["timings"], "budget_s": BUDGET}
problems = []
if not st["done"] and st["started"] is not None and time.time() - st["started"] > BUDGET:
    # Still making tokens when the worker went quiet: over the budget.
    problems.append(f"an activation was still making tokens after {round(time.time() - st['started'])} s "
                    f"(budget {BUDGET} s)")
last = st["timings"][-1][1] if st["timings"] else None
if st["done"] and last > BUDGET:
    problems.append(f"making 2,048 Goblin tokens took {last} s, over the {BUDGET} s budget")
verdict(found, problems, f"2,048 Goblin tokens made in {last} s (budget {BUDGET} s)",
        None if st["done"] else f"never reached {TARGET} Goblins")
