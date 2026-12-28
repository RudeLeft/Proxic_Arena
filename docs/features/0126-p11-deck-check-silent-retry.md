# 0126 — Phase 11 P11-B3: a deck check that gets no answer is asked once more, and says why

**Status:** **Approved by the owner 2026-11-28 (by prompt; all three "Recommended")**; built 2026-11-28 (As built, at the end). Phase 11, item P11-B3 (the open flakes): ROADMAP's flake row for `match-stolen-picture` (CI run 46174852258). *(2026-12-22, a documentation check: released in 1.77.0.)*
**Owner decisions** (2026-11-28, by prompt):

1. **"Log why it was silent":** when a deck check gives no answer, the server logs why: how long it took, whether the checker process exited and with what code, whether it timed out, and the last lines of its stderr. Keep stderr in a bounded buffer: the tail only, a few KB, never unbounded. It is invisible to players. No player-facing text changes.
2. **"Keep the full server log on GitHub":** in `.github/workflows/ci.yml`, a failed browser or Lab job uploads the full server container log as an artifact, not just the last 200 lines. Keep the existing tail print too.
3. **"Check once more by itself":** if a deck check gives no answer (null/no `DECK_BUILT`: a dead or silent checker, NOT a real refusal such as unknown cards or too many copies), the server quietly tries that deck's check once more before showing the message. The player just sees the game start a few seconds later. If the second try also gets no answer, show today's message unchanged. Log the first silent attempt as in item 1, and log the retry's outcome.

## Why (researched)

SOURCE / RUN / INFERENCE as in EVID-001. Server paths are under `server/src/main/kotlin/net/barnflix/proxic/`.

