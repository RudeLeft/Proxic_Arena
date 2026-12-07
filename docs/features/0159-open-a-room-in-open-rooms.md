# 0159 — Open a room moves into the Open Rooms title row

**Status:** **Approved by the owner 2026-12-06 (by prompt)**: canvas
`local/canvases/open-a-room-in-open-rooms.html`, option **A** ("both move together"). Changes where
spec 0133 (1) put the room-name box and **Open a room** (PHASE_07 Amendment 9); 0133's body is not
edited, it carries a dated note. *(2026-12-07, a documentation check: released in 1.88.1; tag v1.88.1, 9fe6c0d9.)*

**Owner decision** (2026-12-06, by prompt): the "Room name (optional)" box and the **OPEN A ROOM**
button move out of the Lobby page's title row, beside "Lobby", into the **Open Rooms** panel's title
row, on the right, slightly smaller to fit that row (the canvas draws both 32 px tall). The "Lobby"
title then stands alone. Option B (only the button, the name box shown after a click) was not
chosen: it would make opening a room two clicks.

## What the player sees

Pat signs in. The page's top reads only "Lobby". In the middle column, the Open Rooms box's title
row reads "Open Rooms" on the left and, on the right, the "Room name (optional)" box and a gold
OPEN A ROOM button. Pat types "Friday fun" and presses Enter (or clicks the button): his room
opens at the top of the middle column, and the box and button are gone from the Open Rooms row
until he leaves the room.

## Scope

In:

1. The room-name box and OPEN A ROOM in the Open Rooms panel's title row (`pa-other-rooms` →
   `pa-panel-head`), to the right of the title, 32 px tall (the small button, `pa-btn-sm`, as Open
   Hall of Champions in Around the Arena's title row).
2. "Lobby" alone in the page's title row.

Unchanged: hidden while you are in a room; off while a request is running or while an update is
coming (specs 0146, 0153); Enter submits; the 40-character limit; the screen-reader label "Room name
(optional)"; the need-a-room box's own "Open a room" (Invite with no room) and what opening a room
does. No server or protocol change.

## Rules and boundaries

- Owner rule (spec 0157): every button label on ONE line. OPEN A ROOM and the box stay on one line
  and inside the panel at 1920x1080, with about 20% spare width (CI's Linux has no Segoe UI and draws
  wider).
- The Open Rooms title row is no taller than the other panel title rows (Around the Arena's, which
  holds a button); the page fits 1920 wide (UI-006).

## Acceptance tests

- **F-0159-A** (vitest, `lobby0133.test.tsx`): the page's title row has no form, input or button;
  the form is in the Open Rooms title row after the title, the button `pa-btn pa-btn-main pa-btn-sm`,
  the box labelled "Room name (optional)" with a 40 limit; one Open a room button on the page.
- **F-0159-B** (vitest): submitting the form posts `/api/rooms` with the name and empties the box.
- **F-0159-C** (vitest, the spec 0146/0153 test, now reading the Open Rooms row): the button is off
  while an update is coming, with no line beside it, and comes back when the hold ends.
- **F-0159-D** (browser, `e2e/lobby.spec.ts`, "spec 0159: ..."): at 1920x1080, `expectOneLine` on
  the button (as drawn and 20% wider); the box and button on the title's row, right of it, inside the
  panel, both 32 px; the row the same height as Around the Arena's; the placeholder fits its box
  with 20% spare; nothing scrolls sideways; Enter in the box opens the named room and the form goes;
  closing the room brings it back, empty.

## As built (2026-12-06, branch p0159)

Built on branch `p0159-open-room` from `0e9ed771`. "RUN" = run here on this tree; "SOURCE" = read
from the code (EVID-001). Screenshots in the owner's git-ignored `local/notes/p0159/`.

**Where.** `frontend/src/LobbyPage.tsx`: `LobbyPage` builds the form (`openRoomForm`, null while you
are in a room) and hands it to `RoomsColumn`, which draws it after the "Open Rooms" title inside the
panel's `.pa-panel-head`; the form is `.pa-panel-actions.pa-open-room` (the panel-head actions
class, so it sits on the right), the button `pa-btn pa-btn-main pa-btn-sm`. The state, the submit
(`openRoom`, Enter included), the 40 limit, the hidden label, `disabled={busy ||
lobby.updateWaiting}` are the same code as before, moved. The page's `header.pa-lobby-head` keeps
only "Lobby". `frontend/src/shell/app.css`: `.pa-lobby .pa-open-room` (no wrap, 8 px gap, `flex:
none`) and `.pa-lobby .pa-open-room .pa-input` (200 px wide, 32 px tall, 13 px text, as the canvas's
`in sm`); the button keeps the button family's small size (`pa-btn-sm`, 32 px, 14 px Barlow) rather
than the canvas's 11 px, matching Open Hall of Champions in Around the Arena's row.

**Measured (RUN, stack B, 1920x1080, Edge).** The Open Rooms title row is 63 px tall, the same as
Around the Arena's; the box and button are 32 px, on the title's line, right of it and inside the
panel; OPEN A ROOM passes `expectOneLine` as drawn and 20% wider; the placeholder fits its box with
20% to spare; nothing scrolls sideways. With the form drawn at its old size (46 px box, 40 px button,
injected for the check) the same test fails: row 77 px, not on the title's line.

**Seen.** `1-lobby-no-room-1920x1080.png` ("Lobby" alone; the form at the right of Open Rooms' row),
`2-open-rooms-title-row.png` and `2b-around-title-row.png` (the two rows side by side, same height),
`4-lobby-with-open-rooms.png` (a listed room under the row), `3-lobby-in-a-room.png` (in a room: no
form; Open Rooms' row is then as tall as Games Being Played's, which has no button).

**A small thing not decided by the owner.** In a room the form is hidden, so the Open Rooms title row
is then the height of a row with no button (as Games Being Played's), about 14 px shorter; the
page around it already changes completely at that moment (your room appears above it).
