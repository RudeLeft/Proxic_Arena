# Authorization

PHASE_03 §3.153. What an identity is permitted to do, once
`AUTHENTICATION.md` has established who it is.

This describes **only what is implemented**. Where a rule does not
exist yet, it says so rather than describing an intention.

---

## Roles

```text
PLAYER   the ordinary account. Everything the game needs.
ADMIN    PLAYER, plus account administration: arena-admin on the host,
         and since PHASE_07 §7.67 the Admin page (/api/admin/*).
```

Two roles, because two is what the product currently distinguishes.
The role lives in `app_user.role` under a CHECK constraint, so an
unknown role cannot be written at all.

> **Naming.** The specification calls the ordinary role "USER"; the
> code calls it `PLAYER`, which is what this project calls the people
> who use it everywhere else. Same role, and the account page shows
> whichever the database holds.

---

## The authenticated principal

```kotlin
Principal(user: User, sessionId: UUID)
```

Resolved from the session cookie on each request by
`call.principal(sessions)`. It is **never** built from anything the
client sends about itself. The browser is told the role so the page
can show it; the server re-derives it from the session every time and
never reads it back from a request body, header or WebSocket frame.

`call.requireAuth(sessions)` is the gate: it returns the principal,
or answers `401 UNAUTHENTICATED` and returns null.

`401`, not `403`, for an unauthenticated caller — 403 means "I know
who you are and you still may not" — and not a redirect, which an API
client cannot usefully follow. The browser turns the 401 into a trip
to `/login` itself.

---

## Route protection

Every check below reads the address as the router will: decoded once,
doubled slashes dropped (`RoutedPath.kt` `routedPath`, spec 0241). Before
that the checks read it as it was sent, so `/%61pi/version` or
`//assets/…` went past them and still reached its route. An address whose
codes can't be read is a 404 for everyone. No other code reads the raw
address to decide anything (`RoutedPathTest`; `DecodedPathTest` asks a
real server).

| Route | Who |
|---|---|
| the app's page (any address that is not a file) | anyone -- it is the sign-in screen |
| the built files the sign-in screen needs (named by the build manifest) | anyone |
| every other built file (`/assets/…`) | the signed-in user (`private` cache) |
| `GET /api/health/live`, `/ready` | the server's own container only (a loopback peer: 127.0.0.1 or ::1); 404 from anywhere else |
| `POST /api/auth/login`, `/logout` | anyone; logout with a session needs the CSRF token and the origin check (403 otherwise), and is a quiet 204 without one |
| `POST /api/auth/join`, `/join/peek` (spec 0014), `/reset`, `/reset/peek` (spec 0026), `/email/confirm` (spec 0154) | anyone -- each checks its own one-time link (`OPEN_POSTS`, `auth/signin/SignedInGate.kt`) |
| `GET /api/auth/me` | anyone (204, nothing, when not signed in) |
| `GET /api/version`, `/api/system/status`, `/ws/system` | the signed-in user; `/api/version`'s engine fields (`forgeRelease`, `forgeCommit`, `javaVersion`) an administrator only (spec 0114: a player gets the version and build id, `PlayerVersionInfo`; the route reads the gate's `SIGNED_IN` principal) |
| any other `/api/…` address, real or not | the signed-in user -- a stranger gets the same 401 for all |
| `POST /api/auth/password`, `/display-name`, `/email` (spec 0154: a link to the new address first) | the signed-in user |
| `POST /api/auth/logout-all` | the signed-in user, for their own sessions only |
| **every** `/api/decks` route | a signed-in user, and then the deck's own rule: its owner, or a player it is shared with (below) |
| `GET /api/pictures/{sha}` (spec 0052) | any signed-in user |
| `GET /api/voice/faces/{id}` (spec 0155) | any signed-in user |
| `GET`, `POST`, `DELETE /api/voice/link`, `GET /api/voice/link/back`, `GET /api/voice/link/face`, `POST /api/voice/move` (spec 0156) | the signed-in user, for their own Discord link and their own move only; the return from Discord also checks its one-use state, tied to that player and session (`discord/DiscordLinkRoutes.kt`, `DiscordLinking`) |
| `GET /ws/user` | any signed-in user |
| `GET /ws/matches/{matchId}` | a signed-in player seated in that match; anyone else signed in may watch it while it is running here (specs 0047, 0067); otherwise closed `VIOLATED_POLICY` "not a participant" (`match/socket/MatchSocket.kt`) |
| `GET /ws/matches/current` | spec 0122: a signed-in user, for the game they are seated in now (`MatchStore.activeMatchOf`), as the id route gives it to that seat; no such game: closed `4003` "no game" (`match/socket/EarlyMatchSockets.kt`) |
| `GET /ws/matches/watch/{roomId}` | spec 0122: a signed-in user who is NOT a player of that room's game, the public view while it may be watched (`mayWatch`); a player of it, an unknown room or no watchable game: closed `4003` "no game", nothing sent; a game that just ended there: told its end (`match/socket/EarlyMatchSockets.kt`) |

