# Match protocol

PHASE_06 §6.177. The public contract between a browser and the Arena
server during a match. Field-level detail of the snapshot and the
question kinds lives in `protocol/README.md`; this file is the shape
and the rules. Written from `MatchSocket.kt`, `MatchHub.kt`,
`MatchRoutes.kt`, and `connection.ts`, `state.ts` and the readers
(`read*.ts`) in `frontend/src/match`.

The browser never talks to Forge. The worker's own protocol is
internal (`FORGE_WORKER_RUNTIME.md`).

---

## Version

Every frame the server sends carries `protocolVersion` (currently **1**),
`type` and a fresh `messageId`; the browser's frames carry only `type` and
their fields. `/api/version` reports the same number. Since spec 0260 item
9 the game page checks `protocolVersion` on every frame: a frame of another
version is not acted on, and the page shows its "Proxic Arena Has Been
Updated" notice with Reload, in a game too (`protocol.ts` `otherProtocol`,
`updateReload.ts` `serverIsNewer`). An unknown `type` is ignored rather
than misread.

## Finding the match (HTTP)

```text
POST /api/matches                  {setupId}        host launches (MATCH_RUNTIME.md)
GET  /api/matches/current          the caller's LAUNCHING/RUNNING match, or null
GET  /api/matches/{id}             one match, participants only
POST /api/matches/{id}/abandon     any participant; TERMINATED, no winner
GET  /api/matches/{id}/assets/{assetId}  card artwork, by its sha256 (MATCH_ASSET_AUTHORIZATION.md)
GET  /api/matches/watch/{roomId}   spec 0047: the game a room is playing, to watch;
                                   404 (sent as NOT_WATCHABLE, rewritten to
                                   NOT_FOUND like every 404) while there is
                                   none to watch (still starting, over),
                                   409 YOUR_GAME for one of its players,
                                   400 for an address that is no room id
                                   (spec 0259 item 6: the page says
                                   "That Game Wasn't Found" with Back to
                                   Lobby instead of looking for ever).
                                   Spec 0067: every running game; the page
                                   asks it every 3 s to follow the players
                                   into their next game in the room
```

Since 1.30.0 (spec 0052) the game page loads every picture from
`GET /api/pictures/{sha}` (`?size=full` for the close-up), one address
per picture for any signed-in player, so the browser keeps it between
games. The per-match route still answers, for older pages.

`/api/matches/current` is what a page asks on load, so a refresh lands
back in the match (§6.114).

## WebSocket

```text
/ws/matches/{matchId}            every board whole (a tool, a test, an older page)
/ws/matches/{matchId}?deltas=1   the game page: only what changed (P11-D4)
...&resume=<gameEpoch>.<stateRevision>
                                 P11-D6: a page coming back, the board it holds
/ws/matches/current?deltas=1     spec 0122: a page load of /game, opened beside
                                 "who am I": the game this user is seated in
/ws/matches/watch/{roomId}?deltas=1
                                 spec 0122: a page load of /watch/<room>: the
                                 game that room is playing, as a spectator
                                 (deltas unless PROXIC_SPECTATOR_DELTAS
                                 is off, default on)
```

**The early addresses (spec 0122, P11-E12).** On a reload or a new tab of
`/game` or `/watch/<room>`, the page opens its game connection at the same
moment as "who am I" (`frontend/src/early/gameSocket.ts`), before it knows which game
it is in, so the server says which. `/ws/matches/current` asks what
`/api/matches/current` asks (`MatchStore.activeMatchOf`: `LAUNCHING` or
`RUNNING`) and then runs exactly the id route's player connection
(`player` in `PlayerOpen.kt`): the same hello naming the game, board,
question, pings, queue, deltas and seat link. `/ws/matches/watch/{roomId}`
finds the room's game as `/api/matches/watch/{roomId}` does and runs the
spectator path (`spectate`): the public view only. A player of that game is
never given a seat (nor anything) there: closed `4003`. With no game behind
the address -- none, an unknown room, a game still starting, or the
caller's own game on the watch address -- the connection closes **`4003`
"no game"**; a room whose game just ended is told the end (`MATCH_ENDED`)
and closed normally, as on the id route. `resume` is never read on either: a
fresh page asks for nothing (0119), and reconnects use `/ws/matches/{matchId}`.
Both live in `match/socket/EarlyMatchSockets.kt`. The page applies nothing from an
early connection until its `MATCH_HELLO` (or `MATCH_ENDED`) names the page's
game; for any other game, or a close before one, it opens its own id-route
connection at once and closes the early one once its own is open.

