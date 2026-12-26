# 0297 — Wider filters and deck columns (Phase 13)

**Status:** Built, released in 1.137.0 (2026-12-26). Approved (Decision 172, 2026-12-26), under the locked Phase 13 paper (Decision 143).
The canvas is `local/notes/canvases/canvas-93-wider-columns/index.html`.

## What players see

On the Deck Builder, the filters are 540 wide (were 480) and the deck is 440 (was 380). The results take the rest: on a
1920-wide screen 845, so with 5 cards in a row each card is 147 wide (was 171). The card size slider works as before.

## Checks

| Id | What | Where |
|---|---|---|
| F-0297-A | At 1920 x 1080 the three columns are 540, 845 and 440 wide, and nothing in the results' top line wraps | `deck-builder-0274.spec.ts` |
