# 0298 — Tidy-up and standards check 9 (Phase 13)

**Status:** Built, released in 1.138.0 (2026-12-26). Decision 173, under the locked Phase 13 paper (Decision 143).
The canvas is `local/notes/canvases/canvas-94-tidy-up/index.html`; the evidence is `local/notes/deep-dive-9/` (A-live, B-tidy).

A check of everything new since 1.121.0: the Deck Builder, Deck Depot, Account, Admin and the code behind them.

## 1. Faults

1. The List's starting columns fit the results: Rarity, "Uncommon" included, shows whole at 1920. A player's own kept widths
   are left alone.
2. A switched-off button keeps its own look under the pointer (the gold "Checking…").
3. "Put … in Deck Depot" is a window like the others: title font, ×, Escape, a click outside, gold round marks. While it is
   working, none of them closes it. An untouched deck is told "The cards are the same, so updating X keeps its record (0-0)."
4. Deck Stats: a long card name wraps, so the last column always shows. Escape closes it after Show a Sample Hand too.
5. Released runs from the oldest year to the newest, and a whole year fits its box.
6. The filter choices keep their lines while their numbers change.
7. Pictures, List and Deck Stats stay where they are while a deck loads (Deck Stats is there, switched off).
8. "Not saved, trying again" is one line; its reason is in the note. The deck below does not move.
9. From a List says "Reading the list…" while it reads.
10. Report a Problem knows the Deck Builder.
11. The subtype list opens in view.
12. The empty results line has one place, and Clear brings back "Choose filters, then press Search."
13. With no deck open, the deck column is one box; with no decks at all it says "Make a new deck to begin."

## 2. Words

The canvas's table, whole: Close Deck; Commander Check; Add 1 to the Deck; Choose Subtypes and its like; Set Type:; By Turn 3
and By Turn 6; Brought with the Deck; Average Mana Value; the sample hand's sentence names its buttons as they read; Printing
and Status; They Will Be; the report's 2 questions; MTG Arena for the other game; Turn Over for a card's other side; Added,
not Sent, in Deck Depot; Open in Deck Depot in all 3 places; "…", never three dots; straight quotation marks.

## 3. Looks

1. **The filters' numbers count what Search counts:** cards in Pictures, printings in the List. They stay as quick as they are.
2. **Text boxes** are 40 high with 8 px corners on every page.
3. **The + menu** deletes a deck by a small × at the row's end, red under the pointer; it still asks first. A long name is
   shortened, never pushing anything to a second line.
4. **Cancel first, the gold button last,** everywhere. A Rename button beside the deck's name in the Deck Builder; Save in both.
5. **Windows:** the window's name first ("Deck Stats: New Deck"), a line under every title, one boxed ×, Report's included.
6. **One red round mark** for a problem. Deck Stats' charts say 31%, the odds table 74.0%, and none is "0%".
7. **Change Icon:** round corners, "Suggested" under the icon. A picked printing's artist wraps.

## 4. The deck check knows 8 more formats

One table of formats, read by the deck's check and by the card's window.

| Format | Deck | Copies | Sideboard |
|---|---|---|---|
| Premodern, Old School, Penny Dreadful, Future Standard | at least 60 | 4 | 15 |
| Gladiator | at least 100 (Wizards' page for its event: "no fewer than 100"; the canvas said exactly) | 1 | none |
| Pauper Commander, PreDH | exactly 100, the commander included | 1 | none |
| Standard Brawl | exactly 60, the commander included | 1 | none |

It stops nothing in Arena, as before.

## 5. The code

1. One window piece for the Deck Builder's 6 windows, on the site's `usePageWindow`.
2. Gone, each searched for again first: `/api/cards/named`, `/api/working-decks/printing`, the parts of the deck rules
   document nothing reads, and deep dive 9's B9-07 and B9-08 lists.
3. One of each helper (B9-09 to B9-13): counts in digits, "A, B and C", thousands, the color and rarity tables, Admin's red
   dot, the server's deck-line check, the filter menu's closing.
4. The check's answer carries the size it missed (`CheckReason.limit`), so "58 of 60" no longer reads a sentence.
5. Comments that are no longer true (B9-15). `ci/check-capitals.mjs` reads `<th>`, `action`, default labels and menu items.

Not done, by the owner's yes to the canvas's last section: the 3 looks of "choose one" switches, menu arrows, the 2 ways of
card size, and splitting the very long files.

## Checks

| Id | What | Where |
|---|---|---|
| F-0298-A | The List's 6 starting columns all show whole at 1920 | `deck-builder-looks.spec.ts` |
| F-0298-B | Put in Deck Depot's window: ×, Escape and a click outside close it; its words for an untouched deck | `deck-builder-looks.spec.ts` |
| F-0298-C | Escape closes Deck Stats after a sample hand; a long name leaves By Turn 6 in view | `deck-builder-looks.spec.ts` |
| F-0298-D | A filter's number and Search agree in Pictures and in the List | search tests, `deck-builder-looks.spec.ts` |
| F-0298-E | Text boxes are one shape on each page | `deck-builder-looks.spec.ts` |
| F-0298-F | The + menu's × asks, then deletes; a long name stays on its line | `deck-builder-looks.spec.ts` |
| F-0298-G | The 8 formats' sizes, copies and sideboards; the card's window and the deck's check agree for every format | server tests |
| F-0298-H | The size a deck missed comes with the check | server tests |
