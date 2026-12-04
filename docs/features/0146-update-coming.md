# 0146 — "Update coming": an update never ends a game

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas `local/canvases/fixes-1204.html`
section 12. Decisions: **"Releases only"**, **"Yes, automatic"**, safety net **"Up to 2 hours"**.
Research: today's "Before an update" (spec 0056, renamed in 0139) is a hand switch, in memory only,
that blocks starting games but not making rooms; Unraid's Update Stack stops the container after
`stop_grace_period: 30s` and a running game is ended (no resume after a restart); and `:latest` is
retagged on **every green push to main** (`.github/workflows/ci.yml`), not only on releases.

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
