# Match runtime

How a prepared room becomes a running Forge game, and how it stops. The code is `server/.../match/`; where it and this file disagree,
the code is right and this file is the bug.

Related: `MATCH_PROTOCOL.md` (the wire), `FORGE_WORKER_RUNTIME.md` (the process), `MATCH_SETUP_CONTRACT.md` (the frozen setup a match
is made from).

---

## Launch transaction

`POST /api/matches` with `{setupId}`, host only (`MatchLauncher`).

**One transaction, one conditional update.** Inside it, in order:

1. Load and lock the setup and its room. A setup that does not exist is `SETUP_NOT_FOUND`.
2. Only the room's host may launch (`403 MATCH_HOST_REQUIRED`), asked before anything else so a non-host does not learn whether a setup
   is launchable.
3. With **Update coming** on, `UPDATE_WAITING` (below), before the claim, so the setup is kept.
4. A setup already consumed is `MATCH_ALREADY_LAUNCHED`; one no longer `READY`, or a room no longer `READY_FOR_MATCH`, is
   `SETUP_NOT_READY`.
5. Revalidate: the preset is still offered, every account is still active, every seat's deck still exists and is still usable by that
   player (`LAUNCH_REVALIDATION_FAILED`). A seat's failure names the seat and which of the three it is ("Pat's deck is gone"), never the
   detail behind it. A withdrawn preset or an empty setup names no seat, and nor does the last check, 16 games on
   already (`MOST_GAMES`): the same code, and the setup is kept.
6. **Claim the setup**: `READY → CONSUMED`, and continue only if that update changed a row. Reading the status and then updating is the
   race this avoids: two concurrent launches create exactly one match. The loser is told `MATCH_ALREADY_LAUNCHED`, not "not found".
7. Insert `match` in `LAUNCHING` and one `match_participant` per seat, with a copy of each seat's deck name, deck version, colours and
   display name. The setup's own seats are deleted, so a played deck can still be deleted.
8. Room `READY_FOR_MATCH → IN_MATCH`.

Starting Forge is **not** in the transaction. A game takes seconds to start (about 13 s measured, below). Holding a row lock across a
process start would let the launch race be decided by whoever's Forge loaded faster, and an HTTP request that waited could be cut off by
Cloudflare at 100 s. The route returns once the match exists; `MatchRuntime` starts the worker on its own thread, and both players are
told over their lobby sockets. The server gives up on a start after 60 s without the worker's first message
(`WORKER_UNREACHABLE`), and after that only on 180 s of silence with nobody being asked (a player's mulligan
does not count, `FORGE_WORKER_RUNTIME.md`), so a start has no overall ceiling.

## Lifecycle

```text
LAUNCHING ──worker running──▶ RUNNING ──Forge result──▶ ENDED
    │                            │
    │ start failed               ├─worker died / unanswerable──▶ FAILED_RUNTIME
    ▼                            ├─server restarted───────────▶ FAILED_RUNTIME (SERVER_RESTARTED)
FAILED_STARTUP                   └─a participant abandoned────▶ TERMINATED
```

- Abandon is accepted from `LAUNCHING` too (also `TERMINATED`).
- A concession and "End the game" are Forge results: `ENDED`. Except "End the game" before the first turn: the game refuses it
  (`NOT_STARTED`), and the match then ends as Abandon does, `TERMINATED` with no winner (`MatchDecisions`, `concedeRefused`).
- The `match.status` CHECK enforces the statuses. `ENDED` is the only one with a Forge result; the others record **no winner**. A late
  failure cannot overwrite a real result.

## Room `IN_MATCH`

While a match is `LAUNCHING` or `RUNNING` its room is `IN_MATCH`:

- no lobby action can change it: leaving, closing, readying, un-readying and preparing are refused. The match ends through the game: its
  own end, a concession, "End the game" for a player gone as long as the away setting, or "Abandon Game". Or an administrator closes the
  room from the Admin page, which abandons the match first (`ROOM_CLOSED` reason `CLOSED_BY_ADMIN`);
- it is still the players' room: a refreshed page is given it back, and neither player can host or join another room
  (`RoomStore.activeRoomOf(includeInMatch = true)`);
