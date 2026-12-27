# 0144 — One "Last seen" wording on every page, and a last-seen time that is never lost

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas
`local/canvases/last-seen-standard.html` (every place, today vs proposed, with the real Lobby
Players box and Admin pages from stack B). Follows spec 0143. Bound by spec 0132's **Phase 11
limits**: no new request, no new socket message; the Lobby's `lastSeenAt` and Admin's list already
carry the time. *(2026-12-22, a documentation check: released in 1.82.1.)*

**Owner request** (2026-12-04): "Can we standardize the last seen wording for all pages that use
it to include the players box on in the lobby."

**Owner decisions** (2026-12-04, by prompt):

1. **Q1 "Last seen"**: an offline player reads "Last seen ten hours ago" everywhere (was "Last
   here …" in the Lobby, "offline · last seen …" on a picture's hover).
2. **Q2 "Online"**: Admin says "Online", as the Lobby does (was "Here now").
3. **Q3 "Yes, keep it"**: the server keeps each player's last-seen time with the account, so it
   survives the clearing of old sessions and sign-ins (about five weeks).
4. **Q4 "Match the style"**: Admin → Computers reads "Last used three hours ago", "Last used Oct
   27" (was "3h ago", "Oct 27").

Unchanged: away ("Away for seven minutes"; "Away 7 min" in a row with an Invite button, owner
2026-11-21), "Never signed in", and wording about events rather than players (the Hall's last
game, invitations' "sent …", a room's idle time).

## What the player sees

Pat opens the Lobby. In the Players box, Ash (offline) reads **Last seen ten hours ago**; hovering
Ash's picture says "Ash, last seen ten hours ago". Quinn, away since October, reads **Last seen 40
days ago** instead of a bare "Offline". The owner opens Admin → Accounts: Pat reads **Online**,
Ash **Last seen ten hours ago**, Quinn **Last seen 40 days ago** (was wrongly "Never signed in").
Admin → Computers: **Last used three hours ago**.

## Scope

- Migration `V042__app_user_last_seen.sql` (new): `app_user.last_seen_at`, filled from what is on
  record today.
- `auth/accounts/LastSeen.kt`: one SQL expression, the latest of `app_user.last_seen_at`, session activity
  and last sign-in, read by both the Lobby (`AccountNames.active`) and Admin
  (`AdminAccounts.list`); and the fold that keeps the latest time into `app_user.last_seen_at`
  before `Sessions.purgeExpiredSessions`, `SignInLog.purge` and Admin's fresh start delete rows
  (same transaction).
- Page: `lobbyView.statusOf`/`lastHere` say "Last seen …"; `admin.lastSeenText` says "Online";
  `admin.lastUsedText` says "Last used …" (the Computers line's own hidden "Last used:" label goes,
  so a narrow screen does not say it twice).

## Checks

- `AdminLastSeenTest` "clearing old sessions and sign-ins keeps when the player was last here":
  both records purged, Admin and the Lobby still read 40 days ago, and agree.
- Unit tests updated to the new words: `presence.test.ts`, `wording0114.test.ts`,
  `wording0114pages.test.tsx`, `lobby0133.test.tsx`, `admin.test.ts`; e2e `device-link.spec.ts`
  reads "Last used …".

## As built (2026-12-04)

Built as scoped. Server: ktlint, detekt, full `:server:test` (1,038 tests; the only failure was the
new test's own setup, fixed: an aged session also needs an aged `created_at`), then
`AdminLastSeenTest` 2/2. Mutation: with `LastSeen.keepSessions` removed from the purge, the new
test fails. Frontend: prettier, vitest 2,266/2,266. Stack B rebuilt from this change: e2e
`device-link.spec.ts` + `lobby.spec.ts` 22/22; the real Lobby Players box, picture hovers ("Ash,
last seen 11 hours ago") and Admin ("Online", "Last seen 11 hours ago") agree (screenshots in
`local/notes/p0143/`).
