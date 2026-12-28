# Lobby Protocol

**Required by PHASE_05 §5.225.** The wire: routes, socket events,
what a snapshot contains, and what the refusals mean.

Two rules run through all of it:

- **Identity is never a client claim** (§5.67). The server reads the
  session, never a field. A message may say *who to invite*; it can
  never say *who is inviting*.
- **Nothing in a message tells a client what it may DO.** A client
  learning it is the host is being told what to render, not what it
  is allowed to ask for. Every rule is re-checked server-side.

---

## Authentication

| | |
| --- | --- |
| HTTP | session cookie, plus `X-CSRF-Token` on every mutation (§3.51) |
| WebSocket | the same session cookie authenticates the upgrade (§3.78) |

`/api/rooms` and `/api/match-presets` are behind the same intercept as
`/api/decks` (carry-forward C4): `requireAuth`, then `csrfOk`, then
the principal is stashed. One gate, not two.

The socket re-validates the session **every 30 seconds** and ends the
connection when it has been revoked (§3.81).

---

## HTTP routes

All under `/api`. Every one requires a session.

### Rooms

| Method | Path | Who | Answer |
| --- | --- | --- | --- |
| `POST` | `/rooms` | any | `201` + room; optional body `{"name": "…"}` (PHASE_07 Amendment 9: one line; spec 0259 item 7: ≤ 17 characters, what fits one line in every Players row, was 40; a room already open keeps its name; `422 INVALID_ROOM_NAME`). Spec 0067: every game can be spectated -- spec 0047's `watchable` is gone (an old page's field is ignored) |
| `GET` | `/rooms/current` | any | `200` + room **or `null`** |
| `GET` | `/rooms/{roomId}` | members | `200` + room |
| `POST` | `/rooms/{roomId}/leave` | members | `200` + room |
| `POST` | `/rooms/{roomId}/close` | host | `200` + room |
| `DELETE` | `/rooms/{roomId}/members/{userId}` | host | `200` + room |
| `PUT` | `/rooms/{roomId}/my-deck` | members | `200` + room |
| `PUT` | `/rooms/{roomId}/ready` | members | `200` + room |
| `PUT` | `/rooms/{roomId}/player-count` | host | `200` + room |
| `POST` | `/rooms/{roomId}/keep-open` | members | `200` + room; starts the idle clock again (spec 0054, below) |

**There is no join route.** AMENDMENT 1 removed join codes; the way in
is over the socket -- an invitation accepted, or a request to join
(`JOIN_ASK`) the host accepts (spec 0016, below). Since PHASE_07 §7.64
every room is LISTED (`ROOMS` below), so a room id is no secret; the
consumed invitation is what stands between the list and a seat.

### Match setup

| Method | Path | Who |
| --- | --- | --- |
| `POST` | `/rooms/{roomId}/prepare-match` | host |
| `POST` | `/rooms/{roomId}/cancel-preparation` | host |
| `GET` | `/rooms/{roomId}/match-setup` | members |
| `GET` | `/match-presets` | any signed-in user |

### Bodies

```jsonc
// PUT /rooms/{id}/my-deck    — null clears the selection
{ "deckId": "uuid | null", "expectedRoomRevision": 42 }

// PUT /rooms/{id}/ready
{ "ready": true, "expectedRoomRevision": 42 }

// PUT /rooms/{id}/player-count
{ "playerCount": 2, "expectedRoomRevision": 42 }
```

`expectedRoomRevision` is optional everywhere it appears (§5.136).
`DELETE` and `prepare-match` carry no body, so theirs rides in the
query string: `?expectedRoomRevision=42`.

There is **no field for whose** deck or readiness. That is how §5.44
is enforced — the host cannot assign a deck because the endpoint
cannot express it — and a body that adds one is ignored (§5.216).

---

## The room snapshot

