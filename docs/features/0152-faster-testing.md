# 0152 — Faster testing: one local preflight, more CI game machines, touched-only speed comparisons

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas
`local/canvases/test-tooling.html`, report `local/notes/test-tooling/REPORT.md` (with the measured
evidence beside it in `local/notes/test-tooling/`). *(2026-12-06, a documentation check: built
2026-12-05 with Amendments 1 and 2, and released in 1.86.0; tag v1.86.0 is the first to hold
de32ef46, 7843bbbc and b571ecad.)*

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

## As built (2026-12-05)

Commits on branch `p0152` (from main 8a14952a): the version and `.dockerignore`; the preflight,
the touch map and 12 CI game machines; match-speed's budgets; `ci/measure.mjs touched`; this
As built.

**1. The preflight** (`node ci/preflight.mjs`, `docs/testing/PREFLIGHT.md`; AGENTS TEST-013
items 1-2 name it, with its gate in the same commit):
- One image build (`docker compose build` for the first stack, the same image tagged for the
  others), stacks b-e started from it by `ci/local-stack.sh <letter> --no-build` (the old
  `local-stack-b.sh` generalised; it still works for b; the letter a is refused). `--no-build`
  force-recreates the server: compose kept a running container whose tag had moved to a new
  image, which the preflight's own check (each stack's container runs the image just built)
  caught on its second run. The stacks run CI's server settings (spectator deltas on, every
  delta checked).
- Every deck from `ci.yml`'s own `make-ci-deck` lines (`ci/ci-decks.mjs`; 49, built in under
  a second).
