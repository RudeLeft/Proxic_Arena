# Lobby Protocol

The wire between a page and the lobby: routes, socket messages, what a snapshot contains, and what the refusals mean. Why the model is shaped this way is `LOBBY_ARCHITECTURE.md`.

Two rules run through all of it:

- **Identity is never a client claim.** The server reads the session, never a field. A message may say *who to invite*; it can never say *who is inviting*.
- **Nothing in a message tells a client what it may DO.** A client learning it is the host is being told what to draw, not what it is allowed to ask for. Every rule is checked again on the server.

---

## Authentication

| | |
| --- | --- |
| HTTP | session cookie, plus `X-CSRF-Token` on every mutation |
| WebSocket | the same session cookie authenticates the upgrade |

`/api/rooms` and `/api/match-presets` are behind the same intercept as `/api/decks`: `requireAuth`, then `csrfOk`, then the principal is stashed. One gate, not two.

The socket checks the session again **every 30 seconds** and ends the connection when it has been revoked.

---

## HTTP routes

All under `/api`. Every one requires a session.

### Rooms

| Method | Path | Who | Answer |
| --- | --- | --- | --- |
| `POST` | `/rooms` | any | `201` + room; optional body `{"name": "…"}` (below) |
| `GET` | `/rooms/current` | any | `200` + room **or `null`** |
| `GET` | `/rooms/{roomId}` | members | `200` + room |
| `POST` | `/rooms/{roomId}/leave` | members | `200` + room |
| `POST` | `/rooms/{roomId}/close` | host | `200` + room |
| `DELETE` | `/rooms/{roomId}/members/{userId}` | host | `200` + room |
| `PUT` | `/rooms/{roomId}/my-deck` | members | `200` + room |
| `PUT` | `/rooms/{roomId}/ready` | members | `200` + room |
| `PUT` | `/rooms/{roomId}/player-count` | host | `200` + room |
| `PUT` | `/rooms/{roomId}/format` | host | `200` + room |
| `POST` | `/rooms/{roomId}/keep-open` | members | `200` + room; starts the idle clock again |

- **A room name** is one line of at most 17 characters, what fits one line in every Players row (`422 INVALID_ROOM_NAME`). A room already open with a longer name keeps it.
- **There is no join route.** The way in is over the socket: an invitation accepted, or a request to join (`JOIN_ASK`) the host accepts. Every room is listed (`ROOMS`), so a room id is no secret; the
  consumed invitation is what stands between the list and a seat.
- **Every game can be watched.** A room has no setting for it, and an unknown field in the body is ignored.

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

// PUT /rooms/{id}/format      — lets go of a chosen deck that does not fit, and nobody is ready
{ "presetId": "COMMANDER_1V1", "expectedRoomRevision": 7 }

// PUT /rooms/{id}/computer    — host only: seats a computer in an open seat, or changes the level or deck
//                               (EASY | HARD) of the one userId names
{ "level": "HARD", "deckId": "uuid | null", "userId": "uuid | null", "expectedRoomRevision": 7 }