- deck-access changes do **not** touch it: the match was built from the decks as they were.

When the match stops, for any reason, the room goes back to **OPEN with both players still seated and readiness cleared** (owner's
choice). It does not close.

## Participant mapping

Seat N in the room is seat N in the match, the Nth registered Forge player, and the seat number in every snapshot, question and answer.
`match_participant (match_id, user_id)` is the primary key and `(match_id, seat_number)` is unique. A WebSocket answer is attributed to
the seat of the **authenticated** user who sent it; nothing in the message names a seat. Under Mindslaver the controlling player answers
the controlled player's questions: Forge decides who acts, and the worker routes by `authorisedSeat`.

## Game epoch

Karn Liberated restarts the game inside the same match. The match id, participants and processes are unchanged; `gameEpoch` goes from 1
to 2 on every snapshot and question. Decision ids keep rising, so no answer from game 1 can be accepted in game 2.

## Normal end

Forge reports a result. The worker publishes final snapshots to every registered player, then `GAME_ENDED` with the winning seat and, for
an alternate win, Forge's own reason (Felidar Sovereign, Laboratory Maniac). The server then:

1. records, in one transaction (`MatchRecords.recordEnded`): `ENDED`, `result_summary`, `ended_at`, `loss_reason` (Forge's reason the
   loser lost) and one `match_player_numbers` row per player. Those are the game's numbers, counted from one seat's boards by
   `match/records/GameNumbers.kt`, and all public; among them the turns each player attacked in, the most creatures that died at once,
   the lands on the battlefield at the end and the most basic land types at once. A failed or abandoned game saves no numbers;
2. stops the worker (`destroyForcibly`, up to 10 s);
3. releases the room and tells both players.

Both pages show the result over the final board, which stays visible: the winner's picture, "Victory" or "Pat Won", and why and
when ("Pat conceded on turn 9.") (`gameOverWords` in `frontend/src/battlefield/plate/stops.ts`, `frontend/src/battlefield/windows/ResultBanner.tsx`). Only when the page
has no board to read the result from does a sentence stand under "Game over" instead (`endingWords`).

**Play Again** on that screen is the room's own ready and start (`frontend/src/match/playAgain.ts`): the room is open again with both
decks still chosen. Against the computer the next game starts at once. With a person each presses it, the other being told, and the
host's page starts the game once both are ready.

## Runtime failure

The worker's stdout ending or the process dying raises `WorkerEvent.Stopped`. A match that can no longer be answered ends with the
worker's own `GAME_ENDED` result `FAILED`. Either way: `FAILED_RUNTIME`, no winner, the room released, and both players told "Something
went wrong, so this game has no winner. The admins have the details." (`FAILED_WORDS`, `frontend/src/match/resultWords.ts`). Other
matches are untouched: one match per process.

A start that fails records `FAILED_STARTUP` with a code and gives the room back. The codes: `WORKER_UNCONFIGURED`, `WORKER_MISSING`,
`WORKER_UNREACHABLE`, `WORKER_INCOMPATIBLE`, `GAME_START_TIMEOUT`, `WORKER_MESSAGE_UNREADABLE`, `DECK_UNAVAILABLE`, or the worker's own,
such as `GAME_START_FAILED` and `DECK_UNRESOLVED`.

- A failed start is recorded only over a match that is still `LAUNCHING`. Ending a game before turn 1 stops the worker, which also fails
  the start, and that failure must not overwrite the ended match.
- A worker message the server can't read is always logged as `WORKER_MESSAGE_UNREADABLE`. If it was a question, the start or the result
  (`NEEDED`), the match fails at once, because the game would otherwise wait for ever with nobody asked. Any other lost message is only
  logged, since the next board or search replaces it.

## Server restart

**A running match does not survive a server restart, by design.** The worker is a child process whose pipes live only in the server's
memory; when the server exits there is nothing to reattach to. `MatchRecovery` runs at startup: every `LAUNCHING` or `RUNNING` match
becomes `FAILED_RUNTIME` with `failure_code SERVER_RESTARTED`, and its room is released.