- **What happened** (RUN, CI run 46174852258, machine 4/6, ROADMAP's flake row): the host pressed Start; `POST /api/rooms/{id}/prepare-match` answered 409 `SETUP_NOT_READY` after 8458 ms, the host's seat `needsAttention`, and the page showed "Your deck needs attention: The deck could not be checked right now. Try again in a moment." No game was ever shown, so the test's watchdog stopped it at 120 s.
- **Where the message comes from** (SOURCE): `room/MatchSetupService.kt` `checkDecks` checks each distinct deck (`PREFLIGHT_PARALLEL` = 2 at once) through `room/MatchPreflight.kt` `validate`, which asks `deck/check/CardResolver.kt` `buildDeck`. That starts a fresh card-checker JVM per deck (`exchange`) and sends `BUILD_DECK`. When the checker never says `WORKER_READY`, never replies, or replies with something unreadable, `exchange` returned null; `buildDeck` then said `checked = false`, and `MatchPreflight.notChecked` gave the player the message.
- **Why nobody could tell why** (SOURCE): that path logged nothing; the checker's stderr was `ProcessBuilder.Redirect.DISCARD`; and CI printed only the server log's last 200 lines, which by the end of the machine's run were 18:39's, a later spec.
- **Not reproduced** (RUN, recorded in the flake row): the pair at CI speed passed 3 of 3 on stack A; 2, 3 and 8 `BUILD_DECK` checkers at once in the container all answered. This PC has 20 CPUs; the CI runner has 4. A player could meet the same message.

## What a player notices

- Alice hosts, Bob joins, both choose decks and press Ready; Alice presses Start. If the card checker for one deck dies or says nothing, the server asks that deck's check once more by itself. Alice and Bob see the game start a few seconds later than usual, and nothing else: no message, no window.
- If the second try also gets no answer, Alice sees today's words, unchanged: "Your deck needs attention: The deck could not be checked right now. Try again in a moment."
- A real refusal is never asked twice: "This card is not supported yet: X." and Open Format's size and copy messages show at once, as today.

## Scope

In:
1. **Log why it was silent** (`deck/check/CardResolver.kt` `exchange`, new `deck/check/CheckerProcess.kt`). The checker's stderr is drained into a ring buffer of `STDERR_TAIL_BYTES` (4096 bytes: the tail only) by a daemon thread (`StderrTail`). When an exchange gets nothing, `CheckerRun.silence` writes one WARN line before the checker is shut down: the request (`BUILD_DECK`, or `CARD_POOL` for the deck rules' card pool, which shares `exchange`), the step that got nothing (`WORKER_READY`, `reply`, `unreadable reply`), the time since the checker started, whether it exited and its code or was still running at the deadline (timed out), and the stderr tail on one line. `buildDeck` also logs an exchange that threw, and the reply's type when it was not `DECK_BUILT`.
2. **Ask once more** (`room/MatchPreflight.kt` `buildWithOneRetry`). When the first `buildDeck` gives no `DECK_BUILT` (it threw, or `checked` is false), it logs "deck check gave no answer ... asking once more", asks a second time, and logs the outcome ("answered" or "no answer again"). A check that got an answer, a refusal included, is never re-asked. A second silence goes on exactly as one silence did before (Open Format's sizes, then `notChecked`), so every player text is unchanged.
3. **The whole server log on CI** (`.github/workflows/ci.yml`). On a failed or cancelled browser machine (`browser-tests`) and engine machine (`engines`), the whole `arena-server` log (`docker compose logs --no-color --timestamps`) is kept as an artifact, `server-log-browser-<job index>` and `server-log-engines-<engine>`, kept 7 days. The 200-line print stays.
4. **Troubleshooting** (`docs/operations/troubleshooting/LOBBY.md`): the three log lines and how to read them.

Out (and why):
- **The Mechanics Lab machines** (owner item 2 names "browser or Lab job"): the Lab starts no server container. Its games run the worker directly (`scripts/check-*.py`), and each failed Lab machine already uploads its traces and logs (`mechanics-lab-traces-<shard>`). There is no server log to keep there.
- **Import's card resolution** (`CardResolver.resolve` / `ask`): not a deck check, and it already logs a reason through `unavailable`. Its stderr stays discarded. Trigger to revisit: an import that says "The cards could not be checked just now" with no cause found.
- **An e2e or Lab check of the retry**: it would need a checker that stays silent once on demand, a test hook in the shipped image. The unit tests start a real stand-in checker process instead (below). Trigger to revisit: a second CI silence that the new log line does not explain.

## Rules and boundaries

- **No player text changes** (owner item 1, 3). The log lines are for the server log only; the stderr tail never reaches a page (§5.99).
- **No "Forge" in player text**: no new player text at all.
- **Bounded**: the stderr kept is at most 4096 bytes per checker, however much it writes; the thread drains the pipe so a checker can never block on a full stderr.
- **Fails closed, as before**: two silences give today's message; a server with no checker configured is still refused (`MatchPreflightTest` "fails closed without it").
- **Cost**: a second checker JVM (~2.8 s, ~611 MB) only after a silence, never otherwise.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0126-A | A checker that dies before `WORKER_READY` is logged with the request, the step, the duration, "exited with code 3" and its stderr's last lines | `CardCheckerSilenceTest` (real stand-in process) |
| F-0126-B | A checker that stays silent is logged "still running after 1s (timed out)" at `step=reply` | `CardCheckerSilenceTest` |
| F-0126-C | ~100 KB of stderr: only the tail is kept (the last line in it, the first not), at most a few KB | `CardCheckerSilenceTest` |
| F-0126-D | A checker that answers logs no silence | `CardCheckerSilenceTest` |
| F-0126-E | No answer, then `DECK_BUILT`: the deck is VALID (the game starts); two checkers started; both retry lines logged | `MatchPreflightTest` `0126 ...` |
| F-0126-F | No answer twice: today's message, word for word; exactly two checkers | `MatchPreflightTest` |
| F-0126-G | A real refusal (`DECK_BUILT` naming a card not found): "This card is not supported yet: ...", one checker, no retry line | `MatchPreflightTest` |
| F-0126-H | An answer the first time starts one checker only | `MatchPreflightTest` |
| F-0126-I | The CI steps: YAML valid, conditions and names reasoned (below) | `ci.yml` |
| F-0126-J | Nothing regressed on the real stack: `match-stolen-picture` and one other match spec at CI speed, twice each | stack A, rebuilt from this branch |

**TEST-004 (bites):** removing the retry, and removing each piece of the logging, must each fail a test; listed in As built.

## Amendments

None.

## As built (2026-11-28)

Built on origin/main b26f8d1e (+ 743ead42, the flake row). RUN = run here on this tree; SOURCE = read from the code (EVID-001).

### Where each item is

| Item | Code |
|---|---|
| 1 Log why it was silent | `deck/check/CheckerProcess.kt`: `StderrTail` (a daemon thread drains the checker's stderr into a 4096-byte ring, `STDERR_TAIL_BYTES`; `text` gives the tail on one line, joined with " \| ", control characters dropped), `CheckerRun` (start time, process, stderr; `silence` writes the line, read before shutdown), `workerCommand` (the old command, moved). `deck/check/CardResolver.kt` `exchange` logs `CheckerRun.silence` at each step that got nothing; `buildDeck` logs a thrown exchange and a reply that was not `DECK_BUILT` (its type). The constructor's `command` parameter (default `workerCommand`) is the seam a test uses to start a stand-in checker; every production call site passes only the config. |
| 2 The whole server log on CI | `.github/workflows/ci.yml`, `browser-tests` and `engines`: "Keep the whole server log, if anything failed" then `actions/upload-artifact` as `server-log-browser-${{ strategy.job-index }}` / `server-log-engines-${{ matrix.engine }}` |
| 3 Ask once more | `room/MatchPreflight.kt` `buildWithOneRetry` |

**The log lines** (WARN; RUN, from `CardCheckerSilenceTest` and `MatchPreflightTest`):

```text
card checker gave no answer: request=BUILD_DECK step=WORKER_READY after=124ms checker exited with code 3; stderr tail: fake checker: loading cards | fake checker: out of memory, giving up
card checker gave no answer: request=BUILD_DECK step=reply after=1119ms checker still running after 1s (timed out); stderr tail: (none)
deck check gave no answer: deck=<deck id>; asking once more
deck check retry: deck=<deck id> answered
deck check retry: deck=<deck id> no answer again
```

(As logged in the gates run of this tree; a byte tail may start mid-line, as the ~100 KB test's does.)

**The CI steps, reasoned (F-0126-I).** Both steps carry `if: failure() || cancelled()`, as the 200-line print and `playwright-report` beside them: a machine that failed, or was stopped at its time limit, keeps the log; a green one uploads nothing. The save is `|| true`, so it can never fail the job itself, and runs from the repository root as the 200-line print does. `if-no-files-found: ignore` covers a machine that never got that far. The names are distinct across the run (browser: job index 0-6 (0-8 since the eight-machine deal, 3ead2942: a documentation check, 2026-11-28) *(2026-12-06, a documentation check: 0-12 since spec 0152, a99600cb (one page machine and 12 game machines); since its Amendment 1, 7843bbbc, two page machines and 11 game machines, still 0-12, `.github/workflows/ci.yml` `browser-tests` `matrix.part`.)*, since a part's name holds a "/"; engines: `firefox`, `webkit`) and from every existing artifact (`playwright-report-N`, `engines-<engine>`, `mechanics-lab-traces-N`, `questions-asked-N`). YAML parsed (PyYAML `safe_load`) and both jobs' new steps read back as written. Not yet run on GitHub: the next failed machine is the first RUN.

### Tests and results (RUN, this tree)

- `CardCheckerSilenceTest` (4) and `MatchPreflightTest`'s four `0126` tests: pass. They start a real stand-in checker process (`server/src/test/.../deck/check/FakeChecker.kt`, test sources only), so the exit code, the timing and the stderr pipe are real.
- Gates (`gates.sh`, on the full change): worker-fwd, worker-rev, server, npm-ci, tsc, eslint, prettier, vitest, vite, docrefs, check-deltas self-test, as-sent-traces self-test, test-switch: all PASS.

### Bites (TEST-004), 10 of 10 caught

- **The retry removed** (`buildWithOneRetry` returning the first answer): F-0126-E ("expected VALID") and F-0126-F ("asked once more ... expected 2 but was 1") failed.
- **The retry asking a real refusal again**: F-0126-G and F-0126-H failed.
- **The retry's outcome not logged**: F-0126-E and F-0126-F failed.
- **No silence line at `WORKER_READY`**: F-0126-A and F-0126-C failed. **No silence line at the reply**: F-0126-B failed.
- **stderr thrown away again** (an empty tail): F-0126-A and F-0126-C failed. **No exit code**: F-0126-A and F-0126-C failed. **No duration**: F-0126-A failed. **An unbounded tail** (a 1 MB ring): F-0126-C failed.

### Not done, and why

- **No e2e or Lab check of the retry.** It needs a checker that goes silent once on demand: a test hook in the image every player runs. The unit tests drive the same code with real processes, and the retry sits wholly in `MatchPreflight`, which the real stack also runs (below).
- **The real worker under the new stderr drain** is shown by the stack runs, not by `CardResolverTest`: that class skips here (no worker jar or Forge resources in this worktree), as it did before this change.

### On the local stack (RUN, stack A rebuilt from this branch, 2026-11-28)

`node ci/ci-speed.mjs match-stolen-picture` (CI speed, 4x CPU, with its CI neighbour `match-slow-link` before it, as on machine 4/6), twice: 2 passed each time, both specs (3.9 and 3.6 min; deltas 0 mismatches). The four `prepare-match` calls answered 200 in 2874-4531 ms; the server log has no `card checker gave no answer` or `deck check` line (no silence), and the image's `server-1.0.0.jar` holds `CheckerRun`.

### Left open

- **Why the CI checker went silent** is still unknown. The next time it happens, the log line (and on CI the `server-log-browser-N` artifact) says which step, how long, the exit code or timeout, and the checker's last words; the retry should mean the player never sees it.