- The gate: worker tests forward and reverse; ktlint, detekt and a compile, then the three CI
  server test parts at once (`-PtestShard`, each with its own results, `-PtestResults`;
  `--rerun`, because the Gradle build cache handed back the last run's results whenever the
  code was unchanged: that is how 5 skips of `ForgeWorkerTest` first looked like a run), with
  the worker jar and resources taken out of the image as CI's server machines do; each part's
  skips through `ci/check-skips.sh` (plus `ci/expected-skips-local.txt`: the two real-WebP
  classes, since this PC has no `cwebp`); `npm ci` only when `package-lock.json` changed (a
  stamp in `node_modules`); tsc (app and e2e), eslint, prettier, vitest, the vite build; and
  every script step of CI's checks job, read from `ci.yml` (22 steps: the wording check of the
  source, doc references, every self-test). *(2026-12-06, a documentation check: 24 steps since
Amendment 1, 7843bbbc, which added `python3 -I ci/lab-shard.py --self-test` and
`node ci/browser-shard.mjs --check 11 --other 2`; `node ci/preflight.mjs --self-test` says "24
from CI's checks job".)* The gate's independent steps run at once.
- Browser: every `other` spec plus the selected game specs (`--all`: all), dealt over the four
  stacks by `ci/browser-shard.mjs` `dealFiles` (`other`'s seconds added to
  `ci/browser-durations.json` from 5 green CI runs), one Playwright run per stack with its own
  `--output`, JSON report and `PROXIC_SPEED_OUT` under `.preflight/<time>/`. Then the speed
  specs alone on stack b (`touch-map.json` `speed`: `match-speed` when selected, `bench-scenes`
  always; the only other spec with a timing budget, `benchmark.spec.ts`, runs only with
  `PROXIC_BENCH=1` and CI skips it).
- Skips: CI did not check browser skips at all. `ci/check-browser-skips.mjs` and
  `ci/expected-browser-skips.txt` (the 7 skips each of 34 green CI runs made, 2026-12-03..05,
  read from their logs, and no other) now fail the preflight on any other skip, and CI's
  browser machines run the same check over their own report, so the list stays true.
- The touch map (`ci/touch-map.json`, `ci/touch.mjs`): first matching rule per changed file;
  unmapped selects every game spec and every board measure. The battlefield
  (`frontend/src/battlefield/**`, the whole game screen) selects every game spec,
  `battlefield.spec` and `bench-scenes`: every game spec draws the board and clicks on it
  (`match-helpers.ts` reads card positions), so nothing narrower is safe. Pages no game visits
  select only the game specs that do visit them (the Hall and Account: `match-game-ahead`;
  Admin: also `match-record`, `match-report`); a helper, the specs that import it; a deck
  fixture, the specs that play its deck; documentation alone, no browser run (CI's own rule).
  The self-test replays 0150's diff (85ebdcaa..75c5f59b) and `layout.ts` alone; with
  `bench-scenes` taken out of the battlefield rule it fails (tried).

**Measured** (this PC, 14 cores; RUN):
- Shakedown, `--base HEAD` (tooling-only change: every `other` spec plus `match-speed`, which
  the change touched): image 3 s (cached), stacks 33 s; gate 3.5 min (server parts 150-175 s
  at once, against 350 s one after another); `other` over four stacks 1.4-1.9 min each (11.4 min
  on one); `match-speed` alone 7.9 min, `bench-scenes` alone 5.4 min; 5 skips, all CI's;
  18:43 in all.
- A deck that cannot be built (its fixture moved aside, then restored): "decks: 48/49 built;
  MISSING trample-deck.zip", the browser run not started, FAILED. A deck simply missing is
  rebuilt; run without it (`match-trample` against stack c), the spec skipped and
  `check-browser-skips` failed naming it.
- The real run, `node ci/preflight.mjs --base 85ebdcaa` (0150's base; the change is 0150
  itself, 0151, 1.85.0 and this branch: 93 files, 96 specs selected, every game spec through
  the battlefield, the server, the worker and the image): **PASSED in 44:14**. One image build
  36 s, four stacks 49 s; decks 49/49; gate 3:37, every step passed (worker tests 24 s and
  22 s; server parts 161, 153 and 167 s at once); browser: 98 files over four stacks, dealt
  ~30 min each, took 27.5, 28.0, 24.8 and 28.6 min: 186 passed, 0 failed, 0 flaky, 7 skipped,
  all CI's own; then `match-speed` alone 6.6 min (passed, local table) and `bench-scenes` alone
  5.4 min. Summary: `.preflight/2026-12-05T17-54-32/summary.md` (ignored, on this PC).

**2. 12 CI game machines:** `ci.yml` deals the game specs over 12 (`match k/12`,
`browser-shard.mjs --check 12`: ~10 min each, against ~15 over 8); `ci-speed.mjs` and
`UPDATING.md` follow. CI's finish time on the next pushes is not measured yet (not pushed).
*(2026-12-06, a documentation check: measured since, in Amendments 1 and 2's As built; CI now
deals the game specs over 11 machines and the page specs over 2, `browser-shard.mjs --check 11
--other 2`.)*

**3. Touched-only speed comparisons:** `node ci/measure.mjs touched [--base|--range|--files]`
runs only the touch map's measures (none for a page-only change; `redraw-bench`, `redraw-game`,
`repaint`, `busy-board` for a battlefield change; `timeline` for the server's games and the
worker), three runs each, into `<out>/<measure>/`. *(2026-12-06, a documentation check: in
`ci/touch-map.json` the server's games select `timeline` and `redraw-game`; the worker,
`timeline` alone.)* Playwright now runs from its own `cli.js`
with no shell, so a `--grep` with `|` or a space reaches it whole on Windows; a missing green
or Karn deck is built first, and one that cannot be built stops the run instead of every game
measure skipping. RUN here, against stack b: `repaint --runs 1 --grep "busy board: |nothing else"` with
`green-deck.zip` moved aside built the deck and ran exactly the busy-board test (1 passed). The
first touch-map greps were anchored (`^busy board:`) and found "No tests": Playwright matches
a test's whole title path, project and file included, so they are unanchored now.
`touched --files frontend/tools/measure/repaint.spec.ts --runs 1` selected `repaint` and
`busy-board` and ran each alone into its own folder (1 passed each, 6.3 and 2.1 min). Not run
here: a deck that cannot be built stopping `measure.mjs` (the same check as the preflight's,
not forced).

**4. match-speed** (`frontend/e2e/match-speed.spec.ts`): every timing is enforced everywhere,
CI against `CI_TIMINGS`, other machines against `LOCAL_TIMINGS`; the counts are unchanged.
The rule: the highest value the runs printed, plus 25%, rounded up (frames to 5 ms, page
JavaScript to 1 ms). The end's slowest frame is still judged only headed.

CI data: the `[speed]` rows of the 34 green CI runs 2026-12-03..05 (b1847c05 .. c374c90f;
every run printed all rows):

| budget | min | median | max | CI limit (max +25%) | was |
|---|---|---|---|---|---|
| 1x frame p95 (idle, hover, cast, combat) | 16.7 | - | 66.7 (combat) | 85 | 40, not enforced |
| 1x slowest frame (same) | 16.8 | - | 133.3 (combat) | 170 | 120, not enforced |
| 1x end frame p95 | 16.8 | 33.3 | 50 | 65 | 40, not enforced |
| 4x frame p95 (idle, hover, cast, combat) | 16.7 | - | 100 (combat) | 125 | 40, not enforced |
| 4x slowest frame (same) | 16.8 | - | 216.7 (combat) | 275 | 150, not enforced |
| 4x end frame p95 | 16.7 | 33.4 | 50.1 | 65 | 67, not enforced |
| 4x cast, page JS per update | 11.16 | 15.5 | 32.8 | 41 | 12, not enforced |
| 4x combat, page JS per update | 9.18 | 12.57 | 16.96 | 22 | 8.5, not enforced |

The cast's per-update figure swings with how many updates the moment catches (28 to 95; its
32.8 came with 28), so its limit is loose; the combat's (138-177 updates) is the tighter guard.

