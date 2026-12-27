# 0146 — "Update coming": an update never ends a game

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas `local/canvases/fixes-1204.html`
section 12. Decisions: **"Releases only"**, **"Yes, automatic"**, safety net **"Up to 2 hours"**.
Research: today's "Before an update" (spec 0056, renamed in 0139) *(2026-12-06, a documentation check: titled "Before an Update" since spec 0151, 5fa363e6, `AdminUpdate.tsx`.)* is a hand switch, in memory only,
that blocks starting games but not making rooms; Unraid's Update Stack stops the container after
`stop_grace_period: 30s` and a running game is ended (no resume after a restart); and `:latest` is
retagged on **every green push to main** (`.github/workflows/ci.yml`), not only on releases. *(2026-12-22, a documentation check: released in 1.83.0.)*

**Owner request** (2026-12-04): "make this feature permanent so that any time i push an update it
makes sure that no one is playing a game or in a room. the main goal is to ensure an update never
kills a game or pushes when players are about to start a game (when they create a room in the
lobby)".

## What the owner and players see

1. **Releases only.** Unraid's `latest` moves only when a version is released (`scripts/release.py`
   with the owner's OK); every other green push goes to a tag Unraid never pulls (e.g. `:main`).
2. **The server notices.** Every few minutes it asks GitHub for the newest published release; when
   that is newer than itself, **Update coming** turns on by itself.
3. **Nothing new starts.** No new rooms and no new games (checked on the server, in the same
   transaction as today's start check, so nothing slips through). Players see "An update is coming
   — new games start again in a few minutes."
4. **What's running finishes.** Games being played carry on to the end. A room with no game gets a
   10-minute warning, then closes (its players are told why).
5. **The owner is told it's safe.** Admin → Server: "Update 1.83.0 is ready — safe to update now: no
   games, no rooms" (while waiting: the games and rooms still open). Also one email to the
   administrators' addresses when it becomes safe, if the email account is set up. The owner then
   presses Check for Updates → Update Stack as usual.
6. **Safety net, up to 2 hours.** If the server is told to stop while a game is running, it holds
   (no new rooms or games) and waits for the games to end, up to 2 hours, before today's stop
   sequence runs; `stop_grace_period` is raised to match in both compose files. Needs one real test
   on the owner's Unraid (Compose Manager's window spins while it waits).

The Admin switch stays: a hold by hand, and a way to cancel the automatic one (for that release).

## Checks

Server tests for the release check (newer / same / older / GitHub unreachable), the room and start
refusals, the 10-minute room close, "safe" counting games and rooms, the email sent once, and the
stop-time wait (with a short cap in tests); CI change proven on a throwaway branch (a push moves
`:main` only; a release moves `:latest`); e2e for the lobby wording; docs/operations/UPDATING.md.

## As built (2026-12-04) -- what was built, not a change to the spec

- **Releases only (CI).** `ci.yml`'s last job is now "Promote to main": a fully green push
  to main retags the tested candidate as `:main` and `:<sha>`, never `:latest`.
  `ci/changes.py` compares a push with the revision on `:main` (it read `:latest`). New
  `.github/workflows/release.yml` runs on `release: published` and retags the release
  commit's `:<sha>` (made only by a full green run on that commit, which
  `scripts/release.py` already demands) as `:latest` and `:<version>`; nothing is built.
  The logic is `ci/release_latest.py`: it refuses a non-version tag, a draft or
  pre-release, and a commit whose `:<sha>` is missing or labelled with another revision;
  it moves only `:<version>` (not `:latest`) when the release is not GitHub's latest
  release. Its `--self-test` runs in CI's checks. The same workflow can be run by hand
  (Actions, Release) with a tag, dry run by default. `scripts/release.py` accepts the job
  under either name. Unraid's compose still pulls `:latest`. **Not run here:** the
  workflows themselves (a real release); to be proven on a throwaway branch. *(2026-12-06, a documentation check: `release.yml` has since run green on every release from 1.83.0 to 1.87.1, e.g. run 47695103510 for v1.87.1.)*
