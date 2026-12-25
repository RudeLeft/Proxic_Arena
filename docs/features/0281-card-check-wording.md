# 0281 — Card list and Card pictures wording (Decision 157)

**Status:** Built, released in 1.125.2 (2026-12-25). Approved by the owner on Canvas 82 (Decision 157), under the locked Phase 13 paper
(Decision 143). Changes the words of specs 0268 (the card list panel) and 0270 (the picture copy panel); nothing
else about either panel changes.

## What administrators see

On the Admin page, Cards and Pictures:

- **Card list, while a check runs** (the amber "Checking" word and the greyed Check now stay):
  - "Step 1 of 3: Checking Scryfall for a newer card list…"
  - "Step 2 of 3: Downloading the Dec 25 card list…" (no percentage)
  - "Step 3 of 3: Verifying the Dec 25 card list…"
  - under each: "Games continue using the Dec 24 card list until the update is complete." With no list yet: "Games
    carry on as normal."
- **Card pictures:**
  - the big line: "1,639 of 119,587 card images copied · 0.4 GB used · 812 GB free · About 14 hours remaining"; while
    running and before there is a pace (a run's first 2 minutes) "Estimating time remaining…"; a running top-up gets
    the time too; finished: "All 119,587 card images copied · …";
  - the bar's percentage at its right end, one decimal, never rounded up to 100% ("51.7%", "100%");
  - under the bar, in order: "Scryfall has no images available for 732 additional printings, including 162 Art Series
    cards." (moved up from the extra lines; "…, all of them Art Series cards." when all are; "Scryfall has an image for
    every printing." when none is missing), then the existing quiet line, worded "Games receive CPU priority. Copying
    stops automatically if free space drops below 50 GB.", then the extra lines, the on-demand one worded "66 images
    copied on demand today when cards were opened."

## Checks

- `frontend/src/cardList0268.test.ts`: the three steps and the line under them.
- `frontend/src/pictureCopy0270.test.ts`: the big line, the time remaining (estimating, hours, minutes, singular), the
  no-image line's four forms, the on-demand line, the percentage's rounding.
- `frontend/e2e/admin-cards.spec.ts`: every line still on one line at 1920 x 1080; step 2's words; the finished
  panel's "100%" and its lines in order.