```jsonc
{
  "room": {
    "roomId": "…",
    "name": "Kitchen Table",   // PHASE_07 Amendment 9; "<host>'s room" when unnamed
    "hostUserId": "…",
    "presetId": "OPEN_FORMAT_1V1",
    "desiredPlayerCount": 2,
    "status": "OPEN | READY_FOR_MATCH | IN_MATCH | CLOSED",  // EXPIRED: old rows only
    "revision": 42,
    "everyoneReady": false,
    "members": [
      {
        "userId": "…",
        "displayName": "…",       // spec 0154: no username, never an email
        "seatNumber": 1,
        "ready": false,
        "isHost": true,
        "deckSelected": true,
        "selectedDeckId": "…",      // viewer's own seat only
        "selectedDeckName": "…",    // viewer's own seat only
        "avatar": "avatar-07"       // P11-E5; null = the default face
      }
    ]
  }
}
```

### Viewer-specific fields

§5.46, §5.47, §5.140. **The snapshot is built per viewer**, and the
HTTP response and the socket message are built the same way — from
one `RoomView`, so the two cannot drift.

```text
your own seat        deckSelected + selectedDeckId + selectedDeckName
every other seat     deckSelected
```

A deck **name** is the title of a private object in somebody's Deck
Depot, possibly one a third party shared with them. The table needs
to know a seat has decided; what it decided is the chooser's
business. Deck **contents** never appear here at all.

Never present, for anybody: session data, account security data,
deck contents, the Deck Depot share graph (§5.141).

### `avatar` (P11-E5, owner 2026-11-22)

Each seat's avatar, the same for every viewer: the name of one of the
set (`avatar-01` .. `avatar-132`), or `null` for the default face. It is
always present, `null` included; a client that finds it absent is
talking to an older server and asks elsewhere (`lobbyView.ts`
`avatarOf`). Only an **active** account's avatar is sent, as `PLAYERS`
lists them (P11-E2): a disabled player's seat says `null`, the default
face. It is there so a freshly opened room draws the other seat's own
face before the socket's `PLAYERS` list lands; once that list has
arrived, the list is the truth. Read when the view is made
(`RoomService.views`, `RoomViews.of`), so a changed avatar shows in the
next room answer or `ROOM` message (and at once through `PLAYERS`).

### `revision`

The optimistic-concurrency token. Sent so a client can hand it back
on its next mutation; a client that does is told `409` rather than
silently overwriting a change it never saw.

It also lets a client ignore a stale snapshot: a page loading asks
`GET /rooms/current` while the socket delivers a `ROOM`, and those
two can land either way round.

---

## WebSocket

**`/ws/user`** — the authenticated connection from Phase 3. There is
no per-room socket, so §5.215's "direct room socket attack" has
nothing to connect to. A page holds one: since spec 0260 item 10 coming Back to
the Lobby clears a waiting retry and opens nothing while a socket is
opening or open, and an older socket's close and messages are ignored
(`lobby/connection.ts` `connectLobby`, the guards `connectMatch` has).

Every frame the server sends is a Phase 1 envelope:

```jsonc
{ "protocolVersion": 1, "type": "…", "messageId": "…", /* body */ }
```

