# 0276 — The flakes still open

**Status:** **Built, released in 1.125.0 (2026-12-24).** Approved by the owner 2026-12-24 (Decision 152, by
prompt on Canvas 74 section 8: "A: all nine"). Step 4 of the test deep dive's seven (Decision 146).

The drawing and the list: `local/notes/canvases/canvas-74-test-deep-dive/index.html` section 8.

## What the owner sees change

Fewer CI runs where a test fails once and passes on the retry, or fails twice for no change of code. Steps 2 and 3
removed the two biggest causes (a Lab check caught after the push; a game left to the shuffle). What is left is a
list of single tests, each failing now and then for its own reason. **Example:** the steady-battlefield test wants to
see an ability's countdown ring before the ability resolves; it looks every so often, and on a slow GitHub machine
the ring can come and go between two looks (seen 23 and 24 December).

Nothing a player sees changes, unless a look finds the page is at fault; then that page fix is named in the As built
note and on the flake row.

## Scope

1. **A stuck game keeps a readable recording.** When a game test's own watch stops a stuck game, Playwright's trace
   (about 500 MB for a long game) was still being written when the cleanup's 45 s ran out, so the file was cut off and
   would not open: all five Victim-of-Night failures of 2026-12-23 lost theirs. A failed game test's trace is now
   whole.