Local (the owner's PC): five runs of 2026-12-05 (four here, alone on stack b, plus the
test-tooling research's): 4x cast 8.84-11 (research: 14.4), 4x combat 7.79-8.74 (8.74 failed
8.5 once), 1x slowest non-end frame up to 99.8, 4x p95 up to 33.3. A limit was raised to its
max +25% only where the runs came that close: combat 8.5 -> 11, cast 12 -> 18, 1x slowest
frame 120 -> 125, 4x p95 40 -> 45; the rest stay as 0095/0096 set them.

TEST-004: the page made to spend 40 ms on each game message (`match.ts`, temporary, reverted)
and `CI=1`: the 4x test failed both attempts against CI's table (cast 45.93 and 48.32 > 41,
combat 44.42 and 46.47 > 22, frame p95 133.3 > 125).

**5. Small fixes:** `.dockerignore` gains `forge-worker/target/`, `frontend/test-results/`,
`frontend/playwright-report/`, `frontend/tsconfig.tsbuildinfo` and `.preflight/` (nothing in
the build reads them: the image builds the worker and the frontend itself). After a gate's
worker tests, an image build was cached in every step (2 s). The release number moved to
`VERSION`: Gradle reads it lazily into `build-info.properties`, and the Dockerfile copies it
after the library download. VERSION 1.85.0 -> 1.85.1 -> rebuild ran only `COPY VERSION`, the
server's `installDist` (29 s) and the runtime copies; `resolveLibraries` and all nine worker
steps were CACHED (reverted after). The image still starts "Proxic Arena 1.85.0 · protocol 1 ·
forge-2.0.16" (stack b). The worker's `worker-info.properties` now names its own jar version
(`worker.version`, 0.1.0) instead of the app's: nothing reads `workerVersion`; the commit is
what the server compares. Readers checked: the Dockerfile, both builds, `BuildInfo`,
`ForgeWorkerTest`, `scripts/check-integrity.py` and `check-software-index.py` (Forge lines only),
`release.py` (reads commit subjects, not the file), `README.md`, `SOFTWARE_INDEX.md`.

**Not verified here:** CI's run of this branch (not pushed): the 12-machine finish time, the
new budgets and the new skip check on CI itself, and the preflight's results against CI's on
the same commit (spec Check 2). The CI limits rest on the logs of 34 runs, not on a CI run of
this code. The preflight on a PC without Forge's jars in its Maven repository (`mvn -o`) or
without `.env`.

