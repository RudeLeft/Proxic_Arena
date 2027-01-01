# 0318 — The attack and block emblems

**Status:** **Approved by the owner 2027-01-01 (by prompt)**: Canvas 122. Built; released in 1.162.0.
**Owner decision:** Decision 205.

## What the player sees
An attacking creature wears a steel sword with an orange enamel blade, a blocking one a steel shield with blue enamel. They are 48 pixels
on a full-size card (they were 34) and have no tile, so neither looks like an ability mark.

## Rules
- The emblem stands between the left column of marks and the pick gem, and covers neither, nor the target pointer, the zZz or the tap mark.
  Its top stays where the old emblem's was, so it grows down.
- On a small card, or one the next card covers, it gives way, but it is never smaller than the other marks.
- The same drawing is used on the card, in its note and in the close-up. No motion and no blur is added.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The two emblems, drawn in `combatEmblems.tsx` | Page test: no tile on the card; photographed in a real fight |
| 2 | The size and the place | Page test at every card height the supported screens draw |
