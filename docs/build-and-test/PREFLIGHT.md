# The local preflight

Run before every push (AGENTS TEST-013 item 1): the gate, then the browser
spec files the change itself edits, on one local test stack. Expect about
15 minutes.

Everything else runs on GitHub before main. `node ci/run/test-first.mjs`
takes the commit's turn in the line for main (one change tests at a time,
whichever chat sent it), rebases it on origin/main if main moved, pushes it
to a test branch `test/<sha>`, runs the whole of `ci.yml` there, and
fast-forwards main to that commit only when every part passed (TEST-013
item 2). Main's own run of it then only promotes the image that passed.
A change of documentation alone (`*.md` and `docs/`, but not
`docs/build-and-test/`, `Test Deck/`, `ci/` or `.github/`) goes straight
to main, and main's own run of it is the checks alone.

While it waits, it says who is testing and how many are ahead. Its turn
needs a clean tree and the same HEAD as when it joined, so leave that
checkout alone until it has started. A change that was rebased has a new
commit id. If the script is stopped, run it again to pick up where it was,
or run it with `--leave` to give up the place; a place left behind is
dropped after 10 minutes. This PC does not replay GitHub's tests (owner's
choice): that takes up to 2 hours here.

```text
node ci/run/preflight.mjs                 the quick check (against origin/main)
node ci/run/preflight.mjs --speed         and the speed specs, alone at the end, on this PC's limits
node ci/run/preflight.mjs --full          the whole local replay (every page spec, the touched
                                      game specs, four stacks): only when GitHub cannot run
node ci/run/preflight.mjs --full --all    the same with every game spec
node ci/run/preflight.mjs --base <ref>    against another base (the merge base with HEAD)
node ci/run/preflight.mjs --plan          what it would run and why; runs nothing
node ci/run/preflight.mjs --stacks c      another stack (quick: b; --full: b,c,d,e)
node ci/run/preflight.mjs --keep-going    the browser specs even when the gate failed
node ci/run/preflight.mjs --out <dir>     its files there instead of .preflight/<time>/
node ci/run/test-first.mjs                then: GitHub's whole run on a test branch, main on green
node ci/run/test-first.mjs --status       who is testing and who waits
node ci/run/test-first.mjs --leave        give up this commit's turn or place; its run is cancelled
node ci/run/test-first.mjs --no-push      GitHub's run only: no line, main is not moved
```

Run it from the project folder (or a worktree), in a shell with the
toolchain set as for the gate (AGENTS ENV-001):

```text
export JAVA_HOME=<a Java 25> JAVA_HOME_25_X64=<the same Java 25>
export PATH="<that Java 25>/bin:$PATH" GRADLE_OPTS=-Dorg.gradle.java.home=<a Java 17>
```

It needs `.env` in the checkout when a browser spec runs (the stack reads
it; the preflight never does), Docker, Maven with Forge's jars in the local repository (`mvn -o`),
Python 3, Node, and libwebp's `dwebp` on the PATH (the server's deck tests
read WebP pictures with it; on Windows, Google's libwebp build, its `dwebp`
only -- see `ci/tests/expected-skips-local.txt`). Logs, Playwright's reports and a `summary.md` go to
`.preflight/<time>/` (ignored by git and Docker). It exits 0 only when
everything ran and passed.

## What it does

1. **Selects.** The change is every file that differs from the merge base
   with `--base` (default `origin/main`), with uncommitted and new files.
   Quick: the browser spec files among them (`frontend/e2e/*.spec.ts`); a
   change that edits none starts no stack. `--full`: the touch map (`ci/tests/touch-map.json`, read by `ci/tests/touch.mjs`) gives each
   file the specs and speed measures it needs; a file it does not know
   selects every game spec (the safe default) and is named in the summary.
   Documentation alone (CI's own rule, `ci/run/changes.py`) needs no browser
   run. Try it alone: `node ci/tests/touch.mjs [--base <ref> | --range a..b |
   --files a,b]`.
2. **At once:**
   - **The image, once.** `docker build` (the gate takes the Forge worker
     from it), tagged for each stack used, and each stack started from it
     with `bash ci/run/test-stack.sh <letter> --no-build`, the script GitHub's
     browser machines start theirs with (`bash ci/run/test-stack.sh ci`) and
     the one compose file (`docker-compose.ci.yml`): its own compose
     project, database and CI's six test accounts, on 8080 + the letter's
     place (b 8081, c 8082, d 8083, e 8084), with CI's server settings.
     Stack A (`proxic-arena`, 8080) is the owner's and is never touched;
     `ci/run/test-stack.sh` refuses the letter a.
   - **The decks.** Every deck of `ci/tests/decks.json`, the one list CI's
     browser machines build from too (`ci/tests/ci-decks.mjs`), so a
     deck CI gains is built here at once. A deck that cannot be built stops
     the browser run. Not built when no browser spec runs.
   - **The gate.** The worker tests in both orders; ktlint, detekt and a
     compile, then the server tests in CI's three parts at once
     (`-PtestShard=1|2|3`, each with its own results, `-PtestResults`),
     with the Forge worker and resources taken out of the image just built,
     as CI's server machines do, so the Forge tests run instead of skipping;
     each part's skips checked as CI checks them (`ci/tests/check-skips.sh`; this
     PC's extra allowance, the real WebP encoder, is in
     `ci/tests/expected-skips-local.txt`); `npm ci` only when `package-lock.json`
     changed since the last one here (a stamp in `node_modules`); tsc (the
     app and the browser tests), eslint, prettier, vitest and the vite build;
     and every script step of CI's "Static analysis and unit tests" job, read
     from `ci.yml`: the wording check of the source, the doc references and
     every self-test among them.