Two decisions shape this table:

**Owner decision D1 — authentication for everything.** Every deck
endpoint requires a session, reads included. This replaced the
anonymous access Phase 2 allowed, which existed only because there
was no authentication to require yet.

**Health and version were public in Phase 3** (§3.83, §3.84). Since
2026-10-24 they are not: the health checks answer only inside the
server's own container (Docker's check runs there), and the version
needs a session, like every other `/api` address.

- Only a successful answer under `/assets` may be kept; a refusal, a missing file or an error is
  sent `no-store`. The answer itself decides this, never the address, or a failure during an
  update's restart is kept for a year and the picture stays broken.
- Every HTTP request body is counted as it is read, not only judged by its declared length, so a
  body sent without a length is stopped at its route's limit too: 1 MB, deck import 150 MB,
  problem reports 32 MiB. Over the limit the answer is always 413 `BODY_TOO_LARGE`, even when
  the route catches its own failed read; WebSocket frames have their own limit instead.
- Every `/api` answer is sent `private, no-store` unless its route sets its own rule (a picture,
  the deck rules). Each answer belongs to one person, so no shared cache such as Cloudflare may
  hold it.
- Only the sign-in screen's own built files may be kept by Cloudflare. Every other built file is
  kept by the browser alone (`private`), because a shared copy would hand a signed-in page's
  code to a stranger (owner's choice).

### Decks have owners (Phase 4)

Phase 3 left decks unowned (§3.86). Phase 4 gave every deck an owner
(`owner_user_id`, `V004`) and shares: the owner may view, use, share,
revoke and delete it; a player it is shared with may view and use it;
anyone else is told it does not exist (404). One place answers it,
`DeckAccess.kt`; see `docs/game/DECK_DEPOT.md`.

---

## Limits for each player

- A player may send 20 reports an hour. At most 2 card checks per player run at once, as each
  starts a process of its own; the next waits. Only a player's latest proxy PDF is kept. A game
  connection is answered with the whole board at most once a second, and a game's record keeps
  at most 500 refused answers.
- An open game connection asks again every 30 seconds whether its player is still signed in, as
  the lobby's does.

## Compressed answers

- The server compresses its answers only, never unpacks a compressed request: the body limit
  counts the bytes a route reads, so a small packed body must not become a large one. Keep the
  compression mode at `CompressResponse` (Ktor's default does both).
- A route that sends its own gzip, or whose answer carries a secret, goes on the
  `NEVER_COMPRESSED` list. An answer gzipped twice cannot be read.

## Admin-only operations

Account administration — create, list, disable, enable and revoke
sessions — is in two places, the Admin page and `arena-admin`; changing
a role (PHASE_07), and since 2026-11-04 a player's display name (spec
0041 Amendment 3, `PUT /api/admin/accounts/{userId}/display-name`), are
on the Admin page only (`arena-admin` has neither command). Changing an
account's sign-in email (spec 0154) is in both: the Admin page's
`PUT /api/admin/accounts/{userId}/email` (`AdminResetRoutes.kt`) and
`arena-admin set-email`. Setting a
password directly is `arena-admin set-password` only; the Admin page
sends a reset link instead (spec 0026). `POST /api/admin/accounts`
creates an account with a password, but no page calls it: the Admin
page's way to add someone is an invitation (spec 0014):

- **`arena-admin`**, run inside the container by someone with shell
  access to the host. It stays (§7.67) and is the recovery tool.
- **The Admin page**, `/api/admin/*` (PHASE_07 §7.67, amending Phase 3's "host
  only"). Every route calls `requireAdmin` — 401 for nobody, 403 for a player — and
  CSRF on every change. It also shows the open rooms with **Force Close** (a running
  match ends with no winner, as Abandon), the server's state, and the last day of
  **sign-in activity** with each attempt's address (`sign_in_event`, Amendment 9).
  Its tiles and tab counts come from one small read, `GET
  /api/admin/overview?since=<the viewer's midnight>` (P11-E7, `AdminOverview.kt`),
  under the same `requireAdmin`. The rest of `/api/admin/*` is the same gate too:
  invitations, the email account, the Discord settings (spec 0155), the Belt reset
  and purge, the update hold (spec 0146), the card list's state and Check Now (`GET
  /api/admin/card-list`, `POST /api/admin/card-list/check`, spec 0268), the picture
  copy's state, Stop and Resume (`/api/admin/pictures`, `/stop`, `/resume`, spec
  0270), and the reports (`report/ReportRoutes.kt`). Every admin action except the
  card list's Check Now, the picture copy's Stop and Resume, changing or deleting a
  report, and sending a test email is written to the server log and to
  `admin_action` (who, what, to which account or room, when); never a password.
  Since spec 0158 an administrator may also delete anybody's chat line, on the lobby
  socket (`CHAT_DELETE`, `lobby/ChatDesk.kt`; a game's chat only in games they are
  seated in); that is recorded as `CHAT_MESSAGE_DELETED`, without the line's words
  (`admin/ChatDeletions.kt`). The Deck Builder's routes (`/api/cards/*`,
  `/api/working-decks*`, `/api/print*`) are any signed-in player's since Gate A
  (spec 0282, Decision 158), each for their own decks.

**Accepted trade-off (owner decision 15):** no password re-entry and no
home-network restriction, so a browser left signed in as an
administrator can change accounts. Recorded so it is a decision, not a
discovery.

The rule both enforce: the **last active administrator cannot be
disabled or demoted**, by anyone, themselves included (§3.110, §7.67).
The page checks it inside the transaction that makes the change, with
every active administrator's row locked, so two administrators
disabling each other at once cannot leave none.

---

- A player's report holds a copy of the game record, with both players' hidden cards, so nothing
  of it is ever sent back to a player: only administrators read, download or delete it. The game
  record goes along only if the player leaves it ticked, and only for a game they played in.
- An idea keeps only its words, its picture, the page and the version, whatever else the page
  sent. The page's own log stays in the browser's memory (the last 15 minutes) and leaves it
  only inside a report the player sends.
- Admin's purge deletes one player's finished games, finished games before a date, or everything
  but the accounts (a fresh start). Each shows its counts first and needs PURGE typed, which the
  server checks too; a game being played is never touched, and a fresh start is refused while
  one is (owner's choice).
- A fresh start also deletes decks, pictures, rooms, reports, the lobby chat, sign-in history
  and Belt resets. Accounts and the record of administrators' actions stay.
- A red dot on the header's Admin word tells administrators, and nobody else, that the card list
  check has failed three days running or that the picture copy stopped because the disk is
  nearly full. It never shows in a game, and it goes once the fault is fixed (owner's choice).

## Disabled users

`status = 'DISABLED'` is checked inside the same SQL statement that
resolves a session, so it takes effect everywhere at once:

- New logins fail, with the same message as a wrong password.
- Existing sessions stop authenticating on their next request.
- An **open** connection, the lobby's (`/ws/user`) or a game's, is
  closed within 30 seconds: each asks again (`UserSocket`,
  `whileSignedIn`).

A disabled user is never told they are disabled (§3.44) — the login
answer is identical to a wrong password, because "that account exists
but is disabled" is information an attacker can use.

---

## Future extension points

Where a later phase would attach, and what already exists for it:

- **Per-deck ownership.** Built in Phase 4 (`DeckAccess.kt`,
  `docs/game/DECK_DEPOT.md`).
- **Admin HTTP surface.** Built in PHASE_07 (§7.67) on
  `call.requireAdmin(sessions)`; see "Admin-only operations" above.
- **Per-match authorization.** Built in Phase 6: seat and priority
  rules belong to the match, not to the role. The game socket finds
  the caller's seat from the match's participants, never from the
  client (`match/socket/MatchSocket.kt`); see `MATCH_RUNTIME.md`.
- **Hidden information** (Phase 6, and AGENTS.md). Authorization here
  is about endpoints; a player seeing only their own hand is a
  separate guarantee enforced where state is serialized, not by a
  role check (`docs/game/MATCH_STATE_VISIBILITY.md`).
