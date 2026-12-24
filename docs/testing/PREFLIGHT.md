# The local preflight

Spec 0152 (`docs/features/0152-faster-testing.md`). One command, run before
every push, that finds here what CI would find after it: the gate, every
deck CI builds, every page spec, the game specs the change touches, and the
speed specs, on four local test stacks at once. AGENTS TEST-013 item 1
names it.

```text
node ci/preflight.mjs                 this change (against origin/main)
node ci/preflight.mjs --all           every game spec: TEST-013's once-per-release full run
node ci/preflight.mjs --base <ref>    against another base (the merge base with HEAD)
node ci/preflight.mjs --plan          what it would run and why; runs nothing
node ci/preflight.mjs --stacks b,c    other stacks (default b,c,d,e)
node ci/preflight.mjs --keep-going    the browser specs even when the gate failed
node ci/preflight.mjs --out <dir>     its files there instead of .preflight/<time>/
```

Run it from the project folder (or a worktree), in a shell with the
toolchain set as for the gate (AGENTS ENV-001):

```text
export JAVA_HOME=<a Java 25> JAVA_HOME_25_X64=<the same Java 25>
export PATH="<that Java 25>/bin:$PATH" GRADLE_OPTS=-Dorg.gradle.java.home=<a Java 17>
```

It needs `.env` in the checkout (the stacks read it; the preflight never
does), Docker, Maven with Forge's jars in the local repository (`mvn -o`),
Python 3, Node, and libwebp's `dwebp` on the PATH (the server's deck tests
read WebP pictures with it; on Windows, Google's libwebp build, its `dwebp`
only -- see `ci/expected-skips-local.txt`). Logs, Playwright's reports and a `summary.md` go to
`.preflight/<time>/` (ignored by git and Docker). It exits 0 only when
everything ran and passed.

## What it does

1. **Selects.** The change is every file that differs from the merge base
   with `--base` (default `origin/main`), with uncommitted and new files.
   The touch map (`ci/touch-map.json`, read by `ci/touch.mjs`) gives each
   file the specs and speed measures it needs; a file it does not know
   selects every game spec (the safe default) and is named in the summary.
   Documentation alone (CI's own rule, `ci/changes.py`) needs no browser
   run. Try it alone: `node ci/touch.mjs [--base <ref> | --range a..b |
   --files a,b]`.
2. **At once:**
   - **The image, once.** `docker compose build` for the first stack, then
     the same image tagged for the others, and each stack started from it
     with `bash ci/local-stack.sh <letter> --no-build`: its own compose
     project, database and CI's six test accounts, on 8080 + the letter's
     place (b 8081, c 8082, d 8083, e 8084), with CI's server settings
     (spectator deltas on, every delta checked). Stack A (`proxic-arena`,
     8080) is the owner's and is never touched; `ci/local-stack.sh` refuses
     the letter a.
   - **The decks.** Every deck of `ci/decks.json`, the one list CI's
     browser machines build from too (`ci/ci-decks.mjs`; spec 0228), so a
     deck CI gains is built here at once. A deck that cannot be built stops the browser run.
   - **The gate.** The worker tests in both orders; ktlint, detekt and a
     compile, then the server tests in CI's three parts at once
     (`-PtestShard=1|2|3`, each with its own results, `-PtestResults`),
     with the Forge worker and resources taken out of the image just built,
     as CI's server machines do, so the Forge tests run instead of skipping;
     each part's skips checked as CI checks them (`ci/check-skips.sh`; this
     PC's extra allowance, the real WebP encoder, is in
     `ci/expected-skips-local.txt`); `npm ci` only when `package-lock.json`
     changed since the last one here (a stamp in `node_modules`); tsc (the
     app and the browser tests), eslint, prettier, vitest and the vite build;
     and every script step of CI's "Static analysis and unit tests" job, read
     from `ci.yml`: the wording check of the source, the doc references and
     every self-test among them.
3. **The browser specs**, once the gate has passed: every spec of the
   `other` project and the selected game specs, dealt over the stacks by
   measured time (`ci/browser-shard.mjs` `dealFiles`, the seconds in
   `ci/browser-durations.json`), one Playwright run per stack, each with
   its own output folder and report. No retries (TEST-013 item 4: locally,
   none).
4. **The speed specs, alone and last** (`touch-map.json` `speed`:
   `match-speed` when selected, `bench-scenes` always), one after the other
   on the first stack, every other stack idle: their assertions are timing
   budgets.
5. **The skips.** Any browser skip that CI does not make fails the
   preflight (`ci/check-browser-skips.mjs` against
   `ci/expected-browser-skips.txt`, the list CI's own machines are held to).
   A deck that was not built, or a stack set up differently from CI's, shows
   up here instead of as a quiet green.
6. **The Mechanics Lab, on CI from a branch** (spec 0269, Decision 146),
   only when the change touches a file the Lab can see: the worker,
   `forge_patches/`, `forge-pin.properties`, `Test Deck/`, `scripts/lab*.py`,
   any script CI's Lab job runs, or the Lab's own CI files (`ci/lab-first.mjs`
   `labTouched`; `node ci/lab-first.mjs --touched` says whether a change
   needs it). The change must be committed: the preflight then pushes HEAD
   to `refs/heads/lab-first/<sha>`, starts `ci.yml` there with `lab_only`
   (the image build, the four Lab machines and the two jobs that read their
   games; nothing else), does everything above meanwhile, waits for the run
   (about 25-35 minutes) and deletes the branch. It fails unless every Lab
   machine, the build and both readers passed; a passed run of the same
   commit is reused. Not played here: one Lab game needs about 1 GB, and
   beside the stacks this PC had about 4 GB free (2026-12-23).
7. **The summary**: what was selected and why, the gate step by step, each
   stack's files, times and counts, the skips, and the speed comparisons
   the change needs (`node ci/measure.mjs touched`).

## Speed comparisons

`node ci/measure.mjs touched` runs only the measures the touch map names
for the change (none for a page-only change; the four board measures for a
battlefield change), three runs each, into `<out>/<measure>/`. Run it on
both sides of an A/B and compare each folder with
`node ci/measure.mjs compare <after>/<measure> --against <before>/<measure>`.
A spec whose own rule names a measure (spec 0132's loading compare for the
pages) still runs it.

## Keeping it true

- A new deck: add it to `ci/decks.json` (its fixture, any switches, and why);
  CI and the preflight both build from that list.
- A new browser spec: nothing; it is in `other` or the game specs by name.
  A new test helper or page: if no rule of `touch-map.json` fits, it
  selects every game spec until one does.
- A new skip CI makes too: add it to `ci/expected-browser-skips.txt` with
  the reason; CI fails on an unlisted one (its browser machines run the
  same check).
- The self-tests (`node ci/preflight.mjs --self-test`, `ci/touch.mjs`,
  `ci/ci-decks.mjs`, `ci/check-browser-skips.mjs`) run in CI's checks job.
