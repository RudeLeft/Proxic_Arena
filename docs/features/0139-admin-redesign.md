# 0139 — Admin: full width, sections down the side, Status folded in, accepted invitations gone

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-5-admin.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section. It includes the review items picked on 2026-12-03:
#7 (Status into Admin), #12, #13, #14 and #19. *(2026-12-22, a documentation check: released in 1.81.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I think this page needs to have a through analysis to make sure its
   standardized. MTG font is used properly and the styling matches the other pages. Invitation:
   people i invite once they accept the invitation don't need to be displayed in this section once
   they accept the invitation."
2. **"Yes, as shown"** for the layout.

## What the administrator sees

RudeLeft opens Admin:

- **Top:** "Admin" with "Healthy · version 1.80.0 · up 3 days" on the right, and the five number
  tiles in plainer words ("4 games, and 15 that never started").
- **Left:** the sections in four titled groups:

  | Group | Sections |
  |---|---|
  | People | Accounts (with "1 invite waiting" in gold), Sign-ins ("9 names"), Computers |
  | Play | Rooms, Games, Belt and records |
  | Help | Reports |
  | Server | Server and checks, Email account |

**Accounts** uses the full width:
- status is a dot and a word, the role is a flat tag;
- disabled accounts are always listed, greyed, under their own label;
- there is a "Find a player" box.

**Invitations**, under Accounts, lists only Waiting and Expired. Once Finn accepts his invitation,
it leaves the list: he is in Accounts now.

## Scope

In:
1. Full width (up to 1,800 px) and the left-hand section list, which replaces the tab row. The
   sections and what each does are unchanged. The address keeps the open section (`?tab=` as today).
2. **Invitations:** JOINED ones are no longer shown (`AdminInvites.tsx` filter: WAITING and EXPIRED;
   CANCELLED is already hidden). The database keeps them.
