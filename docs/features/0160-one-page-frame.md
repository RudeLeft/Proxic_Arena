# 0160 — One page frame: titles and boxes never jump between pages

**Status:** **Approved by the owner 2026-12-07 (by prompt)**: canvas
`local/canvases/page-frame-alignment.html`, sections 2 ("The fix: one shared page frame") and 4
("Admin and Account: nothing stretches, only the starting point moves"), with section 3's choice
**A** ("Account keeps its width"). **Amendment 1 (owner, 2026-12-07)** below changes the margins: the
Lobby, Hall and Deck Depot back to 20 px sides with no width stop, Account and Admin centred. Changes the page edges specs 0133 (Amendment 2), 0134/0135, 0137,
0138 and 0139 built; their bodies are not edited, they carry dated notes where they state a number
this changes. *(2026-12-07, a documentation check: released in 1.89.0 (tag v1.89.0, cb262acc); Amendment 1 in 1.89.1 (tag v1.89.1, 14ba8813).)*

*(2026-12-07, spec 0166: on all five pages the header (the page bar) now stays locked at the top while
the page scrolls, with a soft shadow under it while scrolled; the Hall's own sticky rule below went
into the shared one. The frame at rest is unchanged. `docs/features/0166-page-bar-stays-at-the-top.md`.)*

**The problem (measured by the coordinator, 1920x1080).** Each page set its own outer margins, so
switching pages made the title and the first box hop: the Lobby's title and boxes started 20 px from
the left, the Hall's 32, the Deck Depot's 20 (and a scrolling Depot lost the scrollbar's width),
Account's 260 (a 1,464 px column, centred), Admin's 53 (a 1,800 px column, centred, less the
scrollbar). Title tops were 20-26 px below the header.

## Owner decisions (2026-12-07, by prompt)

1. **One shared page frame** for the Lobby, the Hall of Champions, the Deck Depot, Account and
   Admin: **24 px from the top and 32 px from each side**. The page title and the first box start at
   exactly the same x and y on every page; the **title row is the same height** on every page, so the
   boxes below start at the same y.
2. **The same width** for the Lobby, the Hall and the Deck Depot: the full width inside the margins at
   1920; on wider screens (2560 and up) every page centres its frame at the same maximum width, so they
   still line up. The maximum (left to the builder): **1,856 px** of content, 1920 − 2 × 32.
3. **Admin and Account keep their current widths; nothing stretches.** Admin keeps its 1,800 px
   maximum; Account keeps its 1,400 px content width (choice A). Both **start** at the shared left edge
   and the same top (no longer centred). Their inside layouts do not reflow; Account still fits
   1920x1080 without scrolling (F-0138-B).
4. **The scrollbar never moves things:** its place is kept on every page, so a page that scrolls is
   exactly as wide as one that does not. The game screen (and `/dev/board`) and the sign-in and join
   pages are not changed.
5. A **browser test** visits all five pages at 1920x1080 and fails if a title's or first box's left or
   top differs by even 1 px between pages, or the Lobby, Hall and Depot widths differ; and at 2560x1440
   all five share one left edge.

## What the player sees

Pat clicks Lobby, Hall of Champions, Deck Depot, Account and Admin in turn. The page title stays
exactly where it was each time, 24 px under the header and 32 px from the left, and the first box
under it starts at the same spot too; only what is in the boxes changes. Account and Admin are
narrower than the others (as before), but they start at the same left edge, with the space on their
right. On a 2560-wide screen all five pages sit in the same centred 1,856 px frame.

## Scope

In: the five pages' outer frame (top and side margins, the maximum width and where it sits), the title
row's height and its gap to the first box, and keeping the scrollbar's place. Each page keeps its own
bottom margin and everything inside its frame.

Out: the game screen, `/watch`, `/dev/board`, `/status`, the sign-in, join, reset and confirm-email
pages; anything inside the pages' boxes. No server or protocol change.

## Acceptance tests

- **F-0160-A** (browser, `e2e/page-frame.spec.ts`): at 1920x1080 the five pages' title left, title-row
  left and first box left are all 32 px; the title tops, title-row heights and first-box tops are equal
  on all five; the title is at least 24 px below the header; nothing scrolls sideways.
- **F-0160-B** (same test): the Lobby's, Hall's and Depot's title rows are the full inside width less
  64 px; Admin's is 1,800 px and Account's 1,400 px.
- **F-0160-C** (same test, scrollbars drawn: Playwright's headless Chromium hides them unless
  `--hide-scrollbars` is dropped): Admin scrolls and the Lobby does not, and every page's inside width
  is the same, narrower than the window (the scrollbar's place is kept).
- **F-0160-D** (same file): at 2560x1440 the Lobby's frame is 1,856 px, its left edge well right of
  32 px, and all five pages share its left edge, title top and first-box top; the Lobby, Hall and Depot
  are all 1,856 px.

## As built (2026-12-07, branch p0160-page-frame)

Built on branch `p0160-page-frame` from `9433c527`. "RUN" = run here on this tree; "SOURCE" = read
from the code (EVID-001). Screenshots and measurements in the owner's git-ignored `local/notes/p0160/`.

**Where.** Each page's `<main>` carries `pa-frame` (`LobbyPage.tsx`, `HallPage.tsx`, `DecksPage.tsx`,
`AccountPage.tsx`, `AdminPage.tsx`, and `AdminOnly.tsx`'s refusal; *(2026-12-21, a documentation
check: that refusal went in spec 0244, where a player who opens Admin lands in the Lobby
(`RequireAdmin`))*). `frontend/src/shell/base.css`,
"one page frame (spec 0160)":

