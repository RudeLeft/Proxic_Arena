# The testing standard

Approved by the owner 2026-12-24 (Decision 156, spec 0280 stage 2); the deadline rules' "red daily, never a block"
chosen 2026-12-25 (Canvas 74 section 11, option A). AGENTS TEST-015 points here.

Every rule names its check. A rule with no check is not allowed. Where today's tests break a rule, the check holds a
list of them in `ci/tests/testing-offenders.json` that **may only shrink**:

- a new offender is refused;
- a listed file that gets worse is refused;
- a listed file that gets better fails until its list is lowered: `node ci/tests/check-testing.mjs --shrink` lowers the
  lists to the code, and never raises or adds anything;
- the lists may not grow against main's copy.

Stage 3 of spec 0280 empties the lists one feature area at a time.

## The rules

| # | Rule | Checked by | When |
|---|---|---|---|
| T1 | **One way to play a test game.** Start, drive, wait-until-still and the stuck watch come from the shared helper files (`frontend/e2e/*.ts` that are not specs). A test file never defines its own copy of a shared helper (a function with the name a helper file exports), and a game test drives its game with `driveGame`, never its own `while (` loop. | `node ci/tests/check-testing.mjs` (`T1copies`, `T1loops`) | every change |
| T2 | **No fixed pause in place of a wait.** Wait for the real thing (a state, a count, an animation over), with `until` or `motionOver` from `frontend/e2e/waits.ts` where Playwright's own waits do not fit: `until` is the one loop that looks again, and it always names what it waits for. A pause (`waitForTimeout`) is allowed only to prove something stays the same, with `// still:` and the reason on its line or the line above. | `node ci/tests/check-testing.mjs` (`T2pauses`) | every change |
| T3 | **Time limits from one table.** A game test (`match-*.spec.ts`, the "match" project) gets 300 s, a page test 45 s (`frontend/playwright.config.ts`), and a game's stuck watch (`driveGame`'s `stepMs`) 120 s. Anything longer needs `// limit:` and the reason on its line or the line above. A limit is never raised to hide a slow test. | `node ci/tests/check-testing.mjs` (`T3limits`, `T3watch`) | every change |
| T4 | **Dealt games only.** A test game that needs a card or a seat first gets it from a deal, never from luck (AGENTS TEST-013 item 5). | `node ci/tests/check-luck.mjs` | every change |
| T5 | **One game, many checks.** A test goes into its feature's file and reuses that file's game. Files are named by feature, never by spec number or "fixes". A new file that starts a game names its feature in `T5features`, and a feature has one game file. | `node ci/tests/check-testing.mjs` (`T5names`, `T5unsorted`, `T5features`) | every change |
| T6 | **Look for what's really on the page.** Every page marker a test names exists in the page. | the page-marker check: spec 0280 stage 4 builds it | from stage 4 |
| T7 | **Close calls are fixed.** A passed test that used half or more of its time, or of its longest step's, is listed on every run (`ci/tests/close-calls.mjs`, kept 30 days). One that stays on the record for a week is overdue. | `node ci/tests/check-testing.mjs --overdue` | daily |
| T8 | **Flakes.** A failure seen once gets a dated row in ROADMAP's flake list the same day. Seen a second time within 2 weeks, it is fixed before other test work (AGENTS TEST-013 item 4). An open row's status starts "Open -- seen once", "Open -- seen twice" or "Open -- not seen" (a suspicion). One test chat works the list; every other chat only adds rows. | `node ci/tests/check-testing.mjs` (the row's wording, every change) and `--overdue` (rows seen twice and still open, daily) | both |
| T9 | **One setup.** A test stack is started exactly as GitHub's is, only by `ci/run/test-stack.sh` with `docker-compose.ci.yml`. | `node ci/tests/check-testing.mjs` (no other `docker compose ... up`), `python3 -I scripts/records/check-test-switch.py` | every change |
| T10 | **Time budgets.** A GitHub run takes under 30 min, each machine under 15, and the local check under 15. `T10budgets` lists, by job name, the machines allowed longer for now: today's time-outs, lowered by stages 3 and 4. | `node ci/tests/check-testing.mjs --overdue` (yesterday's passed runs, each timed from its latest attempt) | daily |
| T11 | **Speed tests never gate a release.** The speed test runs daily on 5 machines and is judged on the median of each number (`ci/speed/speed-median.mjs`), never on a push. | `node ci/tests/browser-shard.mjs --check` | every change |

## Where the checks run

- **Every change** (T1-T5, T8's wording, T9, T11): CI's checks job, which the local quick check
  (`node ci/run/preflight.mjs`) runs too. A change that breaks one never reaches main.
- **Daily** (T7, T8's rows seen twice, T10): the "Overdue" job of `.github/workflows/speed-daily.yml` at 10:00 UTC.
  It turns that run red and names what is overdue, and the test chat fixes it. It never blocks a push: nobody's
  change caused it (owner 2026-12-25, option A).

## What does not change

No check is removed or made weaker. A change that untangles old tests (spec 0280 stage 3) runs `node ci/tests/check-moves.mjs`
before it is sent: it reads every check in the browser tests, before and after, and any that is gone needs a line in
`docs/build-and-test/moved-checks.json` saying where it went. Tests prove what players see, never hidden words (AGENTS TEST-014). A test leaves
only when its checks have moved into another test.