// PUT /rooms/{id}/player-count — 2 in Open Format; 2, 3 or 4 in Commander; never fewer than are seated
{ "playerCount": 2, "expectedRoomRevision": 42 }
```

`expectedRoomRevision` is optional everywhere it appears. `DELETE` and `prepare-match` carry no body, so theirs rides in the query string: `?expectedRoomRevision=42`.

The computer's deck must be one its host can play. It is removed as any player is, `DELETE /rooms/{id}/members/{userId}`.

There is **no field for whose** deck or readiness. The host cannot assign a deck because the endpoint cannot express it, and a body that adds one is ignored.

---

## The room snapshot

```jsonc
{
  "room": {
    "roomId": "…",
    "name": "Kitchen Table",        // "<host>'s room" when unnamed
    "hostUserId": "…",
    "presetId": "OPEN_FORMAT_1V1",
    "desiredPlayerCount": 2,          // 3 or 4 too in Commander
    "status": "OPEN | READY_FOR_MATCH | IN_MATCH | CLOSED",  // EXPIRED: old rows only
    "revision": 42,
    "everyoneReady": false,
    "members": [
      {
        "userId": "…",
        "displayName": "…",         // no username, never an email
        "seatNumber": 1,
        "ready": false,
        "isHost": true,
        "deckSelected": true,
        "selectedDeckId": "…",      // viewer's own seat only
        "selectedDeckName": "…",    // viewer's own seat only
        "avatar": "avatar-07"       // null = the default face
      }
    ]
  }
}
```

### Viewer-specific fields

**The snapshot is built per viewer**, and the HTTP response and the socket message are built the same way, from one `RoomView`, so the two cannot drift.

```text
your own seat        deckSelected + selectedDeckId + selectedDeckName
every other seat     deckSelected
```

A deck **name** is the title of a private object in somebody's Deck Depot, possibly one a third party shared with them. The table needs to know a seat has decided; what it decided is the chooser's business.

Never present, for anybody: session data, account security data, deck contents, the Deck Depot share graph.

### `avatar`

Each seat's avatar, the same for every viewer: the name of one of the set (`avatar-01` .. `avatar-132`), or `null` for the default face.

- It is always present, `null` included. A client that finds it absent is talking to an older server and asks elsewhere (`lobbyView.ts` `avatarOf`).
- Only an **active** account's avatar is sent, as `PLAYERS` lists them: a disabled player's seat says `null`.
- It is there so a freshly opened room draws the other seat's own face before the socket's `PLAYERS` list lands. Once that list has arrived, the list is the truth.
- It is read when the view is made (`RoomService.views`, `RoomViews.of`), so a changed avatar shows in the next room answer or `ROOM` message, and at once through `PLAYERS`.

### `revision`

The optimistic-concurrency token. A client hands it back on its next mutation and is told `409` rather than silently overwriting a change it never saw.

It also lets a client ignore a stale snapshot: a page loading asks `GET /rooms/current` while the socket delivers a `ROOM`, and those two can land either way round.

---

## WebSocket

**`/ws/user`** is the one lobby connection; there is no per-room socket. A page holds one: coming Back to the Lobby clears a waiting retry and opens nothing while a socket is opening or open, and an older
socket's close and messages are ignored (`lobby/connection.ts` `connectLobby`, the guards `connectMatch` has).

Every frame the server sends is an envelope:

```jsonc
{ "protocolVersion": 1, "type": "…", "messageId": "…", /* body */ }
```

- The browser's frames carry only `type` and their fields (`{"type": "PING"}`). The server never reads a `protocolVersion` from them.
- The lobby page checks `protocolVersion` on every frame. A frame of another version is not acted on, and the page shows its "Proxic Arena Has Been Updated" notice with Reload (`protocol.ts` `otherProtocol`,
  `updateReload.ts` `serverIsNewer`). A newer build of the same protocol is caught by the version notice.
- The Admin page checks `/api/version`'s `protocolVersion` (`status.ts` `versionState`).

### Client → server

| Type | Body | Notes |
| --- | --- | --- |
| `PING` | — | answered `PONG`; sent every 20 s. The page counts the connection lost only when one goes unanswered while its own timers run on time (`connectLobby`), so a hidden or frozen tab keeps its connection |
| `INVITE` | `userId` | host only, into your own room |
| `INVITE_ACCEPT` | `roomId` | spends the invitation |
| `INVITE_DECLINE` | — | the host is told (`INVITATION_ENDED`) |
| `INVITE_WITHDRAW` | `userId` | host only; that player is told (none named: the one invited first) |
| `JOIN_ASK` | `roomId` | ask for an open seat nobody holds; not while in a room |
| `JOIN_CANCEL` | — | take your request back; the host is told |
| `JOIN_ACCEPT` | `userId`: who asked | host only: the request becomes a seat; `INVITATION_GONE` when that player is no longer asking |
| `JOIN_DECLINE` | `userId`: who asked | host only; the asker is told |
| `CHAT` | `text`, `scope?` | ≤ 500 characters, rate limited; kept |
| `ACTIVITY` | `away` | this tab went idle (5 minutes, or hidden that long) or came back; sent only on a change |
| `REACT` | `lineId`, `emoji`, `on`, `scope?` | one of 👍 ❤️ 😂 😮 😢 🔥; same rate limit as `CHAT`; kept with its line. On a line that is gone, deleted or not yours to see, nothing happens |
| `CHAT_EDIT` | `lineId`, `text` | new words for **your own** line (an administrator too: nobody edits another's); ≤ 500 characters, same rate limit; refused `NOT_YOURS` or `MESSAGE_GONE` |
| `CHAT_DELETE` | `lineId` | your own line, or (an administrator) anybody's that you can see; same rate limit; refused `NOT_YOURS` or `MESSAGE_GONE` |

Anything else is answered `ERROR` / `UNKNOWN_TYPE`.

The rate limit is 5 at once, then one more every 2 seconds (`PlayerLimit`); over it is `TOO_FAST`.

### Server → client

| Type | When | To whom |
| --- | --- | --- |
| `HELLO` | on connect | the connection |
| `PONG` | the answer to a `PING` | the connection |
| `PRESENCE` | on connect; entries carry `awaySince` | every tab of that user |
| `PRESENCE_JOINED` | a user's **first** connection | everyone else |
| `PRESENCE_LEFT` | a user's **last** disconnection (`lastSeenAt`) | everyone else |
| `PRESENCE_AWAY` | a player became away (`awaySince`) or came back (no `awaySince`); away only when every tab of theirs is | everybody |
| `PLAYERS` | on connect; again when an account's name or picture changes, or an administrator creates, disables or enables one; within a minute when somebody joins by invitation or `arena-admin` creates, disables or enables an account | every tab of that user; everybody when it changes |
| `ROOMS` | on connect, and on any room change | every tab of that user; everybody when it changes |
| `ROOM` | on connect, when you are in a room; and on any room change | each member, **individually**: each copy names only their own deck |
| `ROOM_CHECKING` | the host pressed Start and both decks are being checked (`roomId`, `checking: true`), or the check ended without a match (`false`) | the room's members |
| `ROOM_CLOSED` | the room closed (`roomId`, `reason`) | former members |
| `ROOM_REMOVED` | you were taken out (`roomId`, `reason`: `REMOVED_BY_HOST` or `AWAY`) | that user |
| `INVITED` | you were invited (`roomId`, `roomName`, `from`); again on reconnect | that user |
| `INVITATION_SENT` | your invitation reached somebody (`roomId`, `to`); again on reconnect | the inviter |
| `INVITATION_ENDED` | an invitation or request stopped being one (`reason`, `direction`, `other`; `asked: true` for a request to join) | **both** sides |
| `JOIN_ASKED` | somebody asks to join your room (`roomId`, `from`); again on reconnect | the host |
| `JOIN_ASK_SENT` | your request reached the host (`roomId`, `roomName`, `host`); again on reconnect | the asker |
| `MATCH` | your match moved (below) | each participant, **individually** |
| `STANDINGS` | on connect; again when a game finishes with a result, an account changes, a season ends or the Belt falls due (the last two, and an account switched by `arena-admin`, within a minute) | every tab of that user; everybody when it changes |
| `SETUP_PROBLEM` | your deck blocked preparation | **that player only** |
| `CHAT` | somebody said something | everybody who may see the line |
| `REACTION` | somebody reacted to a line (`lineId` is the line's `messageId`), or took it back (`on: false`) | everybody who sees the line |
| `CHAT_HISTORY` | on connect, twice (below) | **that connection only** |
| `CHAT_EDITED` | a line's author changed its words (`lineId`, `text`, `editedAt`) | everybody who sees the line |
| `CHAT_DELETED` | a line was deleted (`lineId`): its words and reactions are gone, and "Message deleted" stands in its place | everybody who sees the line |
| `UPDATE_WAITING` | on every connect, and when it changes, with `ROOMS` again (`on`; below) | every connection |
| `RENAMED` | an administrator changed your display name (`displayName`): told once, at once if you are here, else on your next connect | every tab of that user |
| `VOICE` | on connect and whenever it changes, only when the server has Discord settings (below) | every connection |
| `VOICE_YOU` | on connect and whenever it changes, only to a player who linked their Discord, and only while Discord is on (below) | every tab of that user |
| `ERROR` | a refusal | the asker |
| `SESSION_ENDED` | your session was revoked | the connection |

`PRESENCE_JOINED` / `PRESENCE_LEFT` fire on first/last connection, not per tab: several sessions are one player.

### `MATCH`

`matchId`, `status`, `failureCode?`, `participants` (`userId`, `seatNumber`, and `deckName` on your own seat only), and at the end the result: `outcome`,
`endedOnTurn`, and where they apply `winningSeat`, `reason`, `concededSeat` and `lossReason`.

A game that "End the game" ended before its first turn is `TERMINATED` with `awaySeat` and `failureCode` `AWAY_BEFORE_START` (to the player left waiting) or `ENDED_WHILE_AWAY` (to the away player). A player with no
connection then is sent it on their next connect, once.

### `ROOM_CLOSED` reasons

| Reason | Why |
| --- | --- |
| `HOST_LEFT`, `CLOSED_BY_HOST` | the host |
| `CLOSED_BY_ADMIN` | the Admin page; a game in it is abandoned first |
| `IDLE_<minutes>` | nothing happened: `IDLE_30` with the host alone, `IDLE_120` with two players (server settings) |
| `HOST_AWAY` | the host was offline 10 minutes |
| `UPDATE_COMING` | a room with no game, 10 minutes after the update hold first listed it |

A client that meets an unfamiliar reason should say something true and vague rather than show the code. A guest offline 10 minutes is taken out instead (`ROOM_REMOVED`, `AWAY`).

What starts the idle clock again is in `LOBBY_ARCHITECTURE.md`, "Expiration". A lobby chat line or an invitation from a member counts at most once a minute and does not move the room's `revision`; nor does Keep It Open. An Update that changes the cards
of a deck a member chose takes back that member's ready (and a prepared game), since ready was said of the deck as it was.

### `ROOMS`

Every room that is open, starting or in a match. The same for every viewer, which is safe only because it carries **no deck**.

| Field | Meaning |
| --- | --- |
| `roomId`, `name`, `hostUserId`, `status`, `desiredPlayerCount` | the room; `name` is the host's, or "<host>'s room" |
| `seats` | `seatNumber`, `userId`, `displayName`, `ready`, `isHost` |
| `clearsAt`, `warnsAt` | when it closes for idleness, and from when its members are warned; `null` in a match |
| `held` | who the open seats are held for, a list (`userId`, `displayName`, `asked`), first come first: `asked: false` invited by the host, `asked: true` asking to join. Public (owner's choice) |
| `spectatable` | its game is running here, past the opening hands, so a spectator may come in (the room card's Spectate). An `IN_MATCH` room without it says "Starting…". `ROOMS` is sent again when the match turns running, so the card changes without a reload |
| `updateClosesAt` | while the update hold is on, when this room (with no game) closes for it; else `null` |

### `PLAYERS`

Every active account, online or not: `userId`, `displayName`, and `avatar` and `lastSeenAt` when there is one. Presence says who is online. There is no username and never an email, here or in `PRESENCE`, `INVITED`,
`JOIN_ASKED` or `CHAT`.

### Invitations and requests to join

- **One for each open seat** of a room and one per player, both ways, with **no timer**. When fewer seats are open, those kept waiting longest stay.
- A request to join is the same record as an invitation, begun by the player. It has the same endings, and only the host can accept it (`INVITE_ACCEPT` for one's own request is `INVITATION_GONE`).
- `INVITATION_ENDED.reason` is `ACCEPTED`, `DECLINED`, `WITHDRAWN`, `ROOM_CLOSED`, `SEAT_FILLED` or `OFFLINE` (gone for a minute; a reload is back inside it).
- `direction` is from the reader's side: `FROM_YOU` for the one who began it, `TO_YOU` for the other. `DECLINED` means the other side said no; `WITHDRAWN` that the side that began it took it back.
- Refusals of an invitation: `ROOM_HOST_REQUIRED`, `ROOM_FULL`, `CANNOT_INVITE_YOURSELF`, `USER_NOT_ONLINE`, `PLAYER_IN_A_ROOM`, `ONE_INVITATION_AT_A_TIME`, `PLAYER_ALREADY_INVITED`. Of a request to join: `ROOM_NOT_OPEN`, `ROOM_FULL`, `PLAYER_IN_A_ROOM`, `USER_NOT_ONLINE`, `SEAT_HELD`, `ONE_AT_A_TIME`.

### Chat

- **The game's chat.** `CHAT` and `REACT` may carry `scope: "game"`. The server sends such a line or reaction only to the players seated in the sender's game (starting, running, or ended within the last 30 minutes, for the end
  screen), with `scope: "game"`. A sender in no game gets `ERROR NOT_IN_GAME`. The page keeps game lines apart from the lobby's.
- **What is kept.** The lobby's **last 100** lines (the 101st deletes the oldest) and a game's lines **while the game exists**: starting, running, and the 30-minute end screen, then the room sweep deletes them (`chat_message`,
  `chat_reaction`; V048). Reactions are kept with their line.
- **`CHAT_HISTORY`** comes twice. First the lobby's lines: no `scope`; `moderator: true` for an administrator, who may delete any line. Then the player's game's: `scope: "game"`, `matchId`, its last 200 lines
  (`ChatStore.GAME_HISTORY_LINES`), `lines` empty when they are in no game. Each line is `messageId`, `from` (`userId`, `displayName`), `text` (absent when deleted), `sentAt`, `editedAt?`, `deleted?: true`, `reactions?` (emoji to
  user ids).
- **Editing and deleting.** Both name a line by its `messageId`, and the server checks every one. Only the author edits; the author or an administrator deletes; a game's line only by a player seated in it. To anybody else, an
  administrator included, it is answered as a line that does not exist (`MESSAGE_GONE`).
- `CHAT_EDITED` / `CHAT_DELETED` carry `scope: "game"` for a game's line. A deleted line keeps its place with no words (removed from the database) and no reactions.
- An administrator's delete of another player's line is recorded (`admin_action` `CHAT_MESSAGE_DELETED`: whose line, which chat, its id and time, never its words).

### `UPDATE_WAITING`

`on`: whether the update hold ("Update coming") is on. It is switched on by an administrator, by itself when a newer release is published, or while the server waits for games before a stop. While it is on:

- no room opens and no new game starts, and the room says why;
- a room with no game closes 10 minutes after the hold first listed it (`ROOMS`' `updateClosesAt`);
- every page shows the Update notice until it is off.

### `VOICE` and `VOICE_YOU`

`VOICE` is `voice` = `{available, lobbyUrl, inviteUrl, live, people: [{id, name, face}], tables: [{roomId, url}]}`. The settings are Admin's Discord box, else the settings file.

| Field | Meaning |
| --- | --- |
| `available` | false (Discord down, or not set up properly) hides the Voice Chat box and every voice button (Join Room Voice Chat, the game menu's Join Voice) |
| `live` | false is "Voice list unavailable" |
| `people` | the Lobby voice channel's, by their **Discord** names (never their Arena names, even when linked), in the order they came in. `face` is this server's copy of their picture (`GET /api/voice/faces/{id}`, signed in, only for somebody in the Lobby voice channel now) |
| `tables` | each open room's own channel. Links are `https://discord.com/channels/{server}/{channel}` |