Authenticated by the session cookie, like every request (§3.78). A
match the user is not in and a match that does not exist close the
same way (`VIOLATED_POLICY`, "not a participant"); knowing a match id
grants nothing by itself (§6.108). Separate from the lobby socket
`/ws/user`.

**Spectators (spec 0047, spec 0067).** A signed-in user who is not a
player is let in as a spectator when the match is `RUNNING` on this
server (past the opening hands) and its worker is alive -- every game,
since spec 0067 removed the room's "Let people watch"; this is asked
again at every connection. A spectator gets `MATCH_HELLO` with `seat: 0`
and `spectator: true`, then the **public view** (a `MATCH_SNAPSHOT` whose
state has `spectator: true` and `viewFrom`: no hand, nothing face down)
carrying the **public play log** so far (spec 0067: only what every
player may see, `docs/game/MATCH_STATE_VISIBILITY.md`) and `MATCH_ASKING`, and
after that the public view, `MATCH_STEP` and `MATCH_ASKING` as they
change (`spectate` in `SpectatorSocket.kt`). It is never asked anything, and whatever it sends is
dropped. The players get `WATCHING` (`count`, people watching, and spec
0067's `names`: their display names, each person once) as it changes.
The worker builds the public view only while somebody is watching
(`WATCHED`, `FORGE_WORKER_RUNTIME.md`).

**The end, for spectators (spec 0067).** When the match ends -- any way:
a result, an abandon, a failure, a server stop -- every spectator
connection is sent `MATCH_ENDED` (`matchId`, `status`, `failureCode?`,
and the result as the lobby's `MATCH` carries it: `outcome`,
`winningSeat` (none on a draw), `endedOnTurn`, `reason?`, `concededSeat?`,
`lossReason?` -- only when there is a result, so none on a failure or an
abandon; by seat, never a name) and then closed with `1000`
"game over"; the page does not reconnect after it. The server keeps the
last 64 endings: a non-player who connects to a match that ended here
lately (a spectator whose connection dropped at the end) is sent its
`MATCH_ENDED` and closed the same way, instead of `1008`. A dropped
spectator connection otherwise reconnects like a player's.

### On connect, in this order (§6.110)

```text
WATCHING          count, names -- only when somebody is watching
MATCH_HELLO       matchId, seat, awayMinutes (spec 0054: when "End the
                  game" is offered), spectator? (seat 0)
MATCH_PAUSED      spec 0120: each pause under way (a dropped seat), if any
MATCH_SNAPSHOT    the board as THIS player may see it      (if any yet)
DECISION_REQUEST  the question still waiting for this player (if any)
MATCH_ASKING      who is being asked now
```

State before the question: a question names objects by id, so the board
that holds them arrives first. Proven over every question of every
regression game (P6-L, `scripts/traces/check-snapshot-first.py`).

- At page start the game's early connection is opened before the lobby's. A browser opens only
  one WebSocket to a host at a time, so with the lobby first a reloaded game waits behind it
  (owner's choice).
- The lobby and the game keep separate connections. Joined into one, a lobby drop would pause
  the game, and private game data would share a line with the lobby's (owner's choice).

### Server → browser

```text
MATCH_SNAPSHOT          state: viewer snapshot (below)
MATCH_DELTA             P11-D4, `?deltas=1` only: gameEpoch, from, to, set?,
                        unset?, lists?, and P11-D3's kept/payments/rolls -- the board as what changed since the board
                        THIS connection was last sent (`protocol/README.md`,
                        "Only what changed"); whole? in tests only
MATCH_STEP              state: the step bar's state -- a step nobody is asked
                        at; public, the cards stay as the last board has them
                        (PHASE_07 Amendment 13)
                        P11-D6: MATCH_SNAPSHOT, MATCH_DELTA and MATCH_STEP
                        carry sentAt (when first sent to the seat, ms)
MATCH_BEAT              P11-D6, players: gameEpoch?, stateRevision? -- nothing
                        else sent for 2 s; the board this connection was
                        sent last
MATCH_PAUSED            spec 0120, players and spectators: seat, since,
                        awayAt, now, endNow?, back? -- a player's game
                        connection dropped: the game is paused (back: it has
                        a connection again and is catching up)
MATCH_RESUMED           spec 0120: seat -- back, the game goes on
MATCH_CATCHUP           P11-D6, a resume: from {gameEpoch, stateRevision},
                        count -- the next `count` boards and steps are the
                        ones missed, oldest first
WATCHING                count: people watching (spec 0047), to the players;
                        names: who, by display name (spec 0067)
MATCH_ENDED             spec 0067, to spectators only: the game is over --
                        status, failureCode?, outcome?, winningSeat?,
                        endedOnTurn?, reason?, concededSeat?, lossReason?
                        (the result fields only with a result);
                        the socket is then closed (1000 "game over")
DECISION_REQUEST        decisionId, actedForSeat, kind, stateVersion, gameEpoch,
                        mandatory, prompt?, options: [{actionId, label,
                        objectId?, payable?, cost?, types?, use?, fight?, role?}]
                        (role: a yes/no question's "yes" or "no", spec 0172),
                        searchable?, optionCount?,
                        resolving?: "stack:N" -- the stack entry the question
                        belongs to while it resolves (spec 0173, Decision 35),
                        unavailable?: {objectId: reason}  -- why each of your
                        cards NOT offered cannot act now (PHASE_07 B7),
                        about?: {name, kind, from?} -- the spell or ability a
                        question you can back out of is about (Cancel's words),
                        looking?: [card] -- cards this question shows you alone
                        (a scry's or surveil's top cards; spec 0001 D3),
                        window?: true -- a response window: your OWN spell or
                        trigger is on top (spec 0005, Phase 8 Amendment 4),
                        notNow?: {objectId: [{label, why, use?}]} -- abilities
                        not offered now (Phase 9 W-16), and the play a card
                        can't make when its only choices throw it away
                        (spec 0061),
                        owing?: "{1}{R}" -- mana still due on a payment
                        (Phase 9 Amendment 13),
                        refused?: "..." -- why the game refused the last
                        answer, on the question asked again (spec 0097),
                        arrange?: how a window lays the question out -- a
                        card tray (to, first, shuffle, zone, split, piles),
                        combat damage, a number (values, canMake, keyword,
                        each, says), a split (total, targets, at, values),
                        naming a card (title, says, objects); Phase 9,
                        field by field in protocol/README.md,
                        picking?: {word, tone, lean?, picked: [{objectId,
                        actionId, label}]} -- a cost paid card by card: what
                        it does to the cards picked so far and which they
                        are; each picked's actionId ("unpick:card:N") takes
                        it back, an answer accepted beside the options and
                        never one of them (spec 0070; the asking seat only).
                        Spec 0071: also on a window's one-at-a-time picks
                        (chooseEntitiesForEffect of two or more cards --
                        Escape, Delve, a search's "up to two"); same shape,
                        earlier?: [{seat, cards}] -- what the seats before
                        you sacrificed for this resolution (spec 0112)
DECISION_ACCEPTED       decisionId -- a receipt, not a game event
DECISION_REFUSED        decisionId, reason
DECISION_CLEARED        nothing is waiting on you
MATCH_ASKING            seat: the seat being asked now, or null -- nobody is,
                        the rules engine is working. To every participant,
                        on every change and on connect (spec 0002);
                        doing?: a fixed word for what that seat is doing
                        ("Choosing blockers"), none at priority (Phase 9
                        Amendment 21); subject?: what everyone can see
                        it is about, only with doing (spec 0173,
                        Decision 39)
DECISION_OPTIONS        decisionId, query, total, options   (search results; each
                        with cost? and types?, Phase 9 W-12, and use?)
DECISION_SEARCH_REFUSED decisionId, reason
CONCEDE_ACCEPTED        the concession went to Forge; the end follows, or a later
                        CONCEDE_REFUSED with the worker's reason (PHASE_07 §7.55)
CONCEDE_REFUSED         reason: NOT_A_PLAYER, UNREACHABLE (the server's); NOT_STARTED,
                        GAME_OVER, NO_SEAT, NO_GAME (the worker's, `GameEnd.concede`)
SERVER_STOPPING         spec 0056: the server is stopping under this game (an
                        update); it ends as FAILED_RUNTIME / SERVER_RESTARTED
                        with no result. No other fields: the page has the words
AWAY_END_ACCEPTED       spec 0054: the other player's concession went to Forge
AWAY_END_REFUSED        reason: NOT_AWAY (back, or not gone long enough),
                        NOT_A_PLAYER, UNREACHABLE; spec 0127: also sent
                        later, after AWAY_END_ACCEPTED, when the game refused
                        that concession (the worker's GAME_OVER, NO_SEAT,
                        NO_GAME), to
                        the player who pressed the button, never to the away
                        player (LiveMatch.awayEnds); spec 0128: the worker's
                        NOT_STARTED (before the first turn) is not sent: the
                        match ends TERMINATED with no winner, as Abandon
                        (the lobby's MATCH, failureCode AWAY_BEFORE_START;
                        to the away player ENDED_WHILE_AWAY, 2026-12-06)
```

A `DECISION_REQUEST` reaches only the player Forge is waiting on.
`actedForSeat` says whose decision it is (under Mindslaver, somebody
else's); who is *authorised* is the server's conclusion and is not sent
(§6.38, §6.100).

`MATCH_ASKING` (spec 0002, 2026-10-23) names the seat that is deciding —
the authorised one, so under Mindslaver the controller — to both players,
because "who is thinking" is what a real table shows and the screen
otherwise guessed it from priority ("Waiting for Pat" while nobody was
asked). It is a label only: nothing is answered on its strength, the
server still decides who may answer, and nothing about the question
travels with it.

- The server rebuilds each decision option from the fields it knows, so a new option field from
  the worker is silently dropped until it is added to `DecisionOption` (read and write) on the
  server as well as to the page.

### Browser → server

```text
DECISION_RESPONSE   decisionId, actionId     actionId null = pass
DECISION_SEARCH     decisionId, query        searchable questions only
CONCEDE             (nothing)                PHASE_07 §7.55: for your own seat
END_FOR_AWAY        (nothing)                spec 0054: the OTHER seat concedes, only
                                             once its player has been away 10 min
                                             (spec 0120: from the GAME connection's
                                             drop, or sooner with the budget spent)
REPORTS_CLOSED      upTo                     spec 0088: the report window was closed;
                                             reports up to that stamp are gone for
                                             your own seat. No reply
MATCH_RESYNC        have? {gameEpoch,        P11-D4: a delta did not fit; answered as a
                    stateRevision}           new connection is (board, question, asking),
                                             at most once a second; `have` only logged.
                                             Spectators may send it too
CAUGHT_UP           (nothing)                P11-D6: the page's table is live again
                                             after a catch-up (spec 0120: or a fresh
                                             page's first board is in); the pause's
                                             resume rule reads it. No reply
```

**Spec 0088 — reports that stay and gather.** A report window is no longer
cleared when a turn begins: the worker keeps every report each seat has not
closed (`ReportBook`), sends the newest as `action` with the older ones
`gathered`, and forgets them for a seat once the server sends the worker
`REPORTS_CLOSED` (seat, upTo) for that seat's user. The page hides closed
reports at once and keeps the stamp for the match's game (the server
replays the last board it sent).

**Spec 0054 — the player left waiting.** The one exception to "a
disconnect never concedes" (§6.111): when the other player has had no
lobby connection for 10 minutes (a server setting), the player still at
the table may send `END_FOR_AWAY`, and the server sends the worker
`CONCEDE` for the other seat, so the winner is still Forge's. The server
checks the time itself; the page only says when to offer it. A game is
never ended by a timer.
*As of 2026-11-28 (a documentation check):* since spec 0120 the 10
minutes count from the other player's GAME connection dropping, not the
lobby's, or end sooner once that seat's paused time this game is spent
(below; code: server/src/main/kotlin/net/barnflix/proxic/match/live/SeatLinks.kt,
`awayAt`).

**Stops (spec 0035; was PHASE_07 §7.53, AMENDMENT 13).** One rule for
every player, nothing to save (`STOPS`, `PASS_TURN` and
`/api/matches/stops` are gone). The server marks each seat in
`START_GAME` with `"stops": true`; the worker then passes priority for
that player -- only priority, never a target, payment, block or other
question -- unless they hold something they could play AND the moment
is one the rule keeps: their Main 1 and Main 2, after they attack and
after blocks; on the opponent's turn before they attack (when something
could), after they attack, after blocks and the end step; the one step a
card of theirs works only in; and anything on the stack. The opponent's
spell or trigger is asked plainly; their OWN is asked as a **response
window** (spec 0005, Phase 8 Amendment 4) -- marked `window: true`, the
page counts down 5 seconds and passes for them if they let it run out;
clicking the countdown's words passes at once; the pause in its circle,
clicking a card they could play, the close look or a list pauses it until
they pass; a tab not in front never counts down (Phase 9 Amendments 13,
15). A sacrifice that makes mana
counts while something is on the stack; tapping for mana alone never
does. A seat without `stops` (the Mechanics Lab) is asked at every step.
Spec 0105: when both seats are passed for and nobody was asked anything
while the top of the stack was there, the pass that lets it resolve is
held -- the boards mark the top entry `rest: {ms, arriveMs}` and the
worker waits `ms` (`StackRests`; `protocol/README.md`, `stack[]`); the
page draws a ring on that stack card and moves on with the next board.