**A stop says so first.** When the server is stopped with games still being played, Ktor's `ApplicationStopPreparing` (raised before any
connection closes) runs `MatchRuntime.stopAll(tell)`, in this order:

1. each game's players and spectators get `SERVER_STOPPING` on the match socket;
2. the match is written `FAILED_RUNTIME` / `SERVER_RESTARTED` with no result;
3. its room is given back (the lobby's `MATCH` message carries the code);
4. only then is its worker stopped.

The page says "The server is being updated...", never a result. `MatchRecovery` still cleans up whatever a hard kill leaves.

**"Update coming".** The hold (`admin/update/UpdateWaiting.kt`) is on when an administrator holds by hand (Admin, Server and Checks), when
the release check (`admin/update/ReleaseCheck.kt`) finds a published release newer than this server, or when the server is told to stop
while games run. While it is on:

- no new room opens and no new game starts (`409 UPDATE_WAITING` from `RoomService.create` and `POST /api/matches`, both inside
  `room/NewGames.kt`'s `admitting`);
- games being played carry on;
- a room with no game closes after 10 minutes (`ROOM_CLOSED` reason `UPDATE_COMING`).

It is held in memory and is off at start.

**The stop waits for games first** (`match/live/ServerStopping.kt`, `prepareStop`, `waitForGames`). With games running, the hold goes on
and the server waits until they end or `PROXIC_STOP_WAIT_MINUTES` (120 by default; 0 in tests and the local and CI stacks) passes, and
only then runs the stop above. Docker must allow a little longer: `stop_grace_period: 2h5m` in `docker-compose.yml` and
`docker-compose.unraid.yml`.

- A stopped game can't be replayed back to where it was: Forge draws from an unseeded random source, and an update may change Forge
  itself. So an update waits for games to end instead of trying to resume them (owner's choice).

## Abandon

`POST /api/matches/{id}/abandon`, **any participant**: the trapped case is exactly the one where somebody's browser is gone. The match
ends `TERMINATED`, with no winner.

- Before the first turn, or with no worker behind the match any more, it ends at once.
- Once the game is being played it takes **both players** (Decision 186), so nobody leaves a loss without a result (`AbandonAsk.kt`). The
  first press asks: `202`, and `ABANDON_ASKED` to both. The other player's own press ends the game; `POST /api/matches/{id}/play-on` keeps
  it going, and the asker is told (`ABANDON_DECLINED`) and may ask again on another turn (`409 ABANDON_REFUSED` before then).
- With no answer for 2 minutes the asker's next press ends it, so a stuck game or a player who left never traps anyone.
- An administrator's end (the Admin page) asks nobody.

## Cleanup

- The worker is stopped on every end path; `MatchLauncherTest` proves the process is gone.
- There are two files per match: the worker's stderr log, `<dataRoot>/match-logs/<matchId>.log`, kept for diagnosis, and the server's
  game record, `<dataRoot>/match-records/<matchId>.jsonl.gz`. Every hour `sweepGameFiles` (`RoomWiring.kt`) deletes the records last
  written more than `PROXIC_MATCH_RECORD_DAYS` ago (30), and the logs of the same age whose record is gone; never those of a game being
  played.
- Each worker also makes an empty `proxic-custom-editions*` folder in `/tmp` and removes it once Forge has read it
  (`FORGE_WORKER_RUNTIME.md`). Nothing else is created per match.
- Card artwork is served from the pictures stored with each deck (imported, or put in Deck Depot from the Deck Builder); nothing is
  copied per match.
- The clean-ups of game records, engine logs and half-sent uploads delete by age only through `SweptFolder`; use it for any new one. The
  folder is named in code, never taken from data or a request; a link or Windows junction below the data folder is neither opened nor
  deleted; and a file whose name the clean-up does not know is left alone. The data folder itself may be a link.

## Measured

Three matches at once on the local stack: room setup to first question 12.9-13.9 s; worker memory 824-940 MiB each (2.66 GiB for three);
server 498 MiB; 19-21 CPU-seconds per worker to the first question. `FORGE_WORKER_RUNTIME.md` says on which versions.