A Save or Turn Discord Off in Admin's Discord box sends everybody `available` false at once (then, after a Save, the new channels when they are ready). Once off, nothing is sent on connect.

`VOICE_YOU` is `you` = `{linked, where, roomId}`. A player links their Discord in Account → Discord. `where` is one of:

- `LOBBY`;
- `TABLE`: a room's channel, and `roomId` is that room (null when the room has closed and its channel is about to go);
- `OTHER`: any other channel;
- `NONE`.

Their own room's Join Room Voice Chat and the game menu's Join Voice read it before the click. `LOBBY` or `TABLE` (not their own) means the click asks the bot to move them (`POST /api/voice/move`), and no Discord window opens;
anything else opens Discord. `linked: false` is sent once, after Unlink. Nobody else is ever told.

### `STANDINGS`

The current season's places, the Belt, and what the Lobby's "Around the Arena" shows. The same for every viewer. Counted on the server from finished games only (`match.status = ENDED`, the rules engine's result by seat); names and
pictures come from `PLAYERS`.

| Field | Meaning |
| --- | --- |
| `podium` | up to three of `place`, `userId`, `wins`, `games` (this season), best first: by rating, five games to be ranked |
| `last` | `userId`, `wins`, `games`, or absent |
| `belt` | the Champion's Belt holder's `userId`, for the mark beside their name; absent when nobody holds it |
| `beltDefendBy` | the holder's defend-by date, for the lobby's reminder |
| `beltDefences` | how many times the holder has defended it; absent when nobody holds it |
| `results` | the last three finished games, newest first: `winner`, `losers` (user ids: everybody the winner beat; for a draw, the first player and the others), `turn` (absent when not recorded), `draw`, `conceded` (the only loser conceded). Results are public |

All of it is worked out inside the same kept answer (`Standings.kt` `StandingsSource.standings`), so the Lobby makes no `/api/hall` read.

---

## The Hall page's data: `GET /api/hall`

Any signed-in player (`hall/HallView.kt`). What the numbers mean is `docs/game/HALL_OF_CHAMPIONS.md`.

| Part | What it carries |
| --- | --- |
| `season`, `past` | each season's `number`, `month`, `lastMonth` (only when it is longer than a month), `endsAt`, `games` (its finished games) and `places` (`place`, `userId`, `rating`) |
| `belt` | `holder`, `since`, `defences`, `defendBy`, `idleDays` (how many days the holder has) |
| `board`, `allTime` | the leaderboards; each row's `badges` carry every badge the player has, best first |
| `qualifying` | players not ranked yet: `games`, `wins`, `losses`, `draws`, `form` (the last five) and `last`, their last game this season (`result` win, loss or draw, `opponents`, without disabled accounts: who they lost to, else everybody else in it, `turn`, `at`). They are always players the answer already names, so `avatars` gains nobody |
| `records` | `key`, `label`, `userId`, `value`, `detail`, `at` (when it was set) and, for a run, a Belt reign or the longest game by time, `from`; `commander` is true on Commander's own best for a record it keeps apart |
| `rivalries`, `rival` | each with `lastWinner` (null: a draw), `lastTurn` and `lastAt`, its last game; `rival` is the viewer's own |
| `latest` | the latest results |
| `badges` | the badge wall: for each badge somebody on the boards has, its `key` and its `holders`, newest first: `userId`, `at` when it was earned, `level` 1 to 3 (Regular, Veteran, Centurion) for the `games` badge only, `run` (the wins in a row) for On Fire only |
| `progress` | the viewer's own `key`, `have`, `need` for each badge that counts towards something |
| `avatars` | the faces of the players named. The wall's holders are not added: the page draws a holder the answer names nowhere else with the default face |

- A row's badge is its `key`, with `label` only where it is not the badge's name (On Fire's run, Veteran). The page's catalogue has the rest.
- A record's `detail` is the opponent's id for `damage-game` and `damage-turn`, the beaten player's id for `closest-call`, `longest-game`, `longest-time` and `biggest-upset`, and the deck's name for `fastest-win`, `highest-life`, `life-gained`, `spells-turn` and `biggest-army`. Elsewhere it is a
  season's months, "now" for a reign still going, or empty.
- A disabled account can be named as the Belt's holder, in `latest`, in a record's `detail` and in a past season's `places`. `PLAYERS` does not list it, and the page says "a former player".
- A game ended by a concession counts for no record and no game badge (`hall/Highlights.kt`). It still counts for the rating, the boards, the Belt and the latest results.
- Some badges and records are counted from each game's saved numbers (`match_player_numbers`, `match/records/GameNumbers.kt`), read in the same query as the games: damage, life, spells and army records, and badges such as `haymaker`
  or `swarm`. Five badges (`pacifist`, `board-wipe`, `mana-screwed`, `domain`, `mana-flooded`) need the board counts kept with them. A game saved before these numbers were kept has none and earns none. Nothing about them is sent during a
  game.

### Kept in memory

The server reads the finished games once and keeps them (`hall/HallCache.kt` `HallCache`), for `STANDINGS` and `GET /api/hall` alike, until something they are counted from changes:

- a game's result is saved (`MatchAnnouncer.resultSaved`, before anybody is told);
- an account is created, disabled or enabled (`HallCache.accountsMoved`; a new name or picture drops nothing);
- the Belt is reset or records are purged (`AdminPurgeRoutes`);
- a deck the Hall shows changes its icon or colors, or is deleted (`DeckAccessListener.deckShown`);
- a share is given or taken back (the Generous badge, `DeckShareRoutes`).

Every answer is still worked out for the moment it is asked. The places a connecting page is handed are reused only until the season ends or the Belt holder's defend-by date passes (`Hall.steadyUntil`).

The part of `GET /api/hall` that comes from the finished games alone (the one walk in `hall/HallWalk.kt`, every badge and record, the Belt, the badge wall and the rivalries) is worked out by the first view of a Hall just read and kept with
it (`hall/HallKept.kt` `HallKept`), until the season ends, the holder's defend-by date passes or an open reign gains a day. A request puts the views together, the viewer's own progress and rival included.

---

## Authorization, per answer

| Situation | Answer |
| --- | --- |
| not signed in | `401` |
| signed in, not a member | `404`, identical to a room that does not exist |
| member, not the host | `403 ROOM_HOST_REQUIRED` |
| malformed id | `400`: no real id has that shape, so saying so leaks nothing |

The `404` is **literal**. The server rewrites every 404 into one shape, so `ROOM_NOT_FOUND` never reaches a client over HTTP. A socket refusal (an invitation accepted for a room that is gone) can still carry it in an `ERROR` frame.

Membership is checked first, on every change a non-member could try (leave, close, remove, player count, deck choice, ready, prepare, cancel): a non-member gets that `404` before the host check (`403`) or the revision check (`409`) could
say the room exists. Joining and asking to join are the calls a non-member is meant to make.

---

## Error codes

| Code | Status | Meaning |
| --- | --- | --- |
| `ROOM_NOT_FOUND` | `404` | no such room, **or** not yours |
| `ROOM_NOT_OPEN` | `409` | closed, or locked by preparation |
| `MATCH_IN_PROGRESS` | `409` | the room is playing; it comes back when the match ends |
| `ROOM_FULL` | `409` | every seat is taken |
| `ALREADY_IN_A_ROOM` | `409` | leave the current one first |
| `ALREADY_MEMBER` | `409` | you are already in that room |
| `UPDATE_WAITING` | `409` | an update is coming: `POST /api/rooms` opens no room and `POST /api/matches` starts no game until it is done; `detail` is the lobby's sentence |
| `ROOM_HOST_REQUIRED` | `403` | only the host may do this |
| `ROOM_REVISION_STALE` | `409` | the room changed; refresh and choose again |
| `DECK_NOT_USABLE` | `422` | not a deck you may use, and the answer for a deck that does not exist |
| `DECK_REQUIRED` | `422` | ready needs a deck |
| `INVALID_ROOM_CONFIGURATION` | `422` | a player count the preset does not allow; the host removing themselves; preparing with the wrong number of players, or a preset no longer offered |
| `INVALID_ROOM_NAME` | `422` | one line, ≤ 17 characters |
| `SETUP_NOT_READY` | `409` | with per-seat `needsAttention`, below |
| `INVALID_ROOM_ID` / `INVALID_USER_ID` / `INVALID_DECK_ID` | `400` | not a uuid |
| `INVALID_REQUEST` | `400` | the body is not the expected shape |

Socket refusals use the same codes in an `ERROR` frame, so a client has one way of showing a refusal whichever door it came through.

Socket-only codes:

| Code | Meaning |
| --- | --- |
| `USER_NOT_ONLINE`, `CANNOT_INVITE_YOURSELF`, `PLAYER_IN_A_ROOM`, `ONE_INVITATION_AT_A_TIME`, `PLAYER_ALREADY_INVITED` | the invitation can't be sent |
| `INVITATION_GONE` | accepting one that has ended |
| `SEAT_HELD` | the seat is held for somebody |
| `ONE_AT_A_TIME` | an invitation or request is already waiting |
| `NOT_IN_GAME` | a game chat line from someone not in a game |
| `MESSAGE_TOO_LONG`, `TOO_FAST` | the chat's limits (any request can also answer `429 TOO_FAST`, at a pace no player reaches) |
| `MESSAGE_GONE` | an edit or delete of a line that does not exist, is deleted or is not yours to see, or that names none |
| `NOT_YOURS` | somebody else's line to edit, or to delete without being an administrator |
| `CHAT_UNAVAILABLE` | the database failed; try again |
| `UNKNOWN_TYPE` | not a message this socket takes |

The socket sends `INVALID_REQUEST` too: an `INVITE` missing its player, an `INVITE_ACCEPT` or `JOIN_ASK` missing its room, a reaction missing its line, or a reaction that is not one of the six.

### `SETUP_NOT_READY`, and who learns what

One answer, split in two:

```jsonc
// to the HOST, over HTTP — who, never why
{
  "errorCode": "SETUP_NOT_READY",
  "detail": "A seat needs attention before the game can start.",
  "seats": [{ "userId": "…", "needsAttention": true }]
}

// to EACH affected player, over their own socket
{ "type": "SETUP_PROBLEM", "roomId": "…", "errorCode": "DECK_REQUIRED", "detail": "Choose a deck." }

// about the computer's deck: to the host, who chose it
{ "type": "SETUP_PROBLEM", "roomId": "…", "errorCode": "NOT_PLAYABLE_YET", "detail": "…", "computer": true }
```

Every member appears in `seats`, so the answer does not reveal the roster by omission. A host who could read the other player's reason would be reading something about a deck shared with that player, not with the table.

Per-player codes: `DECK_REQUIRED`, `NOT_READY`, `NOT_CONNECTED`, `ACCESS_REVOKED`, `INVALID_FOR_PRESET`, `NOT_PLAYABLE_YET`, `FORGE_RESOLUTION_ERROR`.

- **`NOT_PLAYABLE_YET`** is a deck the engine answered for with cards it can't build. Its detail names no card ("Some cards in this deck can't be played yet. They're marked in Deck Depot."). The cards are the deck's own entries marked
  `notPlayable: true` in `GET /api/decks/{deckId}` (`docs/game/DECK_DEPOT.md`), written by the same check. The page reads the code, never the words (AGENTS PROTO-006), to offer Open in Deck Depot on the player's own seat's `selectedDeckId`. A
  client that does not know the code shows the detail.
- **`FORGE_RESOLUTION_ERROR`** is only "the deck could not be checked right now".

These are application-level messages. No stack traces, no filesystem paths and no raw Forge diagnostics reach a browser.

---

## Tests

| What | Where |
| --- | --- |
| the socket's messages, presence, invitations, asking to join, the chat | `LobbySocketTest`, `LobbyDirectoryTest`, `LobbyOrderTest`, `InvitationGraceTest`, `AskToJoinTest`, `ChatKeptTest` |
| the routes, room rules and setup | `RoomRoutesTest`, `RoomServiceTest`, `MatchSetupServiceTest`, `MatchPreflightTest` |
| idle rooms, the update hold, a restart | `RoomMaintenanceTest`, `UpdateComingRoomsTest`, `RoomRecoveryTest` |
| `STANDINGS` and the Hall | `StandingsTest`, `StandingsSourceTest`, `HallTest`, `HallCacheTest`, `HallKeptTest` |
| in a browser | `frontend/e2e/lobby.spec.ts`, `match-setup.spec.ts`, `chat-kept.spec.ts` |

## See also

- `LOBBY_ARCHITECTURE.md` — why the model is shaped this way
- `MATCH_SETUP_CONTRACT.md` — the frozen setup a match starts from
- `docs/operations/troubleshooting/LOBBY.md` — what to do when one of these shows up
