# 0128 — A player leaves before the first turn: "End the game" ends it with no winner

**Status:** **Approved by the owner 2026-11-29 (by prompt: Option B "No winner, like Abandon", plus the part common to both options: the away window comes to the front)**; built 2026-11-29 (As built, at the end). Phase 11, follows spec 0127. Canvas: `Proxic canvases/away-before-turn-one.html` (Option B and "Part of both options"); background: `Proxic canvases/phase11-last-questions.html` sections 1 and 2. *(2026-12-22, a documentation check: released in 1.77.0.)*
**Owner decisions** (2026-11-29, by prompt):

1. **Option B, "It ends with no winner, like Abandon match"**: before the first turn the away window's button reads **End the game** (no "You win"), and pressing it ends the game with nobody winning, nothing in the standings, and the room back. From turn 1 on nothing changes.
2. **The away window comes to the front** (both options): once the other player has been gone the full away time, the away window sits on top of the waiting player's own opening question (who plays first, keep or mulligan, put cards back), so End the game can be pressed without answering it first; Keep waiting puts that question back in front.

## Why (researched)

SOURCE as in EVID-001. Server paths are under `server/src/main/kotlin/net/barnflix/proxic/`.

- "End the game" (spec 0054) sends the away player's concession (`match/live/LiveMatch.kt` `endForAway`). Before the first turn the game refuses any concession (`GameHost.concede` answers `NOT_STARTED` while Forge's game stage is not Play: Forge's own client refuses a concession during the mulligan). Spec 0127 then told the player who pressed it, with "You can leave it from the game menu: Abandon match ends it with no winner." The owner's answer (2026-11-29): the waiting player must be able to end it, as in a started game, or they could wait for ever.
- §6.153: only the game names a winner. Arena cannot make Pat lose a game that has not started, so Option B ends it the way Abandon match does (`match/live/MatchEndings.kt` `abandoned`: `TERMINATED`, no result, the room given back), which names no winner.
- RUN (spec 0127's real-click game): RudeLeft's own opening window (`.gs-opening`) lay over the away window and took the click. The away window was in the table's top layer (`.bf-top`, z-index 15000), under the game windows (`.gs-opening` 17000, `.gs-win` 30000), which sit in the board's overlay.

## What a player notices

- Pat's connection drops while the opening hands are being chosen, and RudeLeft is looking at his own "Your opening hand" question. After the away time, the away window appears beside Pat's plate, in front of RudeLeft's question: "Pat has been gone one minute", "The game hasn't started, so ending it now means nobody wins.", **Keep waiting** and **End the game**.
- RudeLeft presses End the game (his question still unanswered). The window says "Ending the game." for a moment; then the game page closes and the lobby shows the card **The game ended with no winner** with "Pat left before it started, and the room is open again." The room is back, open, both still seated. Nothing goes into the Hall of Champions.
- Pat, if his lobby is still connected, sees at once: **The game was ended while you were away** with "It hadn't started, so nobody won, and the room is open again." If his page was closed, he sees the same card the next time a page of his connects (once).
- Keep waiting puts the away window away; RudeLeft's question is in front again.
- From turn 1 on, unchanged: "Ending the game counts as Pat conceding: you win." and **End the game. You win.**; a refusal of the game's (the game already over) still comes as spec 0127's report window.

## Scope

In:
1. **The ending** (`match/live/MatchDecisions.kt` `concedeRefused`, `match/live/MatchRuntime.kt` `routing`): a `WorkerEvent.ConcedeRefused` with `NOT_STARTED` for a seat in `LiveMatch.awayEnds` (a concession "End the game" sent) is no longer sent back as `AWAY_END_REFUSED`: `MatchDecisions`' `endBeforeStart` hands it to the runtime, which (on its own thread: the refusal arrives on the worker's pump thread, and stopping the worker waits) removes the live match, stops the worker and calls `MatchEndings.abandoned(match, awaySeat)`. The other reasons (`GAME_OVER`, `NO_SEAT`, `NO_GAME`) stay spec 0127's; a player's own concession refused stays `CONCEDE_REFUSED`.
2. **The record and the room** (`match/live/MatchEndings.kt` `abandoned`): as Abandon match: `TERMINATED` (from `LAUNCHING` or `RUNNING`), no result summary, no failure code, the room `OPEN` with both seated; a second ending says nothing. Before the first turn the worker is still starting (`MatchRuntime.beginBlocking` waits on `worker.start` until the first priority window), so stopping it makes that start fail: `MatchRecords.recordFailure` now writes `FAILED_STARTUP` only over `LAUNCHING`, and a start whose match already ended records and announces nothing (found on stack B: the first runs ended as "The game did not start"; the same race was there for Abandon match during the opening hands).
3. **Who is told** (`match/launch/MatchLaunch.kt` `MatchAnnouncer.matchChanged`, its new `awaySeat`; `lobby/LobbySocketHandler.kt` `LobbyService.matchChanged`): the lobby's `MATCH` message, per player: `status` `TERMINATED`, `failureCode` `AWAY_BEFORE_START` to the player left waiting and `ENDED_WHILE_AWAY` to the away player, and `awaySeat`. A player with no lobby connection at that moment is sent it on their next connect, once (`LobbyService.untold`, in memory: a server restart forgets it). Spectators: none before the first turn (spec 0067), and the spectator message is unchanged.
4. **The page's words** (`frontend/src/lobby.ts` `terminatedWords`, `AWAY_BEFORE_START`, `ENDED_WHILE_AWAY`): the notice card's words above, chosen by the code (PROTO-006); a late one for a different game never takes away the game this page is in.
5. **The away window** (`frontend/src/battlefield/AwayWindow.tsx` `started`, `match.ts` `awayEndText`, `GameScreen.tsx` `started`): before turn 1 (the board's `turn` is 0) the line and button above, and "Ending the game." once it is sent.
6. **The window order** (`GameScreen.tsx`, `game.css` `.gs-away-front`): the away window moves out of the table's top layer into its own layer in the board's overlay, after the game windows, placed as `.bf-top` is (the play area's top left, the same `--rail-scale`), with z-index 30001: above `.gs-opening` and `.gs-win`. No other window's layer or order changes. It applies from turn 1 on too: it is the same window, shown only when the other player has been gone the full away time.
7. **Docs**: `MATCH_PROTOCOL.md` (`AWAY_END_REFUSED`), `LOBBY_PROTOCOL.md` (`MATCH`), `MATCH_RUNTIME.md` (the state diagram's note); spec 0127's doc notes that this spec supersedes its `NOT_STARTED` case.

Out (and why):
- **Making it a win** (Option A, finishing Pat's opening for him so he can concede): not chosen by the owner.
- **A player's own Concede before the first turn**: unchanged (`CONCEDE_REFUSED` `NOT_STARTED`, "Before that, Abandon ends it with no winner."); Abandon match is already theirs to press.
- **Keeping the "told on return" across a server restart**: not built; the game is over and the room back either way. Trigger: an owner report of an away player who came back and was not told.

## Rules and boundaries

- **§6.153 / ARCH-002**: no winner is named by Arena; the game's own refusal (`NOT_STARTED`) is what decides that the game has not started; nothing in the standings (`TERMINATED` has no result).
- **HID**: the away seat and the reason are public (who is at the table, that the game has not started). Nothing of either player's hand or choices is sent.
- **Player words** (`PLAYER_WORDS.md`): no dashes, no code words, no "Forge"; `scripts/check-wording.py --source` passes.
- **PROTO-006**: the page decides by `failureCode`, never by words; tests find the window by role and name.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0128-A | "End the game" refused with `NOT_STARTED` ends the game for the away seat (nothing sent back to anybody); `GAME_OVER` and `NO_SEAT` keep spec 0127's routing; a player's own refused concession ends nothing | `MatchDecisionsTest` "End the game before the first turn ends the game with no winner", "a refused away ending goes to the player who pressed End the game", "your own concession before the first turn ends nothing" |
| F-0128-B | The ending is an abandon: `TERMINATED`, no summary, no failure, the room `OPEN` with both seated, announced with the away seat; a second ending says nothing; the failed start that follows does not write over it | `AwayEndBeforeStart0128Test` |
| F-0128-C | Each player's lobby hears their own side (`AWAY_BEFORE_START` / `ENDED_WHILE_AWAY`, `awaySeat`, no result); the away player with no connection hears it on the next connect, once | `AwayBeforeStart0128Test` |
| F-0128-D | The page's words for each side; a late one keeps a different game; Abandon match's words unchanged | `lobby0128.test.ts` |
| F-0128-E | On the real game screen: before turn 1 the line, **End the game**, no "You win", "Ending the game." once sent; from turn 1 unchanged; the away window in its own layer after the opening window and above it (`.gs-away-front` z-index over `.gs-win` and `.gs-opening`), End the game pressable with the question unanswered, Keep waiting puts it away | `awayPregame0128screen.test.tsx` |
| F-0128-F | Real-click game (TEST-012): Pat's page closes while RudeLeft's own opening question is up; the away window comes in front with the words; RudeLeft clicks End the game without answering; both players are told, no result, the room is back; the stills looked at | `e2e/match-away-before-start.spec.ts` (runs where the server's away time is one minute, `PROXIC_AWAY_MINUTES=1`; skipped on CI's default ten) |

## Amendments

None.

## As built

Built 2026-11-29 on `p11-away-pregame` (from b8446264).

**Server (SOURCE).** `MatchDecisions` takes `endBeforeStart` and its `concedeRefused` (split out of `handle`, which reached detekt's complexity ceiling) hands a `NOT_STARTED` for a seat in `awayEnds` to it; `MatchRuntime.routing` runs it on a thread of its own (`live.remove`, `worker.stop`, `MatchEndings.abandoned(match, awaySeat)`). `MatchEndings.abandoned` takes `awaySeat` and passes it through `giveTheRoomBack` to `MatchAnnouncer.matchChanged`'s new `awaySeat` (a four-argument abstract method with a three-argument default overload, so the fun interface's lambdas stay one-liners; a new `LobbyService` method would have passed detekt's function ceiling). `LobbyService.matchChanged` words each player's side and keeps it in `untold` for a player with no connection; `open` sends it once. `MatchRecords.recordFailure` only over `LAUNCHING`, returning whether it wrote; `beginBlocking`'s failed start stops there when it did not.

**Page (SOURCE).** `lobby.ts` `terminatedWords` with `AWAY_BEFORE_START` / `ENDED_WHILE_AWAY`; `AwayWindow` `started`; `awayEndText(..., started)`; `GameScreen` `started` (`game.board.turn > 0`) and the away window in `.gs-away-front` after `gameWindow` in the board's overlay (`game.css` `.gs-away-front`, z-index 30001).

**Words shown (RUN, read off the stills).** RudeLeft's away window before turn 1: "Pat has been gone one minute", "The game hasn't started, so ending it now means nobody wins.", Keep waiting, End the game (once sent: "Ending the game."). RudeLeft afterwards: "The game ended with no winner" / "Pat left before it started, and the room is open again." Pat: "The game was ended while you were away" / "It hadn't started, so nobody won, and the room is open again." `scripts/check-wording.py --source`: 0 hits.

**Tests and bites (RUN, TEST-004).** `MatchDecisionsTest` (two new, one changed), `AwayEndBeforeStart0128Test`, `AwayBeforeStart0128Test`, `lobby0128.test.ts` (four), `awayPregame0128screen.test.tsx` (three); `MatchLauncherTest` and `UpdateWaitsForGamesTest` lambdas take the fourth argument. Bites, each put back after: the `NOT_STARTED` branch off (F-0128-A failed); `abandoned` not passing `awaySeat` (F-0128-B failed); `recordFailure` over any status (F-0128-B failed); no `untold`, one code for both sides, `untold` not taken off on connect (F-0128-C failed, each); the page's `ENDED_WHILE_AWAY` words off, `AWAY_BEFORE_START` words off, the late-message guard off (F-0128-D failed, each); `GameScreen` not passing `started` (two F-0128-E tests failed); `awayEndText` ignoring `started` (one failed); `.gs-away-front` at z-index 15000 (one failed); the away window back in a `.bf-top` layer (one failed).

**Real-click game (RUN, TEST-011, TEST-012).** `e2e/match-away-before-start.spec.ts` on stack B (127.0.0.1:8081, built from this branch with `PROXIC_AWAY_MINUTES=1`). Run 1: everything up to Pat's return passed (the away window in front, the click without answering, RudeLeft's card), but the test reloaded Pat's page after sign-in, so the once-only card went to the first page (a test fault; the test no longer reloads). Run 2 failed: RudeLeft saw "The game did not start": the failed start had written `FAILED_STARTUP` over `TERMINATED` and announced it (fixed above). Run 3 and run 4 passed (1.2 min each): Pat answered his opening questions until RudeLeft was asked "Your opening hand"; Pat's page closed; the away window came at one minute in front of RudeLeft's question; the real click on End the game landed with the question unanswered; RudeLeft's lobby showed the card, the room open with both seated, no result, `/api/matches/current` empty; Pat, signing in again, saw his card. Server log: "TERMINATED before the first turn, seat 2 away (spec 0128)" then "the start stopped; the match had already ended". Stills looked at (`frontend/test-results/seen/`): `0128-away-before-turn-one.png` (the away window at the top right, above the opening hand's dark backdrop and in front of it, "END THE GAME" and "KEEP WAITING", the hand's Keep these seven / Mulligan under it, the rail "Before the game" and "Connection dropped"); `0128-ended-no-winner.png` (RudeLeft's lobby, the card top right, RudeLeft's room "Choosing decks", Pat seated); `0128-pat-back.png` (Pat's lobby, his card, the same room). On CI the server runs the default ten minutes, so the test starts the game and then skips itself.
