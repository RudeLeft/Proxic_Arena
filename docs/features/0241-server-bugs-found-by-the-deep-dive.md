# 0241 — Server bugs found by the deep dive

**Status:** **Approved by the owner 2026-12-18 (in chat; Phase 12 Decision 104, "Lets work on fixing
what we have found so far").** **Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's server report (`local/notes/phase-12/deep-dive-3/C-server.md`, on the
owner's PC), whose numbers (C4, C26 ...) are used below. C1 and C2 are spec 0236's, the pages are
spec 0240's.

## Why

The review read the whole server and found faults nobody had met yet: an address written another way
walked past the sign-in check, a job of several saves could stop half done, one room's error stopped
every other room's clean-up, and several failures left no reason in the log. Each was made to fail in a
test first (TEST-004), except where the table says otherwise.

## What changes for a player or an administrator

- **Nobody signed out can read what only signed-in players should**, however the address is typed.
- **Changing a password, disabling an account or using a reset link happens whole or not at all.** If it
  fails, nothing changed and the link still works.
- **A slow database no longer stops the server answering others.**
- **Rooms close on time** even when one of them is in trouble, and **a paused game goes on** even when
  another game's pause can't be checked.
- **Deleting a deck that's in a prepared game works.** The room opens again for another deck. A deck
  check that breaks no longer leaves "Checking decks" on both pages.
- **A deck's icon stays** when a request to change it can't be read.
- **Admin's counts for today are right on a busy day**; they stopped at 50 games, 200 sign-ins and 50
  invitations.
- **A fresh start (Admin) can't delete a game that began while it was counting.**
- If the pages are missing from the server, a visitor reads "This page isn't working right now. Try again
  in a moment." and not the name of a folder.

## Behind the scenes

### 1. One reading of the address (C26)

`RoutedPath.kt` `routedPath` reads the address as Ktor's router does: split on `/`, empty parts dropped,
each part decoded once. Both sign-in checks (`auth/signin/SignedInGate.kt` `installSignedInGate`; the `/api`
gate, `GUARDED_API` in `Application.kt`), the static files and the two response rules in
`HttpEfficiency.kt` use it. Decoded once and no more: the router never decodes twice, so a
doubly coded address reaches no route. A coded slash stays coded, as the router keeps it inside one
part. An address whose codes can't be read is a 404 (it was a 500).

Found beyond the report: a doubled slash (`//assets/…`) gave a stranger a signed-in-only file, and a
coded address reached a POST route without the form token (then failed with a 500).

### 2. One transaction (C4, C28)

`Transactions.kt` `inTransaction` keeps everything or undoes everything, whatever was thrown. It replaces
the 3 copies and the 10 hand-written ones, five of which undid only on a `SQLException` and then turned
`autoCommit` back on, which keeps what was done so far. Nothing else in the server writes `autoCommit`
(`TransactionsTest`).

Now one job each: a password change (the password, the reset links it cancels, the computers and the
sessions it ends: `savePassword`), spending a reset link (the claim, the password and the new session),
disabling an account (both ways: `Accounts.setStatus`, `AdminAccounts.setStatus`), ending every session, a
new reset or address link in place of the old one, sending an invitation again, and linking a computer.

Left as they were: `Invites.join` and `EmailChanges.confirm`. Each already gives its link back when the
next step is refused, and what can be lost is who used an invitation or a first sign-in, not the account.

2026-12-27: both are now one job as well. A failure that was not a refusal could spend the link, or make an
account whose owner was told it had failed.

A start-up clean-up (`RoomRecovery`, `MatchRecovery`) that can't reach the database is now logged like its
other failures; it used to stop the server from starting. The migrations before it still do.

### 3. One failure stays its own (C29, C31, C30)

- `RoomMaintenance.sweep` looks at each room on its own and logs the one that failed; the hourly work
  always runs. `MatchPauses.look` does the same per game, and says so once until it works again (it looks
  ten times a second).
- `PUT /api/decks/{id}/icon`: a body that can't be read, or with no `icon`, is a 400 `INVALID_REQUEST`.
  The pages always send `icon` (a name, or null for none), so nothing changes for them.
- `GET /api/admin/overview` counts in the database (`AdminMatches.countSince`, `SignInLog.countSince`,
  `Invites.waiting`). The answer's shape is the same; `games` and `gamesStarted` still count the list.

### 4. The reason reaches the log (C5, C32, C33)

| Where | What the log says now |
|---|---|
| `ForgeWorker.probe` | `WORKER_PROBE_FAILED`: the reason and the last of the worker's error output |
| `CardResolver.ask` (deck import) | `CARD_CHECKER_SILENT` as a deck check has had since spec 0126; a wrong reply's type |
| `DiscordLinking.send` | `DISCORD_LINK_FAILED`: the call's path and the status or kind of failure; never a body, token or secret |
| `MatchPreflight` | `DECK_CHECK_FAILED`: what a deck check threw, dropped before |
| `AccountChanges` | `ACCOUNT_CHANGE_UNTOLD`: the pages weren't told of a change |
| `ReleaseCheck`, `LobbyService.sweep` | the "safe to update" check's and the game chat clean-up's failures |

And four small faults (C33): `matchSetupRoutes` ends the "checking" note when a check throws;
`RoomDeckWatch` opens a prepared room whose deck went; two sends of one picture at once each write their
own partial file (`partialOf`, `movedInto`); `AdminPurge` holds the game tables and asks again before a
fresh start deletes.

### 5. Slow work leaves the request threads (C27)

`SlowWork.kt` `onSlowThreads` is mounted once on `/api`, so every route's whole handler runs on the IO
threads, the ones added later too. The handler moves as a whole, so its saves and its answer stay in order.
The lobby socket's opening and messages, and the game socket's look-up, hand theirs over with `slowWork`.

The request threads used to limit how many passwords were worked out at once; `PasswordHasher` now limits
it itself (one per core, at most 8, in turn), because each takes 64 MB. A password is checked with no
database connection held, and a stored password is only re-saved at today's cost while it's still the one
that was checked.

### 6. Documents (C6, C7, C20, C21, C23)

`database/README.md` names the last migration (V050) and the next number, and `check-doc-refs.py` now
compares it with the folder. `.env.example` has the two update settings compose passes, and lists five the
server reads that no compose file passes. `build.gradle.kts` says its version isn't the release's.
`protocol/README.md` points to the worker's messages.

## Not done here, and why

- **Deleting stored data** (C3 old game logs, C16 finished links, C34 cut-off uploads), **the email
  addresses in the log** (C9), **the licence** (C20), **the plain email** (C22) and **the old username
  sign-in** (C41) are the owner's: `local/notes/phase-12/deep-dive-3/J-server-choices.md`.
- A warning for a setting that can't be read (C7) and the tidying items.

## Rules and boundaries

- No rule of the game, no engine patch, no migration, no change to a message's shape (PROTO-001). Nothing
  hidden is sent or logged (HID-001).

## Acceptance tests

Run on the unfixed server first (a96ac92a) and then on this one.

| ID | Test | On the unfixed server |
|---|---|---|
| F-0241-A (C26) | `DecodedPathTest`: a real server, the address as sent; every signed-in address coded whole, in part, in capitals, doubled, with dot parts and end slashes; every ordinary one still works. `RoutedPathTest`: no other code reads the raw address | a stranger got `/api/version` and a signed-in-only file; a POST route was reached with no form token; `/%zz/version` was a 500 |
| F-0241-B (C4, C28) | `OneJobTest` (6 jobs whose last save fails), `TransactionsTest`, `AdminPurgeTest` "a fresh start that fails part way leaves everything" | all 7 jobs kept a half: the new password with the old sessions still signed in, a spent link, a half-deleted server |
| F-0241-D (C29) | `RoomMaintenanceTest` "a room whose look fails ...", `SeatLinksTest` "a game whose look fails ..." | the error ended the sweep and the look |
| F-0241-E (C31) | `DeckDepotPhase7ApiTest` "an icon request that cannot be read ..." | 200, and the icon gone |
| F-0241-F (C30) | `AdminOverviewTest` "a busy day is counted whole ..." | 50 games for 60 |
| F-0241-F (C5, C32) | `ForgeWorkerTest` "a probe that fails says why in the log", `CardCheckerSilenceTest` (2), `LoggedReasonsTest` (3) | nothing in the log |
| F-0241-G (C33) | `MatchSetupServiceTest` (3), `ArtStoreTest` "the same picture sent many times at once ...", `AdminPurgeTest` "a game that starts while a fresh start is counting ..." | "checking" never ended; the room stayed prepared; "could not move picture"; the new game deleted |
| F-0241-H (C27) | `SlowWorkTest`: a real server with one thread of each kind, a sign-in waiting on a held table, another request answered meanwhile | the other request timed out |
| C6 | `check-doc-refs.py` and its self-test | named both stale numbers |

Not made to fail first, being plain from the code: the log lines of `MatchPreflight`, `ReleaseCheck` and
`LobbyService.sweep` (each dropped an exception), C23's sentence, and the sockets' `slowWork` (only that
they call it is checked).

`RoutedPathTest` and `TransactionsTest` test code this spec adds, so they had nothing to fail against.

Not tested on the PC it was built on: anything that needs the real `cwebp` (among it `CwebpEncoder`'s
half-written file, now named as `ArtStore`'s is, and real deck sends with pictures). CI's server tests have it.
