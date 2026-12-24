# 0274 — The Deck Builder page: layout, results, printings, close-up (Phase 13, P13-05)

**Status:** Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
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
