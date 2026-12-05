# 0153 — "An update is coming" as the standard notice, on every page, until the update is done

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas
`local/canvases/update-coming-notice.html` (today's Lobby, from the owner's screenshot, beside the
proposed notice).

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
