# Lobby Architecture

How a room works: who owns what, what is kept, and what happens when things go wrong. The messages themselves are in `LOBBY_PROTOCOL.md`.

**The server is the room.** The browser draws what it is told and predicts nothing. Every rule lives in `RoomService` (with `RoomDecks` and the other classes beside
it), inside the transaction that does the writing, because a rule enforced in a route is a rule the next route forgets.

---

## Room identity

A room is a `UUID`, and that is all it is.

**There is no join code.** Codes exist so strangers can find each other. Arena has no self-registration: every account comes from an administrator's invitation or `arena-admin`, or is a new install's first, made with its setup code, so there are no strangers. Codes
would bring collisions, secure generation, attempt throttling and log redaction, all to solve problems the code itself creates.

A room id is **not** a capability. The only ways into a room are an invitation the server recorded, or an Ask to Join the host accepts. A non-member who reads a room, or
tries to change it, gets the same 404 as somebody naming an id that was never issued: membership is checked before the host and revision checks. Rooms are listed for
everyone anyway.

---

## Joining: presence and invitations

The host sees who is signed in and clicks a name.

```text
host clicks a name    →  INVITE          (server records it)
invited player        →  INVITED         (a prompt, not a seat)
they accept           →  INVITE_ACCEPT   (server SPENDS the record)
everybody in the room →  ROOM
```

- **The server's record is the load-bearing part.** Without it, accepting would need only a room id, and a room id passed from one user to another is a join code with extra
  steps. The invitation is **consumed**, so it admits you once.