2. **The four flakes seen more than once**, in this order: `match-battlefield-steady` step 7 (`ringKept`, the
   countdown ring); `match-player-sigils` (Angel's Grace never cast, the game stops moving); `match-cast-at-stack`
   (Victim of Night and Disfigure never resolve on a busy PC); `battlefield.spec.ts` step 1 (an attack line kept after
   it should fade).
3. **The five seen once:** `match-ability-pips` (Serra Angel's pips, a 5-minute wait); `ArtStoreTest` (8 senders of
   one picture, one not stored); `match-reports-comfort` (the 20 December stall at the start of the retry);
   `match-quiet-redraws-0225` (the guest's attack strip); `DiscordVoiceTest` (the 10 s wait for everyone to go back to
   the Lobby). A look that cannot reproduce one adds the log line that would name its cause next time, and its row
   stays Open.
4. **The old rows:** each Open row not seen in three weeks or more (a refused Start, slow starts before turn 1, two
   blockers' damage, a preflight full of blank pages, the early sign-in refusal, the Hall's Belt notice, the Safari
   loading measure) gets one search of CI's history since its sighting; not seen again, it is closed with that search
   named, and it reopens if seen. The pause-screen row is marked Fixed (spec 0260 C-38 already gave it its 30 s).

## Rules

- AGENTS TEST-013 as it stands: a flake is a defect; its row stays until it is fixed or quarantined with a reason.
- Each fix finds its cause from the trace or the logs, makes it happen on purpose, fixes the test or the page
  (whichever is wrong), and proves the fix bites (the old fault put back fails the check again). No check gets
  weaker, and no time limit is raised only to hide a stall.
- Each fix's row on ROADMAP's flake list says what was found and done, in the style of the rows above it.

## Checks

- Item 1: a game test stopped by its watch on purpose leaves a trace that opens (`npx playwright show-trace`), and its
  last moments are in it.
- Items 2-3: per flake, the bite and the repeat runs at CI speed, written on its row.
- Item 4: the CI-history search per row, written on its row.

## As built

- **Item 1** (2026-12-24): Playwright writes a failed test's trace within the project's own `timeout` (its
  `tracingSlot`, and the cleanup's `teardownSlot`, in `workerProcessEntry.js`), not the test's; the config's 45 s was
  the bound for every game test. The `match` project now has `timeout: 300_000` (`frontend/playwright.config.ts`).
  Every game test sets its own limit (`test.setTimeout` or `describe.configure`), so no game's bound changed. Proof
  on stack C, `match-cast-at-stack` with its end check taken out (temporarily) so its step watch stops the game:
  before, "Test timeout of 45000ms exceeded" and a 495 MB `trace.zip` with no zip directory (would not open); after,
  a 285 MB trace that opens (8,368 entries), no cleanup timeout.
- **Item 2, the countdown ring** (`match-battlefield-steady` step 7): the test, not the page. Its "not yet" let the
  groups driver answer the act buttons, whose "Resolves in" resolves a resting ability at once; the step now waits for
  the ring itself once the ability is on the stack. Bite 2 of 3 failed at CI speed; after, 5 of 5 passed. The flake
  row says how.
- **Item 2, Angel's Grace** (`match-player-sigils`): the test, not the page. Cast with nothing left to play, the page
  passed on its own once Grace resolved and the turn (and its lock) ended before the lock was drawn; the test now casts
  it with the turn's land still in hand and holds until both pages show the lock. Bite 2 of 2 failed at CI speed;
  after, 5 of 5 passed.
- **Item 3, DiscordVoiceTest**: fixed outside this spec, in 74bea5f8 (branch `discord-order`, 2026-12-24): the
  stand-in Discord could send a join before the snapshot the join was missing from; its ROADMAP row says how it was
  bitten. This spec's own try had called that cause ruled out, wrongly: a join held in that gap here passed 13 of
  13, so the gap was not enough on this PC. What this spec keeps is the wait's report of what the bot saw, for any
  other way it can fail.
- **Item 3, ArtStoreTest**: not reproduced (400 rounds passed). The test's stand-in decoder added to a plain list from
  eight threads, the only thing on that path that can throw (the store reports it as a refused picture); it is now a
  thread-safe list, and the failure names what each sender got. The row stays Open.
- **Item 2, the card being cast** (`match-cast-at-stack`): the test, not the page. Its Disfigure check ran a moment
  before priority came back, and the same loop pass then pressed Pass with Victim of Night on the stack; the host now
  never passes there before Disfigure is cast. Seen in a recording made whole by item 1. Bite 1 of 2 failed at CI speed;
  after, 5 of 5 passed.
- **Item 2, the battlefield lines** (`battlefield.spec.ts`, step 1): the page's own redraw timer. The strike-then-fade
  redraw's timer could fire a fraction of a millisecond early (browser timers run whole milliseconds), so the redraw
  still saw the strike and no timer came again; it is rounded up now (Board.tsx). 1 of 9 failed on the old build; 18 of
  18 passed on the fixed one. The only page change in this spec: an attack's line now always fades when it should.
- **Item 3, quiet-redraws and the report window's stall**: neither reproduced. The guest's strip watch now reports its
  frames and last read; every game test's step watch now prints each page's table when it gives up (the 20 December
  stall said only "0 s in"). Both rows stay Open.
- **Item 3, ability-pips (SPELL-SERRA)**: cause seen in the CI recording -- the routine passed for the guest while the
  stack wait was between looks, and Serra resolved before the page drew it on the stack. The stack wait now holds the
  routine's passes (payments go on) until its card is seen. Not reproduced here, so the row stays Open; the fix passed
  at CI speed, with the 14 batch-4 stack-wait recipes.
- **Item 4, the old rows** (2026-12-24): one search of CI's history -- the logs of every CI run on main from
  2026-11-26 to 2026-12-24 (479 runs; each failed test line, and each test that passed only on a retry). None of the
  eight Open rows' tests failed again after its sighting, so all eight are Closed with that search on their rows (a
  refused Start, slow starts before turn 1, the moments test before its game, two blockers' damage, the early sign-in
  refusal, a preflight full of blank pages, the Hall's Belt notice, the Safari loading measure). The pause-screen row
  is Fixed (spec 0260 C-38), and the two older motion.test rows point at their 2026-12-23 fix. GitHub's per-hour
  allowance is shared by every session: run logs cost almost none of it, so the search reads the logs, six at once.
- **The preflight** (stacks B and C, 2026-12-24): the gate passed; browser 284 passed, 5 failed, all of them games
  that never began or a sign-in page that never came, while other sessions rebuilt stacks D and E. All five passed
  alone afterwards. `match-speed`'s 4x half missed once ("combat: the page's JavaScript 12.23 ms per update > 11"),
  its known Open row (step 5's work); its 1x half passed.