**Only `decisionId` and `actionId` are read.** Not a seat, not a user,
not a Forge player id, not a state version: a client that could supply
those could answer for somebody else or defeat the staleness check
(§6.100). The answering seat is the authenticated user's.

- With nothing on the stack, the rule never stops at your own upkeep, draw, beginning of combat,
  end of combat or end step, nor at the opponent's upkeep, draw or main phases, unless a card
  you hold works only in that step. These skipped moments are accepted, and players get no
  setting for them (owner's choice).
- A pause tells the other player that you hold something you could play. That is accepted; do
  not hide it with false pauses (owner's choice).
- The 5-second countdown belongs to the page alone: the server and the worker wait for an answer
  for as long as it takes. It starts again from 5 when the tab comes back to the front or a
  paused game goes on.

## Viewer snapshots

One per player, built by the worker for that viewer from Forge's state; the server does not re-filter or
rebuild it (§6.42) -- it only adds the picture addresses (`art`, `crop`) for the cards that viewer was
sent (`MATCH_ASSET_AUTHORIZATION.md`), and (P11-D3) sends the history lists `payments` and `rolls` to
each connection once: a board carries only the entries that connection's page lacks, and `kept` says how
many of its own to keep; the page rebuilds the whole board before reading it (`protocol/README.md`,
`kept`; `BoardHistory.kt`, `history.ts`). Since P11-D4 a page that asks (`?deltas=1`) is sent each board
as a `MATCH_DELTA` (a spectator's too, unless `PROXIC_SPECTATOR_DELTAS` is off; default on since spec
0246) from the board that connection was last sent (`BoardStream.kt`, `BoardDelta.kt`; the page
`delta.ts`): whole on a connection's first board, a new game, every new turn (the checkpoint), a resync,
and whenever the delta would not be shorter; the page's rebuilt board is the worker's board exactly
(P11-R4's gate: `scripts/traces/check-deltas.py` over the Lab, the test-only `whole` over every browser game).
Carries the turn, phase, active seat, `dayTime`, `gameEpoch`, `stateRevision`, every player's public
totals and Forge state (counters, designations, command zone, Ring temptations, completed dungeons), and
the zones this viewer may see: `hand` (own), `otherHands` (only what Forge reveals; spec 0070: a card
revealed to this viewer stays there, `seen`, until it leaves that hand -- and a `hand` card another seat
has seen carries `seen` too), `battlefield`, `graveyard`, `exile`, `stack`, plus `notices` -- Forge's
messages to this player; always empty since spec 0124, whose ante report was the last of them -- and
`action`: who searched, looked at or moved cards, in this reader's words (Phase 9 Amendments 12, 13;
never to the seat that chose; spec 0074 Amendment 1: counters, mills, cards out of a graveyard; spec
0075: a bounce to the owner, the other player's cycling, choices and coin flips with `marks` pictures, an
empty look; spec 0124: the ante cards taken out of the reader's own deck, the game's own report, `by` 0
with `byWords`). Card actions are never told as `notices` (spec 0075). Spec 0077: `life`, the round's
changes to each player's life and poison in Forge's order -- damage, loss, gain or poison, with the
amount and the source where it is known and the reader may see it (an infect hit is poison, never damage)
-- so the board can show each as it lands; a presentation hint like the damage wave, the totals stay the
truth (PROTO-007). Spec 0078: a creature's move off the battlefield carries `last`, its power and
toughness as it last stood there, so a creature killed by shrinking can be shown shrinking before it
breaks; the page works out every other size change by comparing two boards. Spec 0079: a copy says so
(`copy`, and `copyOf` -- the card or stack entry it copied, only while the reader may see it); a copied
spell ending on the stack moves to "nowhere"; a spell that fizzled has why "fizzled", and both players
get an `action` report ("Alice's Lightning Bolt did nothing: its target was gone.") and a play-log line.
Spec 0082: copies on their way onto the stack (storm, Fork, a Strionic Resonator's copy of a trigger) are
sent in `copying` -- each while it is asked "new target?" (`aiming`) and while Forge holds it until its
maker has resolved -- never in `casting`; copies of one batch carry a stable `group`, an ability copy is
marked `copy` too, and a prepared creature names its prepared spell (`prepared`), a copy of it (`copyOf`)
in exile and while it is cast; a cast copy (a token spell) ends "nowhere". Spec 0083: a stack entry says
`splitSecond` or `cantBeCountered` (Forge's own checks), a Room its `locked` doors, a card revealed from
an opening hand reaches the other player's report window (`reveal`, through turn 1), and identical
replacement effects applied without a question send `pulse` (their permanents) instead of a notice. Spec
0084: a sacrifice that was a cost, its card's own ability or a Saga's end is a move marked `spent` (an
edict never is); `shuffles` names the libraries shuffled, `crewed` each vehicle's crew, and a fight or
bite spell's damage wave says `fight` with its `fights`. Spec 0087: a graveyard or exile card says who
may still use it from there and how (`uses`: cast, an ability, or suspended), from Forge's own list of
cards usable outside the hand, and whether it is `foretold` or `plotted`; a card a viewer may not
identify is listed for them only for a public reason (an effect, foretold, plotted), never by what it is.
The other players' pile cards a player may use (Gonti's, Hostage Taker's) are now offered too (FMT-003).
Spec 0088: `libraryTop`, a library's top card, sent only to a viewer Forge lets see it (Courser of
Kruphix, Future Sight: every player; Bolas's Citadel, Vizier of the Menagerie: its owner alone), with its
picture. Spec 0086: a player's floating mana names the card that made each run (`manaFrom`, Forge's own
record), each command-zone piece has its id (`commandIds`), `emblems` lists every emblem with the card
that made it (the server puts that card's picture on it), a trigger that is the monarch's or the
initiative's own says so (`from`), and the `action` report tells an extra turn at its start (since its
Amendment 4, everyone but the player who played the card) and a completed dungeon (the other player, with
a dungeon mark). Spec 0085: a permanent says which keywords it `gained` (not printed), a given "can't be
blocked" (`unblockable`), that a creature lost all its abilities (`lostAbilities`), and which exiled
cards it `holds` (Banishing Light's, an imprint, a Hideaway card; ids only, each named in `exile` as the
viewer may know it). Spec 0178: a creature on the battlefield says `hasty` (true, absent otherwise) only
on the turn haste matters: it came under its controller's control this turn and haste is why it is not
sick. About 13 bytes on one card for one turn; it is a card field, so the per-card update sends it only
when it changes. Spec 0182: a permanent on the battlefield says which other card gives it what
(`givenBy`: the source's id and name, whether it is attached, the keywords and the power and toughness it
adds), from Forge's own records, never guessed; a source in a hand or a library is left out. About 60-75
bytes a source, sent only when it changes (measured over a Lab game: six updates, 702 bytes in all). Spec
0185: a player says its `states` (absent when none): can't be targeted (hexproof, shroud, protection),
can't lose, life can't change, each with the card the game links to it and how long, when the game says
(never guessed). Leyline of Sanctity's is 73 bytes, Teferi's Protection's two 134; a player entry goes
whole in a delta only when something on it changed (P11-D4). Spec 0252 adds the rules on a player to them
(can't gain life, can't cast, one spell or draw a turn, no lands, skipped turns and steps, a smaller hand
limit, extra turns, all damage prevented), and `extraCombats`, the combat phases still waiting this turn.
Spec 0186: a permanent on the battlefield carries `states` (can't attack / block, must attack, must be
blocked, goaded by whom, detained, exerted, doesn't untap, borrowed with the effect's own duration words
and source, monstrous, renowned, suspected, saddled, leaves at end of turn; Class level and a chosen
colour / type only for a viewer who may identify it); absent when none, sent only on change (16-54 bytes
measured). A face-down creature sends its public keywords (a disguised card's Ward). Spec 0080:
phased-out permanents are sent, flagged `phasedOut` (they were left out and drawn exiled), with the
round's `phased` changes; a flicker is one move ("flickered", `via` its exile); `shields` and
`indestructible` ride on a permanent; the round's `survived` names a regeneration used or an
indestructible permanent something tried to destroy; prevented damage is a hit with `prevented` (amount
0); and the other player's permanents phasing out gives an `action` report ("Bob's permanents phased out
until Bob's next turn.", adding "Bob's life can't change." when the same effect left Forge a
CantChangeLife static ability for that player: Teferi's Protection). All public. Spec 0100: a spell on
the stack says what its caster chose as it was cast -- `x`, its `modes` (each with `chosen`), `extra`
(kicked, overloaded, evoked, entwined, escalated), multikicker's `kicks`, an overloaded spell's `hits`,
and each divided target's `amount`; an Aura on a player says which (`attachedToPlayer`); a change of a
spell's targets is an `action` report (RETARGET) to that spell's controller, unless that player changed
it. Spec 0101: `survived` also names a shield counter used ("shield"), a prevented hit says `by`
("shield", "prevent-next"), `preventNext` rides on a permanent or player, a stack entry says `ward`, the
round's `left` lists stack entries that left without resolving (countered, or ended by Time Stop),
`blockerCandidates` names the blockers the game offers from the attack until the blocks, and an ability
countered is an `action` report (COUNTER_ABILITY). Spec 0125: a lone block refused because the attacker
has menace is told to every board once (`blockRefused`). Spec 0102: a player controlled by another says
so (`controlledBy`, `controlledFrom`), with `action` reports CONTROL, END_TURN and SKIP (and, spec 0242,
SEARCH_CONTROL and SEARCHED_FOR for a search another player controls), and a restart forgets every open
report first. Spec 0103: each player's `thisTurn` (spells cast, life gained, whether a permanent of
theirs left the battlefield; spec 0252: cards drawn, land played, life lost, attacked, crime committed);
`knownTop`, the cards a viewer itself put on top of its own library in a known order, in that viewer's
snapshot only; and a report card's `table`, the id of that card on the table, sent only while the
reader's own board shows it. Spec 0107: the attacking player's priority question at declare blockers may
carry "Change split" options, each with its `fight` (a blocked trampler that can trample over); a changed
split that kept the extra on the blockers is an `action` report (TRAMPLE_KEPT) for the defender only.
What may appear is `docs/game/MATCH_STATE_VISIBILITY.md`; every field is in `protocol/README.md`.

- Forge keeps no source for a change made by a spell or ability that resolved (its static id is
  0). The worker records the source while it resolves (`Causes`); a change it did not see made
  is said as "an effect", never guessed.
- Known limit: `counterFrom` names whatever was resolving when the counters were put on, so its
  number can include extra counters added by another card (Hardened Scales, Doubling Season).
- Forge's "hidden" keywords ("CARDNAME can't block.") are rules that are not printed on the
  card. The word does not mean secret information, so they may be sent to both players.

## Identity

```text
card:<forge id>     a card or token             typed: card and stack ids overlap
stack:<instance>    a stack entry
target:card:N / target:player:N / target:stack:N    targets
action:<n>:card:<id>  a playable ability -- distinct per ability of one object
number:N / divide:N / value:<text> / mana:... / <kind>:<index>   other answers
decisionId          rises for the whole match, across a game restart
stateRevision       rises with every snapshot
stateVersion        the revision a question was asked against
gameEpoch           1, then one more each time Karn Liberated restarts the game
```

An object id is never an action id (P6-AB); the action model is
`MATCH_ACTION_MODEL.md`.

## Refusals

`DECISION_REFUSED.reason`, one of:

```text
NOT_PENDING        nothing is being asked
WRONG_SEAT         the worker's own gate: not the seat being asked
DUPLICATE          that question was already answered
STALE_DECISION     not the current question (e.g. from game 1 in game 2)
STALE_STATE        asked against a board that has moved on
UNREACHABLE        the match cannot be answered (worker gone)
NOT_YOURS          not a match you are in, or not you being asked
PASS_NOT_ALLOWED   a mandatory question
PAUSED             spec 0120: the game is paused (a player's connection is
                   down); checked first; the question stays
```

A search on a question that is not searchable is refused with
`DECISION_SEARCH_REFUSED`, reason `NOT_SEARCHABLE`.

An `actionId` that was not offered is refused `STALE_DECISION` before
Forge sees it (P6-Q). Two tabs answering at once: exactly one is accepted (P6-R).
Clients branch on `reason`, never on text.

## Nested interaction

Forge may ask a question while another is open -- a spell cast in the
middle of a library search (Panglacial Wurm), mana paid for it, then
the search resumes. Each is its own `DECISION_REQUEST` with its own id,
asked one at a time in Forge's order; nothing is flattened into one
list (P6-AE).

## Non-object choices

A colour, a creature or land type, a number, a card name, a coin call,
a mode, a dungeon room: the allowed values are Forge's, sent as
options. A card name allows ~34,000 values, so that question is
**searchable**: the browser searches, the server sends the best 50, and
the answer must be one this player was sent (protocol/README.md,
P6-AG).

## Reconnect

A dropped socket changes nothing in the game. The question stays
pending -- a disconnect never passes, concedes or picks (§6.111) -- and
on reconnect the hello, snapshot and same question are sent again. The
snapshot is a new connection's first board, so its history lists come
whole (P11-D3) and it is never a delta (P11-D4). A page that gets a delta
it cannot build on asks for the whole board on the same connection
(`MATCH_RESYNC`), and only if none comes in 3 s closes it and reconnects.

**A connection that falls behind (P11-D6, spec 0119).** Each connection
has its own queue on the server (`SendQueue.kt`): the game and every other
connection never wait on one page's socket. When a connection's oldest
message has waited more than 10 s to go out (or 1,000 are waiting,
`QueueLimits`), the server closes it with `4002` "behind" (or ends it
outright if even that close cannot be written in 2 s) and logs `match <id>:
connection <c> fell behind (...): closed`. The page reconnects as from any
dropped connection.

**Catch-up after a stall (P11-D6, spec 0119).** A page coming back names the
board it holds (`resume=<gameEpoch>.<stateRevision>`, its delta base; a
fresh page or a refresh never does). The server keeps each seat's last 40
boards and the steps between them as sent (`SeatReplay.kt`, the public
view's for spectators, used only while `PROXIC_SPECTATOR_CATCHUP` is on,
default off) and answers from the seat's OWN list: the messages
after that board, announced by `MATCH_CATCHUP` (the first board whole, then
deltas through the new connection's stream); nothing at all when the page
holds the newest; today's whole board otherwise. A connection that stays
open but goes quiet is noticed by the page: the server's `MATCH_BEAT` every
2 s of quiet keeps a healthy line audible, 5 s with nothing heard shows
"Reconnecting to the game…" (after its 1.5 s settle) and 10 s closes it
(`4001` "silent") to come back with `resume`; the check starts once the
connection has been heard beating (players only), and one that runs late (a
hidden or frozen tab) judges nothing. Boards that arrive late (their
`sentAt` against their arrival) or missed are replayed at 3x on the page,
or, past 20 updates or 6 s of replay, the table goes straight to now and
"While you were away" lists the play log's lines (`catchUp.ts`). The
question for the returning player is shown once the table is live; the
page then sends `CAUGHT_UP`. The other player's game never waits.

**The game pauses while a player's connection is down (spec 0120).** A
player's match connection is pinged every 2 s and closed when a ping has had
no pong for 5 s (at least 5 s of silence: a drop pauses the game 5-7 s after
the line dies); the browser answers pings itself, so a tab that is hidden or
frozen stays connected while its connection is open (Amendment 2). When
a seat has no player connection left, the server pauses the game at once:
every answer is refused `PAUSED` (checked first), the worker is sent `HOLD`
(its own waits stop: the not-asked pass, the passed step's pause, the
stack's rest), and every page is told `MATCH_PAUSED`. When every dropped
seat is back with a connection whose page said `CAUGHT_UP` 2 s ago (or one
8 s old), the worker is sent `GO` (each wait runs again in full) and every
page `MATCH_RESUMED`. Each seat's paused time is added up for the game; the
away window opens 10 minutes after the drop or once that budget is spent.
Refresh, two tabs and a closed browser are covered by P6-R/S/T/BB;
on the live site a page reloaded mid-game was back in the same match
(P6-BK).

- A refused "End the game" for an away player is told to the player who pressed it, never to the
  away player.

## End and failure

When the game itself ends (a win, a draw, a concession), the final
snapshots are sent to every player before the end; a failure or an
abandon sends none (the worker is stopped). The match
then shows its result through the lobby (`ENDED` with the winner, or
`FAILED_*`/`TERMINATED` with no winner) and the question area is
cleared; a question from a finished match is never shown
(MATCH_RUNTIME.md).

**Concede (PHASE_07 §7.55)** is Forge's concession, not Arena's: the
server sends the worker `CONCEDE {seat}` for the authenticated user's own
seat; the worker queues it onto Forge's game thread (`DecisionGate.
interject`), where `Player.concede` and `checkGameOverCondition` run as in
Forge's own client, and every question still open is withdrawn. The game
then ends like any other, `ENDED` with Forge's winner, and the lobby's
`MATCH` message carries `concededSeat`. Refused with `NOT_STARTED` before
the game proper (the mulligan), as Forge's client refuses it; Abandon,
which has no winner, is the way out then. The seat is the player's OWN,
whoever is playing their turn: during a Mindslaver turn either player's
concession counts for the one who pressed it (owner 2026-12-07; the worker
matches seats by `getOriginalLobbyPlayer()`, as it does everywhere else).
Proved against Forge by
`scripts/lab/check-concede.py` (its `mindslaver-*` games included) and in the browser by `frontend/e2e/match-concede.spec.ts`.
