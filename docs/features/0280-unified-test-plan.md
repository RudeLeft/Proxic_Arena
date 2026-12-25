# 0280 — One test setup and a testing standard that holds

**Status:** **Approved 2026-12-24, being built.** Approved by the owner 2026-12-24 (Decision 156), in two steps:

- The unified test plan (`local/notes/test-plan-unified.md`, "Approve the plan (Recommended)").
- The same evening, after asking "unify the GitHub tests and the docker tests ... build a standard that stops
  slipping and results in bad tests and 5+ hour testing", the deep dive on Canvas 74 section 10, "A: all four"
  stages.

The test deep dive's chat (branch `flake-rows-sorting`) is the one test chat and builds it. This replaces the rest of
the deep dive's step 5 (Canvas 74 section 9: the 360-pause sort is folded into stage 3, and the cast question is not
needed).

The research and the drawing: `local/notes/canvases/canvas-74-test-deep-dive/index.html` sections 9 and 10.

## What the owner sees change

- **A change reaches main in under an hour, not 5+ hours.** This PC runs a quick check of about 15 minutes. GitHub
  then runs every test once, on a test branch, and the change reaches main only when that run is green. Main stops
  going red from new changes. Today the local check takes up to 2 hours (14 of its last 22 runs failed, mostly for no
  fault of the change), and GitHub runs it all again afterwards.
- **The speed test never holds up a release.** It runs once a day on its own: 5 games, judged on the middle value.
- **New tests can't go bad the old ways.** One standard (`docs/standards/TESTING.md`) lists every testing rule, and
  each rule has an automatic check. Today's offenders are on lists that may only shrink.
- **The old browser tests get untangled**, one feature area at a time: fewer real games, steadier and faster runs.

**Example:** a change to how a counterspell looks. Today it means a 2-hour local check that fails because another
chat's stack restarted, then a re-run, then 40 minutes on GitHub and a speed-test re-run: about 5 hours. Afterwards
it means a 15-minute local check and one GitHub run of about 25 minutes. The new counterspell test goes into the
stack feature's file and uses its dealt game. A copied helper or a "wait 2 s" in it is refused before it's pushed.

Nothing a player sees changes.

## Scope

### Stage 1 — one path to main

1. **Test branch first.** `ci/lab-first.mjs` grows into the push path for every change: the committed change is
   pushed to `test/<sha>`, GitHub runs the whole of `ci.yml` there, and main is fast-forwarded to it only when that
   run is green. A run that cannot be fast-forwarded (main moved) is rebased and run again.
2. **The quick local check.** `node ci/preflight.mjs` runs the gate (types, style, unit, worker and server tests,
   the script checks) and the browser specs the change touches, on one local stack, in about 15 minutes. The full
   local replay (`--all`, several stacks) stays only as an option for when GitHub is down.
3. **One way to start a test stack.** One script makes the test accounts, the decks and the settings for both
   GitHub and this PC. This PC runs the same image build and the same settings as GitHub; only the port differs.
   The preflight stops reading `ci.yml`'s text.
4. **The speed test's own daily run.** `match-speed.spec.ts` leaves the push run and the preflight. A new workflow
   (`.github/workflows/speed-daily.yml`) runs once a day and by hand, on 5 machines, against the image of main's last
   green push. Each machine plays the speed test's two games (normal speed, 4x) and writes its numbers without
   judging them. A last job takes the median of the 5 for every number, judges it against the same limits
   (`CI_TIMINGS`, unchanged) and shows each number's 5 values, median and limit. The waiting plate's glow still
   judges each game. `node ci/preflight.mjs --speed` runs the speed test locally, against this PC's limits.
5. **The close-call record.** On CI a Playwright reporter writes each test's time against its limit, and each game
   watch's longest wait against its limit. `ci/close-calls.mjs` lists every one over half in the job summary. It
   never fails a run, and each file is kept for 30 days.

### Stage 2 — the standard

`docs/standards/TESTING.md`, with AGENTS' TEST rules pointing to it. Each rule names its check, and a rule with no
check is not allowed. Each check holds a list of today's offenders that may only shrink:

- **T1 · One way to play a test game.** Start, drive, wait-until-still and the stuck watch come from one shared
  helper file. A test file never defines its own copy.
- **T2 · No fixed pause in place of a wait.** A pause is allowed only to prove something stays the same, with a
  reason written beside it.
- **T3 · Time limits from one table.** A page test gets 45 s and a game test 5 min. A stuck game fails within
  2 minutes. Anything longer needs a written reason.
- **T4 · Dealt games only.** In force since spec 0271.
- **T5 · One game, many checks.** A test goes into its feature's file and reuses that file's game. Files are named
  by feature, never by spec number.
- **T6 · Look for what's really on the page.** Every page marker a test names exists in the page (stage 4, step 6).
- **T7 · Close calls are fixed.** A test over half its limit in the record is fixed within a week.
- **T8 · Flakes.** A failure seen once gets a dated row. Seen again within 2 weeks, it is fixed. One test chat works
  the list; every other chat only adds rows.
- **T9 · One setup.** A local stack is started exactly as GitHub's is.
- **T10 · Time budgets.** A GitHub run takes under 30 min, each machine under 15, and the local check under 15.
- **T11 · Speed tests never gate a release.** They run daily, on the median of 5 games.

### Stage 3 — untangle the browser tests

One feature area at a time:

- One game driver, and the copies deleted.
- Fixed pauses turned into real waits.
- Time limits cut to the table.
- Small game tests merged into their feature's file, so one dealt game checks several things.

Each area is proven by its checks passing before and after. A test leaves only when its checks have moved into
another test, and each move is listed in As built. The shrink-only lists reach zero.

### Stage 4 — the deep dive's steps 6 and 7

The page-marker check, and the Mechanics Lab spread so a GitHub run takes about 20 minutes.

**Finish line:** 10 main runs in a row green on the first attempt, a change reaching main in under an hour, and every
offender list empty. Then the flake list is worked and the hunting stops.

## Rules

- No check is removed or made weaker. The speed test moves to its own run; its limits stay as they are.
- A time limit is never raised to hide a slow test.
- Tests prove what players see, never hidden words.
- Each stage ships on its own, and the record only reports.
