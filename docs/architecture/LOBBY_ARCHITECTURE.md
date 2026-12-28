# Lobby Architecture

**Required by PHASE_05 §5.224.** How a room works: who owns what,
what is persisted, and what happens when things go wrong.

The one sentence that explains most of the decisions below: **the
server is the room.** The browser renders what it is told and
predicts nothing (§5.73). Every rule lives in `RoomService`, inside
the transaction that does the writing, because a rule enforced in a
route is a rule the next route forgets.

---

## Room identity

A room is a `UUID`, and that is all it is.

**There is no join code.** PHASE 5 AMENDMENT 1 removed it: join codes
exist so strangers can find each other, and Arena has no
self-registration (§3.106) — the owner creates every account, so
there are no strangers. What went with the code: collision handling,
secure generation, regeneration, attempt throttling, code-error
privacy and code redaction in logs. They were all solving problems
the code itself created.

A room id is **not** a capability. Knowing one gets you nothing: the
only ways into a room are an invitation the server recorded (below) or
an Ask to join the host accepts (spec 0016), and a non-member reading a
room, or trying to change it, gets the same 404 as somebody naming an
id that was never issued (membership is checked before the host and
revision checks since 2026-11-04, owner; `LOBBY_PROTOCOL.md`). Rooms are
listed for everyone anyway (§7.64).

---

## Joining: presence and invitations

AMENDMENT 2. The host sees who is signed in and clicks a name.

```text
host clicks a name   →  INVITE          (server records it)
invited player       →  INVITED         (a prompt, not a seat)
they accept          →  INVITE_ACCEPT   (server SPENDS the record)
everybody in the room →  ROOM
```

The server-side record is the load-bearing part. Without it,
accepting would need only a room id — and a room id passed from one
user to another is a join code with extra steps. The invitation is
**consumed**, so it admits you once.

Invitations are in memory, because owner decision D2 limits them to
users who are online. After a restart there are no connections, so
there is nobody an invitation could still be reaching.

An invitation has **no timer** (it lived five minutes before spec 0016).
It ends when it is accepted, declined or withdrawn, when the seat fills,
when the room closes, or when one of the two has been offline 60 seconds
(a reload does not end it); the other side is told which.

Still forbidden: friends, friend requests, a social graph and public
invite URLs (§5.13). The room list is the one loosening: spec 0016 (R1)
shows every room to everyone as a card with its seats, and a player in
no room may **Ask to Join** one with an open seat (R3); the host accepts
or declines. There is still no code to type and no link that admits
anybody. **Players** lists every active account (`PLAYERS`: name,
picture, when last seen) and which of them are online and away right
now (presence) -- nothing about a deck.

---

