# Match protocol

What a browser and the Arena server say to each other during a match: the messages, their order and the rules. Every field of a board, a report and a question's layout is in `protocol/README.md`.

The code: the server's `match/socket/` (`MatchSocket.kt`, `GameConnection.kt`, `PlayerOpen.kt`, `SpectatorSocket.kt`, `MatchMessages.kt`) and `match/launch/MatchRoutes.kt`; the page's `connection.ts`, `state.ts` and the readers (`read*.ts`) in
`frontend/src/match`. One click followed all the way through: `MATCH_ACTION_MODEL.md`.

**The browser never talks to Forge.** The worker's own protocol is internal (`FORGE_WORKER_RUNTIME.md`).

---

## Version

Every frame the server sends carries `protocolVersion` (now **1**), `type` and a fresh `messageId`; the browser's frames carry only `type` and their fields. `/api/version` reports the same number.

- The game page checks `protocolVersion` on every frame. A frame of another version is not acted on, and the page shows its "Proxic Arena Has Been Updated" notice with Reload, in a game too (`protocol.ts` `otherProtocol`,
  `updateReload.ts` `serverIsNewer`).
- An unknown `type` is ignored rather than misread.

## Finding the match (HTTP)

```text
POST /api/matches                        {setupId}; the host launches (MATCH_RUNTIME.md)
GET  /api/matches/current                the caller's LAUNCHING/RUNNING match, or null
GET  /api/matches/{id}                   one match, participants only
POST /api/matches/{id}/abandon           any participant; TERMINATED, no winner; a game being played asks the other player (202)
POST /api/matches/{id}/play-on           the other player's no to that question; 204
GET  /api/matches/{id}/assets/{assetId}  card artwork, by its sha256 (MATCH_ASSET_AUTHORIZATION.md); the page uses
                                         /api/pictures/{sha} instead (below)
GET  /api/matches/watch/{roomId}         the game a room is playing, to watch
```

- `/api/matches/current` is what a page asks on load, so a refresh lands back in the match.
- `/api/matches/watch/{roomId}` answers 404 while there is no game to watch (still starting, or over), 409 `YOUR_GAME` for one of its players, and 400 for an address that is no room id: the page then says "That Game Wasn't
  Found" with Back to Lobby instead of looking for ever. The 404 is sent as `NOT_WATCHABLE` and rewritten to `NOT_FOUND`, like every 404. Every running game can be watched. The page asks every 3 s, to follow the players into
  their next game in the room.
- The game page loads every picture from `GET /api/pictures/{sha}` (`?size=full` for the close-up): one address per picture for any signed-in player, so the browser keeps it between games.

## WebSocket

```text
/ws/matches/{matchId}                    every board whole (a tool, a test)
/ws/matches/{matchId}?deltas=1           the game page: only what changed
...&resume=<gameEpoch>.<stateRevision>   a page coming back: the board it holds
/ws/matches/current?deltas=1             a page load of /game, opened beside "who am I": the game this user is seated in
/ws/matches/watch/{roomId}?deltas=1      a page load of /watch/<room>: the game that room is playing, as a spectator
                                         (deltas unless PROXIC_SPECTATOR_DELTAS is off; default on)
```

Authenticated by the session cookie, like every request. A match the user is not in and a match that does not exist close the same way (`1008`, "not a participant"): knowing a match id grants nothing by itself.

The close codes (`1000`, `1008`, `1013`, `4000` to `4003`) are in `protocol/README.md`, "Close codes".