The browser's frames carry only `type` and their fields (`{"type":
"PING"}`), and the
server reads those, never a `protocolVersion`. Since spec 0260
item 9 the lobby page checks `protocolVersion` on every frame: a frame of
another version is not acted on, and the page shows its "Proxic Arena Has
Been Updated" notice with Reload (`protocol.ts` `otherProtocol`,
`updateReload.ts` `serverIsNewer`). The Admin page checks
`/api/version`'s `protocolVersion` (`status.ts` `versionState`); no page
has opened the foundation socket (`/ws/system`) since spec 0244, though
the server still answers it; a newer build is still caught by the
version notice (spec 0050).

### Client → server

| Type | Body | Notes |
| --- | --- | --- |
| `PING` | — | answered `PONG`; the page sends one every 20 s and counts the connection lost only when one goes unanswered while its own timers run on time (`lobby/connection.ts` `connectLobby`, P11-E13: a hidden or frozen tab keeps its connection) |
| `INVITE` | `userId` | host only, into your own room |
| `INVITE_ACCEPT` | `roomId` | spends the invitation |
| `INVITE_DECLINE` | — | the host is told (`INVITATION_ENDED`) |
| `INVITE_WITHDRAW` | — | host only; the player is told (PHASE_07 Amendment 11) |
| `JOIN_ASK` | `roomId` | ask for an open seat nobody holds; not while in a room (spec 0016) |
| `JOIN_CANCEL` | — | take your request back; the host is told |
| `JOIN_ACCEPT` | — | host only: the request becomes a seat |
| `JOIN_DECLINE` | — | host only; the asker is told |
| `CHAT` | `text` | ≤ 500 chars, rate limited; kept (spec 0158, below) |
| `ACTIVITY` | `away` | this tab went idle (5 minutes, or hidden that long) or came back; sent only on a change (spec 0009) |
| `REACT` | `lineId`, `emoji`, `on` | one of 👍 ❤️ 😂 😮 😢 🔥; same rate limit as `CHAT`; kept with its line (spec 0158); on a line that is gone, deleted or not yours to see, nothing happens |
| `CHAT_EDIT` | `lineId`, `text` | spec 0158: new words for **your own** line (an administrator's too: nobody edits another's); ≤ 500 chars, same rate limit; refused `NOT_YOURS` or `MESSAGE_GONE` |
| `CHAT_DELETE` | `lineId` | spec 0158: your own line, or (an administrator) anybody's that you can see; same rate limit; refused `NOT_YOURS` or `MESSAGE_GONE` |

Anything else is answered `ERROR` / `UNKNOWN_TYPE`.

### Server → client

| Type | When | To whom |
| --- | --- | --- |
| `HELLO` | on connect | the connection |
| `PRESENCE` | on connect | every tab of that user |
| `PRESENCE_JOINED` | a user's **first** connection | everyone else |
| `PRESENCE_LEFT` | a user's **last** disconnection | everyone else |
| `ROOM` | any room change | each member, **individually** |
| `ROOM_CLOSED` | closed, host left, closed by an administrator, idle, host away, an update coming (spec 0146) | former members |
| `ROOM_REMOVED` | you were removed | that user |
| `INVITED` | you were invited (`roomId`, `roomName`, `from`); again on reconnect | that user |
| `INVITATION_SENT` | your invitation reached somebody (`roomId`, `to`); again on reconnect | the inviter |
| `INVITATION_ENDED` | an invitation stopped being one (`reason`, `direction`, `other`; `asked: true` for a request to join) | **both** sides |
| `JOIN_ASKED` | somebody asks to join your room (`roomId`, `from`); again on reconnect | the host |
| `JOIN_ASK_SENT` | your request reached the host (`roomId`, `roomName`, `host`); again on reconnect | the asker |
| `ROOM_CHECKING` | the host pressed Start and both decks are being checked (`roomId`, `checking: true`), or the check ended without a match (`false`) — spec 0019 | the room's members |
| `ROOMS` | on connect (every tab of that user), and on any room change | everyone |
| `MATCH` | your match moved (`matchId`, `status`, `failureCode?`, `participants` -- `userId`, `seatNumber`, and `deckName` on your own seat only -- and the result at the end; PHASE_06 §6.17). Spec 0128: a game "End the game" ended before its first turn is `TERMINATED` with `failureCode` `AWAY_BEFORE_START` (to the player left waiting) or `ENDED_WHILE_AWAY` (to the away player) and `awaySeat`; a player with no connection then is sent it on their next connect, once | each participant, **individually** |
| `PLAYERS` | on connect; again when an account's name or picture changes, or an administrator creates, disables or enables one | every tab of that user; everybody when it changes |
| `STANDINGS` | on connect; again when a game finishes with a result, an account changes, a season ends or the Belt falls due (the last two, and an account switched by `arena-admin`, within a minute) | every tab of that user; everybody when it changes |
| `SETUP_PROBLEM` | your deck blocked preparation | **that player only** |
| `CHAT` | somebody said something | everybody |
| `PRESENCE_AWAY` | a player became away (`awaySince`) or came back (no `awaySince`); away only when every tab of theirs is (spec 0009). `PRESENCE` entries carry `awaySince`, `PLAYERS` entries `lastSeenAt`, `PRESENCE_LEFT` `lastSeenAt` | everybody |
| `REACTION` | somebody reacted to a chat line (`lineId` is the line's `messageId`), or took it back (`on: false`) | everybody |
| `CHAT_HISTORY` | spec 0158, on connect, twice: the lobby's kept lines (no `scope`; `moderator: true` for an administrator, who may delete any line), then the player's game's (`scope: "game"`, `matchId`; its last 200 lines, `ChatStore.GAME_HISTORY_LINES`; `lines` empty when they are in no game). `lines`: `messageId`, `from` (`userId`, `displayName`), `text` (absent when deleted), `sentAt`, `editedAt?`, `deleted?: true`, `reactions?` (emoji to user ids) | **that connection only** |
| `CHAT_EDITED` | spec 0158: a line's author changed its words (`lineId`, `text`, `editedAt`) | everybody who sees the line |
| `CHAT_DELETED` | spec 0158: a line was deleted (`lineId`): its words and reactions are gone; "Message deleted" in its place | everybody who sees the line |
| `ERROR` | a refusal | the asker |
| `SESSION_ENDED` | your session was revoked | the connection |
| `UPDATE_WAITING` | `on`: whether the update hold is on (spec 0056; since spec 0146 "Update coming", also on by itself when a newer release is published, or while the server waits for games before a stop) -- while it is, no room opens and no new game starts and the room says why; a room with no game closes 10 minutes in (`ROOMS`' `updateClosesAt`); every page shows the Update notice until it is off (spec 0153; a player in a game only, before it). Sent on every connect, and to everybody when it changes (with `ROOMS` again) | every connection |
| `RENAMED` | an administrator changed your display name (`displayName`): told once, at once if you are here, else on your next connect (spec 0041 Amendment 3) | every tab of that user |
| `VOICE` | spec 0155, only when the server has Discord settings (Admin's Discord box, else the settings file): `voice` = `{available, lobbyUrl, inviteUrl, live, people: [{id, name, face}], tables: [{roomId, url}]}`. `available` false (Discord down, or not set up properly) hides the Voice Chat box and every voice button (Join Room Voice Chat, the game menu's Join Voice; spec 0157's words); `live` false is "Voice list unavailable". `people` are the Lobby voice channel's, by their **Discord** names (never their Arena names, even when linked, spec 0156), in the order they came in; `face` is this server's copy of their picture (`GET /api/voice/faces/{id}`, signed in, only for somebody in voice now). `tables` gives each open room's own channel. Links are `https://discord.com/channels/{server}/{channel}`. Sent on connect and to everybody whenever it changes; spec 0155 Amendment 1: a Save or Turn Discord Off in Admin's Discord box sends everybody `available` false at once (then, after a Save, the new channels when they are ready), and once off, nothing on connect | every connection |
| `VOICE_YOU` | spec 0156, only to a player who linked their Discord (Account → Discord), and only while Discord is on: `you` = `{linked, where, roomId}`, `where` one of `LOBBY`, `TABLE` (an open room's channel; `roomId` is that room), `OTHER` (any other channel) or `NONE`. Their own room's Join Room Voice Chat and the game menu's Join Voice read it before the click: `LOBBY` or `TABLE` (not their own) means the click asks the bot to move them (`POST /api/voice/move`), and no Discord window opens; anything else opens Discord as before. Sent on connect and whenever it changes; `linked: false` once, after Unlink. Nobody else is ever told | every tab of that user |

`ROOM` is sent **once per member**, not once to all of them, because
each member's copy names only their own deck.

`PRESENCE_JOINED` / `PRESENCE_LEFT` fire on first/last connection, not
per tab: §5.6 makes several sessions one player.

`ROOM_CLOSED` carries a `reason`: `HOST_LEFT`, `CLOSED_BY_HOST`,
`CLOSED_BY_ADMIN` (the Admin page; a game in it is abandoned first),
`IDLE_<minutes>` or `HOST_AWAY` (spec 0054, below; `EXPIRED` before it),
or `UPDATE_COMING` (spec 0146: a room with no game, 10 minutes after the
update hold first listed it).
A client that meets an unfamiliar reason should say something true and
vague rather than show the code.

**Spec 0054 (idle rooms close), additive only.** A room in the lobby closes
after 30 minutes with nothing happening while the host is alone, 2 hours with
two players (server settings): `ROOM_CLOSED` reason `IDLE_<minutes>`
(`IDLE_30`, `IDLE_120`). A host offline 10 minutes closes it: reason
`HOST_AWAY`. A guest offline 10 minutes is taken out: `ROOM_REMOVED` reason
`AWAY`. `ROOMS` entries add `warnsAt`, from when the room's members are warned;
`clearsAt` is now the idle close. `POST /api/rooms/{roomId}/keep-open` (a
member) starts the clock again and answers the room. A lobby chat line, or
sending an invitation, from a member of a room in the lobby also counts, at
most once a minute, without moving the room's revision. A reaction does not
count. `EXPIRED` is no longer sent (the 24-hour rule is gone).

**PHASE_07 additions (§7.64, Amendments 9 and 11), additive only:**

- `ROOMS` is every room that is open, starting or in a match:
  `roomId`, `name` (the host's, or "<host>'s room"), `hostUserId`,
  `status`, `desiredPlayerCount`, `seats` (`seatNumber`, `userId`,
  `displayName`, `ready`, `isHost`), `clearsAt` and `warnsAt` (spec
  0054; `null` in a match), `held` (who an open seat is held for, spec
  0016) and `spectatable` (spec 0067: its game is running here, past
  the opening hands, so a spectator may come in -- the room card's
  Spectate; an `IN_MATCH` room without it says "Starting…"; spec 0047's
  `watchable` is gone). It is published again when the match turns
  running, so the card changes without a reload. Spec 0146 adds
  `updateClosesAt`: while the update hold is on, when this room (with no
  game) closes for it (`null` otherwise).
  The same for every viewer, which is safe only because it carries
  **no deck** (§7.68); since spec 0016 it also says who an open seat is held for.
- `PLAYERS` is every active account (`userId`,
  `displayName` (spec 0154: no username, and never an email, here or in
  `PRESENCE`, `INVITED`, `JOIN_ASKED` or `CHAT`), and `avatar` (spec 0006) and `lastSeenAt` (spec 0009)
  when there is one), online or not; presence says who is online.
- Invitations are **one at a time both ways** and have **no timer**.
  `INVITATION_ENDED.reason` is `ACCEPTED`, `DECLINED`, `WITHDRAWN`,
  `ROOM_CLOSED`, `SEAT_FILLED` or `OFFLINE` (gone for a minute; a
  reload is back inside it). `direction` is `FROM_YOU` for the host's
  copy and `TO_YOU` for the player's.

**Spec 0016 (the room list and Ask to join):** `ROOMS` entries carry
`held` (`userId`, `displayName`, `asked`) when the open seat is held for
somebody — invited by the host (`asked: false`) or asking to join
(`asked: true`) — and null otherwise; the owner made this public (R2),
and the list still carries no deck. A request to join is the same record
as an invitation, begun by the player: one per room and one per player,
the same endings, and only the host can accept it (`INVITE_ACCEPT` for
one's own request is `INVITATION_GONE`). In `INVITATION_ENDED`,
`direction` is from the reader's side — `FROM_YOU` for the one who began
it — and `DECLINED` / `WITHDRAWN` mean the other side said no / the side
that began it took it back. Refusals: `ROOM_NOT_OPEN`, `ROOM_FULL`,
`PLAYER_IN_A_ROOM`, `USER_NOT_ONLINE`, `SEAT_HELD`, `ONE_AT_A_TIME`.

**Spec 0013 (the game chat):** `CHAT` and `REACT` may carry
`scope: "game"`. The server sends such a line, or reaction, only to the
players seated in the sender's game (starting, running, or ended within
the last 30 minutes, for the end screen), as `CHAT`/`REACTION` with
`scope: "game"`; a sender in no game gets `ERROR NOT_IN_GAME`. The page
keeps game lines apart from the lobby's. *(Spec 0158: since 2026-12-06 they
are kept while the game exists, below.)*

**Spec 0158 (the chat is kept; edit and delete):** the server keeps the
lobby's **last 100** lines (the 101st deletes the oldest) and a game's lines
**while the game exists**: starting, running, and the 30-minute end screen,
then the room sweep deletes them (`chat_message`, `chat_reaction`; V048).
Reactions are kept with their line. A page is sent `CHAT_HISTORY` when it
connects (that connection only); a game's lines only to the players seated
in it. `CHAT_EDIT` and `CHAT_DELETE` name a line by its `messageId`; the
server checks every one: only the author edits; the author or an
administrator deletes; a game's line only by a player seated in it (to
anybody else, an administrator included, it is answered as a line that does
not exist: `MESSAGE_GONE`). Edits and deletes go out as `CHAT_EDITED` /
`CHAT_DELETED`, with `scope: "game"` for a game's line, to everybody who
sees the line. A deleted line keeps its place with no words (removed from
the database) and no reactions. An administrator's delete of another
player's line is recorded (`admin_action` `CHAT_MESSAGE_DELETED`: whose
line, which chat, its id and time, never its words).

