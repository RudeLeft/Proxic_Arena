# 0152 — Faster testing: one local preflight, more CI game machines, touched-only speed comparisons

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas
`local/canvases/test-tooling.html`, report `local/notes/test-tooling/REPORT.md` (with the measured
evidence beside it in `local/notes/test-tooling/`).

**Owner request** (2026-12-04): "tests are taking a very long time now. If you need to build 4
identical test instances so we can run multiple check do it. i want you to deep dive the entire test
tool set so we can fix these issues."

**What was measured** (2026-12-05, see the report):
- A CI push takes 20–22 minutes, almost all of it real test games across 23 machines. CI never
  queues, and the repository is public, so the minutes are free.
- Four local test servers ran CI's game shards 4–7 at once: all 46 tests passed, in 13–15 minutes each.
- The local gate takes 8½ minutes, of which the server tests (one at a time) are 5.8.
- What cost the most time: checks run only on CI, found only after a push. In 0150, a battlefield
  spec skipped silently because its deck was not built locally, and a spec missed by hand-picking
  made CI fail.

**Decisions** (by prompt; no check is dropped or weakened):
1. **"A: Build it"** — one local **preflight** command, run before every push, in about 15–20
   minutes:
   - builds the image once and starts four identical local test servers (each with its own
     database and accounts; the owner's stack A is left alone);
   - builds every test deck CI builds, so nothing skips silently. A skip that CI would not skip
     fails the preflight;
   - runs the gate checks, adding the source wording check and the doc-reference check (until now
     only CI ran them);
   - runs every browser spec in the `other` project, plus every game spec the change touches, spread
     over the four servers. A touch map from changed files to specs decides which; for example, a
     battlefield file selects every spec that draws a board;
   - runs the speed-budget specs alone, last;
   - with `--all`, runs every game spec (about 30 minutes): TEST-013's once-per-release full
     local run.

   With it, these small fixes:
   - `.dockerignore` gains `forge-worker/target/`, `frontend/test-results/` and
     `frontend/tsconfig.tsbuildinfo`, so a local build no longer rebuilds the worker (and its tests)
     or the frontend layer needlessly;
   - the app version moves out of `forge-pin.properties`, so a version bump no longer invalidates
     the server's library layer and the worker build;
   - locally, the server tests run in their three CI shards at once;
   - `npm ci` runs only when the lock file changed.
2. **"A: 8 → 12 machines"** — CI deals the game specs to 12 browser machines instead of 8. Expected
   finish about 14 minutes instead of 20.
3. **"A: Only touched, 3 runs"** — a speed comparison (`ci/measure.mjs`) runs only the measures the
   change touches (a page-only change needs none; a board change needs the board measures), still
   three runs per side. The touch map names them.
4. **"A: Re-measure, enforce"** — `match-speed`'s 4x budgets are re-measured on today's game, and
   enforced on CI with a margin, so the page cannot quietly get slower. CI prints the same misses
   today but does not enforce them; the limit has been over since at least 1.82.0. Making the game
   faster is a later job.

## Checks

- The preflight on a real change: its touch map selects the specs 0150 needed (including
  `bench-scenes`), and a missing deck fails it.
- The preflight's run of the selected specs against four servers matches CI's results on the same
  commit.
- The shard deal with 12 machines covers every game spec exactly once (`browser-shard.mjs --check`);
  CI's finish time on the next pushes.
- An image build after a gate run reuses the worker layer.
- `match-speed`: the new budgets pass on CI. A deliberately slowed build fails them on CI (TEST-004).
- AGENTS TEST-013 names the preflight as the way to run its item 1, with the rule and its check
  changed in the same edit.
