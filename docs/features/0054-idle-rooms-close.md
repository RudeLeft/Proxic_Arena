# 0054 — Idle rooms close; a player left waiting can end the game

**Status:** Done in 1.37.0 (approved and built 2026-11-03)
**Owner note** (2026-11-03): "I don't want people creating a bunch of rooms
then sitting on them." Players open a room in the lobby and keep it open
without inviting anyone, or invite someone and never start the game. The
owner asked for the timeouts to tell apart a room waiting in the lobby from
a game on the battlefield, and approved the plan at
https://claude.ai/artifact/QuCnRBnip1cnPWtGMqfKn5 with the answers below.

## Two places, two sets of rules

- **A room in the lobby:** from "Create room" until the battlefield opens,
  and again after a game ends. Host alone, an invitation waiting, a guest
  joined, decks being picked, readying up.
- **A game on the battlefield:** from the moment the battlefield opens until
  someone wins, concedes or the game is ended. Room limits never run here.

## Rooms in the lobby

Something happening is: joining, leaving, inviting, changing settings,
picking a deck, readying, **chatting in the room**, or pressing **Keep it
open**. A socket left open is not.

| When | Limit | What happens |
|---|---|---|
| The host is alone in the room (an invitation may be waiting) | **30 minutes** with nothing happening | The room closes; a waiting invitation ends with it. |
| A second player is in the room | **2 hours** with nothing happening | The room closes; both are told why. |
| The host has been offline | **10 minutes** | The room closes even if the guest is still in it: "The host went offline, so the room closed." A refresh or a short drop does not lose it. |
| The guest has been offline | **10 minutes** | The guest is taken out of the room; the host keeps it (a host-alone room again: 30 minutes). |
| 5 minutes before an idle close | warning | Everyone in the room sees "This room closes in 5 minutes" and **Keep it open**, which counts as something happening. (The host-offline close is not warned: only the host coming back keeps the room.) |
| A game ends | fresh clock | The room is back in the lobby and its clock starts from zero. |

What the people in a closed room are told:
- idle: "This room closed after 30 minutes with nothing happening." (or
  "2 hours")
- host offline: "The host went offline, so the room closed."
- guest removed: "You were away for 10 minutes, so you left the room."

*(2026-12-06, a documentation check: spec 0114, bc685f23, writes counts of one to ten as words: "You were away for ten minutes, so you left the room.", "This room closed after two hours with nothing happening.", and the warning "This room closes in five minutes because nothing has happened.", `lobby.ts` `idleWords`, `LobbyPage.tsx`.)*

## Games on the battlefield

- **No game ends on its own** (owner: "Don't end games"). A game with both
  players gone stays until someone comes back, wins, concedes or presses
  Abandon, as today.
- **A player left waiting can end it.** When the other player has been
  offline for **10 minutes**, the player still at the table sees "Pat has
  been gone 10 minutes" with **Keep waiting** and **End the game**. Ending
  it **counts as a win** for the player who stayed (owner: fair to the
  player who stayed): it is the other player's concession, made through
  the game's own concede, so the winner is still the game's. If the other
  player comes back first, the choice goes away.
  *(2026-12-06, a documentation check: before the first turn begins, End the game ends the game with nobody winning, spec 0128, f7e11475, `AwayWindow.tsx` `started`.)*
- **No time limit on answering.** A player thinking for a long time is
  allowed; a game clock would be its own feature.

## Rules and boundaries

- **Replaces owner decision D4** (rooms expire after 24 hours idle, "long
  enough that an interrupted evening survives the night";
  `ROOM_LIFETIME`, PHASE_05 §5.124): the limits above take its place.
- **One deliberate exception to "a disconnect never concedes"** (PHASE_06
  §6.111, MATCH_PROTOCOL): the game still never concedes by itself; only
  the player left at the table can, after 10 minutes, and only for the
  game as a whole.
- **Offline** means the lobby has no connection from that player (every
  tab closed or dropped), as the lobby's presence already knows; "away"
  (a tab idle, spec 0009) is not offline.
- **The limits are server settings** (30 min, 2 h, 10 min, 5 min warning),
  so they can be changed on the server without a release.
- **Checked every minute**, instead of the hourly sweep, so the times are
  accurate to about a minute.
