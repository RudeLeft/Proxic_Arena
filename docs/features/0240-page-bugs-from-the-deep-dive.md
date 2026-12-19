# 0240 — Page bugs found by the deep dive

**Status:** **Approved by the owner 2026-12-18 (Phase 12 Decision 104).** **Built (on main), released
in 1.111.0.**
**Follows:** the third deep dive, area A (`local/notes/phase-12/deep-dive-3/A-pages.md`, on the
owner's PC), findings 1-6 and N1-N7; spec 0008 ("Your decks could not be loaded." and Try again);
spec 0231 (one shell for the game's windows); spec 0232 (digits).
Frontend only: no server, worker or engine change.

The report's items that are choices, not bugs, are not here: they are one question each in
`local/notes/phase-12/deep-dive-3/I-page-choices.md`.

## What was wrong, and what it does now

| # | Was | Now |
|---|---|---|
| 1 | Admin, when the server did not answer (or had not answered yet): "No rooms are open.", "Nobody has tried to sign in today.", tiles of 0, "Reading…" for good | "Loading the rooms…", then "The rooms could not be loaded." and **Try again**; a number nobody has counted is "—". The same on every Admin section, the Hall, the Deck Depot, Account and the Lobby's deck list ("No decks yet") |
| 2 | Account, offline: a new name, password or picture, a computer code and Remove did nothing and said nothing; a failed read said "You have no email address yet" | "The server could not be reached. Try again."; the old picture comes back; what was typed stays; "Your email address could not be loaded." |
| 3 | An invitation or reset link opened while offline: "This invitation is no longer valid" | "The server could not be reached. Check your connection and try again." and Try again; a busy server's own sentence is shown; only the server's "gone" says the link is dead |
| 4 | A report's log under the wrong tab; "Empty." and "That report is gone." when neither was so | The tab's own lines or "The log could not be loaded."; "gone" only when the server says so |
| 5 | A session ended from elsewhere: a plain sign-in page | Sign In says your session ended, as it was always written to |
| 6 | Two closing times in one room, and "31 minutes" for 30 | One time, the first to come; none while the game starts; the nearest minute everywhere |
| 7 | The Hall: "turn one", "one of 5", "1000" | "turn 1", "1 of 5", "1,000" (Decision 102) |
| 8 | Windows let Tab out, lost the focus, or ignored Escape; tabs and choices ignored the arrow keys | Below |
| 9 | A badge face's note stayed open after a click | Open on pointing or the Tab key only |
| 10 | The voice line touched the room box's edge | In line with the title and seats |

## How

- **One load piece**, `frontend/src/LoadState.tsx`: `LoadFailed` (the line and Try again),
  `NotLoaded` (loading, or failed) and `useRead` (one read, its failure, again). "None" is said
  only of an answer that came. `loadState0240.test.ts` fails a page that writes its own words for
  a failed read. `useKept`'s failure now belongs to the visit: reopening a tab loads afresh.
- **Dead links** are the server's 4xx (410); no answer, 429 and 5xx are `LinkNotChecked`.
- **Session:** any API's 401 makes the page ask "who am I" once more; only if that says nobody,
  with the CSRF cookie still there, is the player sent to Sign In with the reason. A wrong current
  password is a 401 too and changes nothing. Signing out takes the cookie away, so it never says
  the session ended (`docs/architecture/AUTHENTICATION.md`).
- **Closing time:** `minutesLeft` (`dates.ts`), used by the room, its warnings, the room list and Admin.
- **Keyboard:** `usePageWindow` (`pageWindow.ts`) for the invitation windows, the Lobby's questions
  and the report form: focus in, Tab held, Escape from anywhere, focus back to what opened it.
  `arrowKeys` (`arrowKeys.ts`) for the Hall's, Admin's, icon sheets', report form's and log tabs,
  the one-of-these choices and the Manage menu. A question that opens in place (Delete deck, Force
  close, Delete report, Discord off) takes the focus on its "Keep", and gives it back.

## Boundaries

Presentation only: no game question, answer or state. No new colour, size or layer. New sentences
follow the approved patterns ("... could not be loaded.", "The server could not be reached.").

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0240-A | Admin's seven lists, the tiles, the reports and logs, Account, the links, the Hall, the Lobby's deck list: failed is never none, and Try again reads again | `frontend/src/pages0240.test.tsx` |
| F-0240-B | A room's one closing time, first to come, never 31, none while starting | same |
| F-0240-C | Windows and arrow keys | same |
| F-0240-D | Why you were signed out, and never for your own sign-out or a wrong password | `frontend/src/session0240.test.tsx` |
| F-0240-E | One load piece, with a planted fault | `frontend/src/loadState0240.test.ts` |
| F-0240-F | Real clicks on a stack, the page's own requests blocked, before and after | `local/notes/phase-12/shots/0240/` |

## As built (2026-12-18)

- **Failing first:** the new tests run over the tree before (21136bf0): 31 of 34 fail; the other 3
  guard what must not change. After: the full suite, 3,174 tests, passes.
- **Real clicks** on stack D (`local/notes/phase-12/shots/0240/tools/run.cjs`, the page's own
  requests blocked or answered in the browser): 61 checks pass. The same script over the stack's
  earlier build failed on every defect; that build was 1.108.0, so its spelled-out numbers ("turn
  five") are older than spec 0232, while "turn one" and the rest are as the deep dive saw on 1.110.0.
- **Found on the way and fixed with the same piece:** the Lobby's deck list said "No decks yet" when
  the list could not be read.
- **The voice line** was placed on the page by the script (no Discord on the stack), with its own class.

## Not done

- Account's Discord box stays away when its state can't be read: the page can't tell that from "not
  set up". It is in the choices file, with the update notice's margin in the room.
- A room's idle warning in its last minute says "closes now" where it said "in one minute".
