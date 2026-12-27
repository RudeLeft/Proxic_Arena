# 0246 — The server choices

**Status:** **Approved by the owner 2026-12-18 (by prompt; Phase 12 Decision 108).**
**Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's server report (its C3, C7, C9, C16, C20, C34 and C41). It replaces
spec 0117's choice for spectators, and ends the waiting state of spec 0154's decision 2.

## Why

The deep dive found things on the server only the owner could decide: files and rows kept for ever,
whole email addresses in the log, code for a way to sign in that nobody has any more, and spectators
still sent the whole table after every change.

## What changes

1. **A game's engine log goes when its record goes**, after 30 days.
2. **Old links are cleared** 30 days after they ended: password resets, email changes, invitations and
   computer codes that were used, cancelled or ran out.
3. **Half-sent decks are cleared daily**, once nothing has written to them for 24 hours.
4. **The log hides email addresses**: `p***@example.com`. Admin still shows them whole.
5. **The old sign-in by name is gone**, with the box on Admin that listed who still needed an email.
6. **This project names no licence** of its own.
7. **Somebody watching a game is sent only what changed.** What they see is the same.

## Behind the scenes

### 1 to 3. What is deleted, and what never can be

All three read only plain files and folders below the data folder (`SweptFolder.kt`): a link or
junction at any level is neither entered nor deleted, and a name found on the disk is only ever compared
with the shape the server itself gives (a game's id, a picture's hash), never made into a path. Each
part is tried on its own, and the log says how many went, with no names.

- **Logs:** `GameRecords.sweepLogs`, called after `sweep` by `sweepGameFiles` (`RoomWiring.kt`, hourly).
  Kept while the game is being played (`MatchRuntime.isLive`) or its record exists; otherwise by the
  log's own age.
- **Links:** `auth/links/OldLinks.kt`, with the sessions' clean-up (`SessionMaintenance`). A row goes 30 days
  after the earliest of used, cancelled and expired. No other table points at these four, so nothing
  else goes with them. Admin's invitation list reads the newest ones and simply ends earlier; the limits
  on how many resets and changes may be asked for look back a day at most; and a link whose row is gone
  is refused in the same words as one that never was (only the SHA-256 of a link was ever kept).
- **Half-sent decks:** `deck/pack/UploadCleanup.kt`: `temp/uploads`, `temp/deck-imports` and
  `<hash>….part` under `art/original`, `display` and `zoom`. A folder is as old as the newest thing in
  it. It counts from the server's start (7 minutes, then every 24 hours), so a server that was off at
  some hour misses nothing.

### 4. Addresses in the log

`LogAddresses.kt`, at the point where lines leave: `AddressHidingEncoder` is the encoder in
`logback.xml`, and `report/RecentLogLines.kt` uses the same function. An error nothing caught goes
through the log as well (`logStrayFailures`), where Java would have printed it bare. What somebody typed
as their email is hidden even when it is no address: people type a password there.

### 5. Sign-in by name

Removed: `EmailSwitch`, `AdminEmailSwitch`, the `beforeEmailSignIn` answer, Admin's "Before Email
Sign-In" box and "Add email address", the sign-in by old name, and Discord's table kept waiting for the
switch. No migration is added or edited, and no column or table is dropped (V045 did that in 1.86.0;
its view `email_sign_in_blocker` went with it).

**If an account without an email exists after all** (a database restored from before 1.86.0), the server
starts and nobody else notices: see "An account without an email" in
`docs/architecture/AUTHENTICATION.md`. That person reads the ordinary "The email or password you entered
is incorrect." until an administrator or `arena-admin set-email` gives them an address.

Kept: the `username` field in the answer to a linked computer, which the Deck Builder still needs; it
carries the display name.

### 6. The licence

Removed: AGENTS rule VEND-006, the image's `org.opencontainers.image.licenses` label, the comment in the
`Dockerfile`, and the `LICENSE` path in `ci/touch-map.json`. Kept, because they are other people's
notices: the Barlow font's `OFL-barlow.txt` and the lines that point to it, the headers of `gradlew` and
`gradlew.bat`, and what `package-lock.json` records of each library. `docs/history/`, the locked papers
and finished specs are not edited.

### 7. Spectators

`PROXIC_SPECTATOR_DELTAS` is true by default in the server (`ServerConfig`, `DeltaSettings`) and in
`docker-compose.yml`, which passes it now, so `false` in `.env` switches back. Both ways stay tested.
`PROXIC_SPECTATOR_CATCHUP` stays off.

## Rules check

Presentation only: no question, answer, option or state of a game changes. A spectator's page draws the
same public boards as before.

## Tests

| What | Where |
|---|---|
| Logs: age, a kept record, a live game, other files, a junction | `GameRecordTest` |
| Links: 30 days from the end, live links work, dead ones still refused, every other table unchanged | `OldLinksTest` |
| One part failing stops no other | `SessionMaintenanceTest` |
| Half-sent decks: ages, other folders, a junction, after a start, a slow real send while the check runs | `UploadCleanupTest` |
| Every flow that handles an address, the mail library and the database naming one | `LogAddressesTest` |
| An old account without an email | `EmailSwitchTest`, `AdminEmailSignInTest` |
| Watching: whole boards against changes, after every change, from the start, late, slow, and back after a break | `BoardDeltaTest`; `e2e/match-watching.spec.ts` |