- The **admin rooms page** shows each room's clock: "closes in 12 min".
- No database change beyond what the sweep needs to know (when a member
  went offline, when a warning was sent); the room's `last_activity_at`
  already exists.

## Proof

- Server tests with a fake clock for every row of both tables, including
  the warning timing, Keep it open, chat counting, the fresh clock after a
  game, and a game never being touched by a room limit.
- Real browser tests: a host-alone room warned and closed; Keep it open
  keeping it; a host going offline closing the room for the guest; a
  guest going offline being removed; a player left waiting ending the game
  and the win being recorded.

## As built

- "Chatting in the room" is a lobby chat line from one of the room's
  members (there is no chat inside a room); it moves the room's clock at
  most once a minute. Sending an invitation moves it too (fixed
  2026-11-04: at first it did not, `InvitationGraceTest`).
- A room back in the lobby after a game starts a fresh clock (fixed
  2026-11-04: it was counted from the game's start, so a room back from
  a two-hour game closed at the next sweep; `RoomMaintenanceTest`). A
  room a server restart gives back gets one too (fixed the same day,
  `MatchLauncherTest`).
- The admin rooms page writes the clock short: "closes in 12m" (and
  "closes in 2h").
- The lobby's wording says "10 minutes" for being away; the server goes
  by its setting (`PROXIC_AWAY_MINUTES`), so in the lobby a changed setting
  changes when things happen, not the words.
- In a game, "End the game" is offered after the server's setting, and
  says it ("Pat has been gone 20 minutes"): the game's greeting carries it
  (`MATCH_HELLO.awayMinutes`). Fixed 2026-11-04 (owner): the page had a
  fixed 10 minutes, so with the setting at 20 its offer was refused until
  20 (`MatchHelloTest`, `match.test.ts`). The refusal says the setting
  too: "Pat is back, or hasn't been gone 20 minutes yet."
- Seen on the real local game with short settings (6 minutes, warning 5,
  away 1): the warning and Keep it open; a host closing the browser and
  the guest told "The host went offline, so the room closed"; in a game,
  the panel offered, End the game refused while Pat was really there, and
  taken once Pat was really gone: "You won · Pat conceded".
- The real-browser checks were run by hand (they need the short settings
  and real waiting); the committed proof is the server tests with a clock
  (`RoomMaintenanceTest`, `LiveMatchTest`) and the page's unit tests.

*As of 2026-11-18 (a documentation check):* since Phase 9 W-26 (2026-11-05)
the offer is a game window beside the other player's plate, its plate
reads "Away" from the moment they drop, and the button reads "End the game
· you win"; a committed browser test now covers the window, Keep waiting
and Peek with the away time sent as 1 minute (`match-away.spec.ts`).
Ending the game itself is still proven only by the server tests above
(code: frontend/e2e/match-away.spec.ts, its header and the test "an away player: Away on their plate, then a window beside it with Keep waiting, End the game and Peek",
frontend/src/battlefield/AwayWindow.tsx).
*(2026-12-06, a documentation check: the button now reads "End the game. You win." (spec 0113, 47c89bba) and only "End the game" before the first turn (spec 0128, f7e11475); the title says the minutes as words, "Pat has been gone ten minutes" (spec 0113 too), `AwayWindow.tsx`.)*

*2026-11-27 (spec 0120, owner D8, PHASE-002 amendment for the owner):* in a
game, "away" now counts from the GAME connection, not the lobby's presence.
A player whose game connection drops pauses the game (spec 0120), and "End
the game · you win" is offered 10 minutes after that drop, or sooner once
the player's pauses this game add up to 10 minutes (the budget). The server
says when (`MATCH_PAUSED`'s `awayAt`) and checks it (`LiveMatch.endForAway`
reads `SeatLinks.awayAt`); the page no longer reads the lobby for it. Until
then the plate reads "Dropped" for the first minute and "Away · N min"
after it, beside the pause's own window. What is offered (Keep waiting /
End the game) is unchanged. The lobby's room rules (the host or a guest
offline for `away`) are unchanged. `match-away.spec.ts` sends the away
time as 1 minute in both `MATCH_HELLO` and `MATCH_PAUSED`
(code: server/src/main/kotlin/net/barnflix/proxic/match/live/SeatLinks.kt,
frontend/src/battlefield/pause.tsx).