3. **Status words and tags everywhere** (review #12): Rooms' "Choosing decks" etc. as a dot and a
   word on one line, never boxed like a button.
4. **Server and checks** (review #7):
   - the Status page's rows (server, database, live connection, rules engine, version and build)
     join the Server section;
   - the board-drawing check is a **Run check** button that loads the check only when pressed;
   - `/status` stays as an unlinked developer page, restyled in the shell's look, and is still
     where the renderer lifecycle check lives (`BATTLEFIELD_RENDERING.md` §1).
5. **The update switch** (review #13): "Hold new games", with "Running games finish; nobody can
   start a new one. Switch this on, wait for 'Safe to update', then update the server." It replaces
   "UPDATE WAITING · Switch on before updating…".
6. **Games** (review #14):
   - "Hide games that never started", on by default;
   - a **Lasted** column ("12 turns · 18 min");
   - a concession shown in the result ("Ash won · Cole conceded").
7. **Sign-ins** (review #19):
   - the account's own name (RudeLeft, Pat);
   - what was typed, in grey, only when no account matches;
   - the count reads "9 names".
8. Panel titles and section names in the card-title font, and buttons from 0132's family.

Out: nothing an administrator can do is added or removed.

## Phase 11 limits (from 0132), and what this spec adds

- **P11-E7, unchanged:**
  - each section reads only its own lists, drawn as each lands;
  - nothing is read while the page is hidden;
  - section clicks ≤ 50 ms, the first ≤ 300 ms;
  - the early reads are only the open section's (`earlyPages.ts` `adminOpening`, which follows
    the new section names).
- **PixiJS never loads into Admin.** The board-drawing check's code is imported only on
  "Run check" (a dynamic import), so Admin's own code size doesn't grow by it. This is checked on
  the built files: no PixiJS chunk is requested on opening Admin.
- "Hide games that never started" filters the list already read, with no second read.
- The Server section's extra rows come from the reads Status makes today (`/api/version`, health).
  Each is read once per opening and not on a timer while hidden. The Update poll keeps its own
  Phase 11 behaviour.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0139-A | An accepted invitation leaves the list; waiting and expired stay | e2e (`admin.spec.ts`) |
| F-0139-B | Every section still does what it did (existing admin tests pass, with the new section names) | e2e |
| F-0139-C | Section click ≤ 50 ms, first ≤ 300 ms. Nothing read while hidden. No PixiJS chunk requested until Run check | measure, network log |
| F-0139-D | Run check runs the board-drawing check and reports Ready | browser |
| F-0139-E | Games: never-started games hidden by default, Lasted column, concession shown. Sign-ins show account names | browser |
| F-0139-F | `/status` still works unlinked, in the shell's look | browser |
| F-0139-G | Loading compare against the baseline, and screenshots beside canvas 5 | `ci/measure.mjs compare`, owner |

## Amendments

None.

## As built (2026-12-03, branch p0139)

Built on branch `p0139` from `7c6c0ff5` (0132-0138; `origin/main` was `7c6c0ff5` at the last fetch, so no
rebase was needed). "RUN" = run here on this tree; "SOURCE" = read from the code; "INFERENCE" = not proven
(EVID-001). Evidence pictures and numbers are in the owner's git-ignored `local/notes/p0139/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Full width and the sections down the side | `AdminPage.tsx`: `.pa-page-head` with "Admin", "Running the Arena" and the health as a status word on the right (`HealthWord`: "Healthy · version 1.80.0 · up 3 days", `admin.ts` `upText`); the five tiles in plainer words ("and 15 that never started", "no games running", "none disabled"; the Games tile counts the games that started); `GROUPS`: People (Accounts, Sign-ins, Computers), Play (Rooms, Games, Belt and records), Help (Reports), Server (Server and checks, Email account), each group a `.pa-group` label over a vertical `role="tablist"` (four lists, one panel); counts on the right in Barlow 700, "1 invite waiting" in gold, "N new" reports in red, the red dot on Server and checks for a server problem. `?tab=` ids unchanged. `.pa-admin-wrap` up to 1,800 px, the side list 250 px (`app.css`). Below 1,000 px the list goes above the section (best effort, UI-006). *(2026-12-06, a documentation check: "Running the Arena" was removed by spec 0140, 7dd6d673; `HealthWord` is three chips ("Healthy", the version, the uptime) since spec 0145 (11), f903484f; the side list's names are in title case ("Sign-Ins", "Belt and Records", "Server and Checks", "Email Account") since spec 0151, 5fa363e6, `AdminPage.tsx` `GROUPS`.)* |
| 2 Invitations | `AdminInvites.tsx` `shownInvites`: WAITING and EXPIRED only (JOINED and CANCELLED hidden; the database keeps every one). Status a dot and a word, the role a flat tag, the note "N waiting · accepted invitations leave this list"; an expired row greyed by colour. *(2026-12-06, a documentation check: the note was removed by spec 0140, 7dd6d673.)* |
| 3 Status words and tags | Accounts' role `.pa-tag` (gold for Admin) and status `.pa-status-word`; Rooms' state one line, a dot and a word (`.pa-admin-room-state`); Games' result and Sign-ins' result the same; list heads in Barlow 700 capitals. Disabled accounts always listed under "Disabled · N", greyed by colour and opacity (no CSS filter). "Find a player" filters by display name, username or email, on the list already read. |
| 4 Server and checks | `ServerPanel`: Version ("1.80.0 · build a969f1e", from `/api/version`), Server ("Up 3 days", Ready from `/api/system/status`), Database, Live connection (the page's own lobby connection, no new socket), Rules engine ("Java 25.0.5.1", state from the overview), Board drawing with **Run check**, Game records kept. `fetchStatus` runs once when the section opens, never on a timer; `earlyPages.ts` `ADMIN_TAB_EXTRA` makes the early reads for `?tab=server` the overview plus those two addresses (`adminOpening`), no list. Run check does `await import("./boardCheck")` (new `boardCheck.ts`: PixiJS, its no-eval stand-in, one renderer mounted, one frame, taken down) and reports Ready or Unavailable. `/status` (`App.tsx`): unlinked as before, in the shell's look (`base.css` `.pa-status-page`: the title row "Server check", panels with the shared panel top, status words), still the home of the renderer lifecycle check (`RendererPanel` unchanged); a link back to Admin's server section. |
| 5 The update switch | `AdminUpdate.tsx`: panel "Before an update", "Hold new games" as a switch (Account's `.pa-sound-switch`) with the owner's explanation; `SAFE_TO_UPDATE` = "Safe to update now: no games are running." The poll is unchanged (5 s on / 30 s off, nothing while hidden). *(2026-12-06, a documentation check: the panel is "Before an Update" since spec 0151, 5fa363e6, and `admin.ts` `SAFE_TO_UPDATE` is "Safe to update now: no games, no rooms" since spec 0146, 5b3a3590.)* *(2026-12-06, a documentation check: since spec 0146, 5b3a3590, the hold also comes on by itself when a new release is out, and the switch's explanation in `AdminUpdate.tsx` reads "Running games finish; nobody can open a room or start a game; a room with no game closes after 10 minutes." followed by when it comes on.)* |
| 6 Games | `GamesPanel`: "Hide games that never started" (a switch, on by default) filters the list already read; columns Players, Result, Lasted, Ended, Record; `admin.ts` `gameResult` ("Ash won · Cole conceded", "Draw") and `lastedText` ("12 turns · 18 min"). Server: `AdminMatchView.turns` (`AdminMatches.turnsOf`, from Forge's result, as the Hall reads it). |
| 7 Sign-ins | Server: `SignInView.displayName` (the account's display name, by the stored `user_id`); `SignInsPanel`: the account's name, or `typed "patt" · no such account` in grey when none matched; the count "N names". |
| 8 Titles and buttons | Every Admin panel uses `.pa-panel-head` / `.pa-panel-title` / `.pa-panel-note` / `.pa-panel-actions` (also `AdminComputers`, `AdminEmail`, `AdminRecords`, `AdminReports`); section names in the side list in the card-title face; buttons from 0132's family. |

Server: `AdminOverview` gains `gamesStarted` and `invitesWaiting` (the side list's counts; read with the
overview, no new request). Dead CSS removed (the old tab row, health pill, chips, server rows).

**Departures from canvas 5.**
- The side list's section names are in the card-title face at 18 px (the spec's scope item 8 says "section
  names in the card-title font"); the canvas drew them in the reading face at 15 px.
- The Accounts and Invitations tables keep an "Actions" column title (the column-title test needs every
  column named); the canvas left it blank.
- The disabled label reads "Disabled · N" (the canvas: "Disabled 2 · always listed, greyed").
- Games: the "Ended" column shows the date and time (the list spans 30 days); the canvas bolds the winner,
  here the players are one bold line as before; the download button stays "Download record · size".
- Sizes on the spec 0017 scale (tile numbers 32 px, canvas 30; table text 16 px, canvas 15); caps labels
  Barlow 700, not 600 (no second Barlow file).
- At 1,500 px and wider, "Before an update" sits beside "Server and checks" (as on the canvas); narrower,
  below it.

### Acceptance tests (RUN, this tree, stack B, Edge, no retries)

- **F-0139-A**: `admin.spec.ts` "an administrator invites someone…": after the person joins, the invitation
  is gone from Invitations. Unit `admin0139.test.tsx` (`shownInvites`; the page lists Waiting and Expired, not
  Joined or Cancelled). Picture: `1920-invitations.png` / `2560-invitations.png` (five accepted invitations on
  stack B, none listed; one waiting, one expired).
- **F-0139-B**: every Admin test passes with the new names: `admin.spec.ts` (13: invite/join/reset/disable,
  rename, last administrator, health on the title row, Server and checks, column titles over their data,
  sign-ins, force close ×2, a conceded game on Games, Email account), `belt-records`, `device-link`,
  `kept-data`, `match-record`, `match-report`. Test wording changed with the page: region names "Games" and
  "Sign-ins", `.pa-admin-room-state`, the disabled label no longer a fold, the result without "Finished · …
  on turn N", the column-title check treats a status word or tag as starting at its edge.
- **F-0139-C**: loading measure below (tab clicks 11-25 ms Chromium). Hidden: `kept-data.spec.ts` "Admin asks
  nothing while its browser tab is hidden" passes. PixiJS: (1) built files: `dist/.vite/manifest.json`,
  AdminPage's static import closure (8 chunks) shares only the entry chunk with PixiJS's; `boardCheck.ts` is a
  dynamic import whose own dynamic imports are `pixi.js` and `pixi.js/unsafe-eval`; (2) browser: opening Admin
  and every section fetched 18 scripts, none of PixiJS's; Run check then fetched 19 new ones, PixiJS's among
  them (`shots-facts.json`; `admin.spec.ts` "Server and checks…" asserts Run check fetches code not fetched
  before); (3) unit: `AdminPage.tsx` imports no PixiJS, `renderer` or `boardCheck` up front.
  *(2026-12-22, a documentation check: spec 0260 (1.118.0) removed Admin's Board drawing row,
  `boardCheck.ts`, `renderer.ts` and PixiJS itself.)*
  *(2026-12-22, a documentation check: spec 0244 (1.111.0) removed the `/status` page and `App.tsx`; Admin's Server and Checks reads `GET /api/system/status`.)*
- **F-0139-D**: Run check reports Ready (browser, `1920-server-after-run-check.png`; e2e).
- **F-0139-E**: Games: `1920-games.png` (never-started hidden: "2 that never started hidden"),
  `1920-games-filter-off.png` (shown, 46 games, no read), Lasted, "Pat won · RudeLeft conceded"; the e2e
  conceded game reads `^Pat won · RudeLeft conceded$` with "N turn(s) · …". Sign-ins: `1920-sign-ins.png`;
  e2e `typed "nobody…" · no such account`. Unit: games filter with no second read, the Lasted words, names.
- **F-0139-F**: `/status` unlinked and in the shell's look: `1920-status.png`, `2560-status.png`;
  `foundation.spec.ts` (9, heading now "Server check"; the lifecycle check P1-L passes), `security-headers`,
  `match-wording-pages` "/status".
- **F-0139-G** (loading, `ci/measure.mjs loading --runs 3 --engines chromium --links local,slow4g`, stack B,
  `PROXIC_LOAD_GAME=0`, compared with `local/notes/p0138/loading-run`; `local/notes/p0139/loading-run/summary.md`):
  - Admin cold usable 409 ms local (p0138 395, +3.5%), 2,208 ms slow 4G (2,209); every Admin section cold
    within ±5%; Status cold 382 / 1,730 ms (365 / 1,737).
  - Tab clicks 15-24 ms local, 11-25 ms slow 4G (≤ 50 ms); in-app first 64 ms local (47; a frame step, well
    under 300 ms), 222 ms slow 4G (231).
  - Bytes: local jsKb 158.7 against 157.0 (+1.7 KB). Cold kb +37.8 KB and +1 request: the card-title font,
    which Admin now shows on arrival (its title and side list) and did not before; spec 0132 Amendment 1
    allows it once per browser. Status cold +36.8 KB for the same reason. The Server section asks 3 (the
    overview, `/api/version`, `/api/system/status`), as specified.
  - WebKit, local, 1 run (`local/notes/p0139/loading-run-webkit`): Admin cold 547 ms (p0138's WebKit run 539),
    tab clicks 108-132 ms (p0138: 108-145 ms; WebKit's tab clicks were already over 50 ms before this spec),
    Status cold 679 ms (p0138 531; one run, not steady-checked).
  - Screenshots beside the canvas: `canvas-5.png` and `1920-*.png` / `2560-*.png` (every section, both sizes).
- **Bites (TEST-004), RUN**: Invitations showing JOINED again → 2 tests fail; a static `import "./boardCheck"`
  in AdminPage → 1 fails; the never-started switch off by default → 1 fails.
- Server: `AdminMatchesTest` (`turnsOf`), `AdminOverviewTest` (`gamesStarted`, `invitesWaiting` after a real
  invitation), `AdminApiTest` (a sign-in's `displayName`, none for an unknown name).
- Browser specs run (stack B, Edge, no retries): `admin`, `belt-records`, `foundation`, `auth`, `kept-data`,
  `notices`, `hidden-tab`, `lobby`, `security-headers`, `device-link`, `match-wording-pages`, `match-record`,
  `match-report`, and the loading measure's Admin rows; all pass (2 skipped by their own conditions: deck
  packages not built here).

### Not done, or open

- The canvas's "Games 4 today" note counts the day; here the note counts the listed games (30 days).
- WebKit's tab clicks are over 50 ms (as before this spec, P11 exit gate's open WebKit items).
