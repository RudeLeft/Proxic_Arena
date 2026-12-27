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

## As built

### Stage 1 (2026-12-24)

1. **Test branch first:** `ci/test-first.mjs` replaces `ci/lab-first.mjs` (spec 0269's Lab-first run is folded in;
   its Lab script list moved to `ci/lab-scripts.mjs` for `ci/check-luck.mjs`). The commit must sit on top of
   origin/main. Documentation alone (ci/changes.py's rule, the same patterns, self-tested) goes straight to main.
   Anything else is pushed to `test/<sha12>`, `ci.yml` is started there by hand (workflow_dispatch: every job), and
   main is fast-forwarded only when `ci/tested.py`'s verdict passes: build, checks, the server tests, 4 Lab
   machines, both Lab readers, 13 browser machines and the engines all present and passed (WebKit may fail, as
   `continue-on-error` lets it in `ci.yml`). A passed run of the same commit is reused; the test branch is deleted
   either way. Main's own push run then asks `ci/tested.py` in "What changed": with a passed test-branch run and its
   image `ci-<sha>` still there, every job is skipped and "Promote to main" retags that image, so nothing runs
   twice. Anything uncertain (no such run, a part missing, an error) runs everything, as before. The
   `lab_only` input is gone.
2. **The quick local check:** `node ci/preflight.mjs` runs the gate and only the browser spec files the change
   itself edits, on stack b; a change that edits no spec file starts no stack and builds no deck. The speed specs run
   only with `--speed`, or when the change edits one. `--full [--all]` keeps the old replay over four stacks, without
   match-speed unless `--speed`. The touch map still chooses the game specs for `--full`.
3. **One way to start a test stack:** `ci/test-stack.sh ci | <b-z> [--no-build]`, with `docker-compose.ci.yml` as
   the one test-stack file. GitHub's browser and engine machines start theirs with `bash ci/test-stack.sh ci`; this
   PC's stacks with the letter (the port and the Discord and Scryfall stand-ins move with it). Both create the same
   accounts and wait on the same health check from inside the box. `ci/local-stack.sh` is kept as a one-line
   wrapper. `scripts/check-test-switch.py` holds both to the same switches. **Not done as written:** the preflight
   still reads the "Static analysis and unit tests" job's commands from `ci.yml`. That reading is what keeps the
   local gate equal to GitHub's (its self-test proves every step is run), so it stays.
4. **The daily speed run:** `.github/workflows/speed-daily.yml` (10:00 UTC and by hand): it finds the commit `:main`
   was built from, runs 5 machines on that image, and `ci/speed-median.mjs` judges the median of each number. The
   limits and the judge moved out of the spec into `frontend/e2e/speed-budgets.ts`, unchanged, which both the spec
   and the median judge import. `PROXIC_SPEED_JUDGE=median` makes a game print its own misses without failing on
   them; its other checks (the waiting plate's glow, every moment timed) still fail it. `ci/browser-shard.mjs`
   deals match-speed (`DAILY`) to no push machine, and `--check` fails if the daily workflow stops running it.
5. **The close-call record:** no new reporter was needed. The JSON report CI already writes holds each test's limit
   and time, and the game driver's "longest step" note. `ci/close-calls.mjs` reads it on every browser and engine
   machine, writes the rows to the job summary, and uploads them as `close-calls-*` for 30 days. It never fails a run.
   On the 2026-12-23 local report it found one: `match-no-words-0265` passed at 183 s of 300 s (61%).
6. AGENTS TEST-013 items 1, 2 and 4 and its gate, and `docs/testing/PREFLIGHT.md`, say all of this; the new
   self-tests run in CI's checks job.

### Stage 2 (2026-12-25)

The plan: Canvas 74 section 11. The owner chose option A for the deadline rules: they turn the daily run red and
never block a push.

1. **The standard:** `docs/standards/TESTING.md`, rules T1-T11, each naming its check; AGENTS TEST-015 points to it.
2. **The check:** `ci/check-testing.mjs` (self-tested) holds T1 (helper copies by exported name; game loops without
   `driveGame`), T2 (`waitForTimeout` without a `// still:` reason), T3 (limits over 300 s for a game test, 45 s for
   a page test, and stuck watches over 120 s, without a `// limit:` reason), T5 (names; one game file per feature),
   T8 (an open flake row's wording) and T9 (no stack started outside `ci/test-stack.sh`). It runs in CI's checks job,
   so also in the preflight gate. Its lists, `ci/testing-offenders.json`, started with today's code: 64 helper
   copies, 24 own game loops, 360 pauses in 116 files, 132 limits and 28 watches over the table, 20 names, and 123
   game files not yet sorted by feature. The lists may not grow against main's copy (the checks job fetches it).
   `--shrink` lowers them, never raises or adds. The canvas's counts (21 copies, 26 loops, 34 watches) came from a
   rougher search; the check's are the record.
3. **The daily deadlines:** the "Overdue" job of `.github/workflows/speed-daily.yml` runs
   `node ci/check-testing.mjs --overdue`: close calls on the record for 7 days and still on it (T7), flake rows seen
   twice and still open (T8), and yesterday's passed runs over 30 min or a machine over 15 (T10; each run timed from
   its latest attempt). `T10budgets` lets machines run longer for now, at their current time-outs (browser 25 min,
   the browser machine with the server tests 35, the Mechanics Lab 35, other engines 30, server tests 20, the image
   build 30); stages 3 and 4 lower them. Its first local run, 2026-12-25, named three runs of 2026-12-24 (before
   stage 1) over 30 min.
4. **The flake list's open rows** now say "Open -- seen once" or "Open -- not seen". The match-speed row (seen twice)
   is closed: the check that failed, one game judged alone on the push run, moved to the daily median of 5 in
   stage 1 (T11).
5. **T6** waits for stage 4's page-marker check. **T4** and **T11** are the existing `ci/check-luck.mjs` and
   `ci/browser-shard.mjs --check`.

### Amendment 1: a line for main (2026-12-25)

Canvas 74 section 12; the owner chose option A, one at a time. Why: a change that lands while another is still
testing makes the second one's run worthless, passed or not. On 2026-12-25 that threw away the 50-minute green run
of ed4fa10d (1.125.2) when c61ce683 landed. Documentation went straight to main and did the same to any run.
Testing two at once gains nothing: they share about 20 machines (28 minutes alone, 32 and 50 together).

`ci/test-first.mjs` now takes a turn before it tests. The line is refs on origin outside `refs/heads`, which start no
workflow: `refs/proxic/turn` is the commit testing now (git creates it for one chat only), and
`refs/proxic/line/<UTC time>-<sha>` each one waiting, documentation first. On its turn a change is rebased on
origin/main if main moved; a conflict, uncommitted changes or a moved HEAD stops it before anything runs. Main moves
only once main's own runs are done, so each release gets its own promoted build. A turn with no run going, or a first
place that takes no free turn, is dropped after 10 minutes by the next one waiting. A chat still on the older script
does not see the line, so it fully works once every chat has this version.

The self-test plays the line on a made-up git origin with a clock that jumps: an empty line, two asking at once,
waiting, documentation, a closed chat, a dropped place, a GitHub hiccup, a rebase and a conflict. Six deliberate
breakages were each caught.

### Stage 3 (from 2026-12-25)

The plan: Canvas 74 section 13. The owner chose option A, all twelve parts: the shared tools, then casting, then down
the table. Tests share a game only when the same cards suit them and the joined test stays under 2.5 minutes. Every
changed test passes 5 of 5 at GitHub's speed (CPU 4x) before its part is sent.

**Part 1, the shared tools:**

- `frontend/e2e/waits.ts`: `until` (look again until it is so) and `motionOver` (nothing has moved for a while). The
  shared files' 29 fixed pauses became real waits, except two: one in the behaviour groups' driver (part 11) and
  one that sets the speed test's hovering pace (part 11). `realClick` now waits until what it points at has stopped
  moving, instead of 150 ms.
- One way to keep a picture (`shooter` in `game-kit.ts`) replaces 19 copies. The other copies now use the shared
  helper, or have a name of their own where they do something else. 64 copies are down to 9, all in the Deck
  Builder's files, which part 12 takes.
- `takeOver` in `match-helpers.ts`: a test that sends its own boards takes over only once the game has opened on every
  page. `match-deep-dive-8` failed once in its 5 runs: its board was sent 20 ms after the last hand was kept, and never
  drawn. Seven more tests took over the same way.
  It failed once more, pointing at a card still flying from the library; it now waits for the card to land.
- `ci/check-moves.mjs` reads every check with TypeScript, before and after. Any that is gone is explained in
  `docs/testing/moved-checks.json`: six only name a renamed helper, eight moved into `takeOver`.
- `ci/check-testing.mjs`: `const x = (await ...)` is a value, no longer counted as a copy of a helper.

**The order after part 2** (owner, 2026-12-26: "Worst parts first"): the parts whose tests failed most, then stop and
report; the rest wait until they cause trouble. Counted from GitHub's logs, 2026-12-14 to 27: the browser jobs of 88
runs that failed or were run again, and of 45 that passed first time. One count is one test file failing in one run, a
pass on the retry too.

1. **Part 8, board and special cards**: the most. `match-battlefield-steady` 8 (repaired, on this branch),
   `match-multiface` 5 and `match-face-down` 5 (mostly one fault through several pushes), `match-given`,
   `match-states` and `match-quiet-redraws-0225` 2 each.
2. **Part 10, start, end and connection**: `match-concede` 4 in three days, always the same line (repaired, on this branch);
   `match-catchup` 4 (repaired, on this branch); `match-sideboard` 2.
3. **Part 9, players, chat and reports**: `match-reports-comfort` 2, both rows still open.

The stack (part 3) and combat (part 4) had none in those logs. The pages (part 12) had several, one or two each, mostly
with a change to that page. `match-speed`'s 5 were timings; it is on the daily run now.

**Part 2, casting and paying** (14 test files):

- 38 fixed pauses became real waits; one stays, on purpose, in `match-cast-from-pile`. A game loop's pace is now the
  driver's (`everyMs` in `game-driver.ts`), not a pause in each test.
- Every one of the 14 keeps the normal 5 minutes; they had 7 to 20. A game may take 4 minutes and one step 2.
- `match-cast-step-aside` starts with its thirteen creatures and five Forests in play instead of laying them out over
  many turns: 307 s became 94 to 123 s at GitHub's speed. Its checks are the same.
- `match-cast-moves` reads where the orb's flight begins and ends from its animation, not from the frames that happened
  to be drawn: a late frame had it 2 px too far from its land.
- `match-next-label` pauses the ability's countdown while it looks at the label beside taller plates; it had resolved.
- `dates.test.ts` reads the source files with the test file, not inside the test's 5 s.
- `match-next-label` looks at a spell's targets as soon as it lands (it resolves by itself after 5 s), and no longer
  presses for the host while its spell resolves: a press a moment late ended the host's main phase. Its `playOn` asks again once the move is
  there: it had checked a moment too soon, and passed the host's main phase, turn after turn for two minutes.
- `resolveNow` in `game-kit.ts` presses the act button only while its words say it resolves the stack; `match-one-move`
  had passed out of its main phase the same way.
- `groupPregame` gave a start 20 s and called it failed; it no longer counts while the lobby says "Checking both decks…".
- No tests were joined into one game in this part.
- A better wait showed a real fault: Esc did nothing at an optional cost's "No" (Archon's Glory's Bargain), and
  `match-casting-dock` had waited it out. The owner chose that Esc presses every window's "no" (2026-12-26).

**Part 8, board and special cards** (22 test files, 20 changed):

- 50 fixed pauses became real waits. Every file keeps the normal 5 minutes; most had 15 or 20.
- `match-loyalty` starts with three Plains in play, and holds the Top and the X spell from the start: Elspeth's -3 puts
  the top seven on the bottom, and a card waiting there was lost. The guest keeps its dealt hand (checked) and then only
  passes. Its 90 s clock for the -3 starts at "the top seven", not at the Top's "the top three". A question that comes
  while the loop is reading is checked, not answered.
- `match-quiet-redraws-0225` reads the attack on the guest's page from the watch that sees every frame: with nobody to
  block, the combat was over before the page was looked at.
- `match-states` reads both players' pages at the same time: about 300 s became 53 to 59 s at GitHub's speed.
- The plate-glow check of `match-speed` follows the plate's round corners; `noteOf` points again when its control moved.
- `realClick` looks twice, 150 ms apart, before it clicks. Part 1 had made the two looks follow each other at once, and
  `match-plate-rules` clicked a card still flying into the hand, on both of GitHub's tries.
- `match-mindslaver` leaves its first loop as soon as the host is playing for the guest, also when that happens while a
  question is being read: with the pauses gone, the loop could play the guest's one land itself, and the check after it
  waited for a land that could not come. GitHub's run found it (both tries); five passes here had not.
- No tests were joined into one game in this part.

**Part 10, start, end and connection** (19 test files):

- The fixed pauses became real waits; seven stay, each with its reason beside it (six are a silence that is itself checked, one is for filming).
  Every file keeps the normal 5 minutes.
- `match-opening-hand` plays two games at most, and waits until each opening question has left the window.
- `match-early-connection` times the pause from the page being closed, not from asking the browser to close it: a busy
  browser took 1.6 s to close, and the server said the pause at once (10 to 32 ms in six games). The limit stays 1.5 s.
  It also waits until the page closed before that one has let go of its connection: once that took 11 s, the server
  rightly saw the player as present, and no pause came.
- `match-alternate-win` compares the stored decks and pictures without the picture clean-up's own mark
  (`art_asset.unused_since`), which the server sets again ten minutes after every start, whatever game is on.
- `match-away-before-start` still runs only where the server's away time is one minute (`PROXIC_AWAY_MINUTES=1`), so
  not on GitHub; it is on the list of allowed skips.
- `match-game-numbers` and `match-early-connection` say their 5 minutes themselves: in Firefox and WebKit a test gets a
  page's 45 s. GitHub's run found it. In WebKit `match-game-numbers` gets 10 minutes (it had 20 everywhere): the same
  game took 6.3 there, and 3.0 in Firefox.
- No tests were joined into one game in this part.

**Part 9, players, chat and reports** (12 test files, 11 changed):

- The fixed pauses became real waits; each one that stays has its reason beside it (a silence that is itself checked).
  Every file keeps the normal 5 minutes; most had 10 to 25.
- `match-reports-comfort`'s stall of December 20 was the test: its mouse stayed on the hand, a card slid under it, and
  that card's large picture covered the land it wanted to click. The shared click helper had been repaired since.
- `match-watching`'s second test starts with four goblins in play, and its first now also checks that a spectator whose
  line was cut catches up with the table.
- `match-plate-rules` resolves the host's spells at once: about 255 s at GitHub's speed. If it runs out of time there,
  split it in two rather than raise its limit.
- `match-chat-kept` showed a real fault: a page opened within half an hour of a game's end is sent that game's chat, for
  its end screen, and the next game started from that page kept those lines. Spec 0239 (G20) had promised they never
  show; the page now remembers which game its chat belongs to.
- No tests were joined into one game in this part.
