# 0166 — The page bar stays at the top on every page

**Status:** **Approved by the owner 2026-12-07 (by prompt)**, "Lock it on every page", on the canvas
`local/canvases/sticky-header.html` (Admin's Accounts scrolled down 310 px at 1920x1080, today and
after). Not part of a phase.
**Built:** 2026-12-07, on branch `p0166-sticky-bar` (from main 14ba8813, 1.89.1); not pushed, not
released. *(2026-12-07, a documentation check: released in 1.90.0; tag v1.90.0, 231d8033.)*
**Follows:** spec 0160 (`0160-one-page-frame.md`, its Amendment 1: the page frame, which this does
not move) and spec 0135 (`0135-hall-badges-and-records.md`: the Hall of Champions, where the bar
already stayed at the top).

## What the player sees

Pat is on Admin, scrolled down the Accounts list to a disabled account. Before this spec the bar
with Lobby, Hall of Champions, Deck Depot, Account, Admin, the Connected pill, Report and Sign Out
had scrolled off the top, so to change page Pat scrolled back up first; only the Hall of Champions
kept it. Now the bar stays locked at the top of the window on all five pages (Lobby, Hall of
Champions, Deck Depot, Account, Admin) while the page slides beneath it, with a soft shadow under the
bar while the page is scrolled. Back at the top, the page looks exactly as it did before: the title
and boxes where 0160 put them, no shadow.

## Owner decision (2026-12-07, by prompt)

"Lock it on every page": the page bar stays at the top whenever the page scrolls on the Lobby, the
Hall of Champions, the Deck Depot, Account and Admin, with a soft shadow under it, as it already does
on the Hall. Not changed: the game screen (it has no page bar), `/watch`, the sign-in, join and reset
pages. 0160's frame at rest does not change.

**Decided here (not by the owner).**

- **The shadow shows only while the page is scrolled** (not always). The canvas's "after" picture has
  a soft shadow under the bar on a scrolled page, and its "Where it applies" says "on a page that
  doesn't scroll, nothing changes"; an always-on shadow would change every page at rest. The Hall had
  no shadow before; it gets the same one.
- **Every width**, not only 1,100 px and wider as the Hall's old rule was; on a phone (best effort,
  UI-006) an open menu in the locked bar scrolls inside itself if it is taller than the screen.
- **Nothing scrolled to, or reached with the keyboard, stops under the bar**: the window (and on the
  Hall the app, which scrolls there) keeps the bar's height clear (`scroll-padding-top`). The one
  place the pages scroll something into view is the Deck Depot on a phone (an opened deck); Tab
  focus is the other.

## Scope

In: the bar's position on the five pages with the page frame (`main.pa-frame`), the shadow, the
scroll padding. Out: everything inside the pages; the game screen, `/watch`, `/dev/board`, sign-in,
join, reset and confirm-email pages; no server or protocol change.

## Acceptance tests

- **F-0166-A** (browser, `e2e/page-frame.spec.ts`, one test per page): at 1920x1080 each of the five
  pages, at rest, has the bar at 0, no shadow, and the title at least 24 px below the bar and not
  covered; scrolled down 400 px (a page too short to scroll gets a tall empty block at the end of its
  `<main>`), the bar's top is 0 and its bottom its own height, three points across it (logo, middle,
  Sign out) hit the bar itself, it has a shadow, and the title has gone under it; scrolled back to the
  top, the title is where it was, not covered, and the shadow gone.
- **F-0166-B** (same file): `/dev/board` has no bar; on Account the bar is `sticky`, and with the page
  frame's class taken off the page (as on `/watch` and `/game`) it is `static`.
- F-0160-A to E (same file) still pass: the frame at rest has not moved.

## As built (2026-12-07, branch p0166-sticky-bar)

"RUN" = run here on this tree; "SOURCE" = read from the code (EVID-001). Screenshots in the owner's
git-ignored `local/notes/p0166/`.

**Where (SOURCE).**

- `frontend/src/shell/base.css`, "the page bar stays at the top (spec 0166)":
  `.pa-app:has(main.pa-frame) > .pa-header` is `position: sticky; top: 0; z-index: 30` with a 160 ms
  `box-shadow` transition; `.pa-header-scrolled` adds `box-shadow: 0 6px 18px rgb(0 0 0 / 55%)`;
  `html:has(main.pa-frame)` has `scroll-padding-top: var(--pa-bar-height)`; at 720 px and narrower an
  open menu (`.pa-header-open`) is at most `100dvh` tall and scrolls.