- On the Lobby an invitation shows only as its card in the page. On every other page it is a
  pop-up, and its Accept goes to the Lobby (owner's choice).

## Membership and seats

`room_member`, keyed `(room_id, user_id)`.

- **One room at a time** (§5.5), enforced by the database: a unique
  index on `room_member (user_id)` (V036), because two tabs racing both
  pass the service's check. The second gets `ALREADY_IN_A_ROOM`. Until
  V036 (2026-11-04) only the check stood, and V006's comment wrongly
  credited the primary key, which allows one seat in each of two rooms.
- **Several sessions are one player** (§5.6). Opening a second tab is
  not a second member and does not announce an arrival.
- **A seat is a position, not an identity** (§5.26). Seat 1 today and
  seat 2 tomorrow is the same person; the identity is `user_id`.
- Joining takes the next free seat (§5.27). Never a chosen one.
- The last seat is taken under `SELECT ... FOR UPDATE`, so two people
  clicking at the same moment serialise and the second sees a full
  room (§5.22).

Membership is **persisted and independent of the WebSocket**. A
dropped connection does not remove anybody (§5.61); it only makes
them not-present.

---

## Host authority

Exactly one host per room: whoever created it (§5.15). The host is
also a player and occupies a seat (§5.16).

| The host may | The host may not |
| --- | --- |
| invite | choose another user's deck |
| remove a participant | mark another user ready |
| set the player count | act as another participant |
| prepare the match | bypass Deck Depot authorization |
| close the room | |

The right-hand column is enforced by the **shape of the endpoints**,
not by a check: `PUT /api/rooms/{id}/my-deck` has no field for whose
deck it is, so §5.44 cannot be expressed, let alone attempted.

**Host departure ends the room** (§5.18). Phase 5 implements no host
transfer, so a host leaving is the end of that room rather than a
succession puzzle.

---

## Presets

Server-authoritative, and there is exactly one: `OPEN_FORMAT_1V1`
(FMT-001, owner decision 2026-10-15).

No endpoint accepts a preset id. `GET /api/match-presets` says what
exists, so a browser holding a stale list is corrected rather than
believed (§5.94), and §5.220's "reject an unsupported preset" holds
by construction: there is nowhere to submit one.

**Two-Headed Giant is unreachable** (§5.221). It is not in the
catalog, there is no way to ask for it, and the player count is
held at 2 by the service (the one preset seats two). The schema's CHECK
is wider, `BETWEEN 2 AND 8` (V006), so a seat model that holds more stays
reachable (FMT-005).

---

## Deck selection

Each player chooses their own, from the Phase 4 library: decks they
own plus decks shared with them (§5.41).

`DeckAuthorization.canUseDeck(userId, deckId)` is **the only deck
question** (§5.42, carry-forward C5). It is computed from the database
on the asking, which is what makes §5.51 work: a share revoked a
second ago is already false. It does not decide format legality — a
deck you may use can still be an illegal deck.

A deck id you do not hold is not a key to anything: the refusal is
identical to the one for a deck that does not exist (§5.43), so a
member cannot probe which deck ids are real.

### Privacy — what the table sees

§5.46, §5.47 and §5.140, and this was wrong at first:

```text
your own seat        deck id + deck NAME
everybody else's     deckSelected: true | false
```

The snapshot is built **per viewer**. The first version sent one
payload to everybody carrying every member's deck id and name; §5.140
forbids exactly that ("do not return one overbroad payload to all
clients when deck information differs by viewer") and §5.47 says
another participant does not need an opponent's deck display name. A
deck name is the title of a private object in somebody's Deck Depot,
and it may be a deck a third party shared with them.

Deck **contents** never travel at all.

### When access changes underneath a room

§5.50, §5.51. Three triggers. The first two clear the selection *and*
the readiness that rested on it; preparation clears neither on its own
check:

| Trigger | What happens |
| --- | --- |
| share revoked | that recipient's seat is cleared; everyone else keeps their deck (if the game was prepared, nobody stays ready) |
| deck deleted | every seat holding it is cleared, in every active room |
| preparation | `canUseDeck` is asked again for every seat (§5.93); a seat that fails is a `SETUP_PROBLEM` and is not cleared; a deck that fails the Forge check (step 2) clears that seat's readiness, never its selection |

The members are told, rather than finding out when the host cannot
start the match.

A deck deletion also has a **database backstop** (`V009`): a trigger
clears readiness before the foreign key nulls the selection. Without
it the two constraints collided — `ON DELETE SET NULL` wrote a row
that `room_member_ready_needs_deck` rejected — and the owner's Deck
Depot delete failed outright.

---

## Readiness

Server-authoritative, and yours alone to change (§5.57).

- Ready requires a deck (§5.56), enforced in the service **and** by a
  CHECK constraint, so "ready with no deck" is unrepresentable rather
  than merely unlikely.
- Readying re-checks `canUseDeck` rather than trusting the choice
  made a minute ago.
- Readiness is cleared by: changing your own deck (§5.59), a material
  room change such as the player count (§5.60), losing access to your
  deck (everyone's, if the game is prepared), a failed preflight for your deck (§5.98), cancelling a
  preparation (§5.117), a guest leaving or being removed while the game
  is prepared (everyone's; owner 2026-11-04), a member unticking ready
  while the game is prepared (everyone's; owner 2026-11-04), a guest taken out for
  being away (everyone's, prepared or not; spec 0054), a game
  ending or failing to start (everyone's; `MatchRecords.releaseRoom`), and
  **a server restart** (§5.198).

---

## Presence

In memory, never persisted (§5.120). Presence is connection state;
after a restart there are no connections, so everybody is correctly
disconnected without anything having to write that down.

Announced on a user's **first** connection and **last** disconnection,
not per tab (§5.6).

Presence is also a precondition for preparing a match (§5.92): a
player who closed their tab cannot answer Forge's first prompt.

---

- A player is away after 5 minutes with no mouse, keyboard, wheel or touch; a hidden tab gets
  none, so it goes away too. A game that is asking them something holds them active, and with
  several tabs they are away only when every tab is (owner's choice).
- The page tells the server only when active turns to away or back, never each movement.

## Voice (Discord)

- Rooms and games never call Discord. The lobby only nudges `DiscordVoice`, which works on its
  own thread, reads the open rooms itself and makes Discord match them. A Discord failure is
  logged and shown to administrators, and only hides the voice buttons.
- No table channel is stored in the database. After a restart, a channel under Proxic Tables
  that is named as exactly one open room is that room's again, and every other channel there is
  emptied into Lobby and deleted. So nobody should keep a channel of their own in that category.
- When the host closes or leaves the room, everyone in its channel goes to Lobby at once; a room
  that closes any other way waits one minute. A linked player who leaves is moved to Lobby only
  if they are in that room's channel. A player the host removes is not moved. (owner's choice)
- Faces from Discord are fetched by the server and served from `/api/voice/faces/{id}`: the
  page's pictures all come from Arena (`img-src 'self'`), and a player's browser asks Discord
  for nothing until the player opens it.
- One Discord account belongs to at most one Arena account. Linking uses a random `state` that
  works once and is tied to the player and their session; the access token is revoked at once
  and never stored.
- A plain click on a voice button tries the Discord app first and opens the browser only if the
  page still has the focus after 2 seconds (owner's choice). The link keeps its https address,
  so a middle click or "Copy link" still works.
- The page must know before the click whether the bot moves the player or Discord opens
  (`VOICE_YOU`): a browser can block a tab opened after waiting for an answer.

## Realtime

**One socket: `/ws/user`** — the authenticated connection Phase 3
built (carry-forward C3). §5.66 permits following project
conventions, and the reason to take that permission is that
authentication and the 30-second revalidation already live there. A
second socket would reimplement both, and one of them would drift.

There is **no `/ws/rooms/{roomId}`**, which is why §5.215's "direct
room socket attack" has nothing to attack.

Client vocabulary: `PING`, `INVITE`, `INVITE_ACCEPT`,
`INVITE_DECLINE`, `INVITE_WITHDRAW`, `JOIN_ASK`, `JOIN_CANCEL`,
`JOIN_ACCEPT`, `JOIN_DECLINE` (spec 0016), `CHAT`, `REACT`, `ACTIVITY`, `CHAT_EDIT`, `CHAT_DELETE` (spec 0158). Everything else is server-to-client. See
`LOBBY_PROTOCOL.md`.

Chat is AMENDMENT 3: one global channel, bounded length, rate limited,
sender identity from the session. Since spec 0013 a line or reaction
marked `scope: "game"` goes only to the players of the sender's game, on
the same socket and under the same limits. Since spec 0158 (owner
2026-12-06) it is kept in the database rather than memory only: the
lobby's last 100 lines and a game's lines while the game exists (through
its 30-minute end screen, then the room sweep deletes them), with their
reactions; a page is sent them when it connects, and a restart keeps them.
Admin's fresh-start purge clears the lobby's lines; a game's go with its
game (spec 0048, `admin/AdminPurge.kt`).
Authors edit and delete their own lines; administrators delete any line
they can see (`lobby/ChatDesk.kt`, `lobby/ChatStore.kt`).

---

- Make a new `Frame` for every connection a message goes to: sending uses a frame up, so one
  frame given to two connections reaches the second one empty. Queue the text, and build the
  frame as it leaves.
- In a socket's receive loop, a timeout (a quiet player) and a closed channel (a player who has
  gone) are different results and are handled apart. Treated as one, a dead connection spins,
  asks the database on every pass and never announces the departure.

## Room state machine

```text
                prepare-match
   OPEN ──────────────────────────► READY_FOR_MATCH
      ◄──────────────────────────
             cancel-preparation, or a guest leaves / is removed / is away,
             a member unticks ready, or a chosen deck is deleted or no
             longer shared
      │                                    │
      │ host closes / host leaves          │ restart
      ▼                                    ▼
   CLOSED                               OPEN (setup invalidated)

   READY_FOR_MATCH ──── match launched ───► IN_MATCH ──── match ends ───► OPEN
                                             (PHASE_06; nothing in the lobby changes it)

   OPEN or READY_FOR_MATCH ──── idle, or host away ───► CLOSED   (spec 0054)
   OPEN or READY_FOR_MATCH ──── an update is coming ───► CLOSED  (spec 0146; 10 minutes after the hold listed it)
   OPEN or READY_FOR_MATCH ──── host closes / host leaves ───► CLOSED
   any active room ──── an administrator closes it ───► CLOSED   (§7.67; a game in it is abandoned first)
```

`CLOSED` (and `EXPIRED`, which rooms closed by the old 24-hour rule
carry; nothing sets it since spec 0054) are terminal. Both end the
memberships and invalidate any unconsumed setup; the room row survives
as a record until the sweep removes it.

While `READY_FOR_MATCH`, ordinary configuration is blocked (§5.116).
Cancelling is the way back; a guest leaving, being removed or being
taken out for being away (spec 0054) is too,
and ends the setup (owner 2026-11-04: before then Start game could
seat a player who had left). Unticking ready ends it the same way
(owner 2026-11-04); the page greys the tick out while the game is
prepared, so this is the server's guard for a request from elsewhere.
A chosen deck that is deleted, or no longer shared with the player who
chose it, ends it too (spec 0241, `RoomDeckWatch`): the room used to stay
prepared with a game that could not start, and the prepared seat kept the
deck from being deleted.

---

## Optimistic concurrency

Every mutation a player makes bumps `room.revision`. A restart's
`RoomRecovery` bumps it when it reopens a prepared room, but not when
it only resets readiness in an open one. A client may send
`expectedRoomRevision`, and a mismatch is `409 ROOM_REVISION_STALE`
rather than a silent overwrite (§5.136, §5.137).

It is checked **inside the transaction, after the row lock**, which
is the only place the answer cannot go stale between the check and
the write.

Leaving and closing deliberately do **not** take one. They are
statements of intent, not edits to state: "I want out" does not stop
being true because somebody else changed their deck while you
clicked.

---

## Persistence

PostgreSQL, always (§5.118). The authoritative room is never only in
memory.

```text
room                  identity, name, host, preset, count, status, revision, activity
room_member           seat, selected deck, ready
match_setup           the frozen snapshot (see MATCH_SETUP_CONTRACT.md)
match_setup_player    its seats
```

In memory, and only in memory: presence, pending invitations. The chat
is kept in the database since spec 0158 (`chat_message`, `chat_reaction`).

Persisted rooms are why a server restart, a browser refresh and a
network blip do not destroy a lobby (§5.119).

---

- Spectators see the game's public play log only: they are not shown the players' chat and can't
  write in it (owner's choice).

## Expiration

Spec 0054 (owner, 2026-11-03; it replaced D4's 24 hours of
inactivity): a room in the lobby closes after **30 minutes** with nothing
happening while the host is alone, **2 hours** once a second player is
in it; a host offline **10 minutes** closes it, a guest offline 10
minutes is taken out; the room warns its members **5 minutes** before an
idle close. A room with a game in it is never closed this way. All four
are server settings (`PROXIC_ROOM_ALONE_MINUTES`,
`PROXIC_ROOM_TOGETHER_MINUTES`, `PROXIC_AWAY_MINUTES`,
`PROXIC_ROOM_WARNING_MINUTES`; `ServerConfig`, `RoomTimeouts`).

Activity is joining, leaving, configuring, selecting a deck, readying, a
host action (§5.124), "Keep It Open", and -- at most once a minute --
sending an invitation or a lobby chat line from one of the room's
members (a reaction does not count). A game starting and a game ending
write it too (a room back from a game starts a fresh clock), as do a
seat losing access to its deck, a failed preflight clearing seats, and
an away guest being taken out. **A browser holding a socket open is not
activity** — that is why `last_activity_at` is written by those
operations and never by the heartbeat.

A sweep every minute closes them (`ROOM_CLOSED` with reason `IDLE_30`,
`IDLE_120` or `HOST_AWAY`; a guest taken out gets `ROOM_REMOVED`,
reason `AWAY`), ends the memberships, invalidates any unconsumed setup
and tells whoever was in it. The same sweep closes a room with no game
10 minutes after the update hold first listed it (spec 0146 "Update
coming": `ROOM_CLOSED` reason `UPDATE_COMING`, `RoomMaintenance`;
`UpdateWaiting.roomWarning`); while the hold is on no room opens
(`UPDATE_WAITING`, `LOBBY_PROTOCOL.md`). Once an hour, finished rooms older than
seven days are removed — a diagnostics window, not an archive (§5.126) —
rooms that played a game included, with their setups (owner 2026-11-04,
V037; they were kept forever before). The match keeps the room and
setup ids as history; nothing about a finished game reads the room.
A room whose match is still starting or running is never removed
(`RoomExpiry.purgeFinished`).

Unlike the session sweep, this one is **not housekeeping**: nothing
else closes an idle room, so if it stopped running, abandoned rooms
would stay joinable forever. A room can outlive its limit by up to a
minute.

---

## Recovery

What a restart puts right, before the routes open:

| | |
| --- | --- |
| rooms, members, configuration, deck selections | **kept** (§5.119, §5.120) |
| presence | everybody disconnected, automatically — it never left memory |
| the chat | **kept** since spec 0158: the lobby's last 100 lines, a game's while its game exists (`ChatStore`) |
| readiness | **reset** (§5.198) |
| an unconsumed prepared setup | **invalidated**, room back to `OPEN` (§5.122, §5.213) |
| a room whose game the restart ended | back to `OPEN`, with a fresh clock (spec 0054; `MatchRecovery`) |

Readiness is reset because "ready" is a claim about a person who is
watching, and after a restart nobody is — every socket died with the
old process. A table showing itself ready, in front of two people who
have gone to bed, is the state this prevents.

A restart is **not** activity, so it does not extend a room's life. A
server bounced nightly must not keep dead rooms alive forever. The one
exception is a room whose game the restart ended: it comes back with a
fresh clock, as after any game (spec 0054), because its clock was
counted from the game's start.

---

## See also

- `LOBBY_PROTOCOL.md` — the wire: routes, events, fields, codes
- `MATCH_SETUP_CONTRACT.md` — the Phase 6 handoff
- `DECK_AUTHORIZATION.md` — `canUseDeck`, from Phase 4
- `docs/operations/troubleshooting/LOBBY.md` — when it misbehaves
- `docs/history/phases/phase-05/PHASE_05_LOBBY_GAME_ROOMS_MATCH_SETUP_LOCKED.md` — the specification and its five amendments
