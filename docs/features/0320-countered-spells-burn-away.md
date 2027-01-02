# 0320 — Countered spells burn away

**Status:** **Approved by the owner 2027-01-01 (by prompt)**: Canvas 124. Built; released in 1.163.0.
**Owner decision:** Decision 207.

## What the player sees
- **Countered:** the card slides out beside the stack, a spell circle in the countering card's color lands on it, fire eats it from the
  middle out, and its sparks stream to the graveyard.
- **Its target is gone:** grey corners open and fall where the target was. The card's glow dies and it burns from its edges, leaving smoke.
- **A question about a card with no picture** shows a small copy of its plaque.
- **The number banner in a window** hangs on the picture, under the name bar at the right.

## Rules
- The card goes where the game put it: the sparks of a spell exiled by the counter fly to exile.
- It takes about 2.3 seconds. No question and no click waits for it.
- With reduced motion nothing burns: the card is simply gone from the stack and the pile shows it.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The fire, drawn from 2 picture sheets (`scripts/art/burn-sheets.py`) | Page tests of both endings; seen in a game |
| 2 | The small plaque and the banner's place | Page test; photographed |
| 3 | The old beam's code removed | No reader left |
