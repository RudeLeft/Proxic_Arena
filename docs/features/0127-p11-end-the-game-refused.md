# 0127 — "End the game" refused by the game: the player who pressed it is told

**Status:** **Approved by the owner 2026-11-29 (by prompt: "Fix it now (Recommended)")**; built 2026-11-29 (As built, at the end). Phase 11, found by the documentation audit's pass 14. Canvas: `Proxic canvases/end-the-game-refused.html`, Option A. *(2026-12-22, a documentation check: released in 1.77.0.)*
**Owner decisions** (2026-11-29, by prompt):

1. **"Fix it now"** (Option A): a refused ending goes to the player who pressed the button, in the standard report window, and the button comes back so they can leave the game another way. The exact words are checked against the player-words rules when built.

## Why (researched)

SOURCE as in EVID-001. Server paths are under `server/src/main/kotlin/net/barnflix/proxic/match/`.

- "End the game" (spec 0054, spec 0120) is the away player's concession: `LiveMatch.kt` `endForAway` sends the worker a `CONCEDE` for the OTHER seat, and `MatchSocket.kt` answers the player who pressed it `AWAY_END_ACCEPTED` at once (`awayEndMessage`).
- The worker can still refuse that concession: `GameHost.concede` says `NOT_STARTED` while the opening hands are being chosen (Forge's own client refuses a concession during the mulligan) and `GAME_OVER` once the game is over (`NO_SEAT` if the seat is not found). `MatchWorker.onError` raises `WorkerEvent.ConcedeRefused(seat, reason)` for the conceding seat.
- `MatchDecisions.kt` sent every such refusal to the user in `event.seat`: for an away-ending, the away player, whose page is closed. The player who pressed the button was told it went through and then waited on a game that never ended.

## What a player notices

- Pat's connection drops while both players are still choosing their opening hands. After the away time RudeLeft presses **End the game. You win.** The game refuses it. RudeLeft now sees the standard report window, with the game's shield as the medallion: **THE GAME · END THE GAME**, "The game couldn't be ended yet.", and under it "The game hasn't started yet, so it can't be ended for Pat. You can leave it from the game menu: Abandon match ends it with no winner." End the game is pressable again in the away window. Close puts the report window away. Pat is told nothing.
- If the game was already over when it arrived, the window says "The game is already over." (no second line). Once the result is on the screen, the window is not shown: the result already says it.
- Any other refusal by the game (the seat not found): "The game couldn't be ended." and "You can leave it from the game menu: Abandon match ends it with no winner."
- Unchanged: the server's own refusals (Pat is back or not gone long enough, the game unreachable) still show inside the away window, as today; a player's own concession refused still goes to that player, in the game menu, as today.

## Scope

In:
1. **Who asked** (`LiveMatch.kt`): `LiveMatch.awayEnds`, the conceding seat to the user who pressed End the game. `endForAway` records it before it sends the concession (a refusal can come back at once) and takes it off again if the send failed (`UNREACHABLE`). `concede` (a player's own concession) takes their seat's entry off, so its refusal is theirs. The match's end drops the rest with the `LiveMatch`.
2. **The routing** (`MatchDecisions.kt`, `WorkerEvent.ConcedeRefused`): when the seat has an entry, it is taken off and the refusal goes to that user as `AWAY_END_REFUSED` with the game's reason (`awayEndMessage`, sent through `DecisionAnnouncer.deliver`: the hub sends it as it is); otherwise to the seat's own user as `CONCEDE_REFUSED`, as before.
3. **The window** (`frontend/src/match.ts` `awayEndReport`, `battlefield/GameScreen.tsx`): for the game's reasons (`NOT_STARTED`, `GAME_OVER`, `NO_SEAT`, `NO_GAME`) the page builds a report of the game's own (`byWords` "The game", the 0124 shield) and shows it in the standard report window (`RevealTray`), in the report window's place; a worker report waits behind it until it is closed. Close is the page's own (no `REPORTS_CLOSED` is sent). `awayEndText` gives no away-window note for those reasons, and the button is enabled again (`awayEnd` is no longer `SENT`). Not for a spectator, and not once the result is shown.
4. **Docs**: `MATCH_PROTOCOL.md` (`AWAY_END_REFUSED`'s later use).

Out (and why):
- **Ending the game anyway at the opening hands**: Forge refuses a concession before the game proper starts, and Abandon match is the way out of a game that has not begun (`GameHost.concede`); Arena does not overrule the game (ARCH-002).
- **The away player**: nothing new is sent to them, ever (owner: "Never tell the away player anything new").

## Rules and boundaries

- **HID**: the refusal's reason is the game's public state (not started, over); it goes to one of the two players, the one who asked. Nothing about the away player's hand or choices is sent.
- **Player words** (`PLAYER_WORDS.md`): no dashes, no code words, no "Forge"; `scripts/check-wording.py --source` passes.
- **Report windows, not pills**: the standard report window with the game's medallion, as spec 0124's ante window.
- **PROTO-006**: the page decides by the reason code, never by words; tests find the window by its role and name.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0127-A | An away-ending refused (`NOT_STARTED`) goes to the player who pressed End the game as `AWAY_END_REFUSED`, nobody else; answered once, the next refusal for that seat is its own again | `MatchDecisionsTest` "a refused away ending goes to the player who pressed End the game" |
| F-0127-B | A player's own concession refused still goes to that player as `CONCEDE_REFUSED` | `MatchDecisionsTest` "a refused concession of your own still comes to you" |
| F-0127-C | The away player conceding after the ending was sent takes the refusal back | `MatchDecisionsTest` "the away player's own concession takes the refusal back" |
| F-0127-D | The accepted path is unchanged (null, the other seat concedes) and records who asked; a send that failed records nothing | `LiveMatchTest` "the player left waiting ends the game ..." |
| F-0127-E | On the real game screen: `NOT_STARTED` shows the report window with the shield and the words, End the game back, no away-window note, Close puts it away and sends nothing; `GAME_OVER` its words; `NOT_AWAY` stays in the away window; a refused own concession is not this window | `endRefused0127screen.test.tsx` |
| F-0127-F | Real-click game (TEST-012): Pat's page closes at the opening hands, RudeLeft presses End the game after the away time, the window appears with the words and End the game is enabled; the still looked at | `e2e/match-away-end-refused.spec.ts` (runs where the server's away time is one minute, `PROXIC_AWAY_MINUTES=1`; skipped on CI's default ten) |

## Amendments

None.

**Superseded in part by spec 0128** (owner 2026-11-29, by prompt, Option B): the `NOT_STARTED` case. "End the game" before the first turn now ends the game with no winner, as Abandon match does, instead of this refusal window; the away window comes in front of the player's own opening question. F-0127-A now uses `GAME_OVER`, and F-0127-F's real-click game (`match-away-end-refused.spec.ts`) was replaced by 0128's (`match-away-before-start.spec.ts`). The `GAME_OVER`, `NO_SEAT` and `NO_GAME` handling here is unchanged; the page still words `NOT_STARTED` (`awayEndReport`), which the server no longer sends for an away ending. *(2026-12-07, maintenance after the documentation audit, owner-approved by prompt: the page's `NOT_STARTED` wording in `awayEndReport` is removed: the server never sends `AWAY_END_REFUSED` with it since spec 0128 (`MatchDecisions.concedeRefused` ends the game instead).)*

## As built

Built 2026-11-29 on `p11-end-refused` (from 59d2cbff).

**Server (SOURCE).** `LiveMatch.awayEnds` (seat to the user who pressed End the game): written by `endForAway` before the send and taken off if the send failed; taken off by `concede` for the conceding player's own seat. `MatchDecisions.handle`, `WorkerEvent.ConcedeRefused`: an entry for the seat is taken off and the refusal goes to that user as `awayEndMessage(reason)` through `DecisionAnnouncer.deliver` (the hub sends it as it is; a new announcer method would have passed detekt's function ceiling on `DecisionAnnouncer` and `MatchHub`); with no entry, `concedeRefused` to the seat's own user as before.

**Page (SOURCE).** `match.ts` `awayEndReport` (the words above, the report keyed `away-end:<reason>`), `awayEndText` (no away-window note for those reasons); `GameScreen` shows it through `RevealTray` in the report window's place while it is open and the result is not shown, never for a spectator; Close clears `awayEnd`.

**Tests and bites (RUN, TEST-004).** `MatchDecisionsTest` (three new tests), `LiveMatchTest` (the away-ending test extended), `endRefused0127screen.test.tsx` (four tests). Bites, each put back after: the routing ignoring `awayEnds` (F-0127-A failed); `concede` not taking the entry off (F-0127-C failed); `endForAway` keeping the entry after a failed send (F-0127-D failed); `awayEndReport` always null (two page tests failed); `GameScreen` never showing it (two failed); `awayEndText` still giving its note (one failed). `scripts/check-wording.py --source`: 0 hits.

**Real-click game (RUN, TEST-011, TEST-012).** `e2e/match-away-end-refused.spec.ts` passed on stack B (127.0.0.1:8081, built from this branch with `PROXIC_AWAY_MINUTES=1`), 1.2 min: RudeLeft answered his own opening question, Pat's page closed while Pat's opening question waited, the away window came at one minute, the click on End the game brought the report window with the words above and the game's shield, End the game enabled again, Close put it away. The still looked at (`test-results/seen/0127-end-refused.png`): the report window above the hand, "THE GAME · END THE GAME", "The game couldn't be ended yet." and the second line on one line at 1920x1080; the away window beside Pat's plate with End the game pressable; the rail "Before the game". Not bitten on the stack (the unit bites cover the routing). On CI the server runs the default ten minutes, so the test starts the game and then skips itself.

**Found on the way (not changed here).** The first run failed: RudeLeft was himself being asked who plays first, and that opening window (`.gs-opening`) lay over the away window, so End the game could not be clicked (Playwright: "subtree intercepts pointer events"). A player still at his own opening question when the other has been away the full away time cannot press End the game until he answers it. The test now answers RudeLeft's opening questions first. Trigger to revisit: an owner report of an End the game button that cannot be pressed.
