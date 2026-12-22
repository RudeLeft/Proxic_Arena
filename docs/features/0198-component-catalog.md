# 0198 — The component catalog, /dev/catalog

**Status:** **Approved with Phase 12 Decisions 66 and 68** (owner, by prompt), design Canvas 22
(`local/notes/phase-12/canvases/canvas-22-catalog.html`, link in `docs/phase-12/CANVAS_INDEX.md`).
**Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
**Follows:** every Phase 12 standard (`docs/phase-12/PHASE_12_APPROVED_STANDARDS.md`); the page draws
what specs 0170-0197 built.

## What it is (plain English)

A page beside `/dev/board` and `/dev/bench`, for the owner and the builders, not for players: every
piece of the battlefield in one long page, drawn by the game's own code with made-up cards, each with
what governs it and whether a test proves it meets its standard. It is signed-in only, linked from
nowhere, and says "Not a game" at the top.

- **Ten families, in the standards' order**, with an index pinned on the left: colours and tokens;
  layers; sigils; card marks and badges; arrows and pointers; windows; stack; player plate; buttons
  and act bar; words. Every family and every entry has its own address (`/dev/catalog#sigils`,
  `/dev/catalog#target-pointer`).
- **The top bar:** the size (1920, 2560 or 3840, drawn at its real scale), the seat (yours or theirs),
  reduced motion (the game's own `prefers-reduced-motion` rules switched on in the page), a find box
  (a piece, a word, a file) and the build the server runs.
- **Each entry:** the live piece; its name and what it is; its states side by side; chips for the
  governing standard, Decisions and spec; the file and component that draw it; and a "meets its
  standard" box that is the piece's row from the compliance matrix, never typed on the page.
- A piece draws only when scrolled near (`?all=1` draws every piece at once, for the tests).

## The compliance matrix

`docs/phase-12/register/compliance-matrix.json` is the source: one row per family and per entry,
"yes" or "not yet", the date checked, the tests that prove it, the standard, Decisions and spec. "Yes"
only where a named test proves the piece meets its standard; "not yet" with why where nothing does.
`scripts/phase12/matrix.py` writes `docs/phase-12/inventory/compliance-matrix.md` and the page's copy
(`frontend/src/battlefield/catalog/compliance-matrix.gen.json`; the image builds from `frontend/`
alone). `--check` (CI's checks job) fails when an entry on the page has no row, a row names a piece
the page does not draw, a row names a test file that does not exist, a "yes" names no test, a family
says "yes" over an entry "not yet", or either output is stale; `--self-test` plants each fault.

## How it is built

- `frontend/src/battlefield/catalog/`: `DevCatalogPage.tsx` (the page), `entries.tsx` (every entry:
  its id, words, file, component and a `draw` that renders the game's own component), `stage.tsx`
  (the real `Board` at the chosen screen size in a scrolling window focused on the piece; the game
  screen's pop-out holder), `madeUp.ts` (made-up cards and questions), `reducedSwitch.ts`,
  `matrix.ts`, `catalog.css`. Route `/dev/catalog` in `frontend/src/routes.tsx`, behind sign-in.
- Pieces not exported before were exported with no change in behaviour: `Rail` and `Coin` in
  `frontend/src/battlefield/GameScreen.tsx`; `LobbyConnectionContext` in
  `frontend/src/shell/LobbyConnection.tsx` (the page gives the plate an empty lobby).
- `ci/check-words.mjs` and `scripts/check-wording.py` skip the catalog folder as they skip
  `DevBoardPage.tsx` and `DevBenchPage.tsx`: its describing lines are not player text (AGENTS UI-011
  covers the game's pages; the pieces it draws are checked where they live). The early-load list's
  test (`frontend/src/early.test.ts`) leaves it out with the other dev pages, and Prettier leaves the
  generated `compliance-matrix.gen.json` to the script (`frontend/.prettierignore`).
- The page loads the sheets the game screen has inside the Shell (`shell/base.css`, `shell/app.css`),
  so hidden spoken text stays hidden; a stage's window holder is the table's height, as the game's
  is, so a tray stands on the table's bottom edge.

## Tests

- `frontend/src/battlefield/catalog/catalog0198.test.tsx`: the ten families in order; unique ids;
  every entry has its matrix row and every row a piece on the page; every sigil, layer and colour has
  an entry; the page mounts every family and draws every entry with no piece failing and every
  "meets" box a matrix row.
- `frontend/e2e/catalog.spec.ts`: signed out it asks for sign-in; signed in every family and entry
  draws in a real browser with none failing, each family photographed at 1920; an entry's address
  lands on it; 2560 and 3840 with the other seat draw whole.
- `scripts/phase12/matrix.py --self-test`: a removed row, a piece removed from the page, a missing
  test file, a stale `.md` and a stale page copy each fail the check.

*(2026-12-22, a documentation check: the hidden spoken text the catalog kept hidden went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
