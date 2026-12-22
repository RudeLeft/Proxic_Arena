# 0132 — One style for every page: the card-title font for headings, one button family, one panel top

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-0-style.html` ("Headings and names", "Yes, as shown").
First of the page work 0132-0139, which builds the 2026-12-03 redesign of the
pages outside the game (Lobby, Hall of Champions, Deck Depot, Account, Admin). *(2026-12-22, a documentation check: released in 1.81.0.)*
**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "standardize the use of the custom MTG font for headers … a more
   cohesive style. proper titles/headers. standard use of the MTG font. A thoughtful
   organization of the windows and buttons … This needs to look polished and well thought out."
2. **"Headings and names"**: page and panel titles, and the names of things (rooms, decks,
   records, badges), are in the card-title font. Player names stay in the reading font.
3. **"Yes, as shown"**: the five page layouts on canvases 1-5 are approved.
4. Added while the specs were written: "make sure when building these we respect the work
   done in phase 11". This is the **Phase 11 limits** section below, which binds 0132-0139.

## What the player sees

Pat opens the Deck Depot. The page starts with **"Deck Depot"** in the card-title font
(Beleren, as on a card's name line), a grey line under it ("3 decks of yours · 1 shared with you")
and a short gold rule. Every panel starts the same way: its title in the card-title font, a grey
note beside it and its own buttons on the right. Every button on every page is one of four kinds
(gold "main", gold-outlined "second", grey "plain", red "danger"), in the same condensed
capitals. Every notice starts with a real symbol: "×" for an error, "!" for a warning, "✓" for done.
Status words such as "Active" or "Choosing decks" are a dot plus a word, never in a box.

## Scope

In (the shared pieces only; each page's own layout is its own spec):

1. **Type roles** (`styles.css` tokens; canvas 0, section B):
   - page title (card-title font, 34 px);
   - panel title (card-title font, 21 px);
   - names of things (card-title font, 17-30 px);
   - group label (Barlow capitals, 13 px);
   - numbers (Barlow bold, tabular digits);
   - reading text (Segoe UI).

   Player names stay in Segoe semibold. Every size is on the spec 0017 type scale
   (`typeScale.test.ts`). A new step is added only if the canvas needs one, and the test is told
   about it in the same commit.
2. **The page title row** (`.pa-page-head`): title, sub-line, the page's own actions on the right,
   and a short gold rule under it. This spec only builds the piece; 0133-0139 put it on each page.
3. **The panel top** (`.pa-panel-head`): title, note and actions, then a hair line. It replaces the
   small spaced-capital panel labels ("PLAYERS", "DECK LIBRARY") as each page adopts it.
4. **One button family** (review #15): main, second, plain, quiet and danger, in two sizes
   (40 px and 32 px), all Barlow capitals with 6 px corners. Every button outside the game screen
   moves to it, including the report window's. A main button is never beside a danger one.
5. **Status words and tags**: a dot plus a word for a state, and a flat square tag for a role.
   Neither looks pressable.
6. **Notices with a symbol** (review #17): "×", "!" and "✓", drawn in CSS. No icon font, no picture.
7. **The top bar**: the tabs in Barlow capitals with a gold underline on the page you are on.
   Report and Sign out use the small button family.
8. **Sign in** (review #18):
   - the title "Sign in" in the card-title font;
   - the error line keeps its space, so the form doesn't move;
   - a closing line: "Forgot your password? Ask the person who runs this Arena to send you a reset link."
9. **The report window** (review #16):
   - its title in the card-title font, not today's third, serif font;
   - the example dim, in italics and starting "For example:";
   - "Which cards?" asked only when "In a game" is chosen.
10. **The card-title font, trimmed** (canvas 0, "Phase 11 cost"):
    - `card-title.woff2` cut to Basic Latin, Latin-1, Latin Extended-A, general punctuation, "€" and "™";
    - `fontTools.subset`, keeping every layout feature;
    - measured 2026-12-03: 35,724 → 25,248 bytes, −29%.

    The canvas said "about half"; the measurement is the number to use. The trim is kept **only if**
    every card name in the vendored Forge card list is still drawn wholly in it (F-0132-B). If even
    one name needs a dropped letter, the full file stays.

Out (and why):

- Each page's layout (0133-0139).
- The game screen, the battlefield and its windows (Phase 9 and 10 work, unchanged). The
  battlefield keeps using `--pa-card` exactly as today.
- The `/status` page's look (0139).

## Phase 11 limits (binding on every spec 0132-0139)

Phase 11 was accepted on 2026-11-29 (`docs/history/phases/phase-11/`). This work must not undo it.
Each builder gets these as hard limits, and each spec's acceptance tests measure them.

| Phase 11 item | The limit for this page work |
|---|---|
| P11-E1 (loading measure) and the 2026-12-02 baseline (`local/notes/page-review-2026-12/BASELINE.md`, 1.80.0) | After each spec, the loading measure (`ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G) is compared against the baseline. **"Usable" times may not get slower than the baseline's ±10% band.** First-visit bytes may grow only by what the spec names (this spec: the trimmed card-title font, about 25 KB, once per browser). |
| P11-E14 (one set of fonts, two preloaded) | No new font family or weight. The card-title font is **not preloaded** and never blocks a page (`font-display: swap`). Headings keep a fixed line height, so the swap from the fallback moves nothing below them. |
| P11-E2 (avatars) | No page draws more faces than today, or draws them earlier than today. 0 avatar swaps for a player with an avatar. The Account picker still loads only on open. |
| P11-E5 / E16 (start-up chain, one fetch each) | The early reads in `earlyPages.ts` stay one per address. No page adds a read before it is usable. |
| P11-E7 (Admin) | Admin reads only the section open, nothing while the page is hidden. Section clicks ≤ 50 ms, first click ≤ 300 ms. PixiJS never loads into Admin. |
| P11-E8 (pages keep their data) | Pages still draw kept data at once on a revisit (`useKept`), then refresh it. |
| P11-E10 (lobby lists) | STANDINGS is still worked out once per Hall generation (`Standings.kt` `kept`). Anything added to it is part of that one result, not worked out per connection. |
| P11-E13 / E15 (hidden tabs, long sessions) | No new timer that runs while hidden. A 30-minute lobby session shows no heap growth after the first minutes. |
| Hall speed (`HallMeasure.kt`) | New badges and records are worked out in the same pass over the games as today's, never one pass per player. The measure at 10,000 games stays within 10% of today's. |
| Deck Depot | Never opens a deck by itself, because that would load its card pictures on arrival. |

