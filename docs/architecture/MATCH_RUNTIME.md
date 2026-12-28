# Match runtime

PHASE_06 §6.176. How a prepared room becomes a running Forge game and
how it stops. Written from the code (`server/.../match/`) and the
runs recorded in `docs/history/phases/phase-06/PHASE_06_ACCEPTANCE_AUDIT.md`; where they disagree,
the code is right and this file is the bug.

Related: `MATCH_PROTOCOL.md` (the wire), `FORGE_WORKER_RUNTIME.md`
(the process), `MATCH_SETUP_CONTRACT.md` (Phase 5's input).

---

## Launch transaction

`POST /api/matches` with `{setupId}`, host only (`MatchLauncher`).

**One transaction, one conditional update.** Inside it, in order:

1. Load and lock the setup; one that does not exist is
   `SETUP_NOT_FOUND`.
2. Only the room's host may launch (`403 MATCH_HOST_REQUIRED`), asked
   before anything else so a non-host does not learn whether a setup is
   launchable. Then, with **Update waiting** on, `UPDATE_WAITING`
   (spec 0056, below), before the claim so the setup is kept; a setup
   already consumed is `MATCH_ALREADY_LAUNCHED`, and one no longer
   `READY` (or a room no longer `READY_FOR_MATCH`) is `SETUP_NOT_READY`.
3. Revalidate everything §6.12 lists -- the preset still offered, every
   seat's deck still exists and is still usable by that player, every
   account still active (`LAUNCH_REVALIDATION_FAILED`). A seat's failure
   names the seat and which of the three it is ("Pat's deck is gone"),
   never the detail behind it (§5.101); a withdrawn preset or an empty
   setup names no seat.
4. **Claim the setup**: `READY → CONSUMED`, and continue only if that
   update changed a row. Reading the status and then updating is the
   race this is written to lose; two concurrent launches create exactly
   one match (P6-B, `two concurrent launches create exactly one match`).
   The loser is told `MATCH_ALREADY_LAUNCHED`, not "not found".
5. Insert `match` in `LAUNCHING` and one `match_participant` per seat,
   snapshotting each seat's deck name and display name.
6. Room `READY_FOR_MATCH → IN_MATCH`.

Starting Forge is **not** in the transaction. A game takes seconds to
start (about 13 s measured, below); the server gives up only after 180 s
of silence with nobody being asked (a player's mulligan does not count,
`FORGE_WORKER_RUNTIME.md`), so there is no overall ceiling; holding a row lock across a process spawn would let §6.9's race
be decided by whoever's Forge loaded faster, and an HTTP request that
waited would be cut off by Cloudflare at 100 s. The route returns once
the match exists; `MatchRuntime` starts the worker on its own thread
and both players are told over their lobby sockets.

## Lifecycle

```text
LAUNCHING ──worker running──▶ RUNNING ──Forge result──▶ ENDED
    │                            │
    │ start failed               ├─worker died / unanswerable──▶ FAILED_RUNTIME
    ▼                            ├─server restarted───────────▶ FAILED_RUNTIME (SERVER_RESTARTED)
FAILED_STARTUP                   └─a participant abandoned────▶ TERMINATED
```

Abandon is accepted from `LAUNCHING` too (also `TERMINATED`). A
concession and spec 0054's "End the game" are Forge results: `ENDED`;
except "End the game" before the first turn, which the game refuses
(`NOT_STARTED`) and which then ends the match as Abandon does,
`TERMINATED` with no winner (spec 0128, `MatchDecisions` `concedeRefused`).

Enforced by the `match.status` CHECK. `ENDED` is the only status with a
Forge result; the others record **no winner** (§6.153). A late failure
cannot overwrite a real result (`a late failure cannot overwrite a real
result`).

## Room `IN_MATCH`

While a match is `LAUNCHING` or `RUNNING` its room is `IN_MATCH`:

- no lobby action can change it -- leave, close, readying and un-readying, prepare are refused
  (§6.152; un-readying was accepted and changed nothing until 2026-11-04, owner); the match ends
  through the game: its own end, a concession (PHASE_07 §7.55), "End the game" for a player gone as
  long as the away setting (spec 0054), or "Abandon Game" -- or an administrator closing the room from
  the Admin page, which abandons the match first (`ROOM_CLOSED` reason `CLOSED_BY_ADMIN`);
- it is still the players' room: a refreshed page is given it back, and
  neither player can host or join another room (`RoomStore.activeRoomOf
  (includeInMatch = true)`; fixed 2026-10-20, found by the live-site run);
- deck-access changes do **not** touch it -- the match was built from
  the decks as they were (P6-BC).

When the match stops, for any reason, the room goes back to **OPEN with
both players still seated and readiness cleared** (owner decision D4,
amending §6.151's "room closes").

## Participant mapping

Seat N in the room is seat N in the match, the Nth registered Forge
player, and the seat number in every snapshot, question and answer.
`match_participant (match_id, user_id)` is the primary key and
`(match_id, seat_number)` is unique. A WebSocket answer is attributed to
the seat of the **authenticated** user who sent it; nothing in the
message names a seat (P6-M, P6-N). Under Mindslaver the controlling
player answers the controlled player's questions -- Forge decides who
acts, and the worker routes by `authorisedSeat` (P6-U).

## Game epoch

Karn Liberated restarts the game inside the same match. The match id,
participants and processes are unchanged; `gameEpoch` goes from 1 to 2
on every snapshot and question. Decision ids keep rising, so no answer
from game 1 can be accepted in game 2 (P6-AD).

## Normal end

Forge reports a result; the worker publishes final snapshots to every
registered player, then `GAME_ENDED` with the winning seat and, for an
alternate win, Forge's own reason (Felidar Sovereign, Laboratory
Maniac). The server records `ENDED`, `result_summary`, `ended_at`
and, since spec 0136, `loss_reason` (Forge's reason the loser lost) and
one `match_player_numbers` row per player (the game's numbers, counted
from one seat's boards by `match/records/GameNumbers.kt`; since spec 0141 also
the turns each player attacked in, the most creatures that died at once, the
lands on the battlefield at the end and the most basic land types at once,
all public), in one transaction
(`MatchRecords.recordEnded`); a failed or abandoned game saves no numbers;
stops the worker (`destroyForcibly`, 10 s); releases the room; tells
both players. Both pages show the result from their own side ("You won
on turn 9." / "Your opponent won on turn 9.") and the final board stays
visible (P6-BA, P6-AP).
*As of 2026-11-18 (a documentation check):* since Phase 9 W-24 those
sentences are what a screen reader hears; the banner itself shows "You
won" or "Pat won" (the winner's name), why, and "Turn 9" (code:
frontend/src/battlefield/plate/stops.ts `gameOverWords`,
frontend/src/battlefield/windows/ResultBanner.tsx `ResultBanner`). *(2026-12-22, a
documentation check: since spec 0260 (Decision 125) there are no
screen-reader words; the sentence shows only under "Game over" when the
page has no board to read the result from (`endingWords`).)*

## Runtime failure

The worker's stdout ending or the process dying raises
`WorkerEvent.Stopped`; a match that can no longer be answered ends with
the worker's own `GAME_ENDED` result `FAILED`. Either way:
`FAILED_RUNTIME`, no winner, room released, both players told "Something went wrong, so this game has no winner.
The admins have the details." (`FAILED_WORDS`, `frontend/src/match/resultWords.ts`; spec 0172) Other matches are untouched -- one match per
process (P6-AW, P6-AX: a worker killed with SIGKILL among three).

A start that fails records `FAILED_STARTUP` with a code
(`WORKER_UNCONFIGURED`, `WORKER_MISSING`, `WORKER_UNREACHABLE`,
`WORKER_INCOMPATIBLE`, `GAME_START_TIMEOUT`, `WORKER_MESSAGE_UNREADABLE`,
`DECK_UNAVAILABLE`, or the worker's own, such as `GAME_START_FAILED` and `DECK_UNRESOLVED`) and
gives the room back
(P6-AT).

- A failed start is recorded only over a match that is still `LAUNCHING`. Ending a game before
  turn 1 stops the worker, which also fails the start, and that failure must not overwrite the
  ended match.
- A worker message the server can't read is always logged as `WORKER_MESSAGE_UNREADABLE`. If it
  was a question, the start or the result (`NEEDED`), the match fails at once, because the game
  would otherwise wait for ever with nobody asked. Any other lost message is only logged, since
  the next board or search replaces it.

## Ktor restart

**A running match does not survive a server restart, by design.** The
worker is a child process whose pipes live only in the server's memory;
when the server exits there is nothing to reattach to (§6.157's second
branch). `MatchRecovery` runs at startup: every `LAUNCHING` or
`RUNNING` match becomes `FAILED_RUNTIME` with `failure_code
SERVER_RESTARTED`, its room is released, and no worker survives.
Observed on a real restart under a running match (P6-AZ).

**Spec 0056 — a stop says so first.** When the server is stopped with
games still being played (an update, a restart), Ktor's
`ApplicationStopPreparing` (raised before any connection closes) runs
`MatchRuntime.stopAll(tell)`: each game's players and spectators get
`SERVER_STOPPING` on the match socket, the match is written
`FAILED_RUNTIME` / `SERVER_RESTARTED` with no result, its room is given
back (the lobby's `MATCH` message carries the code), and only then is its
worker stopped. The page says "The server is being updated...", never a
result. `MatchRecovery` still cleans up whatever a hard kill leaves.

*(2026-12-06, a documentation check:)* **Spec 0146 — "Update coming".**
The hold (`admin/update/UpdateWaiting.kt`) is on when an administrator holds by
hand (Admin, Server and Checks), when the release check (`admin/update/ReleaseCheck.kt`)
finds a published release newer than this server, or when the server is
told to stop while games run. While it is on no new room opens and no new
game starts (`409 UPDATE_WAITING` from `RoomService.create` and
`POST /api/matches`, both inside `room/NewGames.kt`'s `admitting`), games
being played carry on, and a room with no game closes after 10 minutes
(`ROOM_CLOSED` reason `UPDATE_COMING`). It is held in memory, off at
start. **The stop waits for games first** (`match/live/ServerStopping.kt`
`prepareStop`, `waitForGames`): with games running, the hold goes on and
the server waits until they end or `PROXIC_STOP_WAIT_MINUTES` (120 by
default; 0 in tests and the local and CI stacks) passes, and only then
runs spec 0056's stop above. Docker allows a little longer
(`stop_grace_period: 2h5m` in both compose files; 30 seconds before spec
0146).

- A stopped game can't be replayed back to where it was: Forge draws from an unseeded random
  source, and an update may change Forge itself. So an update waits for games to end instead of
  trying to resume them (owner's choice).

## Abandon

`POST /api/matches/{id}/abandon`, **any participant** -- the trapped case
is exactly the one where somebody's browser is gone. `TERMINATED`, no
winner, so there is nothing to gain by abandoning a game you are
losing.

## Cleanup

- The worker is stopped on every end path; `MatchLauncherTest`
  proves the process is gone (mutation-tested).
- Two files per match: the worker's stderr log,
  `<dataRoot>/match-logs/<matchId>.log`, kept for diagnosis (§6.155), and
  the server's game record, `<dataRoot>/match-records/<matchId>.jsonl.gz`
  (PHASE_07 §7.56). Every hour `sweepGameFiles` (`RoomWiring.kt`) deletes
  the records last written more than `PROXIC_MATCH_RECORD_DAYS` ago (30),
  and, since spec 0246, the logs of the same age whose record is gone;
  never a game's being played. Each worker
  also makes an empty `proxic-custom-editions*` folder in `/tmp` and
  removes it once Forge has read it (`FORGE_WORKER_RUNTIME.md`); nothing
  else is created per match (§6.30).
- Card artwork is served from the pictures stored with each deck
  (imported, or put in Deck Depot from the Deck Builder); nothing is
  copied per match.
- The clean-ups of game records, engine logs and half-sent uploads delete by age only through
  `SweptFolder`; use it for any new one. The folder is named in code, never taken from data or a
  request; a link or Windows junction below the data folder is neither opened nor deleted; and a
  file whose name the clean-up does not know is left alone. The data folder itself may be a
  link.

## Measured (P6-AY, local stack, 2026-10-20)

Three matches at once: room setup to first question 12.9-13.9 s;
worker memory 824-940 MiB each (2.66 GiB for three); server 498 MiB;
19-21 CPU-seconds per worker to the first question.
