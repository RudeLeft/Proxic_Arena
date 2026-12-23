# 0263 — Wrapping up Phase 12: four catalog windows, honest rule markings, a pages standard

**Status:** **Approved by the owner 2026-12-22 (Decision 129, by prompt on Canvas 61).** Built, released in 1.119.0 (2026-12-22).

The drawing: `local/notes/phase-12/canvases/canvas-61-wrap-up/` (index.html, ANSWERS.md).

## What a player sees change

Nothing. Every item is in the catalog, the rule book or the standards.

## Items

1. **Four windows join the component catalog** (Q6 A). `DealWindow`, `SectorWindow`, `SprocketWindow` and
   `DungeonWindow` get catalog entries like every other game window; the exemption list in
   `catalog/catalogWindows.test.ts` is removed, so a window with no entry fails with no exception. The catalog's own
   e2e (every family drawn, none failing) covers them.
2. **Seven rules marked _REVIEW._** (Q3 A). EVID-005, ARCH-001, UI-003, TEST-003, TEST-005, TEST-007 and TEST-012 in
   `AGENTS.md` change from _AUTO._ to _REVIEW._; their text is otherwise unchanged.
3. **Standard 7 — Pages** (Q4 A) in `docs/standards/PHASE_12_APPROVED_STANDARDS.md`: only page decisions already made,
   each citing its decision or spec (badges one Tab stop; the page corners; the "Not playable yet" mark; lists that name
   everything, as the Lobby's "See all 11"). Nothing new is decided there.
4. **The compliance list counts its own families** (owner, 2026-12-22, in chat: "yes add the count fix to 0263"). `scripts/phase12/matrix.py` works out each family's "N of N" line from its rows instead of copying a hand-typed note from `register/compliance-matrix.json`, so a family total can no longer go stale (documentation pass 50 found six that summed to 227 of 238). `matrix.py --check` and its self-test cover it, failing first on a wrong hand count.
5. **Unchanged by choice:** the avatar buttons stay without a note (Q5 B); sticker sheets stay "not deck cards" (Q7 A).

## Checks

The catalog test with the exemption list gone, failing first on a window left out; the catalog e2e in Chrome;
`check-doc-refs`, the AGENTS rule checks, and the standards' references.

## As-built note (branch p0263)

- **Item 1, the four windows:** catalog entries `win-deal` (Arc Lightning dividing 3, one on the Hill Giant, "2 left"),
  `win-sector` (Space Beleren's three sectors, the Warrior Tokens grouped), `win-sprocket` (Goblin Slingshot, Boomflinger
  on sprocket 3) and `win-dungeon` (Lost Mine of Phandelver and Tomb of Annihilation), each with its compliance-matrix
  row. `catalogWindows.test.ts` has no PENDING list; it also no longer counts an entry's `component: "<Name>"` label as
  drawing the window (with only the label left the dungeon window passed). The test failed first with the dungeon entry
  removed, and with only its label left. AGENTS UI-016 and the standards' "How the standards are checked" item 2 say "no
  exception". The catalog e2e (`e2e/catalog.spec.ts`, Chrome, stack C) passed: every family drawn, none failing; the
  four new entries were looked at in the windows family's photo.
- **Item 2:** EVID-005, ARCH-001, UI-003, TEST-003, TEST-005, TEST-007 and TEST-012 say _REVIEW._; no script reads the
  markings.
- **Item 3:** Standard 7 — Pages, five items (the game's button look, the corners and colours, the keyboard, the "Not
  playable yet" mark, lists that name everything), each with its decision and spec. Also: the long stack's line now says
  the name strips roll behind the front card (spec 0245, `stackRoll.ts`); dated notes on Standard 4 item 11 (the
  companion title since spec 0227) and Standard 3 item 8 ("Passing" with "Nothing to play" under it, as
  `GameScreen.tsx` draws it).
- **Item 4:** `matrix.py` writes each family's "N of N entries meet their standard." from its rows; the hand-typed
  notes are gone from `register/compliance-matrix.json`, and `--check` fails a family note holding an "N of N" count.
  The self-test's new case failed before the change. With the four new rows the Windows family reads 44 of 44 by itself.
- **Checks run:** `tsc -b`, `tsc -p tsconfig.e2e.json`, `npm run lint` (no warnings), the full vitest run (279 files,
  3432 tests; one run had two `motion.test.ts` failures while a docker build loaded the PC, both passing alone and in a
  clean rerun), every `ci/check-*.mjs` with its self-test, and the 36 Python checks of CI's checks job (matrix
  `--self-test`/`--check`: 242 entries, all yes).
