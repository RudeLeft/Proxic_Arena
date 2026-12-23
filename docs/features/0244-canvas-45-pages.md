# 0244 — Canvas 45: the pages

**Status:** **Approved by the owner 2026-12-18 (by prompt; Phase 12 Decision 107, S1 to S7).**
**Built, released in 1.111.0.**
**Follows:** Canvas 45 (`local/notes/phase-12/canvases/canvas-45-page-choices/`, on the owner's
PC). The canvas's game half, S8 to S10, is spec 0245. Page, server and emails; no game, worker or
engine change, no migration, no new stored data.

## What changes

| Pick | Was | Now |
|---|---|---|
| **S1 A** asking first | Eight buttons acted on one click | These ask: Sign out everywhere (your own, and Admin's for a player), Remove a computer, Make admin, Disable account, Remove email settings, and Close room when somebody else is in it. One look and one order: "no" first, saying what you keep; "yes" last, saying what it does, red when risky and gold when not. The keyboard starts on "no", and Escape is "no" |
| **S2 A** the emails | Seven in the Proxic Arena look, two bare; white words on the gold button | All nine in the one look, dark words on a brighter gold button, a darker bottom line; "expires" everywhere, "Create your account", no arrows |
| **S3** the pages | The error page and the sign-in titles had an older look; every tab was "Proxic Arena"; the Server check page (`/status`) and Admin's notice for a player | Today's look on all of them; a tab is named page first ("Deck Depot - Proxic Arena"); `/status` is gone and is an unknown address; a player who types Admin's address lands in the Lobby, with no notice and nothing of Admin drawn, also when the role is taken away while the page is open |
| **S4 A** the words | "match" and "game" for one thing; small words written two ways | "game", never "match"; the list in [the wording table](wording/0244-wording-table.md) |
| **S5 A** a waiting email change | Forgotten after a reload | One line under the address until the link is opened or runs out |
| **S6 A** the chosen one | Drawn several ways | A softly gold button everywhere (`.pa-choice`), one white keyboard ring, one drop-down arrow, brighter faint words, one lettering for titles |
| **S7 A** the room's orange line | Touched the box's edge | The box's margin |

## How

- **The question** is `Ask.tsx` (`.pa-ask` in `base.css`). The older questions (Delete deck, Delete
  report, Remove computer, Turn off Discord, Delete message, Remove player) take the same order.
- **Admin for a player:** `RequireAdmin` sends anybody who isn't an administrator to the Lobby
  before Admin is drawn. A 403 makes the page ask who it is again (`AuthContext.tsx`); a role that
  changed is taken at once, and what Admin had kept is forgotten. The server's own refusals are
  unchanged: they are the protection.
- **`/status`** went with its route, page, styles and the page's own connection
  (`connectSystemSocket`). `GET /api/system/status` stays: Admin's Server and Checks reads it. What
  the page's tests proved is proved on Admin (below). The server's `/ws/system` stays too: no page
  opens it now, and ROADMAP's Phase 14 row (Phase 15 since Decision 136) about it is still open.
- **The waiting line:** `GET /api/auth/email` carries `waiting` (the new address and when its link
  runs out), read from the row spec 0154 already keeps (`EmailChanges.waiting`). Only the signed-in
  account's own answer has it, and it is never logged. The page drops the line when the link runs
  out, and looks again when the window gets the focus (the link is opened in another tab).
- **The emails** are drawn by `EmailFrame`; "safe to update" and the test email are
  `AccountEmails.updateReady` and `.test`.
- **The words** are held by `scripts/check-wording.py --source`: "match" as a noun, "cannot" and the
  curly apostrophe fail it on the pages, in Admin and in the server's sentences.

- **Nothing new is hidden or read aloud** (owner, Decision 109): the questions that were announced
  before still are; the ones that are new are not. The tests this spec adds find things by what a
  player sees.

## What replaced each `/status` check

| Was read on `/status` | Now |
|---|---|
| The page is served, with a clean console | Admin's Server and Checks (`foundation.spec.ts`) |
| Each indicator is a real check | Admin's rows, against `GET /api/system/status` and the overview |
| The version matches the API | Admin's Version and Rules engine rows, with the build id and Java; the engine's release and commit in the API's answer |
| The board can be drawn, no canvas left after away and back | Admin's "Run check", twice in one page: one sized canvas each time, none left |
| A dropped WebSocket is not "Ready" | Admin's Live connection, cut and put back: it also says Ready again |
| Nothing the policy blocks | The same two rows (`security-headers.spec.ts`) |
| A player is told nothing of the server | A player at `/admin`, any tab, and at `/status` lands in the Lobby (`match-wording-pages.spec.ts`, `admin.spec.ts`, `routes.test.tsx`) |

## Differences from the canvas

- Admin's "Sign out everywhere" for a player asks too (the canvas missed it; same action).
- A report's log keeps its seconds: "4:07:32 PM". The canvas's table says "4:07 PM"; a log is read
  by the second.
- Admin's two boxes under Belt and Records ("The Champion's Belt", "Delete Records") take the title
  lettering too; the canvas didn't draw them.
- Found while checking the Lobby: a long chat squeezed Voice Chat until its names ran out of the box
  (since spec 0155). Chat now takes only what Voice Chat leaves.
- A news line ends with a full stop; the headings of problems ("That didn't work") stay headings.

## Proof

- Server: `Emails0244Test` (the look, the words, the contrast of all nine, also written to
  `server/build/emails/` to look at; nothing is sent), `EmailChangeTest` (who is told of a waiting
  change, and until when).
- Page: `ask0244.test.tsx`, `tabTitle.test.ts`, `session0240.test.tsx` (a role taken away),
  `routes.test.tsx`.
- Real clicks on a local stack at 1920x1080, with the keyboard, and the pages at 1366x768 and
  2560x1440: `frontend/e2e/pages0244.spec.ts`.