- `html:has(main.pa-frame)` keeps the scrollbar's place (`scrollbar-gutter: stable`); no other page
  (the game, `/watch`, `/dev/board`, sign-in) has a `main.pa-frame`, so none gets it (RUN: on `/game`
  and `/dev/board` the window's `scrollbar-gutter` is `auto` and the game screen is 1920x1080 at 0,0).
- `main.pa-main.pa-frame`: 24 px top, 32 px sides; each page's own rule now sets only its bottom
  (`app.css`: `.pa-lobby` 0, `.pa-depot` 28, `.pa-admin` 40, `main.pa-main.pa-account` 16, the Hall
  24 on screens 1100 px and wider).
- The 1,856 px: `--pa-frame-edge: max(0px, calc((100% - 1856px) / 2))`, used as the left and right
  margin of each page's in-flow children (`.pa-lobby > .pa-lobby-page`, `.pa-hall-page > :not(svg)`,
  `.pa-depot > *`, `.pa-account > *`, `.pa-admin > .pa-admin-wrap`), where 100% is the page's inside
  width less the scrollbar's place.
- Account's children `max-width: 1400px`, Admin's wrap keeps `max-width: 1800px` (`app.css`), both with
  `margin-right: auto`, so they start at the frame's left edge.
- `.pa-frame .pa-page-head`: `padding-bottom: 16px`, `margin-bottom: 24px` on every page; the Hall's
  and Admin's title rows sit in a 20 px gap of their own, so theirs is 4 px (`app.css`
  `.pa-hp-screen > .pa-page-head`, `.pa-admin-wrap > .pa-page-head`). The per-page overrides went
  (`.pa-depot .pa-page-head` 24, `.pa-account .pa-page-head` 16 / 14).
