# 0153 — "An update is coming" as the standard notice, on every page, until the update is done

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas
`local/canvases/update-coming-notice.html` (today's Lobby, from the owner's screenshot, beside the
proposed notice). *(2026-12-06, a documentation check: released in 1.86.0 with spec 0154; tag
v1.86.0, 7bbf098e.)*

**Owner request** (2026-12-05): "the notification that an update is happening on the server needs to
get fixed. I shared a screenshot. the an update is coming message needs to be a notification box just
like all the others but in this case it doesn't auto dismiss until the server is finished updating".

**What is there today** (spec 0146):
- In a game, `updateWaitingNotice()` (`frontend/src/notices.ts`) is already a standard notice
  (`NoticeStack`), with no fade and no close.
- In the Lobby, the hold shows a plain bordered line, `<p className="pa-room-warning">`, beside "Open a
  room" ("An update is coming. New games start again in a few minutes."), unlike every other message.
- Other pages show nothing.

**Decision** ("Approve the notice"):
1. While an update waits, the standard notice shows **on every page** (Lobby, Hall, Deck Depot,
   Account, Admin, and in a game as today) in the usual top-right notice stack: label **Update**, blue
   edge, title **An update is coming**, line **New games start again in a few minutes. A game already
   being played finishes as usual.**
2. It has **no ×** and **never fades**. It goes away by itself when the hold ends: the update has
   finished and the server is back, or the hold is lifted. Every other notice keeps its own fade, as
   now.
3. The plain line beside "Open a room" is removed. "Open a room" stays disabled during the hold, as
   now.
4. Kept as today: each open room's own "closes in N minutes" line.

**Checks:**
- Unit: the notice is present on every page while the hold is on, has no close and no fade, and is
  gone when the hold ends. The Lobby no longer renders `pa-room-warning` for the hold.
- Browser, against a test stack with the hold set (the 0146 way an admin starts it): the notice is
  visible on the Lobby, the Hall and the Account page, is still there after 10 s, and is gone after
  the hold ends. A screenshot of the Lobby with it.
- Wording: the player-words check passes on the new line.

## As built (2026-12-05) -- what was built, not a change to the spec

- **The notice on every page.** `updateNoticeFor(updateWaiting)` (`frontend/src/notices.ts`) no
  longer asks whether the player is in a game: while the hold is on, `PageNoticesProvider`
  (`frontend/src/shell/PageNotices.tsx`) puts `updateWaitingNotice()` in the page's notices, which
  the shell's `NoticeStack` draws top right on every signed-in page and the game screen draws on the
  table, as before. Label **Update**, blue, title **An update is coming**, line **New games start
  again in a few minutes. A game already being played finishes as usual.** (the same line in a game;
  spec 0146's "Finish your game as usual. ..." is gone). No `close`, no `fadeMs`, no actions.
- **It goes when the hold ends**, with no reload: the server sends `UPDATE_WAITING` off to everybody
  when the hold is lifted, and on every connect (spec 0056), so a page reconnecting to a restarted,
  updated server hears "off" and the notice goes.
- **The Lobby.** The `pa-room-warning` line beside "Open a room" (and the button's
  `aria-describedby` to it) is removed from `LobbyPage`; the button stays disabled during the hold.
  Each room's own line (`updateReason`, `updateClosesText`, "This room closes in N minutes for the
  update.") is kept as it was.
- **Docs:** `docs/operations/UPDATING.md`, `docs/architecture/LOBBY_PROTOCOL.md` (`UPDATE_WAITING`).
- **Files:** `frontend/src/notices.ts`, `frontend/src/shell/PageNotices.tsx`,
  `frontend/src/LobbyPage.tsx`, `frontend/src/lobby0133.test.tsx`, `frontend/src/updateWaits.test.ts`,
  `frontend/src/updateComing.test.tsx`, the two docs above, `ROADMAP.md`, `AGENTS.md` (approved-specs
  line only).
- **Unit tests** (`lobby0133.test.tsx`): the real `PageNoticesProvider` and `NoticeStack` on
  `/play`, `/hall`, `/decks`, `/account`, `/admin`, `/game` and `/watch/r` show the Update card
  (label, title, line, blue), with no × and no fade bar, still there after 30 s of fake time, and gone
  when the hold goes off; the Lobby's head has no `pa-room-warning`, no status line and no
  `aria-describedby` while Open a room is disabled. `updateWaits.test.ts` and `updateComing.test.tsx`
  carry the new words and the every-page rule. Full vitest: 177 files, 2343 tests passed; tsc,
  eslint, prettier clean; `check-wording.py --source`: 1822 strings, 0 hits.
- **Bite (TEST-004):** three page mutations, each caught: the notice limited to a game again (7
  every-page tests failed), a fade added to it (8 failed), and the old `LobbyPage` with its line (1
  failed).
- **Browser (RUN, stack E, 1920x1080, Chromium):** an administrator switched the hold on with
  `POST /api/admin/update-waiting` (spec 0056/0146's switch); the card was on the Lobby, Hall,
  Account, Deck Depot and Admin, with no × and no fade bar, and still there after 10 s on each; Open a
  room disabled with no line beside it; hold off, and the card left the open Lobby without a reload
  and Open a room came back. 28 checks, run twice, all passed (a one-off script, not committed: the
  hold is server-wide and would block rooms for the other specs running in parallel on a shared
  stack). Screenshot: `local/notes/p0153/lobby-update-notice.png`. No e2e spec asserted the old
  inline line.
- **Preflight (stack E only; B-D were another builder's):** `node ci/preflight.mjs --stacks e --base
  origin/main` -- the gate passed in full (36 steps: worker tests both orders, ktlint/detekt/compile,
  server tests 1-3/3, tsc, eslint, prettier, vitest, vite build and every script check, wording and
  doc references included), the 49 CI decks built and the image built. Its browser selection (98 spec
  files, about 4 hours on one stack) was stopped by the coordinator about 44 tests in and left to CI,
  which runs it on 12 machines *(2026-12-06, a documentation check: on 13 since spec 0152
  Amendment 1, 7843bbbc, earlier that day: the game specs on 11, the page specs on 2)*. Run instead on stack E: `notices.spec.ts` and `lobby.spec.ts`, 23
  passed (a first try failed 16 on a game the stopped run had left open on RudeLeft and Pat; the stack
  was restarted and the rerun was clean), and the browser check above, a third time, all passed.
- **Seen in the screenshot:** at 1920x1080 the card sits over the Lobby's room-name box and "Open a
  room" (the top-right stack's usual place, as every notice does there); while the hold is on, that
  button is disabled anyway.
