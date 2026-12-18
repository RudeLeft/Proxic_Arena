# 0228 — The test and check-run tidy: shared game-spec helpers, a bounded game driver, one CI deck list, fresh shard timings

**Status:** **Under Phase 12 Decision 99** (owner, by prompt, 2026-12-17: "Test & check-run tidy
(Recommended)", the second deep dive's findings 13-15). **Built (on main), not released.** Nothing a
player sees changes: test plumbing, CI and its timing files only.
**Follows:** `local/notes/phase-12/deep-dive-2/REPORT.md` findings 13-15 (on the owner's PC,
git-ignored); `docs/phase-12/PHASE_12_DECISIONS.md` Decision 99; AGENTS TEST-004, TEST-013;
spec 0152 (the preflight, `ci/ci-decks.mjs`, the shard deals).

## Why

- **Copied helpers.** The game specs (`frontend/e2e/match-*.spec.ts`) each carried private copies of
  the same small reads: `stepOf` in 11 files, `priorityHere` in 12, `lit` in 16 under two names,
  `onBoard` in 10, `still` in 8, the two deck paths in 12, and more. A fix to one copy reached none of
  the others.
- **11-16 minute hangs.** About forty specs play a real game until the moment they test comes, inside
  a whole-game deadline of 10-22 minutes. `watchGame` already failed fast on a game that ended or
  stopped moving, but a game that played on, healthy, without the moment (a heading reworded, a card
  no longer offered) used the whole deadline, and failed with "expected true". Only match-loyalty had
  a step bound (90 s, CI 50113861484).
- **56 deck steps.** CI built its 68 test decks in 56 "Build the X deck package" steps of
  `.github/workflows/ci.yml`, and `ci/ci-decks.mjs` read its list back out of the YAML (one deck in
  the wrong form was silently missed: 49983224941).
- **Stale shard times.** `ci/browser-durations.json` was from 2026-11-29: 24 of 104 game specs
  missing. `ci/lab-durations.json` weighed the Gate 9 group scenarios 5-10 s; they play 5-12
  minutes, and two of them shared Lab 1/4, the run's critical path (19.7 min).

## What changed

### 1. Shared helpers and a bounded game driver (`frontend/e2e/game-kit.ts`, `game-driver.ts`)

- **`game-kit.ts`** holds one copy of each helper that several specs had copied word for word:
  `stepOf`, `priorityHere`, `lit` (also imported as `inHand`), `onBoard`, `choosableOn`, `untapped`,
  `stackCount`, `still` (8 s and 400 ms by default; the two 4 s copies pass `4_000, 0`), `DAMAGE_KIND`,
  `kindOf`, `reportText`, and the deck paths `deckZip`, `realExport`, `ciFixture`. 113 copies
  removed from 39 specs. A copy that differed (match-interaction's `stepOf` with `.first()`,
  match-wording's `onBoard` by aria-label, the `still`s that take screenshots) stays in its spec: a
  different read, not a copy.
- **`driveGame(pages, { budgetMs, stepMs, seen, allowEnd, stuckMs })`** replaces each long loop's
  `const deadline = Date.now() + N` and `watchGame(...)`: `running()` is the old deadline, unchanged;
  `check()` is `watchGame`'s check and then the step bound: what the spec has seen (`seen`) must
  change within `stepMs` of its last change, or of the loop's start, or the test fails at once,
  saying how long the step stood still, what was seen so far and the table. A spec that reports
  nothing is one step. `PROXIC_E2E_CPU` (ci/ci-speed.mjs) stretches the bound by its factor. The
  longest step of a run is a test annotation ("longest step: N s of M s allowed").
- 60 loops in 55 specs use it (every game loop with a 10-minute or longer deadline except
  match-speed's, whose loop is the speed measure). Each spec's assertions are unchanged.

**The bounds**, from the longest step of each loop in two full local runs (before and after, stack
B; a local game runs about twice as slow as CI's): `stepMs` = three times that step, rounded up to
30 s, at least 90 s (match-loyalty's bound). A game that is not dealt (spec 0098) may wait on a
random draw, so its bound is at least half its budget and five minutes: the first after-run, with
3 minutes, failed match-sacrifice's first test waiting on its second creature (180 s), and passed
with the wider bound.

| Loops | Longest step seen | `stepMs` |
| --- | --- | --- |
| 33 dealt loops (most) | 4-29 s | 90 s |
| cast-at-stack, outcomes (menace), small-fixes (Rebuke), cast-from-pile | 31-36 s | 120 s |
| last-jumps, loyalty, mindslaver, state | 41-48 s | 150 s |
| game-numbers, ring, trample-walkers | 52-54 s | 180 s |
| many-triggers | 64 s | 210 s |
| damage-tray | 71 s | 240 s |
| attachments | 108 s | 330 s |
| cast-step-aside | 156 s | 480 s |
| 16 undealt loops (passing, stops, mana-colours, cast-landing, lands-stay-put, cast-aside, reading-card, big-combat, face-down, stolen-picture, karn, alternate-win, watching, surveil, sacrifice, board-motion) | 0-199 s | 300-690 s (half the budget, or 3x the step) |

### 2. One CI deck list (`ci/decks.json`)

- The 68 decks, grouped as the steps were, each group keeping its comment as `why`; each deck its zip
  name and `scripts/make-ci-deck.mjs`'s arguments.
- One step in the browser job, `node ci/ci-decks.mjs` (several at once), and
  `node ci/ci-decks.mjs --only green-deck.zip,webp-deck.zip` in the engines job; 344 lines of
  `ci.yml` became 10.
- `ci/ci-decks.mjs` reads the JSON (`deckList`), refuses a deck listed twice, a group without its
  why, a name that is a path and an `--only` name the list lacks; its self-test also fails if
  `ci.yml` runs `make-ci-deck.mjs` itself or never builds the whole list. `ci/touch-map.json` maps
  `ci/decks.json` to every game spec; the preflight, `ci/measure.mjs` and `ci/touch.mjs` read the
  same `ciDecks()`.
- **Proof:** all 68 zips built by the old steps' commands (read from the old `ci.yml`) and by the
  new `node ci/ci-decks.mjs` have the same sha256, each; the builds are deterministic (built twice,
  same hashes).

### 3. Fresh shard timings

Both files were rebuilt from the green CI run 50143550111 (Version 1.108.0), from its job logs (one
`gh run view --log` per job): each spec's wall time is the gap between its first and last log line;
each Lab scenario's from the Lab jobs' start and end lines (three at once, as `xargs -P 3` runs them).

- `ci/browser-durations.json`: 104 game specs and 24 page specs (was 80 game specs, from
  2026-11-29). match-groups and match-screens keep weight 1 (their own machines).
- `ci/lab-durations.json`: all 96 scenarios measured; the Gate 9 group scenarios weighed 5-10 s and
  take about 7 minutes.

| Deal (by the new times) | Before | After |
| --- | --- | --- |
| 11 game machines | 10.1-14.1 min (spread 4.0) | 11.9-12.2 min (spread 0.2) |
| 2 page machines | 9.0 / 5.8 min | 7.4 / 7.4 min |
| 4 Mechanics Lab machines (games, three at once) | 17.3 / 12.1 / 13.5 / 15.0 min | 12.5 / 12.5 / 12.6 / 12.5 min |

In run 50143550111 the game machines took 11.4-15.8 minutes and Lab 1/4 19.7 (the run's longest
job); its simulated old Lab deal matched the real one (17.3 / 12.1 / 13.4 / 15.0).

## Verification

- `tsc -p tsconfig.e2e.json --noEmit`, `eslint e2e`, `prettier --check e2e`: clean.
  `playwright test --list`: the same tests, in the same files, before and after.
- `node ci/ci-decks.mjs --self-test` and `--check`; `node ci/touch.mjs --self-test`;
  `node ci/preflight.mjs --self-test`; `python ci/lab-shard.py --self-test`;
  `node ci/browser-shard.mjs --check 11 --other 2`; `python -I scripts/check-doc-refs.py`: pass.
- **Every changed spec on a real stack, before and after** (stack B, all 74 changed game-spec files,
  85 tests, about 1.7 h each). Before (the old code): 83 passed, 1 skipped (match.spec's abandon
  test, its own skip), 1 failed: match-voice's "Voice Chat lists who is in voice" (its list does not
  scroll on this PC: the same on the old code, not this spec's). After: the same, plus
  match-sacrifice's first test failed by its 180 s bound (an undealt game); with the undealt rule
  above it passed again (4.7 min), and its second test with it.
- **The bound bites:** match-card-name's heading pattern broken on purpose (`card# 0228 — The test and check-run tidy: shared game-spec helpers, a bounded game driver, one CI deck list, fresh shard timings

**Status:** **Under Phase 12 Decision 99** (owner, by prompt, 2026-12-17: "Test & check-run tidy
(Recommended)", the second deep dive's findings 13-15). **Built (on main), not released.** Nothing a
player sees changes: test plumbing, CI and its timing files only.
**Follows:** `local/notes/phase-12/deep-dive-2/REPORT.md` findings 13-15 (on the owner's PC,
git-ignored); `docs/phase-12/PHASE_12_DECISIONS.md` Decision 99; AGENTS TEST-004, TEST-013;
spec 0152 (the preflight, `ci/ci-decks.mjs`, the shard deals).

## Why

- **Copied helpers.** The game specs (`frontend/e2e/match-*.spec.ts`) each carried private copies of
  the same small reads: `stepOf` in 11 files, `priorityHere` in 12, `lit` in 16 under two names,
  `onBoard` in 10, `still` in 8, the two deck paths in 12, and more. A fix to one copy reached none of
  the others.
- **11-16 minute hangs.** About forty specs play a real game until the moment they test comes, inside
  a whole-game deadline of 10-22 minutes. `watchGame` already failed fast on a game that ended or
  stopped moving, but a game that played on, healthy, without the moment (a heading reworded, a card
  no longer offered) used the whole deadline, and failed with "expected true". Only match-loyalty had
  a step bound (90 s, CI 50113861484).
- **56 deck steps.** CI built its 68 test decks in 56 "Build the X deck package" steps of
  `.github/workflows/ci.yml`, and `ci/ci-decks.mjs` read its list back out of the YAML (one deck in
  the wrong form was silently missed: 49983224941).
- **Stale shard times.** `ci/browser-durations.json` was from 2026-11-29: 24 of 104 game specs
  missing. `ci/lab-durations.json` weighed the Gate 9 group scenarios 5-10 s; they play 5-12
  minutes, and two of them shared Lab 1/4, the run's critical path (19.7 min).

## What changed

### 1. Shared helpers and a bounded game driver (`frontend/e2e/game-kit.ts`, `game-driver.ts`)

- **`game-kit.ts`** holds one copy of each helper that several specs had copied word for word:
  `stepOf`, `priorityHere`, `lit` (also imported as `inHand`), `onBoard`, `choosableOn`, `untapped`,
  `stackCount`, `still` (8 s and 400 ms by default; the two 4 s copies pass `4_000, 0`), `DAMAGE_KIND`,
  `kindOf`, `reportText`, and the deck paths `deckZip`, `realExport`, `ciFixture`. 113 copies
  removed from 39 specs. A copy that differed (match-interaction's `stepOf` with `.first()`,
  match-wording's `onBoard` by aria-label, the `still`s that take screenshots) stays in its spec: a
  different read, not a copy.
- **`driveGame(pages, { budgetMs, stepMs, seen, allowEnd, stuckMs })`** replaces each long loop's
  `const deadline = Date.now() + N` and `watchGame(...)`: `running()` is the old deadline, unchanged;
  `check()` is `watchGame`'s check and then the step bound: what the spec has seen (`seen`) must
  change within `stepMs` of its last change, or of the loop's start, or the test fails at once,
  saying how long the step stood still, what was seen so far and the table. A spec that reports
  nothing is one step. `PROXIC_E2E_CPU` (ci/ci-speed.mjs) stretches the bound by its factor. The
  longest step of a run is a test annotation ("longest step: N s of M s allowed").
- 60 loops in 55 specs use it (every game loop with a 10-minute or longer deadline except
  match-speed's, whose loop is the speed measure). Each spec's assertions are unchanged.

**The bounds**, from the longest step of each loop in two full local runs (before and after, stack
B; a local game runs about twice as slow as CI's): `stepMs` = three times that step, rounded up to
30 s, at least 90 s (match-loyalty's bound). A game that is not dealt (spec 0098) may wait on a
random draw, so its bound is at least half its budget and five minutes: the first after-run, with
3 minutes, failed match-sacrifice's first test waiting on its second creature (180 s), and passed
with the wider bound.

| Loops | Longest step seen | `stepMs` |
| --- | --- | --- |
| 33 dealt loops (most) | 4-29 s | 90 s |
| cast-at-stack, outcomes (menace), small-fixes (Rebuke), cast-from-pile | 31-36 s | 120 s |
| last-jumps, loyalty, mindslaver, state | 41-48 s | 150 s |
| game-numbers, ring, trample-walkers | 52-54 s | 180 s |
| many-triggers | 64 s | 210 s |
| damage-tray | 71 s | 240 s |
| attachments | 108 s | 330 s |
| cast-step-aside | 156 s | 480 s |
| 16 undealt loops (passing, stops, mana-colours, cast-landing, lands-stay-put, cast-aside, reading-card, big-combat, face-down, stolen-picture, karn, alternate-win, watching, surveil, sacrifice, board-motion) | 0-199 s | 300-690 s (half the budget, or 3x the step) |

### 2. One CI deck list (`ci/decks.json`)

- The 68 decks, grouped as the steps were, each group keeping its comment as `why`; each deck its zip
  name and `scripts/make-ci-deck.mjs`'s arguments.
- One step in the browser job, `node ci/ci-decks.mjs` (several at once), and
  `node ci/ci-decks.mjs --only green-deck.zip,webp-deck.zip` in the engines job; 344 lines of
  `ci.yml` became 10.
- `ci/ci-decks.mjs` reads the JSON (`deckList`), refuses a deck listed twice, a group without its
  why, a name that is a path and an `--only` name the list lacks; its self-test also fails if
  `ci.yml` runs `make-ci-deck.mjs` itself or never builds the whole list. `ci/touch-map.json` maps
  `ci/decks.json` to every game spec; the preflight, `ci/measure.mjs` and `ci/touch.mjs` read the
  same `ciDecks()`.
- **Proof:** all 68 zips built by the old steps' commands (read from the old `ci.yml`) and by the
  new `node ci/ci-decks.mjs` have the same sha256, each; the builds are deterministic (built twice,
  same hashes).

### 3. Fresh shard timings

Both files were rebuilt from the green CI run 50143550111 (Version 1.108.0), from its job logs (one
`gh run view --log` per job): each spec's wall time is the gap between its first and last log line;
each Lab scenario's from the Lab jobs' start and end lines (three at once, as `xargs -P 3` runs them).

- `ci/browser-durations.json`: 104 game specs and 24 page specs (was 80 game specs, from
  2026-11-29). match-groups and match-screens keep weight 1 (their own machines).
- `ci/lab-durations.json`: all 96 scenarios measured; the Gate 9 group scenarios weighed 5-10 s and
  take about 7 minutes.

| Deal (by the new times) | Before | After |
| --- | --- | --- |
| 11 game machines | 10.1-14.1 min (spread 4.0) | 11.9-12.2 min (spread 0.2) |
| 2 page machines | 9.0 / 5.8 min | 7.4 / 7.4 min |
| 4 Mechanics Lab machines (games, three at once) | 17.3 / 12.1 / 13.5 / 15.0 min | 12.5 / 12.5 / 12.6 / 12.5 min |

In run 50143550111 the game machines took 11.4-15.8 minutes and Lab 1/4 19.7 (the run's longest
job); its simulated old Lab deal matched the real one (17.3 / 12.1 / 13.4 / 15.0).

## Verification

 to `cardz# 0228 — The test and check-run tidy: shared game-spec helpers, a bounded game driver, one CI deck list, fresh shard timings

**Status:** **Under Phase 12 Decision 99** (owner, by prompt, 2026-12-17: "Test & check-run tidy
(Recommended)", the second deep dive's findings 13-15). **Built (on main), not released.** Nothing a
player sees changes: test plumbing, CI and its timing files only.
**Follows:** `local/notes/phase-12/deep-dive-2/REPORT.md` findings 13-15 (on the owner's PC,
git-ignored); `docs/phase-12/PHASE_12_DECISIONS.md` Decision 99; AGENTS TEST-004, TEST-013;
spec 0152 (the preflight, `ci/ci-decks.mjs`, the shard deals).

## Why

- **Copied helpers.** The game specs (`frontend/e2e/match-*.spec.ts`) each carried private copies of
  the same small reads: `stepOf` in 11 files, `priorityHere` in 12, `lit` in 16 under two names,
  `onBoard` in 10, `still` in 8, the two deck paths in 12, and more. A fix to one copy reached none of
  the others.
- **11-16 minute hangs.** About forty specs play a real game until the moment they test comes, inside
  a whole-game deadline of 10-22 minutes. `watchGame` already failed fast on a game that ended or
  stopped moving, but a game that played on, healthy, without the moment (a heading reworded, a card
  no longer offered) used the whole deadline, and failed with "expected true". Only match-loyalty had
  a step bound (90 s, CI 50113861484).
- **56 deck steps.** CI built its 68 test decks in 56 "Build the X deck package" steps of
  `.github/workflows/ci.yml`, and `ci/ci-decks.mjs` read its list back out of the YAML (one deck in
  the wrong form was silently missed: 49983224941).
- **Stale shard times.** `ci/browser-durations.json` was from 2026-11-29: 24 of 104 game specs
  missing. `ci/lab-durations.json` weighed the Gate 9 group scenarios 5-10 s; they play 5-12
  minutes, and two of them shared Lab 1/4, the run's critical path (19.7 min).

## What changed

### 1. Shared helpers and a bounded game driver (`frontend/e2e/game-kit.ts`, `game-driver.ts`)

- **`game-kit.ts`** holds one copy of each helper that several specs had copied word for word:
  `stepOf`, `priorityHere`, `lit` (also imported as `inHand`), `onBoard`, `choosableOn`, `untapped`,
  `stackCount`, `still` (8 s and 400 ms by default; the two 4 s copies pass `4_000, 0`), `DAMAGE_KIND`,
  `kindOf`, `reportText`, and the deck paths `deckZip`, `realExport`, `ciFixture`. 113 copies
  removed from 39 specs. A copy that differed (match-interaction's `stepOf` with `.first()`,
  match-wording's `onBoard` by aria-label, the `still`s that take screenshots) stays in its spec: a
  different read, not a copy.
- **`driveGame(pages, { budgetMs, stepMs, seen, allowEnd, stuckMs })`** replaces each long loop's
  `const deadline = Date.now() + N` and `watchGame(...)`: `running()` is the old deadline, unchanged;
  `check()` is `watchGame`'s check and then the step bound: what the spec has seen (`seen`) must
  change within `stepMs` of its last change, or of the loop's start, or the test fails at once,
  saying how long the step stood still, what was seen so far and the table. A spec that reports
  nothing is one step. `PROXIC_E2E_CPU` (ci/ci-speed.mjs) stretches the bound by its factor. The
  longest step of a run is a test annotation ("longest step: N s of M s allowed").
- 60 loops in 55 specs use it (every game loop with a 10-minute or longer deadline except
  match-speed's, whose loop is the speed measure). Each spec's assertions are unchanged.

**The bounds**, from the longest step of each loop in two full local runs (before and after, stack
B; a local game runs about twice as slow as CI's): `stepMs` = three times that step, rounded up to
30 s, at least 90 s (match-loyalty's bound). A game that is not dealt (spec 0098) may wait on a
random draw, so its bound is at least half its budget and five minutes: the first after-run, with
3 minutes, failed match-sacrifice's first test waiting on its second creature (180 s), and passed
with the wider bound.

| Loops | Longest step seen | `stepMs` |
| --- | --- | --- |
| 33 dealt loops (most) | 4-29 s | 90 s |
| cast-at-stack, outcomes (menace), small-fixes (Rebuke), cast-from-pile | 31-36 s | 120 s |
| last-jumps, loyalty, mindslaver, state | 41-48 s | 150 s |
| game-numbers, ring, trample-walkers | 52-54 s | 180 s |
| many-triggers | 64 s | 210 s |
| damage-tray | 71 s | 240 s |
| attachments | 108 s | 330 s |
| cast-step-aside | 156 s | 480 s |
| 16 undealt loops (passing, stops, mana-colours, cast-landing, lands-stay-put, cast-aside, reading-card, big-combat, face-down, stolen-picture, karn, alternate-win, watching, surveil, sacrifice, board-motion) | 0-199 s | 300-690 s (half the budget, or 3x the step) |

### 2. One CI deck list (`ci/decks.json`)

- The 68 decks, grouped as the steps were, each group keeping its comment as `why`; each deck its zip
  name and `scripts/make-ci-deck.mjs`'s arguments.
- One step in the browser job, `node ci/ci-decks.mjs` (several at once), and
  `node ci/ci-decks.mjs --only green-deck.zip,webp-deck.zip` in the engines job; 344 lines of
  `ci.yml` became 10.
- `ci/ci-decks.mjs` reads the JSON (`deckList`), refuses a deck listed twice, a group without its
  why, a name that is a path and an `--only` name the list lacks; its self-test also fails if
  `ci.yml` runs `make-ci-deck.mjs` itself or never builds the whole list. `ci/touch-map.json` maps
  `ci/decks.json` to every game spec; the preflight, `ci/measure.mjs` and `ci/touch.mjs` read the
  same `ciDecks()`.
- **Proof:** all 68 zips built by the old steps' commands (read from the old `ci.yml`) and by the
  new `node ci/ci-decks.mjs` have the same sha256, each; the builds are deterministic (built twice,
  same hashes).

### 3. Fresh shard timings

Both files were rebuilt from the green CI run 50143550111 (Version 1.108.0), from its job logs (one
`gh run view --log` per job): each spec's wall time is the gap between its first and last log line;
each Lab scenario's from the Lab jobs' start and end lines (three at once, as `xargs -P 3` runs them).

- `ci/browser-durations.json`: 104 game specs and 24 page specs (was 80 game specs, from
  2026-11-29). match-groups and match-screens keep weight 1 (their own machines).
- `ci/lab-durations.json`: all 96 scenarios measured; the Gate 9 group scenarios weighed 5-10 s and
  take about 7 minutes.

| Deal (by the new times) | Before | After |
| --- | --- | --- |
| 11 game machines | 10.1-14.1 min (spread 4.0) | 11.9-12.2 min (spread 0.2) |
| 2 page machines | 9.0 / 5.8 min | 7.4 / 7.4 min |
| 4 Mechanics Lab machines (games, three at once) | 17.3 / 12.1 / 13.5 / 15.0 min | 12.5 / 12.5 / 12.6 / 12.5 min |

In run 50143550111 the game machines took 11.4-15.8 minutes and Lab 1/4 19.7 (the run's longest
job); its simulated old Lab deal matched the real one (17.3 / 12.1 / 13.4 / 15.0).

## Verification

):
  the test failed "the test's next moment did not come within 90 s ... seen so far:
  {"any":false,"nonland":false}" 93 s after its game loop began, where the old loop waited its whole
  10-minute deadline. Put back after.
- The 68 deck zips: byte-identical, old steps against the new list (above).

## Not done

- match-speed's loop keeps its own deadline (its loop is the speed measure).
- Loops with deadlines under 10 minutes keep them.
- `pkg` paths (one deck per spec, 65 of them) stay per spec: each names its own deck.
