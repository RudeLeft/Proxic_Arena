# Authorization

What an identity is permitted to do, once `AUTHENTICATION.md` has established who it is.

---

## Roles

```text
PLAYER   the ordinary account. Everything the game needs.
ADMIN    PLAYER, plus account administration: arena-admin on the host, and the Admin page (/api/admin/*).
```

The role lives in `app_user.role` under a CHECK constraint, so an unknown role cannot be written at all.

---

## The authenticated principal

```kotlin
Principal(user: User, sessionId: UUID)
```

Resolved from the session cookie on each request by `call.principal(sessions)`. It is **never** built from anything the client sends about
itself. The browser is told the role so the page can show it; the server re-derives it from the session every time and never reads it back
from a request body, header or WebSocket frame.

`call.requireAuth(sessions)` is the gate: it returns the principal, or answers `401 UNAUTHENTICATED` and returns null.

`401`, not `403`, for an unauthenticated caller (403 means "I know who you are and you still may not"), and not a redirect, which an API
client cannot usefully follow. The browser turns the 401 into a trip to `/login` itself.

---

## Route protection

**A visitor who is not signed in sees the sign-in screen and nothing else** (owner's choice), or the setup page on a new install with no account yet. One gate stands in front of every request,
before any route (`auth/signin/SignedInGate.kt`).

Every check below reads the address as the router will: decoded once, doubled slashes dropped (`RoutedPath.kt`, `routedPath`). Read as it was
sent, `/%61pi/version` or `//assets/…` would go past the checks and still reach its route. An address whose codes can't be read is a 404 for
everyone. No other code may read the raw address to decide anything (`RoutedPathTest`; `DecodedPathTest` asks a real server).

| Route | Who |
|---|---|
| the app's page (any address that is not a file) | anyone: it is the sign-in screen |
| the built files the sign-in screen needs (named by the build manifest) | anyone |
| every other built file (`/assets/…`) | the signed-in user (`private` cache) |
| `GET /api/health/live`, `/ready` | the server's own container only (a loopback peer: 127.0.0.1 or ::1), where Docker's check runs; 404 from anywhere else |
| `POST /api/auth/login`, `/logout` | anyone; logout with a session needs the CSRF token and the origin check (403 otherwise), and is a quiet 204 without one |
| `POST /api/auth/join`, `/join/peek`, `/reset`, `/reset/peek`, `/email/confirm` | anyone: each checks its own one-time link (`OPEN_POSTS`) |
| `POST /api/setup`, `/api/setup/address-check` | anyone, on a new install only (`SETUP_POSTS`); no other server has them |
| `GET /api/auth/me` | anyone (204, nothing, when not signed in) |
| `GET /api/version`, `/api/system/status` | the signed-in user; `/api/version`'s engine fields (`forgeRelease`, `forgeCommit`, `javaVersion`) an administrator only (a player gets the version and build id, `PlayerVersionInfo`; the route reads the gate's `SIGNED_IN` principal) |
| any other `/api/…` address, real or not | the signed-in user: a stranger gets the same 401 for all |
| `POST /api/auth/password`, `/display-name`, `/avatar`, `/email` (a link to the new address first), `GET /api/auth/email` | the signed-in user |
| `POST /api/auth/logout-all`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/{id}` | the signed-in user, for their own sessions only (another player's answers as one that isn't there) |
| **every** `/api/decks` route | a signed-in user, and then the deck's own rule: its owner, or a player it is shared with (`DECK_AUTHORIZATION.md`) |
| `GET /api/pictures/{sha}` | any signed-in user |
| the Deck Builder's routes (`/api/cards/*`, `/api/working-decks*`, `/api/print*`) | any signed-in user, each for their own decks |
| `GET /api/voice/faces/{id}` | any signed-in user |
| `GET`, `POST`, `DELETE /api/voice/link`, `GET /api/voice/link/back`, `GET /api/voice/link/face`, `POST /api/voice/move` | the signed-in user, for their own Discord link and their own move only; the return from Discord also checks its one-use state, tied to that player and session (`discord/DiscordLinkRoutes.kt`, `DiscordLinking`) |
| `/api/admin/*` | an administrator (below) |
| `GET /ws/user` | any signed-in user |
| `GET /ws/matches/{matchId}` | a signed-in player seated in that match; anyone else signed in may watch it while it is running here; a game that just ended here: told its end; otherwise closed `VIOLATED_POLICY` "not a participant" (`match/socket/MatchSocket.kt`) |
| `GET /ws/matches/current` | a signed-in user, for the game they are seated in now (`MatchStore.activeMatchOf`), as the id route gives it to that seat; no such game: closed `4003` "no game" (`match/socket/EarlyMatchSockets.kt`) |
| `GET /ws/matches/watch/{roomId}` | a signed-in user who is NOT a player of that room's game, the public view while it may be watched (`mayWatch`); a player of it, an unknown room or no watchable game: closed `4003` "no game", nothing sent; a game that just ended there: told its end (`match/socket/EarlyMatchSockets.kt`) |

- Only a successful answer under `/assets` may be kept; a refusal, a missing file or an error is sent `no-store`. The answer itself decides
  this, never the address, or a failure during an update's restart is kept for a year and the picture stays broken.
- Every HTTP request body is counted as it is read, not only judged by its declared length, so a body sent without a length is stopped at its
  route's limit too: 1 MB, deck import 150 MB, problem reports 32 MiB (`Limits.kt`). Over the limit the answer is always 413
  `BODY_TOO_LARGE`, even when the route catches its own failed read. WebSocket frames have their own limit instead.
- Every `/api` answer is sent `private, no-store` unless its route sets its own rule (a picture, the deck rules). Each answer belongs to one
  person, so no shared cache such as Cloudflare may hold it.
- Only the sign-in screen's own built files may be kept by Cloudflare. Every other built file is kept by the browser alone (`private`), because
  a shared copy would hand a signed-in page's code to a stranger (owner's choice).

### Decks have owners

Every deck has an owner (`owner_user_id`) and may have shares. The owner may view, use, share, revoke and delete it; a player it is shared with
may view and use it; anyone else is told it does not exist (404). One place answers it, `DeckAccess.kt`; see `DECK_AUTHORIZATION.md` and
`docs/game/DECK_DEPOT.md`.

---

## Limits for each player

- A player may send 20 reports an hour. At most 2 card checks per player run at once, as each starts a process of its own; the next waits. Only a
  player's latest proxy PDF is kept. A player keeps at most 500 decks in the Deck Builder and 500 in Deck Depot. A game connection is answered with the whole board at most once a second, and a game's record keeps at most
  500 refused answers.
- A player has at most 20 open lobby connections and 20 open game connections, played or watched (`web/PlayerSockets.kt`). Changes: 100 at once, then one every 200 ms; those told to every page, 40 at once,
  then one a second (`start/DatabaseRoutes.kt`). The whole server plays at most 16 games at once (`MatchLauncher.kt`).
- An open game connection asks again every 30 seconds whether its player is still signed in, as the lobby's does.

## Compressed answers

- The server compresses its answers only, never unpacks a compressed request: the body limit counts the bytes a route reads, so a small packed body
  must not become a large one. Keep the compression mode at `CompressResponse` (Ktor's default does both).
- A route that sends its own gzip, or whose answer carries a secret, goes on the `NEVER_COMPRESSED` list (`HttpEfficiency.kt`). An answer gzipped
  twice cannot be read.

## Admin-only operations

There are two doors:

- **`arena-admin`**, run inside the container by someone with shell access to the host. It is the recovery tool, and stays (owner's choice).
- **The Admin page**, `/api/admin/*`. Every route calls `requireAdmin` (401 for nobody, 403 for a player), and checks CSRF on every change.

| Operation | Admin page | `arena-admin` |
|---|---|---|
| list, disable, enable an account, end its sessions | yes | yes |
| change a sign-in email | `PUT /api/admin/accounts/{userId}/email` (`AdminResetRoutes.kt`) | `set-email` |
| change a role, or a player's display name (`PUT /api/admin/accounts/{userId}/display-name`) | yes | no |
| add a player | an invitation by email | `create` |
| set a password directly | no: it sends a reset link instead | `set-password` |

`POST /api/admin/accounts` creates an account with a password, but no page calls it.

The Admin page also has:

- the open rooms with **Force Close** (a running match ends with no winner, as Abandon), the server's state, and the last day of **sign-in
  activity** with each attempt's address (`sign_in_event`);
- its tile and tab counts, from one small read, `GET /api/admin/overview?since=<the viewer's midnight>` (`AdminOverview.kt`);
- invitations, the email account, the Discord settings, the Belt reset and purge, the update hold;
- a new install's web address (`PUT /api/admin/web-address`; `AUTHENTICATION.md`, "A new install");
- the card list's state and Check Now (`GET /api/admin/card-list`, `POST /api/admin/card-list/check`);
- the picture copy's state, Stop and Resume (`/api/admin/pictures`, `/stop`, `/resume`);
- the finished and running games and each one's record to download (`GET /api/admin/matches`, `/matches/{matchId}/record`);
- the reports, and the switch that emails new ones (`report/ReportRoutes.kt`, `PUT /api/admin/report-emails`).

**The record.** Every action on the Admin page is written to the server log and to `admin_action` (who, what, to which account or room, when), never a
password. Except: the card list's Check Now, the picture copy's Stop and Resume, changing or deleting a report, and sending a test email.
`arena-admin` writes its events to its own console instead (`AUTHENTICATION.md`).

**Chat.** An administrator may delete anybody's chat line on the lobby socket (`CHAT_DELETE`, `lobby/ChatDesk.kt`; a game's chat only in games they
are seated in). It is recorded as `CHAT_MESSAGE_DELETED`, without the line's words (`admin/ChatDeletions.kt`).

**An accepted trade-off (owner's choice):** no password re-entry and no home-network restriction, so a browser left signed in as an administrator
can change accounts.

**The last active administrator cannot be disabled or demoted**, by anyone, themselves included; both doors enforce it. The page checks it inside
the transaction that makes the change, with every active administrator's row locked, so two administrators disabling each other at once cannot
leave none.

- A player's report holds a copy of the game record, with both players' hidden cards, so nothing of it is ever sent back to a player: only
  administrators read, download or delete it. While that game is still being played, nobody opens its record, here or under Games: an administrator may
  be one of its players (owner's choice, `StillPlayed.kt`). The game record goes along only if the player leaves it ticked, and only for a game they played in.
- An idea keeps only its words, its picture, the page and the version, whatever else the page sent. The page's own log stays in the browser's memory
  (the last 15 minutes) and leaves it only inside a report the player sends.
- Admin's purge deletes one player's finished games, finished games before a date, or nearly everything (a fresh start). Each shows its
  counts first and needs PURGE typed, which the server checks too; a game being played is never touched, and a fresh start is refused while one is
  (owner's choice).
- A fresh start also deletes Deck Depot's decks, pictures, rooms, reports, the lobby chat, sign-in history and Belt resets. Accounts, Deck Builder
  decks and the record of administrators' actions stay.
- A red dot on the header's Admin word tells administrators, and nobody else, that the card list check has failed three days running or that the
  picture copy stopped because the disk is nearly full. It never shows in a game, and it goes once the fault is fixed (owner's choice).

## Disabled users

`status = 'DISABLED'` is checked inside the same SQL statement that resolves a session, so it takes effect everywhere at once:

- New logins fail, with the same message as a wrong password.
- Existing sessions stop authenticating on their next request.
- An **open** connection, the lobby's (`/ws/user`) or a game's, is closed within 30 seconds: each asks again (`UserSocket`, `whileSignedIn`).

A disabled user is never told they are disabled: the login answer is identical to a wrong password, because "that account exists but is disabled"
is information an attacker can use.

---

## What a role does not decide

- **Seat and priority.** They belong to the match. The game socket finds the caller's seat from the match's participants, never from the client
  (`match/socket/MatchSocket.kt`); see `MATCH_RUNTIME.md`.
- **Hidden information.** A player seeing only their own hand is a separate guarantee, enforced where state is serialized
  (`docs/game/MATCH_STATE_VISIBILITY.md`).