## Rules and boundaries

- UI-004 (no dead ends), UI-006 (1920×1080 and up supported, smaller is best effort), and the spec
  0017 type scale.
- No "Forge" in player text.
- The card-title font is the owner's own file (spec 0032). The trimmed file replaces it in the
  repository, the battlefield included.
- No new dependency. `fontTools` is run once on the dev PC (it is already installed there, 4.68.0)
  to make the file, and the command is written in `frontend/src/assets/fonts/README` so it can be
  run again.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0132-A | Every heading role, button kind, status word and notice symbol matches canvas 0 | screenshots of sign-in, the report window and each page's top bar, beside the canvas |
| F-0132-B | Every card name in the vendored Forge card list uses only letters in the trimmed font (a script over the card files; the list of any name that doesn't) | unit / script output |
| F-0132-C | The battlefield's card names look the same before and after the trim | screenshot compare of a Lab board |
| F-0132-D | Loading: every page's usable time is inside the baseline's ±10% band. First-visit bytes grow by no more than the trimmed font. The card-title font is never preloaded. | `ci/measure.mjs compare` against BASELINE.md |
| F-0132-E | Sign-in: a wrong password moves nothing (the form's position is measured before and after) | browser |
| F-0132-F | The report window: the example is dim and starts "For example:"; "Which cards?" appears only for "In a game" | browser |
| F-0132-G | No button outside the game screen is left in the old styles (a CSS check over the page files) | unit |
| F-0132-H | Type scale: `typeScale.test.ts` passes, with any new step named | unit |

## Decisions for the owner

None open. All were answered on the canvas (2026-12-03).

## Amendments

**Amendment 1 (owner, 2026-12-03, by prompt: "Keep today's full font").** Scope item 10 is not
applied: the card-title font stays the owner's full file (35,724 bytes), so the battlefield is
pixel-identical (F-0132-C). The trimmed copy passed F-0132-B (35,419 card names, none needing a
dropped letter) but let the font's own contextual "n" before "g" take effect on the board (a few
pixels, shown to the owner magnified). The trim check script and its CI line are not kept. The
first-visit growth this spec allows is the full font, about 35 KB, once per browser.

## As built (2026-12-03, branch p0132)

Built on branch `p0132` from `5e3a96c3`. "RUN" = run here on this tree; "SOURCE" = read from the code;
"INFERENCE" = not proven (EVID-001). Evidence pictures and numbers are in the owner's git-ignored
`local/notes/p0132/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Type roles | `styles.css`: two new steps on the spec 0017 scale, `--pa-size-panel` (21 px) and `--pa-size-title` (34 px), and `--pa-leading-heading` (1.1, a fixed line height for card-title headings); `typeScale.test.ts` knows both steps and now also reads `report.css`. The roles are classes in `shell/base.css`: `.pa-page-title`, `.pa-panel-title`, `.pa-name` / `.pa-name-lg` (18 / 24 px), `.pa-group` (Barlow capitals 13 px with the hair line), `.pa-number` (Barlow bold, tabular digits). |
| 2 Page title row | `.pa-page-head`, `.pa-page-title`, `.pa-page-sub`, `.pa-page-actions` (`base.css`), with the short gold rule. Built, not yet on any page (0133-0139). |
| 3 Panel top | `.pa-panel-head` with a `.pa-panel-title` child, `.pa-panel-note`, `.pa-panel-actions` (`base.css`). The rules are keyed on the title child (`.pa-panel-head:has(> .pa-panel-title)`): the class name was already used by the lobby's small-capital panel labels and by the game's chat panel (`game.css` `.gs-chat-panel .pa-panel-head`), which must not change; those keep their look until each page adopts the title. Used today by the report window. |
| 4 One button family | `.pa-btn` (plain), `.pa-btn-main`, `.pa-btn-second`, `.pa-btn-quiet`, `.pa-btn-danger`, sizes 40 px and `.pa-btn-sm` 32 px, `.pa-btn-wide`, all Barlow capitals, 6 px corners (`base.css`). Every button outside the game screen moved to it (every page `.tsx` under `src/` and `src/shell/`, the report window included); the old page-only styles are gone (`.pa-small-button*`, `.pa-button-warn/-wide/-accept/-close/-ask/-brassline`, `.pa-report-quiet/-send/-danger`; `.pa-button-row` is now `.pa-btn-row`). The game screen keeps `.pa-button`, `.pa-button-quiet`, `.pa-button-brass`, unchanged. The chat panel is drawn in both places, so `ChatPanel` (`LobbyChat.tsx`) takes `look="game"` from `battlefield/GameChat.tsx` and keeps the game's classes there. Notices' buttons on a page (`.pa-notes-page .pa-note-button`) take the family's look; on the table they are unchanged. |
| 5 Status words and tags | `.pa-status-word` (`-ok`, `-warn`, `-bad`; a dot and a word) and `.pa-tag` (`-gold`, `-green`), `base.css`. The name `.pa-status` was taken (the lobby's room pill), hence `-word`. Built, not yet on a page. |
| 6 Notices with a symbol | `.pa-notice-mark` is a filled 22 px circle with "×" (error), "!" (warning, and a plain notice) or "✓" (done) drawn by `::before` (`base.css`). The cross is drawn in the reading face at 18 px: the display face's cross was too small to read (seen in the first sign-in screenshot). |
| 7 Top bar | `.pa-tab`: Barlow capitals, the page you are on with a gold underline on the header's bottom edge and a soft glow (on screens over 720 px; the phone menu, spec 0006, is unchanged). Report is `.pa-btn .pa-btn-sm .pa-btn-second`, Sign out `.pa-btn .pa-btn-sm` (`Shell.tsx`, `ReportDialog.tsx` `ReportButton`). |
| 8 Sign in | `LoginPage.tsx`: "Sign in" (`.pa-page-title`) at the top of the form; the notice moved into a slot inside the form (`.pa-signin-slot`, 48 px kept when empty) above the button; the column is held from the top (`.pa-signin-steady`) so a taller notice (the short wait) cannot move the form either; the closing line "Forgot your password? Ask the person who runs this Arena to send you a reset link." |
| 9 Report window | `ReportDialog.tsx`, `report.css`: a panel top with the title ("Report a problem" / "Suggest an idea") in the card-title face and a quiet ✕; the two kinds as tabs in the top bar's Barlow capitals; the example starts "For example:" and every placeholder is dim (#6f7782) and italic; "Which cards?" is drawn, and its cards sent, only when "Where were you?" is "In a game". Buttons: Cancel quiet, Send main; Admin › Reports: Download (.zip) second (never a main beside Delete), Delete danger, Keep and Save note small plain. |
| 10 Card-title font | **Undone by Amendment 1: the full file is kept.** Measured first: `frontend/src/assets/fonts/card-title.woff2` trimmed with the spec's command: **35,724 → 25,248 bytes** (RUN; fontTools 4.68.0). Not preloaded (`index.html` preloads only Barlow 700, unchanged); `font-display: swap` kept. The command and the check are in `frontend/src/assets/fonts/README`. |

Also: `scripts/check-card-title-font.py` (F-0132-B; its `--self-test` added to `ci.yml`, standard library only) *(2026-12-06, a documentation check: the script, its CI line and the README's command and check were removed with Amendment 1, beeb3272, and SOFTWARE_INDEX.md no longer lists fontTools; the README now only records the measured trim)*,
`docs/operations/SOFTWARE_INDEX.md` (fontTools on the PC; the script's exception to "standard library only"),
`ErrorBoundary.tsx`'s two buttons in the family, `e2e/admin.spec.ts` (`.pa-small-button` → `.pa-btn` in one selector).

**One departure from the canvas, for Phase 11:** buttons and tabs are Barlow **700**, not the canvas's 600. At 600,
the first measure (below) showed Sign in and the Deck Depot fetching a second Barlow file (+22.3 KB each, cold);
700 is the weight `index.html` already preloads. The difference is a slightly heavier stroke. Regular buttons are
16 px (`--pa-size-base`), not the canvas's 15 px, which is not on the scale.

### Acceptance tests (RUN, this tree)

- **F-0132-A** (looks match canvas 0): screenshots at 1920×1080 on stack B, read by eye: `signin-before.png`,
  `signin-wrong-password.png`, `signin-notice-zoom.png`, `report-window.png`, `report-window-in-a-game.png`,
  `report-window-idea.png`, `topbar-{lobby,hall,decks,account,admin}.png`, `topbars-all.png`, `page-*.png`.
  Computed styles read in the browser: the sign-in title and the report title are `"Proxic Card Title"` at 34 / 21 px.
- **F-0132-B**: `python scripts/check-card-title-font.py <forge-2.0.16 res>/cardsfolder <trimmed> <full>`:
  **35,419 card names, OK, exit 0**: no name needs a letter the trim dropped. Two names, "Bespoke Bō" and
  "Hamato Ninpō" (U+014D), are not in the full font either (the browser's fallback draws that letter before and
  after alike). The trimmed file maps 219 code points, the full 280. Bite: against a Basic-Latin-only cut the
  check fails with 91 names (Éowyn, Óin the Brave, ...); `--self-test` covers both outcomes.
- **F-0132-C** (the battlefield's names look the same): `/dev/board` (seeds 3 and 7, 23 permanents) drawn with the
  trimmed file and with the full file served in its place: **not pixel-identical**. 145 and 172 pixels differ per
  board (a different font: 11,000+), all in the letter "n" before "g" ("Serra Angel"):
  `lab-board-name-zoom-full-top-trimmed-bottom.png`; at the board's size the two look the same. A wider check over
  493 card names (every name with a letter beyond ASCII, and 400 more) found the same, only on "n" + "g" words
  (`fontcmp-*.png`). Cause (INFERENCE, from the font's tables): the full file's contextual-alternates lookup lists
  its glyphs out of order (fontTools warns "GSUB/GPOS Coverage is not sorted"), so the browser misses "g" in it and
  never applies the font's alternate "n" before "g"; the trimmed file is written with the list sorted, so the
  alternate now applies as the font's designer meant. Kept the trimmed file, since the spec's rule for keeping it is
  F-0132-B, which passes. *(2026-12-06, a documentation check: Amendment 1, beeb3272, put the full file back; `frontend/src/assets/fonts/card-title.woff2` is the owner's full file.)* **For the owner:** if the "n" must stay exactly as before, the full file can come back
  (`git checkout 5e3a96c3 -- frontend/src/assets/fonts/card-title.woff2`), costing the 10.5 KB.
- **F-0132-D** (loading, `ci/measure.mjs loading --runs 3 --engines chromium --links local,slow4g`, stack B,
  `PROXIC_LOAD_GAME=0`, compared with BASELINE.md's `baseline-run`; `local/notes/p0132/loading-run/summary.md`):
  - Sign-in cold: **+26.3 KB, +1 request** (the trimmed font 25.2 KB; the shared pieces' CSS +1 KB). Usable
    56 → 55 ms local (baseline 50), 1,227 → 1,220 ms slow 4G.
  - Every other page's cold usable time is inside ±10% of the baseline except **Account, slow 4G: 2,211 ms against
    1,916** (+15%). The baseline's own three runs there were 1,916 / 2,192 / 1,895 (its summary marks them not
    steady); this run's were steady near the baseline's middle run, and the page fetches less than before
    (200.7 against 222.1 KB, one request fewer). Recorded, not explained.
  - Bytes: lobby and Status unchanged (±1 KB); Hall, Account and Admin about 21 KB less (the old tabs and buttons
    fetched Barlow 600, the 700 family does not); Deck Depot cold +5.3 KB, which is +26.8 KB of deck pictures
    (`imageKb`) less the font it no longer fetches: its in-app first visit fetched only `/api/decks` and two
    `.webp` pictures (RUN), so the difference is the stack's deck data against the baseline's (INFERENCE), not code.
  - The card-title font is never preloaded (`index.html`, unit test). In-app and tab-click times moved by a few
    milliseconds either way, inside the measure's one-frame step.
  - A first run with the canvas's weight 600 (`loading-run-1-weight600/`) is what found the extra Barlow file.
- **F-0132-E**: the sign-in form's box is x 750, y 376, 420 × 435 before and after a wrong password (browser,
  `facts.json`). Unit: `wording0114pages.test.tsx` "spec 0132 (review #18)": the slot is in the form before any
  notice and the alert lands in it.
- **F-0132-F**: browser: "Which cards?" 0 times on the lobby, 1 after choosing "In a game"; the placeholder reads
  "For example: …", computed `::placeholder` rgb(111, 119, 130), italic. Unit: `wording0114pages.test.tsx`
  "spec 0132 (F-0132-F)".
- **F-0132-G**: `oneStyle0132.test.ts`: every `<button>` in every page file is the family's or one of the named
  controls that are not a button kind (tabs, radio answers, menu items, a two-way switch's sides, chips, folds,
  whole-row openers, the card close-up's arrows, the notices' cross...), each with its reason in the test; no old
  button class is left in a page file or in `base.css` / `app.css` / `report.css`; the family's five kinds, two sizes,
  corners, capitals and weight. `App.tsx` (the /status page, 0139) and `matchText.tsx` (the game screen's words)
  are left out by name, with the reason. *(2026-12-06, a documentation check: since spec 0139, 2733b5f2, `App.tsx` is checked too; `oneStyle0132.test.ts` `NOT_A_PAGE` leaves out only `matchText.tsx`.)*
- **F-0132-H**: `typeScale.test.ts` passes with the two new steps named.
- **Bites (TEST-004), RUN**: "Which cards?" always shown → F test fails; the notice outside the slot → sign-in test
  fails; one Deck Depot button back to `pa-small-button` → 2 tests fail; an Admin button with no family class →
  1 fails.
- **Browser specs whose code was touched** (stack B, Edge, no retries): `auth`, `lobby`, `decks`, `admin`,
  `notices`, `sharing`, `kept-data`, `foundation`, and `match-report` (a real two-player game: the report from the
  game's coin reaches the admin): 66 passed, 7 skipped (their own conditions); `notices` first failed for a missing
  local file (`Test Deck/ci-deck.zip`, git-ignored, copied in) and then passed 3/3.
- tsc, eslint, prettier, vitest (whole frontend), `check-wording.py --source` (1,639 strings, 0 hits),
  `check-doc-refs.py`, `check-software-index.py`: pass. The full local gate set (worker both orders, server ktlint/detekt/tests, npm ci, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas, as-sent-traces, test-switch): 0 FAIL.

### Not done, or open

- The page title row, status words, tags, group labels and names are built but not put on any page (0133-0139).
  The lobby's and the game chat's `.pa-panel-head` labels keep their small capitals.
- The /status page (`App.tsx`) keeps its buttons (its look is 0139's). *(2026-12-06, a documentation check: spec 0139, 2733b5f2, moved them into the family; `App.tsx` uses `.pa-btn`.)* *(2026-12-22, a documentation check: spec 0244 (1.111.0) removed the `/status` page and `App.tsx`; Admin's Server and Checks reads `GET /api/system/status`.)*
- F-0132-C is not pixel-identical (above): an owner call.
- WebKit and Firefox were not measured (as the baseline).
