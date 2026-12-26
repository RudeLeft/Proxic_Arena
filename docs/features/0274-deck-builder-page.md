# 0274 — The Deck Builder page: layout, results, printings, close-up (Phase 13, P13-05)

**Status:** Built, released in 1.125.0 (2026-12-24, branch p0274; no migration). Departures and choices, each with its
reason:

*(2026-12-26, a documentation check: changed since: open to every player, spec 0282; card size, 0285; the List's columns, 0286; the
format filter, 0287; + adds the printing you see, 0292; the columns are 540 and 440 wide, 0297.)*

- A click on a "No picture" printing says "No picture: pick one that has one": a colon where Decision 141 drew a
  dash. The owner's choice (2026-12-24, keep the colon); the wording gate refuses a dash in our own sentences.
- The results stay empty until the first Search ("Choose filters, then press Search."), as in the Windows app;
  the live counts work from the start.
- The live counts are asked of the worker at once on every change (the newest answer wins) rather than after a
  200 ms pause; spec 0273 measured each within 46 ms.
- List rows are 34 px each, every row the same height (so only what is on screen is drawn); "Can't be played yet"
  is a line of small red capitals under the name.
- The printings window shows the full card always (no art crop beside it), and Flip only for a printing with a back
  face or a Kamigawa flip card.
