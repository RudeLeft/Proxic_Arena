# 0283 — Comparing printings side by side (Phase 13, P13-10)

**Status:** Built, released in 1.127.0 (2026-12-25). Approved (Decision 160, 2026-12-25), under the locked Phase 13 paper (Decision 143),
"Steps 10-13 — The extras". The canvas is `local/notes/canvases/canvas-83-comparison/index.html`.

## What players see

Pat can't decide between Goblin Chieftain, Goblin Warchief and two printings of Mogg Fanatic.

- **Picking:** pointing at a result shows a third round button, Compare. A picked card keeps a gold mark; pressing
  Compare again takes it out. A List row, a deck line and the printings window have the same button. Change printing's
  window does not: it changes a line.
- **The bar** along the bottom of Results: the picked cards in order, each with an ✕, "4 of 7", Compare and Clear. With
  one card it says "1 of 7: pick one more" and Compare waits. An eighth card is refused: "7 is the most. Take one out
  first." in red, with a pulse, and also in the printings window when it was pressed there. The picks last through new
  searches and other decks, until Clear or leaving the page.
- **The window**, "Comparing 4 cards": two to four cards in one row, five to seven in two rows, as big as fits, never
  scrolled. A card with a second face has Flip. A split card or a battle lies on its side, as in the printings window.
- **Under each card**, Main and Side with − and + and the number of copies of that printing in the open deck. With no
  deck open, + makes a new one, as the results' + does.

## How it works

- `frontend/src/compare.ts` holds the rules (order, seven at most, the deck's copies of a printing);
  `BuilderCompare.tsx` the bar and the window; `DeckBuilderPage.tsx` the picks. Copies go through the open deck's own
  add and step, so they save, and are checked, as any other change.
- `PrintingArt.tsx` is the printings window's big picture, taken out of it so both windows turn and flip a card alike.
- Two quick presses of + with no deck open used to be able to make two decks; the second now waits for the first.
- No server change.

## Checks: the Windows app's rules (CMP-001 to CMP-016)

| Rule | Here | Shown by |
|---|---|---|
| 001, 002 order, two to seven, printings of one card apart | the same | `compare.test.ts`; `deck-builder-0274.spec.ts` "comparing" |
| 003 to 007 where the Windows code keeps it | not carried over: that app's own files | -- |
| 008 picture and actions only | the same; taking a card out is in the bar | by eye, the screenshots |
| 009 no attribute rows, no highlighting, no menus | the same | by eye |
| 010 the bar: count, Compare, Clear | the bar (Q2 A) | "comparing" |
| 011 window size, four a row, no scroll bars | as big as fits (Q3 A) | "comparing": every card and button inside the window at 1920 x 1080 and 1920 x 947 |
| 012 notices in the app's look | "pick one more", "7 is the most" | "comparing" |
| 013, 015 Add and Remove | − and + with the copies, for each board (Q4 A) | "comparing" |
| 014 the window reused for other card grids | not needed: Deck stats and the close-up have their own | -- |
| 016 an over-cap add refused in sight | the same | "comparing" |
