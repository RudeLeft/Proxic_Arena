# 0286 — The List's columns (Phase 13, P13-13)

**Status:** Built, released in 1.130.0 (2026-12-25). Approved (Decision 163, 2026-12-25), under the locked Phase 13 paper (Decision 143),
"Steps 10-13 — The extras". The canvas is `local/notes/canvases/canvas-86-list-columns/index.html`.

## What players see

Pat searches for red cards, wants each card's set and year, and then only the ones that cost 3 or less.

- **Columns**, a button in the Results line, in List only: all twelve columns with ticks. Six show at first (Cost,
  Name, Type, Power, Toughness, Rarity); Set, Year, Ability, Mana value, Colors and Rules text can be added. The Name
  always stays. Reset puts the starting columns, order and widths back.
- **Move and size**: a heading dragged sideways, or a line of the Columns list dragged up or down, moves the column;
  the line at a heading's right end makes it wider or narrower.
- **A heading sorts**; its small arrow opens its filter: a smallest and a biggest for numbers, ticks with counts for
  Cost, Set, Ability, Rarity and Colors, a box to type in for Name, Type and Rules text. It works at once.
- **A filter shows** as a gold heading and as a tag above the results, in Pictures too; the tag's x takes it away. The
  count says "24 of 203". Search and Clear take every heading's filter away.
- **Too wide**: the list slides sideways; the Name stays in sight, and the Cost when it stands first beside it.
- The columns, their order and widths are kept with the account.

## How it works

- `frontend/src/search/columns.ts`: what each filter keeps and the values it offers, worked out in the search worker
  over the printings the Search found. In Pictures a card shows when one of its printings passes.
- `BuilderList.tsx` (headings and rows), `HeadingFilter.tsx`, `ColumnsMenu.tsx`, `listColumns.ts`.
- `V057__list_columns.sql` and `ListColumns.kt`: the columns, and the rules texts of the rows in view (the search file
  holds them only folded for searching).

## The Windows app's rules

| Rule | Here |
|---|---|
| TBL-001, 004, 009 one list of columns, with every value supplied | `HEADINGS`; the worker's row carries each one (Rules text comes from the server). The deck column is not a table (Decision 151), so this is the List's alone |
| TBL-002, 003 where choices are kept | with the account, through `listColumns.ts` |
| TBL-005 a kept layout is checked: known columns, each once, at least one | the server refuses any other; the Name always stays. `WorkingDeckApiTest` |
| TBL-006 Cost is fixed first | not kept: every column moves (Canvas 86) |
| TBL-007 one Reset for columns, order and widths | `deck-builder-0274.spec.ts` "the List's columns" |
| TBL-008 | about the Windows app's own code only |
| TBL-010 Clear This for one column; Search's Clear takes all; a reversed range refused with words, the last good filter staying | the same test; "The smallest is above the biggest." |
| TBL-011 the popup stays on the screen | the window and the menu open leftwards in the page's right half |
| TBL-012 only digits, "." and "-" are a number | `listColumns.test.ts` |

Rarity now sorts from common to mythic; it sorted by the alphabet, as the Windows app does.