- **The release check** (`admin/update/ReleaseCheck.kt`). Every 10 minutes
  (`PROXIC_RELEASE_CHECK_MINUTES`; 0 = never; the first ask 30 s after start) the server
  asks `https://api.github.com/repos/RudeLeft/Proxic_Arena/releases/latest`
  (`PROXIC_RELEASE_CHECK_URL`) with a fixed User-Agent and the last ETag (a 304 does not
  count against GitHub's 60-an-hour limit); a 403/429 waits for GitHub's reset time; any
  failure logs one line and changes nothing. Off in tests (the `ServerConfig` default is
  0; only `fromEnvironment` makes it 10) and in the local and CI stacks (their overrides
  set 0). A newer version (by number) than `BuildInfo.PROXIC_VERSION` turns the
  automatic hold on; the same or older turns it off.
- **The hold** (`admin/update/UpdateWaiting.kt`, spec 0056's switch, extended). On when the
  administrator holds by hand, OR a newer release was found and not cancelled, OR the
  server is stopping with games running. Switching it off on the Admin page cancels the
  automatic hold for that release only. In memory, as before.
- **Race-safe refusals.** `room/NewGames.kt`: `RoomService.create` and
  `MatchLauncher.launch` run inside `admitting` (a read lock) and check `held` inside
  it; switching the hold on takes the write lock, so once the switch has returned every
  room or game that passed the check is already written. Both refuse `409
  UPDATE_WAITING` with "An update is coming. New games start again in a few minutes."
  **Judgement call:** the owner's sentence has a dash, which PLAYER_WORDS forbids in
  player text; it is a full stop (and, in the game's notice, the title and line
  "An update is coming" / "Finish your game as usual. New games start again in a few
  minutes."). *(2026-12-06, a documentation check: since spec 0153, 274fc0bb, the notice's line is "New games start again in a few minutes. A game already being played finishes as usual.", `notices.ts` `updateWaitingNotice`, on every page.)* The Admin page (exempt) keeps the owner's dash.
- **Rooms with no game** get 10 minutes from when the hold first lists them (the lobby
  republishes `ROOMS` when the hold changes and when a game ends, so a room given back
  by a game gets its own 10 minutes); `ROOMS` entries carry `updateClosesAt`; the room
  says "This room closes in N minutes for the update."; the room sweep
  (`RoomMaintenance`, every minute) closes it with `ROOM_CLOSED` reason `UPDATE_COMING`
  ("The room closed for an update. New games start again in a few minutes."). Open a
  room is switched off in the lobby with the reason under it. Joining an existing room
  is still allowed (it cannot start a game and closes with its room).
- **Safe and the Admin panel** (`admin/update/UpdateDesk.kt`). Safe = no running games AND no
  open rooms (any room open, starting or in a game). `GET /api/admin/update-waiting`
  adds `manual`, `release`, `cancelled`, `stopping`, `rooms` (with `closesAt`),
  `roomsOpen`, `safe`, `releaseCheck`. The panel: "Update 1.83.0 is ready — safe to
  update now: no games, no rooms", or "... — waiting for one game and two rooms to
  finish" with the lists; "Safe to update now: no games, no rooms" with no release.
- **Email.** Once a minute (on the release check's timer) the desk emails every active
  administrator with an address (`EmailAddresses.administrators`), once per release,
  when that release's hold first finds it safe and the Email tab's account is set up.
  Kept in memory: a restart before the update may send it once more. A hold by hand
  sends none.
- **Safety net** (`match/live/ServerStopping.kt` `prepareStop`). On `ApplicationStopPreparing`
  with games running: the hold goes on, then `waitForGames` polls every second until no
  game runs or `PROXIC_STOP_WAIT_MINUTES` (120; 0 = no wait, the tests' and the local
  and CI stacks' setting, so `docker restart` in e2e stays quick) passes, then spec
  0056's stop. `stop_grace_period: 2h5m` in `docker-compose.yml` and, said again,
  `docker-compose.unraid.yml`. **Needs one real Unraid test** (UPDATING.md).
- **Tests.** Server: `UpdateComingTest` (release parsing, newer/same/older/unreachable,
  rate limit, the real HTTP ask against a local stand-in incl. ETag and headers, the
  hold's cancel/stop rules, room deadlines with a clock, the lock against a half-made
  room, safe counting, email once, the stop wait with a short cap);
  `UpdateComingRoomsTest` (room refused and nothing written, a concurrent race against
  the switch, the 10-minute close with an injected clock, a game's room left alone,
  administrators' addresses); `UpdateWaitingApiTest` (room refused through the real
  route, an open room not safe); `UpdateWaitsForGamesTest` (the start refusal's words;
  a stop with a real worker process holds and waits up to a 1-second cap, then ends the
  game as before). Bite (TEST-004): seven server mutations (room refusal, lock, update
  close, email once, version order, stop wait, launch refusal) and three page mutations
  were each caught. Page: `updateComing.test.tsx`, `lobby0133.test.tsx` (Open a room off
  with its reason), `updateWaits.test.ts`, `admin0139.test.tsx`. Browser e2e for the
  lobby wording: owed (the lead's run).