- **The Hall** (decided here, not by the owner). On screens 1100 px and wider the window never scrolls
  there (spec 0135, H6; `lobby.spec.ts` checks it): the page scrolled inside itself under a fixed
  header, with a thin bar (10 px in Edge). Kept so, the Hall's page would sit beside a full-width
  header while every other page's header and page stop at the window's 15 px place: the header's
  buttons would hop 15 px and the page differ by the bar's width. So the **app** scrolls on the Hall
  now, header and page together (`.pa-app:has(.pa-hall-page)`: `overflow-y: auto`,
  `scrollbar-gutter: stable`, a normal-width bar down the whole height, where the window's is on the
  other pages; `html:has(main.pa-hall-page)` keeps no place), and the header stays put
  (`position: sticky`, as it stayed before). `.pa-hall-page` lost `overflow-y: auto` and `min-height: 0`
  (`flex: 1 0 auto`; `overflow-x: clip` for `hidden`, which would have made it a scroll box again); it
  stays the containing block of the medallions' screen-reader words. `lobby.spec.ts`'s Hall 0149 test
  now puts the app back to the top before its last screenshot (it reset the page).
  Rejected: a page-level centring padding (padding percentages read the window, not the page's inside:
  the Hall would have been 352 px in at 2560 against 344.5); a thin bar everywhere (changes every
  page's bar); hiding the Hall's bar (the badges below would not show they are there).
- The Lobby page's `width: 100%` (`.pa-lobby-page`) went: with the frame's margins it overflowed the
  page; as `.pa-lobby`'s flex item it stretches to the frame anyway.

**Measured (RUN, stack C on 8082, Edge with scrollbars drawn).** Title left / title top below the
header / title-row height / first box top below the header / title-row width:

| Page | 1920x1080 before | 1920x1080 after |
| --- | --- | --- |
| Lobby | 20 / 22 / 54.4 / 98.4 / 1,880 | 32 / 24 / 54.4 / 102.4 / 1,841 |
| Hall of Champions | 32 / 24 / 54.4 / 98.4 / 1,846 | 32 / 24 / 54.4 / 102.4 / 1,841 |
| Deck Depot | 20 / 22 / 54.4 / 100.4 / 1,880 | 32 / 24 / 54.4 / 102.4 / 1,841 |
| Account | 260 / 20 / 52.4 / 88.4 / 1,400 | 32 / 24 / 54.4 / 102.4 / 1,400 |
| Admin | 52.5 / 26 / 54.4 / 104.4 / 1,800 | 32 / 24 / 54.4 / 102.4 / 1,800 |

At 2560x1440 after: every page's title and first box at 344.5 px, title 24 px below the header, first
box at 102.4; the Lobby, Hall and Depot 1,856 px wide, Admin 1,800, Account 1,400 (before: the Lobby
and Depot 20 px, the Hall 32, Account 580, Admin 380). At 1366x768 (best effort, UI-006) every page at
32 / 24 / 102.4; the Lobby, Hall and Depot 1,287 px, Account and Admin 1,287 (their caps are not
reached there; Admin was 1,303 with its old 24 px sides). The scrollbar's place is 15 px; every page's
inside is 1,905 px at 1920 (the Hall's inside its own page). Account ends at 1,021.5 px (was 1,007.5)
plus its 16 px bottom: it still fits 1080 without scrolling (F-0138-B's test passes).

**Bite (TEST-004, RUN).** The final `page-frame.spec.ts` against a stack built from the unchanged CSS:
both tests fail (title lefts Account 260, Admin 52.5, Depot 20, Lobby 20; the 2560 Lobby frame 2,520 px,
not 1,856).

**Bite of the scrollbar checks (RUN, the built CSS with one rule undone by a style the test adds).**
The window keeping no place (`html { scrollbar-gutter: auto }`): fails (the Lobby's inside is 1,920
px). The window keeping a place on the Hall too: fails (the Hall's inside 1,890, not 1,905). The
Hall's bar thin again: fails (1,910). The app keeping no place on the Hall: passes, because the Hall
always scrolls at these sizes, so its bar is there anyway.

**Seen (RUN, Edge, 1920x1080, stack C, `local/notes/p0160/`).** `after/lobby.png`,
`after/hall-of-champions.png`, `after/deck-depot.png` (empty library),
`after/deck-depot-with-deck-1920x1080.png`, `after/account.png`, `after/admin.png`: each title at the
same spot, 32 px in and 24 px under the header, the first box under it at the same height, the
header's buttons in the same place (the Hall's too; its scrollbar runs the window's height, as the
window's does on Admin); Account's two columns end at 1,432 px with the space on the right, Admin's
at 1,832. `strip-before-1920x1080.png` and `strip-after-1920x1080.png`: the five pages' top-left
corners stacked, a red line at x = 32: before, only the Hall touches it; after, all five.
`before/` holds the same five pages before the change; `measurements-before.json` and
`measurements-after.json` the numbers above, at 1920x1080, 2560x1440 and 1366x768.
`after/game-screen-1920x1080.png` and `after/dev-board-1920x1080.png`: the game and the test board
fill the window to its right edge, no strip kept for a scrollbar.

**Checks (RUN).** `npm ci`; `tsc` (app and e2e), eslint, prettier, vitest (185 files, 2,418 tests);
every script step of ci.yml's checks job (the wording and doc-reference checks included; not
`check-questions-asked`, as briefed); the browser specs `page-frame`, `pages0140`, `account` (F-0138-B,
the fit), `lobby` (the Hall's 1920x1080 and size tests, the 0157/0159 one-line checks), `admin`,
`decks`, `belt-records`, `auth`, `kept-data`, `battlefield` (`/dev/board`), `foundation`, `notices`
on stack C. Not run: the game specs (no game code changed; the game screen was played into once, by
hand-written probe, to see it), Firefox and WebKit (`ignoreDefaultArgs` is Chromium's; this spec runs
in the Chromium project only), `decks.spec.ts` "a real package imports" (needs the owner's real deck
package, skipped as on CI).

## Amendment 1 (owner, 2026-12-07)

**The owner's words (2026-12-07):** "We need to fix the page margins again. You shrank lobby, hall of
champions and deck depot to match the margins in account and admin. We need those to take up more of
the screen real estate. I think those 3 pages should match margin wise. Account and Admin can be
different. Account looks odd because it isn't centered in the page so lets center it. Admin is fine
width wise but lets make sure its left and right margins are equal so its centered."

This replaces owner decisions 1-3's numbers (24 px top and one shared title row kept; 4 and 5 kept):

1. **The Lobby, the Hall of Champions and the Deck Depot** go back to **20 px** from each side, the
   margin the Lobby and the Depot had before 0160, and have **no maximum width**: before 0160 none of
   the three stopped (at 2560 the Lobby and Depot were 2,520 px wide, the Hall 32 px in), so the same
   rule for all three is the whole window inside 20 px at every size. They still share one left edge,
   title top, title-row height and first-box top, and keep the scrollbar's place, so they are the same
   width.
2. **Account** keeps its 1,400 px and is **centred** (equal space left and right), as it was before
   0160.
3. **Admin** keeps its 1,800 px maximum and is **centred**: its left and right space equal.
4. All five keep 0160's 24 px top and title row, so the title and first box are at the same height on
   every page; only Account's and Admin's left edges differ from the other three.

Decided here (not by the owner): "equal space" is measured inside the page, between the page's edges
less the scrollbar's place, so the scrollbar's 15 px is not counted as Admin's right margin; when
the window is narrower than Account's or Admin's width plus 40 px, they fill it inside the same 20 px
on both sides (before 0160 Account had 32 px there and Admin 24).

**Acceptance tests (replacing F-0160-A, B and D's numbers; `e2e/page-frame.spec.ts`):**

- **F-0160-A**: at 1920x1080 the Lobby's, Hall's and Depot's title, title row and first box are all
  20 px from the left; the title tops, title-row heights and first-box tops are equal on all five; the
  title at least 24 px below the header; nothing scrolls sideways.
- **F-0160-B**: the Lobby, Hall and Depot are the page's inside width less 40 px, 20 px from the right
  too; Admin is 1,800 px and Account 1,400 px, each with its left and right space equal (within 1 px)
  and more than 20 px.
- **F-0160-C** unchanged.
- **F-0160-D**: at 2560x1440 the same: the three 20 px in and the inside width less 40 px (more than
  2,400), Account and Admin centred, one title top and first-box top on all five.
- **F-0160-E** (new): the sign-in page and `/dev/board` (the game's board) keep no place for a
  scrollbar and have no `.pa-frame`: their inside is the full 1,920 px.

### As built (2026-12-07, branch frame-fix)

Built on branch `frame-fix` from `9ccba8e7` (1.89.1). "RUN" = run here; "SOURCE" = read from the code
(EVID-001). Screenshots and measurements in the owner's git-ignored `local/notes/frame-fix/`.

**Where (SOURCE).** `frontend/src/shell/base.css`, "one page frame": `main.pa-main.pa-frame` has
20 px sides (was 32); `--pa-frame-edge` (the 1,856 px stop) and the margins it set on the Lobby's,
Hall's and Depot's children are gone; `.pa-account > *` (1,400 px) and `.pa-admin > .pa-admin-wrap`
(1,800 px, `app.css`) have `margin-left: auto` and `margin-right: auto`. The scrollbar's place
(`scrollbar-gutter`), the Hall's app scrolling and the title row are unchanged. Comments in `app.css`
(the Lobby, Admin, Account) say so.

**Measured (RUN, stack C on 8082, Edge with scrollbars drawn; `measurements-before.json`,
`measurements-after.json`).** Title left / space left / space right / title-row width, the space
measured inside the page (less the scrollbar's 15 px). Title top 24 px below the header, title row
54.4 px and first box 102.4 px below the header on every page, before and after, at every size:

| Page | 1920x1080 before | 1920x1080 after | 2560x1440 before | 2560x1440 after | 1366x768 before | 1366x768 after |
| --- | --- | --- | --- | --- | --- | --- |
| Lobby | 32 / 32 / 32 / 1,841 | 20 / 20 / 20 / 1,865 | 344.5 / 344.5 / 344.5 / 1,856 | 20 / 20 / 20 / 2,505 | 32 / 32 / 32 / 1,287 | 20 / 20 / 20 / 1,311 |
| Hall of Champions | 32 / 32 / 32 / 1,841 | 20 / 20 / 20 / 1,865 | 344.5 / 344.5 / 344.5 / 1,856 | 20 / 20 / 20 / 2,505 | 32 / 32 / 32 / 1,287 | 20 / 20 / 20 / 1,311 |
| Deck Depot | 32 / 32 / 32 / 1,841 | 20 / 20 / 20 / 1,865 | 344.5 / 344.5 / 344.5 / 1,856 | 20 / 20 / 20 / 2,505 | 32 / 32 / 32 / 1,287 | 20 / 20 / 20 / 1,311 |
| Account | 32 / 32 / 473 / 1,400 | 252.5 / 252.5 / 252.5 / 1,400 | 344.5 / 344.5 / 800.5 / 1,400 | 572.5 / 572.5 / 572.5 / 1,400 | 32 / 32 / 32 / 1,287 | 20 / 20 / 20 / 1,311 |
| Admin | 32 / 32 / 73 / 1,800 | 52.5 / 52.5 / 52.5 / 1,800 | 344.5 / 344.5 / 400.5 / 1,800 | 372.5 / 372.5 / 372.5 / 1,800 | 32 / 32 / 32 / 1,287 | 20 / 20 / 20 / 1,311 |

Admin's 52.5 px at 1920 is what it had before 0160; Account's 252.5 is 7.5 px left of its pre-0160
260 (the scrollbar's place, kept since 0160). Nothing scrolls sideways at any size. Account's height
is unchanged (only its left edge moved), so it still fits 1920x1080 without scrolling (F-0138-B, RUN:
`account.spec.ts`).

**Bite (TEST-004, RUN).** The new `page-frame.spec.ts` against stack C built from `9ccba8e7`'s CSS:
F-0160-A/B/C and F-0160-D fail (the three pages' title lefts 32 at 1920 and 344.5 at 2560, not 20);
F-0160-E passes there, as it should (0160 already kept the sign-in page and the board out).


**Bite of the centring check (RUN).** The built CSS with a style the test adds that starts Account at
the left (`.pa-account > * { margin-left: 0 }`): both tests fail ("Account: left 20, right 485" at
1920, "right 1125" at 2560); the same for Admin's wrap ("Admin: left 20, right 85"; "right 725").

**Seen (RUN, Edge, 1920x1080, stack C, `local/notes/frame-fix/`).** `after/lobby.png`,
`after/hall-of-champions.png`, `after/deck-depot.png`, `after/account.png`, `after/admin.png` (and the
same five in `before/`): the Lobby, Hall and Depot fill the window 20 px from each side, their titles
and first boxes on one line; Account's two columns centred with equal space each side; Admin's tiles
and table centred, 52.5 px each side inside the scrollbar's place; every title at the same height.
`strip-before-1920x1080.png` (red line at 32) and `strip-after-1920x1080.png` (red line at 20): the
five pages' top-left corners stacked; after, the Lobby, Hall and Depot touch the line, Account and
Admin sit further in. The Hall's full-page picture is one screen high (the app scrolls there, not the
window).

**Checks (RUN).** `npm ci`; `tsc` (app and e2e), eslint, prettier, vitest (186 files, 2,428 tests); every script step of
ci.yml's checks job (not `check-questions-asked`); the browser specs `page-frame` (3 tests),
`pages0140`, `account` (F-0138-B, the fit), `lobby` (the Hall's 1920x1080 fit and size tests, the
0157/0159 one-line checks), `admin`, `decks`, `belt-records` on stack C: 51 passed, 4 skipped (they
need the owner's real deck packages or a match fixture missing from this worktree, as on CI's page
machines). Not run: the game specs (no game code changed), Firefox and WebKit.