3. **The browser specs**, once the gate has passed. Quick: the change's own
   spec files on the one stack. `--full`: every spec of the
   `other` project and the selected game specs, dealt over the stacks by
   measured time (`ci/tests/browser-shard.mjs` `dealFiles`, the seconds in
   `ci/tests/browser-durations.json`), one Playwright run per stack, each with
   its own output folder and report. No retries (TEST-013 item 4: locally,
   none).
4. **The speed specs, alone and last**, only with `--speed`, or when the
   change edits one (`touch-map.json` `speed`: `match-speed`,
   `bench-scenes`; `--full` also runs `bench-scenes` when selected), one
   after the other on the first stack: their assertions are timing budgets.
   On GitHub match-speed runs on no push: `.github/workflows/speed-daily.yml`
   plays it once a day on 5 machines and judges the median of each number
   (`ci/speed/speed-median.mjs`, the limits in `frontend/e2e/speed-budgets.ts`).
5. **The skips.** Any browser skip that CI does not make fails the
   preflight (`ci/tests/check-browser-skips.mjs` against
   `ci/tests/expected-browser-skips.txt`, the list CI's own machines are held to).
   A deck that was not built, or a stack set up differently from CI's, shows
   up here instead of as a quiet green.
6. **The summary**: what was selected and why, the gate step by step, each
   stack's files, times and counts, the skips, and the speed comparisons
   the change needs (`node ci/speed/measure.mjs touched`).
- The line is kept as refs on origin, outside branches so they start no workflow:
  `refs/proxic/turn` is the commit testing now, `refs/proxic/line/...` the ones waiting. A
  change of documentation alone goes before waiting code. (owner's choice)

## Speed comparisons

`node ci/speed/measure.mjs touched` runs only the measures the touch map names
for the change (none for a page-only change; the four board measures for a
battlefield change), three runs each, into `<out>/<measure>/`. Run it on
both sides of an A/B and compare each folder with
`node ci/speed/measure.mjs compare <after>/<measure> --against <before>/<measure>`.
A change to how the pages load runs the `loading` measure on both sides by
hand: `TESTING.md`, "Speed".

## Keeping it true

- A new deck: add it to `ci/tests/decks.json` (its fixture, any switches, and why);
  CI and the preflight both build from that list.
- A new browser spec: it is in `other` or the game specs by name. One that
  starts a game also names its feature in `T5features` of
  `ci/tests/testing-offenders.json` (`TESTING.md` T5), or the check refuses it.
  A new test helper or page: if no rule of `touch-map.json` fits, it
  selects every game spec until one does.
- A new skip CI makes too: add it to `ci/tests/expected-browser-skips.txt` with
  the reason; CI fails on an unlisted one (its browser machines run the
  same check).
- The self-tests (`node ci/run/preflight.mjs --self-test`, `ci/tests/touch.mjs`,
  `ci/tests/ci-decks.mjs`, `ci/tests/check-browser-skips.mjs`, `ci/run/test-first.mjs`,
  `ci/run/tested.py`, `ci/speed/speed-median.mjs`, `ci/tests/close-calls.mjs`) run in CI's
  checks job.

## Close calls

Every browser machine on GitHub lists the tests that passed after using
half or more of their time, or of their longest step's
(`ci/tests/close-calls.mjs`, report only, kept 30 days as `close-calls-*`). A
test that keeps coming close is the next flake: it gets a row before it
fails (TEST-013 item 4).
