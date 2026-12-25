# 0285 — The card-size slider (Phase 13, P13-12)

**Status:** Built, released in 1.129.0 (2026-12-25). Approved (Decision 162, 2026-12-25), under the locked Phase 13 paper (Decision 143),
"Steps 10-13 — The extras". The canvas is `local/notes/canvases/canvas-85-card-size/index.html`.

## What players see

Pat skims red cards eight to a row, then wants to read them.

- **The slider** stands in the Results line, left of Pictures and List, in the Pictures view only.
- **Seven stops**, from eight cards a row to two. At every stop the row reaches from edge to edge; between stops the
  cards glide to their new places. It starts at five, as before, and is remembered on that computer.
- **The top left card stays** in the top row while the size changes, also after scrolling down.
- **Small cards**: the round buttons are smaller too, and pointing at a card shows a name that was cut in full.
- The filters and the deck stay as wide as they are.

## How it works

- `frontend/src/cardSize.ts` holds the places of the cards for each stop, the scroll that keeps the top left card, and
  the remembered choice; `BuilderResults.tsx` draws them.
- A change draws every card in its new place at once and moves it there from where it was (a transform only, so the
  pictures are never drawn anew). A change during a glide starts from where the cards are then. Cards that leave the
  view stay drawn until the glide is over. With "less motion" set on the computer there is no glide.

## Checks

| What | Shown by |
|---|---|
| Every stop from edge to edge; the top left card stays; no scroll past the end | `cardSize.test.ts` |
| Owner: "Make sure its smooth at sizing the images no clipping or glitching": no card cut at the side, squashed, jumping, gone or drawn anew, at the start, middle and end of every glide | `deck-builder-0274.spec.ts` "the card-size slider", at 1920 x 1080 and 1920 x 947 |
| At two a row a whole card fits; at eight the full name shows; the choice is remembered; List has no slider | the same |

The Windows app's Results Gallery (its SRCH-046) is replaced by this slider (Decision 142 Q2).