- **The lobby (`/ws/user`) and the game keep separate connections** (owner's choice). Joined into one, a lobby drop would pause the game, and private game data would share a line with the lobby's.

### The early addresses

On a reload or a new tab of `/game` or `/watch/<room>`, the page opens its game connection at the same moment as "who am I" (`frontend/src/early/gameSocket.ts`), before it knows which game it is in, so the server says which
(`match/socket/EarlyMatchSockets.kt`).

- `/ws/matches/current` asks what `/api/matches/current` asks (`MatchStore.activeMatchOf`: `LAUNCHING` or `RUNNING`) and then runs exactly the id route's player connection (`player` in `PlayerOpen.kt`).
- `/ws/matches/watch/{roomId}` finds the room's game as `/api/matches/watch/{roomId}` does and runs the spectator path (`spectate`): the public view only. **A player of that game is never given a seat, nor anything, there**: closed
  `4003`.
- With no game behind the address (none, an unknown room, a game still starting, or the caller's own game on the watch address) the connection closes `4003` "no game". A room whose game just ended is told the end (`MATCH_ENDED`) and
  closed normally.
- `resume` is never read on either. A fresh page asks for nothing, and reconnects use `/ws/matches/{matchId}`.
- The page applies nothing from an early connection until its `MATCH_HELLO` (or `MATCH_ENDED`) names the page's game. For any other game, or a close before one, it opens its own id-route connection at once and closes the early one once
  its own is open.
- **At page start the game's early connection is opened before the lobby's** (owner's choice). A browser opens only one WebSocket to a host at a time, so with the lobby first a reloaded game waits behind it.

### Spectators

A signed-in user who is not a player is let in as a spectator when the match is `RUNNING` on this server (past the opening hands) and its worker is alive. This is asked again at every connection. Every game can be watched.

- A spectator gets `MATCH_HELLO` with `seat: 0` and `spectator: true`, then the **public view** (a `MATCH_SNAPSHOT` whose state has `spectator: true` and `viewFrom`: no hand, nothing face down) carrying the **public play log** so far
  (only what every player may see, `docs/game/MATCH_STATE_VISIBILITY.md`), and `MATCH_ASKING`. After that, the public view, `MATCH_STEP` and `MATCH_ASKING` as they change (`spectate` in `SpectatorSocket.kt`).
- It is never asked anything, and whatever it sends is dropped, except `MATCH_RESYNC`.
- The players get `WATCHING` (`count`, and `names`: display names, each person once) as it changes.
- The worker builds the public view only while somebody is watching (`WATCHED`, `FORGE_WORKER_RUNTIME.md`).
- **The end.** When the match ends in any way (a result, an abandon, a failure, a server stop), every spectator connection is sent `MATCH_ENDED` and then closed with `1000` "game over". The page does not reconnect after it.
- The server keeps the last 64 endings. A non-player who connects to a match that ended here lately (a spectator whose connection dropped at the end) is sent its `MATCH_ENDED` and closed the same way, instead of `1008`.
- A dropped spectator connection otherwise reconnects like a player's.

### On connect, in this order

```text
WATCHING          only when somebody is watching
MATCH_HELLO       matchId, seat, awayMinutes (when "End the game" is offered), spectator? (seat 0)
MATCH_PAUSED      each pause under way (a dropped seat), if any
ABANDON_ASKED     a question to end the game that still waits, if any
MATCH_SNAPSHOT    the board as THIS player may see it      (if any yet)
DECISION_REQUEST  the question still waiting for this player (if any)
MATCH_ASKING      who is being asked now
```

**State before the question**: a question names objects by id, so the board that holds them arrives first. `scripts/traces/check-snapshot-first.py` checks it.

### Server → browser

```text
MATCH_SNAPSHOT          state: the viewer's board (below)
MATCH_DELTA             ?deltas=1 only: gameEpoch, from, to, set?, unset?, lists?, kept?, payments?, rolls? -- what changed
                        since the board THIS connection was last sent (protocol/README.md, "Only what changed"); whole? in
                        tests only
MATCH_STEP              state: the step bar's state -- a step nobody is asked at. Public; the cards stay as the last board
                        has them
                        (these three carry sentAt: when first sent to the seat, ms)
MATCH_BEAT              players: gameEpoch?, stateRevision? -- nothing else sent for 2 s; the board this connection was sent
                        last
MATCH_PAUSED            players and spectators: seat, since, awayAt, now, endNow?, back? -- a player's game connection
                        dropped: the game is paused (back: it has a connection again and is catching up)
MATCH_RESUMED           seat -- back, the game goes on
ABANDON_ASKED           seat, aloneAt, now -- this player asks to end the game with no winner, and may end it alone from
                        aloneAt (MATCH_RUNTIME.md, "Abandon")
ABANDON_DECLINED        seat: the player who asked -- the other plays on
MATCH_CATCHUP           on a resume: from {gameEpoch, stateRevision}, count -- the next `count` boards and steps are the ones
                        missed, oldest first
WATCHING                to the players: count, names
MATCH_ENDED             to spectators only: matchId, status, failureCode?, and with a result, or a worker that failed
                        (outcome FAILED): outcome, winningSeat? (none on a draw), endedOnTurn, reason?, concededSeat?, lossReason?. By seat, never a name
DECISION_REQUEST        the question (below)
DECISION_ACCEPTED       decisionId -- a receipt, not a game event
DECISION_REFUSED        decisionId, reason (see "Refusals")
DECISION_CLEARED        nothing is waiting on you
MATCH_ASKING            seat: the seat being asked now, or null (nobody is; the rules engine is working). To every participant,
                        on every change and on connect. doing?: a fixed word for what that seat is doing ("Choosing
                        blockers"), none at priority. subject?: what everyone can see it is about, only with doing
DECISION_OPTIONS        decisionId, query, total, options (search results; each with cost? and types?)
DECISION_SEARCH_REFUSED decisionId, reason
CONCEDE_ACCEPTED        the concession went to Forge; the end follows, or a later CONCEDE_REFUSED with the worker's reason
CONCEDE_REFUSED         reason: NOT_A_PLAYER, UNREACHABLE (the server's); NOT_STARTED, GAME_OVER, NO_SEAT, NO_GAME (the
                        worker's, `GameEnd.concede`)
AWAY_END_ACCEPTED       the other player's concession went to Forge
AWAY_END_REFUSED        reason: NOT_AWAY (back, or not gone long enough), NOT_A_PLAYER, UNREACHABLE; or, after
                        AWAY_END_ACCEPTED, the worker's GAME_OVER, NO_SEAT, NO_GAME
SERVER_STOPPING         the server is stopping under this game (an update); it ends as FAILED_RUNTIME / SERVER_RESTARTED with no
                        result. No other fields: the page has the words
```

- `AWAY_END_REFUSED` goes to the player who pressed the button, never to the away player (`LiveMatch.awayEnds`). The worker's `NOT_STARTED` (before the first turn) is not sent: the match ends `TERMINATED` with no winner, as Abandon does,
  and the lobby's `MATCH` carries `failureCode` `AWAY_BEFORE_START` (`ENDED_WHILE_AWAY` to the away player).
- **`MATCH_ASKING` names the seat that is deciding**, the authorised one, so under Mindslaver the controller. "Who is thinking" is what a real table shows. It is a label only: nothing is answered on its strength, the server still decides
  who may answer, and nothing about the question travels with it.

### `DECISION_REQUEST`

It reaches only the player Forge is waiting on. `actedForSeat` says whose decision it is (under Mindslaver, somebody else's). Who is *authorised* is the server's conclusion and is not sent.

| Field | Meaning |
| --- | --- |
| `decisionId`, `actedForSeat`, `kind`, `stateVersion`, `gameEpoch`, `mandatory`, `prompt?` | the question |
| `options` | `[{actionId, label, objectId?, payable?, missing?, yours?, cost?, types?, use?, fight?, role?}]`; `missing` is how much more mana an option that can't be paid needs; `yours` is how many of the player's own cards have that creature type; `role` is a yes/no question's `yes` or `no` |
| `searchable?`, `optionCount?` | answered by searching |
| `resolving?` | `"stack:N"`: the stack entry the question belongs to while it resolves |
| `unavailable?` | `{objectId: reason}`: why each of your cards NOT offered cannot act now |
| `notNow?` | `{objectId: [{label, why, use?}]}`: abilities not offered now, and the play a card can't make when its only choices throw it away |
| `about?` | `{name, kind, from?}`: the spell or ability a question you can back out of is about (Cancel's words) |
| `looking?` | cards this question shows you alone (a scry's or surveil's top cards) |
| `window?` | true: a response window. Your OWN spell or trigger is on top |
| `owing?` | `"{1}{R}"`: mana still due on a payment |
| `refused?` | why the game refused the last answer, on the question asked again |
| `arrange?` | how a window lays the question out: a card tray, combat damage, a number, a split, naming a card |
| `picking?` | `{word, tone, lean?, picked: [{objectId, actionId, label}], least?, most?, power?, powerNeeded?}`: a cost paid card by card, the permanents tapped for mana in a payment, or a window's one-at-a-time picks (Escape, Delve, a search's "up to two"). Each picked's `actionId` (`unpick:card:N`) takes it back: an answer accepted beside the options and never one of them. The asking seat only |
| `earlier?` | `[{seat, cards}]`: what the seats before you sacrificed for this resolution |

- **A new option field from the worker is silently dropped** until it is added to `DecisionOption` (read and write) on the server as well as to the page: the server rebuilds each option from the fields it knows.

### Browser → server

```text
DECISION_RESPONSE   decisionId, actionId     actionId null = pass
DECISION_SEARCH     decisionId, query        searchable questions only
CONCEDE             (nothing)                for your own seat
END_FOR_AWAY        (nothing)                the OTHER seat concedes, only once its player has been away long enough
REPORTS_CLOSED      upTo                     the report window was closed; reports up to that stamp are gone for your own seat.
                                             No reply
REST_OVER           entry                    the act button, clicked while that stack entry rested: the game goes on at once. Only at
                                             a table with one person and the computer; anywhere else it does nothing. No reply
FIGHTS_SEEN         wave                     this page has shown the attacks of that damage wave. The game waits for it. No reply
MATCH_RESYNC        have? {gameEpoch,        a delta did not fit; answered as a new connection is (board, question, asking), at
                    stateRevision}           most once a second. `have` is only logged. Spectators may send it too
CAUGHT_UP           (nothing)                the page's table is live again after a catch-up, or a fresh page's first board is
                                             in; the pause's resume rule reads it. No reply
```

**Only `decisionId` and `actionId` are read** from an answer. Not a seat, not a user, not a Forge player id, not a state version: a client that could supply those could answer for somebody else or defeat the staleness check. The answering
seat is the authenticated user's.

**Reports stay and gather.** The worker keeps every report each seat has not closed (`ReportBook`), across turns, and sends the newest as `action` with the older ones `gathered`. It forgets them for a seat once the server sends it
`REPORTS_CLOSED` (seat, `upTo`) for that seat's user. The page hides closed reports at once and keeps the stamp for the match's game, because the server replays the last board it sent.

**The player left waiting.** A disconnect never concedes, with one exception: once the other player's GAME connection has been down for 10 minutes and still is (`PROXIC_AWAY_MINUTES`), or sooner once that seat's paused time this game is spent
(`match/live/SeatLinks.kt`, `awayAt`), the player still at the table may send `END_FOR_AWAY`. The server then sends the worker `CONCEDE` for the other seat, so the winner is still Forge's. The server checks the time itself; the page only
says when to offer it. **A game is never ended by a timer.**

## Where the game stops for a player

One rule for every player, with nothing to set or save. The server marks each seat in `START_GAME` with `"stops": true`, and the worker then passes priority for that player: only priority, never a target, payment, block or other question.
A seat without `stops` (the Mechanics Lab) is asked at every step.

**A player is asked when they hold something they could play AND the moment is one of these:**

- on their own turn: Main 1 and Main 2, after they attack, and after blocks;
- on the opponent's turn: before the opponent attacks (when something could), after they attack, after blocks, and the end step;
- the one step a card of theirs works only in;
- anything on the stack.

They are also always asked when somebody else answers for them (Mindslaver), and on their own turn after blocks when a blocked trampler of theirs can trample over, so they can see
"Change split" before damage (`PriorityStops`).

A sacrifice that makes mana counts while something is on the stack; tapping for mana alone never does.

- With nothing on the stack, the rule never stops at your own upkeep, draw, beginning of combat, end of combat or end step, nor at the opponent's upkeep, draw or main phases, unless a card you hold works only in that step. These skipped
  moments are accepted, and players get no setting for them (owner's choice).
- A pause tells the other player that you hold something you could play. That is accepted; do not hide it with false pauses (owner's choice).

**The response window.** The opponent's spell or trigger is asked plainly. Your OWN is asked with `window: true`: the page counts down 2.5 seconds and passes for you if you let it run out.

- Clicking the countdown's words passes at once. The pause in its circle pauses it until you pass; nothing else does (owner's choice). While a card's choices, the close look or a list is open it waits, and it starts again after that, as it does after a second spell or ability.
- A tab not in front never counts down. The countdown starts again when the tab comes back to the front or a paused game goes on.
- The countdown belongs to the page alone: the server and the worker wait for an answer for as long as it takes.

**The stack's rest.** When both seats are passed for and nobody was asked anything while the top of the stack was there, the pass that lets it resolve is held. The boards mark the top entry `rest: {ms, arriveMs}` and the worker waits `ms`
(`StackRests`; `protocol/README.md`, `stack[]`). The page draws a ring beside that stack card and moves on with the next board.
Against the computer there is nobody else to read it: a cast spell rests as an ability does, and a click on the act button ends the rest (`REST_OVER`, `GameHost.restOver`).

**The attacks.** After a combat damage step nobody, a person or the computer, is asked or passed for until its attacks have been shown (`FightShow`). The worker works the time out from the
fights themselves, as the page does. Each page says `FIGHTS_SEEN` when its own have ended or a click hurried them. The wait ends when every person still in the game has said so: a page can shorten it, never lengthen it.

## Viewer snapshots

One per player, built by the worker for that viewer from Forge's state. **The server does not filter or rebuild it.** It only:

- adds the picture addresses (`art`, `crop`, `backArt`) for the cards that viewer was sent (`MATCH_ASSET_AUTHORIZATION.md`);
- sends the history lists `payments` and `rolls` to each connection once: a board carries only the entries that connection's page lacks, and `kept` says how many of its own to keep. The page rebuilds the whole board before reading it
  (`BoardHistory.kt`, `history.ts`);
- to a page that asks (`?deltas=1`), sends each board as a `MATCH_DELTA` from the board that connection was last sent (`BoardStream.kt`, `BoardDelta.kt`; the page's `delta.ts`). It goes whole on a connection's first board, a new game,
  every new turn (the checkpoint), a resync, and whenever the delta would not be shorter. The page's rebuilt board is the worker's board exactly; `scripts/traces/check-deltas.py` checks it over the Lab, and the test-only `whole` over
  every browser game.

What may appear is `docs/game/MATCH_STATE_VISIBILITY.md`. Every field, with who may be sent it, is `protocol/README.md`, "The board". In outline:

| Part | What it holds |
| --- | --- |
| the game | turn, phase, active seat, `dayTime`, `gameEpoch`, `stateRevision`, `extraCombats` |
| `players` | public totals and Forge's state: counters, designations, command zone and emblems, floating mana and what made it, `thisTurn`, `states`, who controls them |
| the zones | `hand` (own), `otherHands` (only what Forge reveals: a card revealed to this viewer stays there, `seen`, until it leaves that hand or the look moves to `seenHands`), `battlefield`, `graveyard`, `exile`, `stack`, `copying`, `libraryTop` (only to a viewer Forge lets see it), `knownTop` (what this viewer itself put on top of its own library, in its own snapshot only) |
| a card | size, counters, what it `gained`, who gives it what (`givenBy`), what it `holds`, its `states`, who may still use it from a pile (`uses`) |
| a stack entry | targets, and what its caster chose: X, modes, kicker, each target's share |
| the round | what happened since the last board: `moves`, `damage`, `life`, `survived`, `left`, `phased`, `shuffles`, `crewed`, `pulse`, `blockRefused`. Presentation hints: the totals stay the truth (AGENTS PROTO-007) |
| `action`, `reveal` | the report window: who searched, looked at or moved cards, in this reader's words; never to the seat that chose |
| `playLog` | this seat's lines of the play log |

- A card a viewer may not identify is listed for them only for a public reason, never by what it is.
- The other players' pile cards a player may use (Gonti's, Hostage Taker's) are offered to them.
- Forge keeps no source for a change made by a spell or ability that resolved (its static id is 0). The worker records the source while it resolves (`Causes`); a change it did not see made is said as "an effect", never guessed.
- Known limit: `counterFrom` names whatever was resolving when the counters were put on, so its number can include extra counters added by another card (Hardened Scales, Doubling Season).
- Forge's "hidden" keywords ("CARDNAME can't block.") are rules that are not printed on the card. The word does not mean secret information, so they may be sent to both players.

## Identity

```text
card:<forge id>       a card or token             typed: card and stack ids overlap
stack:<instance>      a stack entry
target:card:N / target:player:N / target:stack:N    targets
action:<n>:card:<id>  a playable ability -- distinct per ability of one object
number:N / divide:N / value:<text> / mana:... / <kind>:<index>   other answers
decisionId            rises for the whole match, across a game restart
stateRevision         rises with every snapshot
stateVersion          the revision a question was asked against
gameEpoch             1, then one more each time Karn Liberated restarts the game
```

An object id is never an action id. The action model is `MATCH_ACTION_MODEL.md`.

## Refusals

`DECISION_REFUSED.reason`, one of:

```text
PAUSED             the game is paused (a player's connection is down); checked first; the question stays
NOT_PENDING        nothing is being asked
WRONG_SEAT         the worker's own gate: not the seat being asked
DUPLICATE          that question was already answered
STALE_DECISION     not the current question (e.g. from game 1 in game 2), or an actionId that was not offered
STALE_STATE        asked against a board that has moved on
UNREACHABLE        the match cannot be answered (worker gone)
NOT_YOURS          not a match you are in, or not you being asked
PASS_NOT_ALLOWED   a mandatory question
```

- An `actionId` that was not offered is refused before Forge sees it.
- Two tabs answering at once: exactly one is accepted.
- A search on a question that is not searchable is refused with `DECISION_SEARCH_REFUSED`, reason `NOT_SEARCHABLE`.
- Clients branch on `reason`, never on text.

## Nested interaction

Forge may ask a question while another is open: a spell cast in the middle of a library search (Panglacial Wurm), mana paid for it, then the search resumes. Each is its own `DECISION_REQUEST` with its own id, asked one at a time in Forge's
order; nothing is flattened into one list.

## Non-object choices

A color, a creature or land type, a number, a card name, a coin call, a mode, a dungeon room: the allowed values are Forge's, sent as options. A card name allows about 34,000 values, so that question is **searchable**: the browser
searches, the server sends the best 50, and the answer must be one this player was sent (`protocol/README.md`, "Searchable questions").

## Reconnect

A dropped socket changes nothing in the game. The question stays pending (a disconnect never passes, concedes or picks), and on reconnect the hello, snapshot and same question are sent again. A new connection's first board is whole, with its
history lists whole, never a delta.

The full rules of the next four are in `protocol/README.md`, under the same names.

**A connection that falls behind.** Each connection has its own queue on the server (`SendQueue.kt`), so the game and every other connection never wait on one page's socket. When a connection's oldest message has waited more than 10 s to
go out, or 1,000 are waiting (`QueueLimits`), the server closes it with `4002` "behind", or ends it outright if even that close cannot be written in 2 s, and logs `match <id>: connection <c> fell behind (...): closed`. The page reconnects as
from any dropped connection.

**Only what changed.** A page that gets a delta it cannot build on asks for the whole board on the same connection (`MATCH_RESYNC`), and only if none comes in 3 s closes it and reconnects.

**Catch-up after a stall.**

- A page coming back names the board it holds (`resume=<gameEpoch>.<stateRevision>`, its delta base). A fresh page or a refresh never does.
- The server keeps each seat's last 40 boards, and the steps between them, as sent (`SeatReplay.kt`; the public view's for spectators, used only while `PROXIC_SPECTATOR_CATCHUP` is on, default off). It answers from the seat's OWN list: the
  messages after that board, announced by `MATCH_CATCHUP`; nothing at all when the page holds the newest; today's whole board otherwise.
- A connection that stays open but goes quiet is noticed by the page. The server's `MATCH_BEAT` every 2 s of quiet keeps a healthy line audible. 5 s with nothing heard shows "Reconnecting to the game…" (after its 1.5 s settle), and 10 s closes
  it (`4001` "silent") to come back with `resume`. The check starts once the connection has been heard beating (players only), and one that runs late (a hidden or frozen tab) judges nothing.
- Boards that arrive late (their `sentAt` against their arrival) or were missed are replayed at 3x on the page. Past 20 updates or 6 s of replay, the table goes straight to now and "While you were away" lists the play log's lines
  (`battlefield/board/catchUp.ts`; owner's choice).
- The question for the returning player is shown once the table is live; the page then sends `CAUGHT_UP`.

**The game pauses while a player's connection is down** (owner's choice).

- A player's match connection is pinged every 2 s and closed when a ping has had no pong for 5 s, so a drop pauses the game 5 to 7 s after the line dies. The browser answers pings itself, so a tab that is hidden or frozen stays connected while
  its connection is open.
- When a seat has no player connection left, the server pauses the game at once: every answer is refused `PAUSED`, the worker is sent `HOLD` (its own waits stop: the not-asked pass, the passed step's pause, the stack's rest), and every page is
  told `MATCH_PAUSED`.
- When every dropped seat is back with a connection whose page said `CAUGHT_UP` 2 s ago, or one 8 s old, the worker is sent `GO` (each wait runs again in full, a stack rest without its arrival allowance) and every page `MATCH_RESUMED`.
- Each seat's paused time is added up for the game. The away window opens 10 minutes after the drop, or once that budget is spent.

## End and failure

When the game itself ends (a win, a draw, a concession), the final snapshots are sent to every player before the end. A failure or an abandon sends none, because the worker is stopped.

The match then shows its result through the lobby (`ENDED` with the winner, or `FAILED_*`/`TERMINATED` with no winner) and the question area is cleared. A question from a finished match is never shown (`MATCH_RUNTIME.md`).

**Concede** is Forge's concession, not Arena's.

- The server sends the worker `CONCEDE {seat}` for the authenticated user's own seat. The worker queues it onto Forge's game thread (`DecisionGate.interject`), where `Player.concede` and `checkGameOverCondition` run as in Forge's own client,
  and every question still open is withdrawn.
- The game then ends like any other, `ENDED` with Forge's winner, and the lobby's `MATCH` message carries `concededSeat`.
- **With 3 or 4 players** the others play on. The seat goes at once while the open question is its own, and after the answer while it is
  another player's (`DecisionGate.interjectLeaving`). From then on it is asked nothing and is sent the public view from its own side.
- It is refused with `NOT_STARTED` before the game proper (the mulligan), as Forge's client refuses it. Abandon, which has no winner, is the way out then.
- The seat is the player's OWN, whoever is playing their turn: during a Mindslaver turn either player's concession counts for the one who pressed it (owner's choice). The worker matches seats by `getOriginalLobbyPlayer()`, as it does
  everywhere else.

## Tests

| What | Where |
| --- | --- |
| state before the question | `scripts/traces/check-snapshot-first.py` |
| deltas | `scripts/traces/check-deltas.py`, `BoardDeltaTest`, `BoardHistoryTest`, `frontend/e2e/match-deltas.spec.ts` |
| the early addresses | `EarlyMatchSocketsTest`, `match-early-connection.spec.ts` |
| spectators and the end | `SpectatingTest`, `MatchWatchersTest`, `match-watching.spec.ts` |
| a slow or stuck connection, catch-up | `SendQueueTest`, `FellBehindWireTest`, `StuckSocketWireTest`, `SeatReplayTest`, `match-catchup.spec.ts`, `match-slow-link.spec.ts` |
| the pause and the away player | `SeatLinksTest`, `match-pause.spec.ts`, `match-away.spec.ts`, `AwayEndBeforeStartTest`, `match-away-before-start.spec.ts` |
| answers: refresh, two tabs, duplicates | `LiveMatchTest`, `MatchDecisionsTest`, `match-session.spec.ts`, `match-concurrency.spec.ts` |
| where the game stops, the response window, the rest | `match-stops.spec.ts`, `match-passing.spec.ts`, `match-window.spec.ts`, `match-stack-rests.spec.ts` |
| conceding | `scripts/lab/check-concede.py` (its `mindslaver-*` games included), `match-concede.spec.ts` |