**Spec 0011 (the Hall of Champions):** `STANDINGS` is `podium` (up to
three of `place`, `userId`, `wins`, `games`, best first) and `last`
(`userId`, `wins`, `games`, or absent). Counted on the server from
finished games only (`match.status = ENDED`, the rules engine's result
by seat); names and pictures come from `PLAYERS`. The same for every
viewer. Since spec 0018 these are the current season's places (by
rating, five games to be ranked; `wins`/`games` this season), and the
Hall page's own data is `GET /api/hall` (signed in). Since spec 0019
`STANDINGS` also carries `belt` (the Champion's Belt holder's `userId`,
absent when nobody holds it), for the mark beside their name, and since
spec 0048 `beltDefendBy` (the holder's defend-by date, for the lobby's
reminder). Since spec 0133 it also carries, for the Lobby's "Around the
Arena", `beltDefences` (how many times the holder has defended the Belt;
absent when nobody holds it) and `results`: the last three finished games,
newest first, each `winner`, `loser` (user ids; for a draw, the two
players), `turn` (absent when not recorded), `draw` and `conceded` (the
loser conceded). Results are public; names and faces come from `PLAYERS`.
Both are worked out inside the same kept answer (`Standings.kt`
`StandingsSource.standings`), so the Lobby makes no `/api/hall` read.
Since spec 0134 `GET /api/hall` (`hall/HallView.kt`) gives each
`qualifying` player `losses`, `draws`, `form` (the last five) and `last`
(their last game this season: `result` win, loss or draw, `opponent`, absent
for a disabled account, `turn`, `at`), and each record `at` (when it was set)
and, for a run, `from`; the opponent is always a player the answer already
names, so `avatars` gains nobody. A game ended by a concession counts for no
record and no badge (`hall/Highlights.kt`); it still counts for the rating,
the boards, the Belt and the latest results.
Since spec 0135 `GET /api/hall` also carries `badges` (the badge wall: for
each badge somebody on the boards has, its `key` and its `holders`, newest
first, each `userId`, `at` when it was earned and, for the `games` badge,
`level` 1 to 3: Regular, Veteran, Centurion) and `progress` (the viewer's
own `key`, `have`, `need` for each badge that counts towards something);
each row's `badges` come best first.
There are seven more records (`most-games`, `season-wins`, `peak-rating`,
`biggest-upset`, `belt-reign`, `belt-defences`, `longest-time`). All of it
is worked out in the Hall's one walk over the games (`hall/HallWalk.kt`).
Since spec 0136 there are ten more badge keys (`haymaker`, `overkill`,
`flawless`, `back-from-the-brink`, `fountain-of-youth`, `venomous`,
`library-burner`, `swarm`, `spellslinger`, `against-the-odds`) and seven more
records (`damage-game` and `damage-turn`, whose `detail` is the opponent's
id; `highest-life`, `life-gained`, `spells-turn`, `biggest-army`, whose
`detail` is the deck's name; `closest-call`, whose `detail` is the beaten
player's id), counted from each game's numbers (`match_player_numbers`,
`match/records/GameNumbers.kt`), read in the same query as the games. Games from
before 0136 have no numbers, so these start empty. Nothing new is sent
during a game.
Since spec 0141 there are 17 more badge keys, 48 in all, 12 in each tier
(`perfect-season`, `grand-slam`, `dynasty`, `clean-sweep`, `infinite`,
`by-a-thread`, `hat-trick`, `old-rivals`, `blackjack`, `mono-mage`,
`life-to-spare`, `generous` from data already saved; `pacifist`,
`board-wipe`, `mana-screwed`, `domain`, `mana-flooded` from four board
counts kept with each game's numbers since V041, so they start empty), and
some badges moved tier. A row's `badges` carry every badge the player has;
each is its `key`, with `label` only where it is not the badge's name (On
Fire's run, Veteran): the page's catalogue has the rest. A wall holder's
`level` is left out when it has none, and `run` (the wins in a row) is there
for On Fire only. A season's `places` are each `place`, `userId` and
`rating`. A disabled account can be named as the Belt's holder, in `latest`,
in a record's `detail` and in a past season's `places`; `PLAYERS` does not
list it, and the page says "a former player". Each rivalry gains `lastWinner` (absent: a draw), `lastTurn` and
`lastAt`, its last game; each season (current and past) gains `games`, its
finished games. The wall's holders are still not added to `avatars`: the page
draws a holder the answer names nowhere else with the default face.

**P11-E10 (kept in memory):** the server reads the finished games once
and keeps them (`hall/HallCache.kt` `HallCache`), for `STANDINGS` and
`GET /api/hall` alike, until something they are counted from changes: a
game's result is saved (`MatchAnnouncer.resultSaved`, before anybody is
told), an account is created, disabled or enabled (`HallCache.accountsMoved`;
a new name or picture drops nothing), the Belt is reset or records are purged
(`AdminPurgeRoutes`), a deck the Hall shows changes its icon, colours or is
deleted (`DeckAccessListener.deckShown`), or a share is given or taken back
(Generous, `DeckShareRoutes`). Every answer is still worked out for
the moment it is asked; the places a join is handed are reused only
until the season ends or the Belt holder's defend-by date passes
(`Hall.steadyUntil`). Since spec 0136 (spec 0135's fallback) the part of
`GET /api/hall` worked out from the finished games alone -- the one walk,
every badge and record, the Belt, the badge wall and the rivalries -- is
worked out by the first view of a Hall just read and kept with it
(`hall/HallKept.kt` `HallKept`), until the season ends, the holder's
defend-by date passes or an open reign gains a day; a request puts the
views together (the viewer's own progress and rival included). The messages
are unchanged.

---

## Authorization, per answer

| Situation | Answer |
| --- | --- |
| not signed in | `401` |
| signed in, not a member | `404` — identical to a room that does not exist |
| member, not the host | `403 ROOM_HOST_REQUIRED` |
| malformed id | `400` — no real id has that shape, so saying so leaks nothing |

The `404` is **literal**. Carry-forward C2: the §1.44 handler rewrites
every 404 into one shape, so `ROOM_NOT_FOUND` never reaches a client
over HTTP. A socket refusal (an invitation accepted for a room that is
gone) can still carry it in an `ERROR` frame.

Membership is checked first, on every change a non-member could try
(leave, close, remove, player count, deck choice, ready, prepare,
cancel): a non-member gets that `404` before the host check (`403`) or
the revision check (`409`) could say the room exists. Owner 2026-11-04:
until then a host action answered a non-member `403 ROOM_HOST_REQUIRED`
and a stale `expectedRoomRevision` `409 ROOM_REVISION_STALE` first --
harmless, since every room is on the lobby's room list (PHASE_07 §7.64,
spec 0016), but not the promise above. Joining and asking to join are
the calls a non-member is meant to make.

---

## Error codes

| Code | Status | Meaning |
| --- | --- | --- |
| `ROOM_NOT_FOUND` | `404` | no such room, **or** not yours |
| `ROOM_NOT_OPEN` | `409` | closed, or locked by preparation |
| `MATCH_IN_PROGRESS` | `409` | §6.152 — the room is playing; it comes back when the match ends |
| `ROOM_FULL` | `409` | every seat is taken |
| `ALREADY_IN_A_ROOM` | `409` | §5.5 — leave the current one first |
| `ALREADY_MEMBER` | `409` | you are already in that room |
| `UPDATE_WAITING` | `409` | spec 0146 — an update is coming: `POST /api/rooms` opens no room (and, spec 0056, `POST /api/matches` starts no game) until it is done; `detail` is the lobby's sentence |
| `ROOM_HOST_REQUIRED` | `403` | §5.17 |
| `ROOM_REVISION_STALE` | `409` | §5.137 — refresh and choose again |
| `DECK_NOT_USABLE` | `422` | §5.42, and the answer for a deck that does not exist |
| `DECK_REQUIRED` | `422` | §5.56 — ready needs a deck |
| `INVALID_ROOM_CONFIGURATION` | `422` | §5.35, unsupported preset, host removing themselves |
| `INVALID_ROOM_NAME` | `422` | PHASE_07 Amendment 9: one line; ≤ 17 characters (spec 0259 item 7, was 40) |
| `SETUP_NOT_READY` | `409` | §5.100 — with per-seat `needsAttention` |
| `INVALID_ROOM_ID` / `INVALID_USER_ID` / `INVALID_DECK_ID` | `400` | not a uuid |
| `INVALID_REQUEST` | `400` | the body is not the expected shape |

Socket refusals use the same codes in an `ERROR` frame, so a client
has one way of showing a refusal regardless of which door it came
through (§4.101).

Socket-only codes: `USER_NOT_ONLINE`, `CANNOT_INVITE_YOURSELF`,
`PLAYER_IN_A_ROOM`, `ONE_INVITATION_AT_A_TIME`, `PLAYER_ALREADY_INVITED`,
`INVITATION_GONE` (accepting one that has ended), `SEAT_HELD` (the seat
is held for somebody), `ONE_AT_A_TIME` (an invitation or request is
already waiting), `NOT_IN_GAME` (a game chat line from someone not in a
game), `MESSAGE_TOO_LONG`, `TOO_FAST`, `UNKNOWN_TYPE`, and since spec 0158
`MESSAGE_GONE` (an edit or delete of a line that does not exist, is deleted
or is not yours to see), `NOT_YOURS` (somebody else's line to edit, or to
delete without being an administrator) and `CHAT_UNAVAILABLE` (the
database failed; try again). The socket sends
`INVALID_REQUEST` too, for a frame missing its player or room, a
reaction missing its line (an edit or delete with none is
`MESSAGE_GONE`), or a reaction that is not one of the six.

### `SETUP_NOT_READY`, and who learns what

§5.100 and §5.101 split one answer in two:

```jsonc
// to the HOST, over HTTP — who, never why
{
  "errorCode": "SETUP_NOT_READY",
  "detail": "A seat needs attention before the game can start.",
  "seats": [{ "userId": "…", "needsAttention": true }]
}

// to EACH affected player, over their own socket
{ "type": "SETUP_PROBLEM", "roomId": "…", "errorCode": "DECK_REQUIRED", "detail": "Choose a deck." }
```

Every member appears in `seats`, so the answer does not reveal the
roster by omission. A host who could read the other player's reason
would be reading something about a deck shared with that player, not
with the table.

Per-player codes (§5.100): `DECK_REQUIRED`, `NOT_READY`,
`NOT_CONNECTED`, `ACCESS_REVOKED`, `INVALID_FOR_PRESET`,
`NOT_PLAYABLE_YET`, `FORGE_RESOLUTION_ERROR`.

Spec 0259 item 9 (Decision 125): `NOT_PLAYABLE_YET` is a deck the engine
answered for with cards it can't build. Its detail names no card ("Some cards
in this deck can't be played yet. They're marked in Deck Depot."); the cards
are the deck's own entries marked `notPlayable: true` in
`GET /api/decks/{deckId}` (`docs/game/DECK_DEPOT.md`), written by the same check. The
page reads the code, never the words (PROTO-006), to offer Open Deck Depot
on the player's own seat's `selectedDeckId` (§5.47). A client that does not
know the code shows the detail as before; a client that ignores
`notPlayable` loses nothing else. `FORGE_RESOLUTION_ERROR` is now only "the
deck could not be checked right now".

§5.99: these are application-level messages. No stack traces, no
filesystem paths, no raw Forge diagnostics reach a browser.

---

## See also

- `LOBBY_ARCHITECTURE.md` — why the model is shaped this way
- `MATCH_SETUP_CONTRACT.md` — the Phase 6 handoff
- `docs/operations/troubleshooting/LOBBY.md` — what to do when one of these shows up