- `frontend/src/shell/app.css`, the Hall: its own sticky rule went (base.css's covers it); the app,
  which scrolls there, has the same `scroll-padding-top`.
- `frontend/src/shell/Shell.tsx`, `useBarScrolled`: listens (capture, passive) for the page's own
  scroll only (the window, or the app on the Hall; a list scrolling in its box is ignored), sets
  `pa-header-scrolled` while either is scrolled, and keeps `--pa-bar-height` on `<html>` from a
  `ResizeObserver` on the bar (none in the unit tests' jsdom: skipped there).

**Things that stick or sit at the top (RUN/SOURCE).** Nothing hides under the bar:

- The notices (`.pa-notes-page`, the update notice of spec 0153 and every other card) are `fixed` at
  `top: 88px`, below the 77 px bar, `z-index: 40` (SOURCE); unchanged.
- Dialogs, the invitation pop-up, the close-up and the Report window are `fixed` full-window
  backdrops at `z-index` 40, 50 and 60000, above the bar (SOURCE).
- The Hall's leaderboard heads (`.pa-hp-table th`, sticky) stick inside the leaderboard's own scroll
  box, not the window, so the bar never reaches them (SOURCE; RUN: the Hall scrolled 310 px shows the
  leaderboard head clear below the bar).
- Admin's section menu (`.pa-admin-side`) and the Accounts table head are not sticky: they scroll
  under the bar like the rest of the page (SOURCE; RUN, `after/admin-scrolled-1920x1080.png`).
- In-page menus (Admin's Manage menu, `z-index` 20) and badges' tips stay below the bar's 30.

**Bite (TEST-004, RUN).** The new tests against stack B built from the unchanged tree (14ba8813): all
six fail. Lobby, Deck Depot, Account and Admin: "the bar scrolled down" (it had scrolled off with the page: its top not 0); Hall of
Champions: the stickiness parts pass (it already stayed), the shadow check fails ("none");
F-0166-B: the bar is `static` on Account. After the change, against stack B rebuilt from this tree:
all ten tests in `page-frame.spec.ts` pass (F-0160-A/B/C, D, E and the six F-0166).

**Seen (RUN, Edge, 1920x1080, stack B, `local/notes/p0166/`).** `before/` and `after/` hold each of
the five pages at rest and scrolled 310 px (the Deck Depot with `interaction-deck` open, so it
scrolls; the Lobby does not scroll at this size, Account 12 px). `before/admin-scrolled-1920x1080.png`
and `before/deck-depot-scrolled-1920x1080.png`: the bar is gone, the page's top is the Accounts title
and the Depot's library. `after/admin-scrolled-1920x1080.png` and
`after/deck-depot-scrolled-1920x1080.png`: the bar at the top with ADMIN / DECK DEPOT underlined, the
Accounts list and the deck's cards sliding under it, a soft dark shadow under the bar's edge
(`after/zoom-bar-edge-deck-depot.png`: the page just under the bar darkened from (18, 22, 32) to
(11, 13, 19), fading back by 24 px). `after/hall-of-champions-scrolled-1920x1080.png`: the same on the
Hall. The at-rest pictures before and after match (F-0160 checks it to the pixel).

**Checks (RUN).** `npm ci`; `tsc -b` (app) and `tsc -p tsconfig.e2e.json`, eslint, prettier, vitest
(186 files, 2,428 tests); every script step of ci.yml's checks job (not `check-questions-asked`, as
briefed); the browser specs `page-frame`, `pages0140`, `account`, `admin`, `lobby`, `decks`,
`belt-records` on stack B: 56 passed, 4 skipped (the owner's real deck packages or a missing match
fixture, as on CI's page machines), 1 failed: F-0138-B "Account fits 1920x1080 without scrolling, as
the administrator" (the page is 1,092 px tall). Not this spec: stack B's administrator has 27 badges,
which wrap to a second row in Your Season; the same page measured 12 px of scroll on stack B built
from the unchanged tree before this change, and a locked bar does not change the page's height. Not
run: the game specs (no game code changed), Firefox and WebKit.
