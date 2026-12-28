"""Which Mechanics Lab scenarios one CI Lab machine plays (spec 0152, Amendment 1).

Until 2026-12-05 CI dealt the scenarios "one, two, three, one, two, three"
down its list, whatever each took, so one machine always got the most: up to
17.5 minutes against another's 10 (2026-12-05, four green runs). This deals
them by their measured time instead, as ci/tests/browser-shard.mjs deals the game
specs: longest first, each to the machine with the least so far. Each
machine then plays its own longest first, so none starts last.

No scenario can fall between machines: the names come from CI's own list on
standard input, and every one is dealt to exactly one machine. A scenario
missing from ci/tests/lab-durations.json still runs, weighted as defaultSeconds.

  ... | python3 -I ci/tests/lab-shard.py <k> <n>   the names machine k of n plays
  python3 -I ci/tests/lab-shard.py --self-test
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent


def load_durations():
    return json.loads((ROOT / "ci" / "tests" / "lab-durations.json").read_text(encoding="utf-8"))


def deal(names, n, durations):
    """The names over n machines: longest first, each to the one with the least so far."""
    weight = lambda name: durations["seconds"].get(name, durations["defaultSeconds"])  # noqa: E731
    machines = [{"total": 0, "names": []} for _ in range(n)]
    for name in sorted(names, key=lambda x: (-weight(x), x)):
        least = min(machines, key=lambda m: m["total"])  # the first of equals
        least["names"].append(name)
        least["total"] += weight(name)
    return machines


def names_of(text):
    names = text.split()
    if len(set(names)) != len(names):
        dup = sorted({x for x in names if names.count(x) > 1})
        raise SystemExit(f"lab-shard: listed twice: {' '.join(dup)}")
    return names


def self_test():
    durations = load_durations()
    names = list(durations["seconds"]) + ["a-new-scenario"]
    for n in (1, 2, 3, 4):
        dealt = [x for m in deal(names, n, durations) for x in m["names"]]
        assert sorted(dealt) == sorted(names), f"{n} machines: not every scenario dealt exactly once"
        assert deal(list(reversed(names)), n, durations) == deal(names, n, durations), "the deal depends on the list's order"
    # CI's machine count (ci.yml mechanics-lab: four since Gate 9 Batch 0, 2026-12-13).
    four = deal(names, 4, durations)
    longest = sorted(durations["seconds"], key=lambda x: -durations["seconds"][x])[:4]
    homes = {next(i for i, m in enumerate(four) if x in m["names"]) for x in longest}
    assert len(homes) == 4, "the four longest scenarios share a machine"
    totals = [m["total"] for m in four]
    assert max(totals) - min(totals) <= max(durations["seconds"].values()), f"uneven deal: {totals}"
    assert any("a-new-scenario" in m["names"] for m in four), "an unmeasured scenario was dropped"
    try:
        names_of("a b a")
    except SystemExit:
        pass
    else:
        raise AssertionError("a name listed twice was accepted")
    print(f"lab-shard self-test passed ({len(names) - 1} measured scenarios; 4 machines: "
          f"{', '.join(str(round(t / 60, 1)) for t in totals)} min of games each)")


def main(argv):
    if argv[1:] == ["--self-test"]:
        self_test()
        return 0
    try:
        k, n = int(argv[1]), int(argv[2])
    except (IndexError, ValueError):
        k = n = 0
    if not (n >= 1 and 1 <= k <= n):
        print("usage: ... | lab-shard.py <k> <n> | --self-test", file=sys.stderr)
        return 2
    names = names_of(sys.stdin.read())
    mine = deal(names, n, load_durations())[k - 1]["names"]
    if not mine:
        print(f"lab machine {k}/{n} has no scenarios: use fewer machines", file=sys.stderr)
        return 1
    print("\n".join(mine))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