**Judgement calls:** the battlefield selects every game spec (above); page-only changes need
no measure, per decision 3, though a spec with its own measuring rule (0132's loading compare)
still names it; the gate runs before the browser phase rather than beside it (four stacks
beside three Gradle test JVMs would time games, and a failed gate saves the browser run);
`ci/expected-skips-local.txt` lets the two real-WebP classes skip locally only; CI also gained
the browser skip check (a new check, not in the spec's list, to keep the list true).

## Amendment 1 — the Lab dealt by time, page specs on two machines (2026-12-05)

**Approved by the owner 2026-12-05 (by prompt)**: canvas `local/canvases/lab-split.html`.
Owner request: "yes look into splitting the mechanics lab".

**What was measured** (the four green runs 47493066953, 47494826009, 47532743656, 47556251159;
each scenario's time read from when it finished in its job log, three at a time per machine):
- The first 12-machine run (47556251159) took 22 min: the game machines finished in 8.5-11.7 min,
  but Lab machine 2 took 17.5 and the page specs ("other") 13.7.
- The Lab was dealt "one, two, three" down CI's list whatever each scenario took: machine 2
  always got the most (11.8-17.5 min) while machine 3 took about 10. *(2026-12-06, a
documentation check: not in 47494826009, where GitHub's job times were machine 1 14.0, machine 2
11.8 and machine 3 10.2 min.)* The 79 scenarios are about
  91 min of games in all; the two longest (`cost-kinds`, `you-choose`) take up to 8.5 min each,
  a floor no split goes under.
- GitHub runs at most 20 jobs of a free account at once. With 12 game machines the wave after
  the build is 22 jobs, and in 47556251159 two waited about 6 min (`Server tests (3/3)`, `Mechanics
  Lab timings`; both still ended early). An extra machine now waits rather than helps.

**Decisions** (by prompt):
1. **"A: By time, 3 machines"** — `ci/lab-shard.py` deals CI's own list by
   `ci/lab-durations.json` (the longest each scenario took in those runs): longest first, each to
   the machine with the least so far; each machine plays its own longest first. Expected: the
   slowest Lab machine about 12-13 min instead of up to 17.5.
2. **"A: Split, 11 game machines"** — the page specs are dealt over two machines by their measured
   time (`browser-shard.mjs --other k 2`), the game specs over eleven instead of twelve, so the
   wave stays at 22 jobs. Expected: page specs about 7-8 min a machine, game specs about 11-13,
   a whole run about 16.5-17.5 min instead of 22.

**Checks:**
- `python3 -I ci/lab-shard.py --self-test` in CI's checks job: every scenario dealt exactly once
  over 1-4 machines whatever the list's order, the three longest on different machines, an
  unmeasured one still dealt, a name listed twice refused.
- `node ci/browser-shard.mjs --check 11 --other 2` in the checks job and on the first page
  machine: every game spec and every page spec dealt exactly once, no machine empty.
- The two page halves together list every test of the `other` project once (110 tests, 21 files,
  the warm-up running on each half: `playwright test --project=other --list`).
- CI's finish time on the next push.

**As built (Amendment 1):** CI run 47564462185 (391dcb96), green, 20:19 to 20:37 (18 min; the run
before it, 47562666792, failed only because `check-question-record.py` read the Lab list up to
`awk`, fixed in 391dcb96). Lab machines 11.7, 11.2 and 9.7 min (up to 17.5 before); page specs 8.0
and 7.3 min (13.7 on one); game machines 7.6-11.7 min. *(2026-12-06, a documentation check:
GitHub's job times give 7.6-12.7 min: match 10/11 took 12.7, match 9/11 12.1.)* Game machine 4 waited 4.7 min for a free
slot (GitHub's 20 jobs) and ended last, at 10.7 min after it started: without the wait the run
would have been about 15 min.

## Amendment 2 — 20 jobs, so none waits (2026-12-05)

**Approved by the owner 2026-12-05 (by prompt)**: canvas `local/canvases/ci-20-jobs.html`,
"A: Server tests on 2".

**Why:** GitHub runs at most 20 jobs of a free account at once; the wave after the build was 22
(server 3, Lab 3 + its timings 1, engines 2, browser 13). Two jobs waited every run, and GitHub
picks which: a Lab machine (6 min, run 47562666792) or a game machine (4.7 min, run 47564462185)
made the run 3-6 min longer.

**Decision:** the server suite's three parts (unchanged in `server/build.gradle.kts`) run on two
machines: part 1 on machine 1, then the Lab's two timings (`check-token-speed`,
`check-start-budget`) and the image's Alpine check on the same machine once Gradle has stopped;
parts 2 and 3 one after the other on machine 2, each part into its own results folder
(`-PtestResults=part-N`) and its own skip check. The job "Mechanics Lab timings" is gone. The wave
is 20 jobs. Expected: server machines about 9-10 min each, a whole run about 15 min.

**Checks:** CI's next run: both server machines green with every part's skip check, the timings
and the Alpine check passing on machine 1 (with Java 25 first on the PATH), no job starting late,
and its finish time.

**As built (Amendment 2):** CI run 47566724278 (b571ecad), green, 20:39 to 20:57 (18 min). Server
machines 8.1 and 10.2 min, every part's skip check and the timings passing on machine 1. Server
tests (1/2) still started 1.8 min after the others: the ungated checks job made the wave 21 for a
moment. Run 47609009203 (7bbf098e, version 1.86.0), green, 19 min: no job started late, server
machines 7.7 and 7.8 min. *(2026-12-06, a documentation check: in that run "Browser tests (other
1/2)" started 2.6 min after the rest of its wave (04:40:48 UTC against 04:38:14), as the checks
job ended (04:40:45), the same 21-job moment as in 47566724278.)* The Lab now sets the finish (10.3 to 16.7 min a machine; GitHub's
machines vary in speed, so the same scenarios take different times run to run).
