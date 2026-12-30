# The testing standard

These rules are the owner's choice. AGENTS TEST-015 points here.

Every rule names its check. Where today's tests break a rule, the check holds a
list of them in `ci/tests/testing-offenders.json` that **may only shrink**:

- a new offender is refused;
- a listed file that gets worse is refused;
- a listed file that gets better fails until its list is lowered: `node ci/tests/check-testing.mjs --shrink` lowers the
  lists to the code, and never raises or adds anything;
- the lists may not grow against main's copy.

## The rules

| # | Rule | Checked by | When |
|---|---|---|---|
| T1 | **One way to play a test game.** Start, drive, wait-until-still and the stuck watch come from the shared helper files (`frontend/e2e/*.ts` that are not specs). A test file never defines its own copy of a shared helper (a function with the name a helper file exports), and a game test drives its game with `driveGame`, never its own `while (` loop. | `node ci/tests/check-testing.mjs` (`T1copies`, `T1loops`) | every change |
| T2 | **No fixed pause in place of a wait.** Wait for the real thing (a state, a count, an animation over), with `until` or `motionOver` from `frontend/e2e/waits.ts` where Playwright's own waits do not fit: `until` is the one loop that looks again, and it always names what it waits for. A pause (`waitForTimeout`) is allowed only to prove something stays the same, with `// still:` and the reason on its line or the line above. | `node ci/tests/check-testing.mjs` (`T2pauses`) | every change |
| T3 | **Time limits from one table.** A game test (the "match" project, `match*.spec.ts`) gets 300 s, a page test 45 s (`frontend/playwright.config.ts`), and a game's stuck watch (`driveGame`'s `stepMs`) 120 s. Anything longer needs `// limit:` and the reason on its line or the line above. A limit is never raised to hide a slow test. | `node ci/tests/check-testing.mjs` (`T3limits`, `T3watch`) | every change |
| T4 | **Dealt games only.** A test game that needs a card or a seat first gets it from a deal, never from luck (AGENTS TEST-013 item 5). | `node ci/tests/check-luck.mjs` | every change |
| T5 | **One game, many checks.** A test goes into its feature's file and reuses that file's game. Files are named by feature, never by spec number or "fixes". A new file that starts a game names its feature in `T5features`, and a feature has one game file. | `node ci/tests/check-testing.mjs` (`T5names`, `T5unsorted`, `T5features`) | every change |
| T6 | **Look for what's really on the page.** Every page marker a test names (a `pa-`, `bf-` or `gs-` class, a `data-` attribute) is one the page's code draws, or one the test itself puts there. A check that something is gone looks for what a player would see, never for its old name: that check can't fail. | `node ci/tests/check-testing.mjs` (`ci/tests/page-markers.mjs`) | every change |
| T7 | **Close calls are fixed.** A passed test that used half or more of its time, or of its longest step's, is listed on every run (`ci/tests/close-calls.mjs`, kept 30 days). One that stays on the record for a week is overdue. | `node ci/tests/check-testing.mjs --overdue` | daily |
| T8 | **Flakes.** A failure seen once gets a dated row in ROADMAP's flake list the same day. Seen a second time within 2 weeks, it is fixed before other test work (AGENTS TEST-013 item 4). An open row's status starts "Open -- seen once", "Open -- seen twice" or "Open -- not seen" (a suspicion). One test chat works the list; every other chat only adds rows. | `node ci/tests/check-testing.mjs` (the row's wording, every change) and `--overdue` (rows seen twice and still open, daily) | both |
| T9 | **One setup.** A test stack is started exactly as GitHub's is, only by `ci/run/test-stack.sh` with `docker-compose.ci.yml`. | `node ci/tests/check-testing.mjs` (no other `docker compose ... up`), `python3 -I scripts/records/check-test-switch.py` | every change |
| T10 | **Time budgets.** A GitHub run takes under 30 min, each machine under 15, and the local check under 15. `T10budgets` lists, by job name, the machines allowed longer for now. | `node ci/tests/check-testing.mjs --overdue` (yesterday's passed runs, each timed from its latest attempt) | daily |
| T11 | **Speed tests never gate a release.** The speed test runs daily on 5 machines and is judged on the median of each number (`ci/speed/speed-median.mjs`), never on a push. | `node ci/tests/browser-shard.mjs --check 9 --other 2` | every change |

- To test a slow or stuck game connection, use the relay in `frontend/e2e/slow-link.ts`.
  Chrome's own network slowdown does not reach WebSocket messages, so a test built on it proves
  nothing.

## Where the checks run

- **Every change** (T1-T6, T8's wording, T9, T11): CI's checks job, which the local quick check
  (`node ci/run/preflight.mjs`) runs too. A change that breaks one never reaches main.
- **Daily** (T7, T8's rows seen twice, T10): the "Overdue" job of `.github/workflows/speed-daily.yml` at 10:00 UTC.
  It turns that run red and names what is overdue, and the test chat fixes it. It never blocks a push: nobody's
  change caused it (owner's choice).
- The jump check is run by hand, not in CI. It replays Mechanics Lab games in a real page,
  records every card on every frame and lists each jump, pop-in and unseen move. Against the
  local stack on :8080: make traces with the `scripts/lab/check-*.py` scenarios; from
  `frontend/`, set `AUDIT_DIR=<traces>` and `JUMPS_OUT=<out>` and run `npx playwright test -c
  playwright.jumps.config.ts --headed`; then run `python -I scripts/upkeep/check-jumps.py
  <traces> <out>` from the repository root. It needs a real window, because headless Edge drops
  frames by itself.
- A new kind of jump it reports is looked at by eye (`JUMPS_CLIPS` films a board at a tenth of
  the speed) before it is believed. The player's own cast can't be judged by a replay.

## Speed

- **Drawing a game.** `frontend/e2e/match-speed.spec.ts` holds, at normal speed and with the CPU slowed 4x: how long
  frames take, the page's own JavaScript per game update, how often the game screen and the player plates draw again
  per update, and repaints while nothing happens. Every limit, and why it is what it is, stands in
  `frontend/e2e/speed-budgets.ts` (one table for GitHub, one for the owner's PC).
- **Loading a page.** `node ci/speed/measure.mjs loading` times every page on fixed connections (local, slow 4G,
  live-like, poor; their speeds are in `frontend/tools/measure/link.ts`), three runs each. It holds no limit: it
  compares, run by run and with `compare <after> --against <before>`. A number is steady when every run is within 10%
  of the median. The owner accepted the Deck Builder's loading as it is: on slow 4G about 37 seconds for a first
  visit and 1.0 second for a return visit. Do not make either slower without asking.
- **A page left alone.** `node ci/speed/measure.mjs idle` counts what every page, the game (played, watched and paused)
  and a few held moments of a game draw while nobody touches them. Outside a running animation the answer is nothing.
  An animation that never ends moves only `transform` or `opacity`: the browser paints anything else again on every frame.

## The card register

- The card register sorts every card script in the pinned Forge into behaviour groups. A group
  is defined by what the game screen has to do (a question, a mark, a report, an arrow), not by
  keyword. It keeps three claims apart and never mixes them: accounted for (every rules line was
  placed in a group), checked by machine (a Mechanics Lab game or browser test passed), and seen
  on screen. "Accounted for" is the weakest: it says nothing about the card playing correctly.
  (owner's choice)
- A rules line that fits no group is recorded as unknown and listed. It is never put into a
  catch-all group to make the count come out.
- Group numbers (BG-001 on) never change, because the evidence is tied to them. Add a new group
  at the end of `LATE` in `scripts/card-groups/groups.py`, never in the middle of the list.
- To rebuild the register after a Forge update, run
  `population.py <forge-src> local/notes/phase-12/register`, then
  `groups.py <forge-src> local/notes/phase-12/register docs/register` (the last folder is where
  `evidence.py` reads the groups), then `evidence.py`, all in `scripts/card-groups/`. The
  card-to-group list they make (`coverage-register.jsonl`, 22 MB) is not in git: it lives in
  `local/notes/phase-12/register/`, and `evidence.py` and `pick-representatives.py` read it
  there. Without it, CI only accepts the committed totals while the verified groups are
  unchanged.

## Mechanics Lab scenarios

- A new scenario script, `scripts/lab/check-<name>.py`, runs in CI only once `<name>` is in the
  list of the `mechanics-lab` job in `.github/workflows/ci.yml`. One that takes over 5 minutes
  also needs its name in the time limits just below that list.
- A scenario for a question checks five things: the right player was asked; the options are
  exactly Forge's; the pick is what happens on the board afterwards; the other player learns
  nothing hidden; and nothing was answered for the player. Pick an option other than the first
  and read the board after it, because an answer that is ignored often looks like the first
  option.
- A Lab game that never reached its moment is INCONCLUSIVE (exit 2), never a pass, and CI plays
  it once more; a wrong answer or a crash is WRONG (exit 1) and is never replayed.

## Server tests

- A `@Test` method must return nothing. JUnit does not run one that returns a value, and the
  suite still passes, so a helper used as a test's whole body (`= withConnection { ... }`) takes
  a `(Connection) -> Unit`.
- A server test class may skip tests on GitHub only when `ci/tests/expected-skips.txt` names it,
  with how many may skip and why; any other skip fails the run.
- A test that a limit refuses comes with a test that an ordinary request just inside it still
  passes: a limit that refuses everything would pass the first alone.

## Browser test traps

- A test deck is found again by its package's file name, so a stack that already holds it keeps
  the old cards. When a fixture deck changes, give its package a new name
  (`last-jumps-deck-2.zip`).
- A dealt test game is queued for a pair of accounts, not a room. Two tests using the same pair
  on one stack at once can take each other's deal.
- The speed test runs with Playwright's trace and screenshots off, because they run inside the
  page and are counted as the page's own work.
- A test that sends its own boards calls `takeOver` first, and only once the game has opened on
  every page: a board sent while a page is closing its opening window is never drawn.
- The "match" project keeps its 300 seconds because Playwright writes a failed game's trace,
  about 500 MB, inside the project's limit; at 45 seconds the trace was cut off.
- The speed test plays a shuffled game on purpose: its limits were measured on shuffled games,
  and a dealt one times a cast with a third of the updates.
- To stop the other player's page while timing one, use `Debugger.pause`.
  `Page.setWebLifecycleState "frozen"` does nothing to a page that is not hidden, and a page
  without a window is never hidden.

## What does not change

No check is removed or made weaker. A change that untangles old tests runs `node ci/tests/check-moves.mjs`
before it is sent: it reads every check in the browser tests, before and after, and any that is gone needs a line in
`docs/build-and-test/moved-checks.json` saying where it went. Tests prove what players see, never hidden words (AGENTS TEST-014). A test leaves
only when its checks have moved into another test.