- The magnifier's close-up steps through the 60 results loaded around the card, not every result.
- A picture that is not there (a stack without the picture copy, as CI's) shows the card's name and type line in
  its place, with no rules text: the card file holds rules text only folded for searching. Pictures from Arena's
  copy that fail now show those words in Deck Depot too (`cardPicture.tsx`, `CardZoom.tsx`), where before they
  spun or showed a broken picture.
- The browser test uses made-up cards ("Zzyzx Goblin Chieftain", three printings with one "No picture", and "Zzyzx
  Goblin Tester"): on a stack with the full card list a real Goblin Chieftain's own printings would be a second
  card beside the test's. Each run gives the card list a new switch time so the search file is made again with
  them (spec 0272's test does the same).
- Measured on stack E (1920 x 1080, Chrome, local link): first visit usable in 0.85 s once the server has the file
  (3.9 s on the first visit after the server started); revisits 0.82-0.86 s.

Was: Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 5 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 5 — The page")
with **Decision 150** (the owner's picks on Canvas 77) for the look, and Decisions 137 Q2/Q3, 140 Q1/Q12/Q13, 141 Q1/Q2
and 142 for what was settled before. The canvas is
`local/notes/canvases/canvas-77-deck-builder-page/index.html` (each picked option is drawn at real size there; its
"for the builder" lines give sizes). Built on specs 0272 (working decks, the `/deck-builder` placeholder) and 0273 (the
search engine in a background worker).

## What players see

Only administrators until Gate A (Decision 140 Q1).

- **The menu button**: "Deck Builder" right of Deck Depot in the header, shown to administrators only.
- **The page** (Decision 150 Q1): three columns at 1920 x 1080, `grid-template-columns: 480px 1fr 380px`, gap and page
  padding as Deck Depot's. The page itself does not scroll; each column scrolls inside itself; the filters' Search and
  Clear stay at the bottom of their column. At 1920 x 947 (a browser window) the columns are shorter and nothing else
  moves.
- **Filters, left**: the Windows app's filters in its order, from spec 0273's engine: "Only cards Arena can play"
  (off at first) at the top, then Card Name with suggestions, Supertype, Card Type, Subtype, Mana Color (identity or
  colours; within / contains / exactly), Power and Toughness, then **one Advanced filters button**, closed at first
  (Q6 A); opened, the four groups in order (Search Scope; Mana; Card; Printing & Status). When it is closed, picks made
  inside still show as tags under the button.
- **Live counts and tags** (Q7 B): each choice's count in a small dark box after its name, updated about 200 ms after a
  change; a choice that would leave nothing is faded and can't be picked (one already picked stays removable); each
  pick is a grey round-ended tag with an x under its picker, every pick named (Decision 140 Q13); number boxes show the
  range still possible. Results change only on Search.
- **Results, middle**: the count ("7,296 cards" / "21,104 printings") and the **Pictures / List** switch.
  - **Pictures** (Q2 A): one result per card, five a row (171 wide at 965), the name under each card. Pointing at a card
    (Q3 A): a gold edge, and at its top right a round **+** ("Add 1 to the deck": the newest English paper printing
    with a picture, Decision 141 Q2) and a round **magnifier** (the close-up, as Deck Depot's). A plain click opens the
    card's printings window. A card Arena can't play: a dark band across the picture reading "Can't be played yet"
    (Decision 140 Q12); the name and art stay visible.
  - **List** (Q4 B): one row per printing, the Windows app's columns: Cost, Name, Type, Power, Toughness, Rarity. A
    click on a heading sorts by it (the Windows app's behaviour). A click on a row opens that card's printings window
    with that printing picked. The "Can't be played yet" words show under the name.
  - Only what is on screen is drawn; every result is reachable by scrolling, no paging, no cap.
- **The printings window** (Q5 B): a window in the middle of the page, the card's name and "15 printings · newest
  first" at its top, a close button. Left: the picked printing big (Deck Depot's close-up size and look, with Flip and
  Rotate as in the close-up; split and battle cards turn by themselves; an art crop shows the full card beside it) and
  under it the set, year, number and artist and **Add 1 to the deck**. Right: every printing, six a row, scrolling,
  each with its picture, set name, year, number and artist; a click picks it. A printing with no picture is greyed and
  marked "No picture"; a click on it says "No picture — pick one that has one" (Decision 141 Q1; check-wording may
  require a colon instead of the dash, as spec 0272 found: use the form the check allows and say so in the Status).
  At first the picked printing is the one a quick add would take.
- **The close-up** from the magnifier: Deck Depot's own close-up, over the page.
- **The deck, right**: spec 0272's deck column (the name, the "Saved" line, the "changed since" line, Put in Deck Depot
  with its reasons) moved into the 380 column, with its list of lines; the page's own working-deck list (open, New
  deck, delete) sits at the top of this column. Spec 0272's "Add a card by its exact name" box is removed: search
  replaces it. The +/- per line stay until step 6 redoes the deck column.
- **Loading**: the first open after a card update downloads the card file (about 6 MB; spec 0273 measured about 31 s on
  "slow 4G"); while it loads the filter column says so in plain words with how much has arrived, and the page works
  as soon as it is ready. Opened again with the file kept: ready within 1 s (spec 0273's mark).

## Checks

- A browser test with real clicks at 1920 x 1080 and at 1920 x 947 (the paper's): type "goblin", tick Red, read the
  count beside Creature, click it, press Search, open Goblin Chieftain's printings, pick one, see it big, Add 1 to the
  deck: the deck column shows it and "Saved". Also: the + on a result adds the default printing; the magnifier opens
  the close-up; switching to List shows the six columns and sorting by a heading reorders; a crossed-out choice can't
  be clicked; Advanced filters closed with a pick shows its tag; a non-admin has no Deck Builder button and can't open
  the page.
- Measured that nothing is cut, wrapped or overlapping at both sizes (the canvas's own checks are a guide).
- Screenshots at 1920 x 1080 to `local/notes/p0274-shots/`, compared by eye with Canvas 77's picked options: the whole
  page in Pictures, in List, a pointed-at card, a "Can't be played yet" card, the printings window (with a "No
  picture" printing if the test data allows), Advanced filters open, tags and faded choices, the loading state, and
  the page at 1920 x 947.
- The page's first visit and revisits measured against Phase 11's loading targets; the other pages' loading numbers
  unchanged (the card file and the page's code load only on this page).
- Vitest for the parts with logic (the window's picked printing, the default printing, sorting).

## Not in this spec

The real deck column, warnings, quantities and tokens (step 6), stats (step 7), decklists in and out (step 8), proxy
printing (step 9), the size slider, comparison, deck tabs, gallery and list columns (extras), the format filter and Game
Changer (step 14).
