# 0252 — What the player plate did not say

**Status:** **Approved by the owner 2026-12-19 (Decision 117, by prompt on Canvas 49 v1-v2).** Built 2026-12-19 on spec 0250's plate, released
in 1.112.0.

The drawing is the target: `local/notes/phase-12/canvases/canvas-49-plate-complete/` (sections 1, 3 and 4; pictures
`shots/c-x-*`, `c-new-me`, `c-v2-th`, `c-t-list`, `c-t-again`).

## What changes

1. **Ten new rows on the plate**, spec 0250's rows, shown only while true:

   | Row | Frame | Number |
   |---|---|---|
   | Can't gain life | violet | |
   | Can't cast spells (or the kind: "Can't cast creatures") | violet | |
   | One spell a turn | violet | |
   | One draw a turn | violet | |
   | Can't play lands | violet | |
   | Skips next turn | violet | how many, past 1 |
   | Skips next untap (draw, combat, ...) | violet | |
   | Smaller hand limit | violet | the limit |
   | Extra turn next | ice | how many |
   | Prevent all damage | ice | |

   They belong to the last group, "rules on the player". When the plate is full, "Can't cast spells", "Prevent all damage",
   "Can't gain life" and "Extra turn next" are kept before energy; the others before the Ring.
2. **Each row's note names the card** that does it, and how long it lasts when the game knows.
3. **A fuller "this turn" list.** Pointing at the counts under the name shows: spells cast, cards drawn, land played, life
   gained, life lost, attacked, a permanent left, crime committed. The plate itself keeps its three counts.
   *(2026-12-21, a documentation check: since spec 0254 (item 8) the three counts are gone; one "This turn" button under
   the name opens this list, `thisTurn.tsx`.)*
4. **"Extra combat next"** stands under the turn bar while another combat phase is waiting this turn; with more than one,
   "2 extra combats next".
5. **The Curse's light comes back** (Decision 118). When a Curse lands on a player, a thin gold light runs once from its card
   to the picture of its new row, then fades: the light 1.111.1 ran to the old Curse tab, same curve, colors and time. Not
   with reduced motion. Picture: `local/notes/phase-12/curse-light/curse-light.png` (side A).

Left off on purpose, as drawn in section 5: graveyard and devotion counts, the cost of attacking you, doubled damage, cards
playable from a pile, starting life.

## Rules check

- No rule, question, option or answer changes: the plate reads what the game already knows.
- Nothing hidden is sent. Cards drawn this turn is public (each draw is seen); which cards is not, and is not sent.
- A row is shown only when the game itself says so. Where the game can only tell "some spells" apart by a card's own
  condition, the row says "Can't cast some spells" and the note carries the card's words. Never a guess.
- A rule that binds both players gives both players the row.

## Proof

Each row and the two other changes: one real card in a Lab game, seen on the plate, and gone when the card leaves or the
turn ends. One picture of each, looked at.