- Invitations are in memory, because only a player who is online can be invited (owner's choice). After a restart there are no connections, so there is nobody an invitation
  could still be reaching.
- **An invitation has no timer.** It ends when it is accepted, declined or withdrawn, when the seat fills, when the room closes, or when one of the two has been offline 60
  seconds (a reload does not end it). The other side is told which.
- The room list shows every room to everyone as a card with its seats. A player in no room may **Ask to Join** one with an open seat; the host accepts or declines.
- **Players** lists every active account (`PLAYERS`: name, picture, when last seen); presence says who is online and away now. Neither says anything about a deck.
- **Not offered:** friends, friend requests, a social graph, public invite URLs, a code to type, or a link that admits anybody.
- On the Lobby an invitation shows only as its card in the page. On every other page it is a pop-up, and its Accept goes to the Lobby (owner's choice).

---

## Membership and seats

`room_member`, keyed `(room_id, user_id)`.

- **One room at a time**, enforced by the database: a unique index on `room_member (user_id)` (V036), because two tabs racing both pass the service's check. The second gets
  `ALREADY_IN_A_ROOM`. The primary key alone would allow one seat in each of two rooms.
- **Several sessions are one player.** Opening a second tab is not a second member and does not announce an arrival.
- **A seat is a position, not an identity.** Seat 1 today and seat 2 tomorrow is the same person; the identity is `user_id`.
- Joining takes the next free seat, never a chosen one.
- The last seat is taken under `SELECT ... FOR UPDATE`, so two people clicking at the same moment are served one after the other and the second sees a full room.

Membership is **persisted and independent of the WebSocket**. A dropped connection only makes a player not present. It does not remove them at once (see "Expiration").

---

## Host authority

Exactly one host per room: whoever created it. The host is also a player and occupies a seat.

| The host may | The host may not |
| --- | --- |
| invite | choose another user's deck |
| remove a participant | mark another user ready |
| set the player count | act as another participant |
| prepare the match | bypass Deck Depot authorization |
| close the room | |

The right-hand column is enforced by the **shape of the endpoints**, not by a check: `PUT /api/rooms/{id}/my-deck` has no field for whose deck it is, so choosing another
player's deck cannot be expressed, let alone attempted.

**The host leaving ends the room.** There is no host transfer.

---

## Presets

There are 2, held by the server (`room/RoomFormat.kt`): `OPEN_FORMAT_1V1`, which every new room starts with, and `COMMANDER_1V1`
(AGENTS FMT-001).

The host changes it with `PUT /api/rooms/{id}/format`; an id the server does not hold is refused. A deck with a commander fits a
Commander room only, and any other deck an Open Format room only: asked when a deck is chosen, at Ready, and again at Start.

**The computer** can take the open seat (`room/ComputerSeat.kt`). Every such seat names one account that nobody can sign in
to and no list shows (`TheComputer`), it is always ready once its deck is chosen, and a game against it counts for nothing in
the Hall of Champions.

**Two-Headed Giant is unreachable.** It is not in the catalog, there is no way to ask for it, and the service holds the player count at 2. The schema's CHECK is wider,
`BETWEEN 2 AND 8` (V006), so a seat model that holds more stays reachable (AGENTS FMT-005).

---

## Deck selection

Each player chooses their own: decks they own plus decks shared with them.

`DeckAuthorization.canUseDeck` is **the only deck question**. It is computed from the database on the asking, so a share revoked a second ago is already false. It does not
decide format legality: a deck you may use can still be an illegal deck.

A deck id you do not hold is not a key to anything. The refusal is identical to the one for a deck that does not exist, so a member cannot probe which deck ids are real.

### Privacy: what the table sees

```text
your own seat        deck id + deck NAME
everybody else's     deckSelected: true | false
```

The snapshot is built **per viewer**; never send one payload to every member. A deck name is the title of a private object in somebody's Deck Depot, and it may be a deck a
third party shared with them. Deck **contents** never travel at all.

### When access changes underneath a room

The first two rows clear the selection *and* the readiness that rested on it, the third only the readiness (`RoomDeckWatch`). Preparation clears neither on its own check.

| Trigger | What happens |
| --- | --- |
| share revoked | that recipient's seat is cleared; everyone else keeps their deck |
| deck deleted | every seat holding it is cleared, in every active room |
| a chosen deck's cards are changed (Update) | every seat holding it keeps it and is no longer ready |
| preparation | `canUseDeck` is asked again for every seat; a seat that fails is a `SETUP_PROBLEM` and is not cleared. A deck that fails the check in Forge clears that seat's readiness, never its selection |

If the game was already prepared, any of the first three also ends the setup, opens the room again and leaves nobody ready. Otherwise the room would stay prepared with a
game that cannot start, and the prepared seat would keep the deck from being deleted.

The members are told, rather than finding out when the host cannot start the match.

A deck deletion also has a **database backstop** (V009): a trigger clears readiness before the foreign key nulls the selection. Without it `ON DELETE SET NULL` writes a row that
`room_member_ready_needs_deck` rejects, and the owner's Deck Depot delete fails outright.

---

## Readiness

Server-authoritative, and yours alone to change.

- Ready requires a deck, enforced in the service **and** by a CHECK constraint, so "ready with no deck" cannot be stored.
- A person alone in the room with the computer says ready by starting: `Room.isReady` counts them as ready once their deck is chosen (the owner's choice).
- Readying asks `canUseDeck` again rather than trusting the choice made a minute ago.

| Readiness is cleared by | Whose |
| --- | --- |
| changing your own deck | yours |
| a material room change, such as the player count | everyone's |
| losing access to your deck | yours; everyone's if the game is prepared |
| your deck's cards being changed, by you or by the owner who shares it | yours; everyone's if the game is prepared |
| a failed preflight for your deck | yours |
| cancelling a preparation | everyone's |
| a guest leaving or being removed while the game is prepared | everyone's (owner's choice) |
| a member unticking ready while the game is prepared | everyone's (owner's choice) |
| a guest taken out for being away, prepared or not | everyone's |
| a game ending or failing to start (`MatchRecords.releaseRoom`) | everyone's |
| **a server restart** | everyone's |

---

## Presence

In memory, never persisted. Presence is connection state: after a restart there are no connections, so everybody is correctly disconnected without anything having to write that
down.

- Announced on a user's **first** connection and **last** disconnection, not per tab.
- Presence is a precondition for preparing a match: a player who closed their tab cannot answer Forge's first question.
- A player is away after 5 minutes with no mouse, keyboard, wheel or touch. A hidden tab gets none, so it goes away too. A game that is asking them something holds them active, and
  with several tabs they are away only when every tab is (owner's choice).
- The page tells the server only when active turns to away or back, never each movement.

## Voice (Discord)

- Rooms and games never call Discord. The lobby only nudges `DiscordVoice`, which works on its own thread, reads the open rooms itself and makes Discord match them. A Discord failure is
  logged and shown to administrators, and only hides the voice buttons.
- No table channel is stored in the database. After a restart, a channel under Proxic Tables that is named as exactly one open room is that room's again, and every other channel there
  is emptied into Lobby and deleted. So nobody should keep a channel of their own in that category.
- When the host closes or leaves the room, everyone in its channel goes to Lobby at once; a room that closes any other way waits one minute. A linked player who leaves is moved to Lobby
  only if they are in that room's channel. A player the host removes is not moved. (owner's choice)
- Faces from Discord are fetched by the server and served from `/api/voice/faces/{id}`: the page's pictures all come from Arena (`img-src 'self'`), and a player's browser asks Discord
  for nothing until the player opens it.
- One Discord account belongs to at most one Arena account. Linking uses a random `state` that works once and is tied to the player and their session; the access token is revoked at once
  and never stored.
- A plain click on a voice button tries the Discord app first and opens the browser only if the page still has the focus after 2 seconds (owner's choice). The link keeps its https address,
  so a middle click or "Copy link" still works.
- The page must know before the click whether the bot moves the player or Discord opens (`VOICE_YOU`): a browser can block a tab opened after waiting for an answer.

---

## Realtime

**One socket: `/ws/user`**, which carries the account's session and its 30-second revalidation as well as the lobby. A second socket would build both again, and one of them would drift.

There is **no `/ws/rooms/{roomId}`**, so there is no room socket to attack.

What a page may send, and everything it is sent, is in `LOBBY_PROTOCOL.md`.

- Make a new `Frame` for every connection a message goes to: sending uses a frame up, so one frame given to two connections reaches the second one empty. Queue the text, and build the
  frame as it leaves.
- In a socket's receive loop, a timeout (a quiet player) and a closed channel (a player who has gone) are different results and are handled apart. Treated as one, a dead connection spins,
  asks the database on every pass and never announces the departure.

### Chat

- One global channel. Each line has a bounded length, is rate limited, and takes its sender from the session.
- A line or reaction marked `scope: "game"` goes only to the players of the sender's game, on the same socket and under the same limits.
- **It is kept in the database** (`chat_message`, `chat_reaction`; owner's choice): the lobby's last 100 lines, and a game's lines while the game exists (through its 30-minute end screen, then
  the room sweep deletes them), with their reactions. A page is sent them when it connects, and a restart keeps them.
- Admin's fresh-start purge clears the lobby's lines; a game's go with its game (`admin/AdminPurge.kt`).
- Authors edit and delete their own lines. Administrators delete any line they can see (`lobby/ChatDesk.kt`, `lobby/ChatStore.kt`).
- Spectators see the game's public play log only: they are not shown the players' chat and can't write in it (owner's choice).

---

## Room state machine

```text
                prepare-match
   OPEN ──────────────────────────► READY_FOR_MATCH
      ◄──────────────────────────
             cancel-preparation, or a guest leaves / is removed / is away,
             a member unticks ready, or a chosen deck is deleted,
             changed or no longer shared
      │                                    │
      │ host closes / host leaves          │ restart
      ▼                                    ▼
   CLOSED                               OPEN (setup invalidated)

   READY_FOR_MATCH ──── match launched ───► IN_MATCH ──── match ends ───► OPEN
                                             (nothing in the lobby changes it)

   OPEN or READY_FOR_MATCH ──── idle, or host away ───► CLOSED
   OPEN or READY_FOR_MATCH ──── an update is coming ───► CLOSED  (10 minutes after the hold listed it)
   OPEN or READY_FOR_MATCH ──── host closes / host leaves ───► CLOSED
   any active room ──── an administrator closes it ───► CLOSED   (a game in it is abandoned first)
```

`CLOSED` is terminal, and so is `EXPIRED`, which only old rows carry: nothing sets it. Closing ends the memberships and invalidates any unconsumed setup. The room row stays as a record until
the sweep removes it.

While `READY_FOR_MATCH`, ordinary configuration is blocked and cancelling is the way back. Anything that takes a player or a deck out of a prepared room ends the setup, or Start Game could seat a
player who has left. The page greys the ready tick out while the game is prepared, so unticking it there is the server's guard for a request from elsewhere.

---

## Optimistic concurrency

Every mutation a player makes bumps `room.revision`, except what only restarts the idle clock (Keep It Open, a chat line, an invitation). A restart's `RoomRecovery` bumps it when it reopens a prepared room, but not when it only resets readiness in an open one. A client may send
`expectedRoomRevision`, and a mismatch is `409 ROOM_REVISION_STALE` rather than a silent overwrite.

It is checked **inside the transaction, after the row lock**, the only place the answer cannot go stale between the check and the write.

Leaving and closing deliberately do **not** take one. They are statements of intent, not edits: "I want out" does not stop being true because somebody else changed their deck while you clicked.

---

## Persistence

PostgreSQL, always. The authoritative room is never only in memory, which is why a server restart, a browser refresh and a network blip do not destroy a lobby.

```text
room                          identity, name, host, preset, count, status, revision, activity
room_member                   seat, selected deck, ready
match_setup                   the frozen snapshot (see MATCH_SETUP_CONTRACT.md)
match_setup_player            its seats
chat_message, chat_reaction   the chat
```

In memory, and only in memory: presence and pending invitations.

---

## Expiration

How long a room with no game in it may sit (owner's choice; server settings, `ServerConfig`, `RoomTimeouts`):

| | Default | Setting |
| --- | --- | --- |
| nothing happening, the host alone (the computer is no company): the room closes | 30 minutes | `PROXIC_ROOM_ALONE_MINUTES` |
| nothing happening, a second player in it: the room closes | 2 hours | `PROXIC_ROOM_TOGETHER_MINUTES` |
| the host offline: the room closes. A guest offline: they are taken out | 10 minutes | `PROXIC_AWAY_MINUTES` |
| how long before an idle close its members are warned | 5 minutes | `PROXIC_ROOM_WARNING_MINUTES` |

A room with a game in it is never closed this way. One case of its own: a game against the computer whose player has been gone as long as a room with one person may sit (30 minutes) is ended with no result (`endLeftToTheComputer`,
looked at each minute), since nobody else is there to end it and it holds a worker and an update back.

**What counts as activity:** joining, leaving, configuring, selecting a deck, readying, a host action, "Keep It Open", and (at most once a minute) sending an invitation or a lobby chat line from one of
the room's members. A reaction does not count. A game starting and a game ending count too, so a room back from a game starts a fresh clock, as do a seat losing access to its deck, a chosen deck's cards being changed, a failed preflight
clearing seats, and an away guest being taken out.

**A browser holding a socket open is not activity**: `last_activity_at` is written by those operations and never by the heartbeat.

**A sweep every minute** (`RoomMaintenance`):

- closes idle rooms (`ROOM_CLOSED` reason `IDLE_30`, `IDLE_120` or `HOST_AWAY`), takes out an away guest (`ROOM_REMOVED`, reason `AWAY`), ends the memberships, invalidates any unconsumed setup and tells
  whoever was in it;
- closes a room with no game 10 minutes after the update hold first listed it (`ROOM_CLOSED` reason `UPDATE_COMING`; `UpdateWaiting.roomWarning`). While the hold is on, no room opens (`UPDATE_WAITING` in
  `LOBBY_PROTOCOL.md`).

**Once an hour**, finished rooms older than seven days are removed, rooms that played a game included, with their setups. That is a diagnostics window, not an archive. The match keeps the room and setup ids
as history; nothing about a finished game reads the room. A room whose match is still starting or running is never removed (`RoomExpiry.purgeFinished`).

The sweep is **not housekeeping**: nothing else closes an idle room, so if it stopped, abandoned rooms would stay joinable for ever. A room can outlive its limit by up to a minute.

---

## Recovery

What a restart puts right, before the routes open:

| | |
| --- | --- |
| rooms, members, configuration, deck selections | **kept** |
| presence | everybody disconnected, automatically: it never left memory |
| the chat | **kept**: the lobby's last 100 lines, a game's while its game exists (`ChatStore`) |
| readiness | **reset** |
| an unconsumed prepared setup | **invalidated**, room back to `OPEN` |
| a room whose game the restart ended | back to `OPEN`, with a fresh clock (`MatchRecovery`) |

Readiness is reset because "ready" is a claim about a person who is watching, and after a restart nobody is: every socket died with the old process.

A restart is **not** activity, so it does not extend a room's life: a server restarted nightly must not keep dead rooms alive for ever. The one exception is a room whose game the restart ended. Its clock was
counted from the game's start, so it comes back with a fresh one, as after any game.

---

## See also

- `LOBBY_PROTOCOL.md` — the wire: routes, events, fields, codes
- `MATCH_SETUP_CONTRACT.md` — the frozen setup a match starts from
- `DECK_AUTHORIZATION.md` — `canUseDeck`
- `docs/operations/troubleshooting/LOBBY.md` — when it misbehaves
