# 0279 — Proxy printing (Phase 13, P13-09)

**Status:** Built, released in 1.125.0 (2026-12-24; departures below). Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 9 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 9 — Proxy
printing") with **Decision 155** (the owner's picks on Canvas 81, and the record kept on a Deck Depot pick), and
Decisions 140 Q10 (tokens and Role sheets printed) and 141 Q4/Q6 (never without a picture). The canvas is
`local/notes/canvases/canvas-81-proxy-printing/index.html`; its "for the builder" lines give sizes and its Rakdos
Goblins example gives the counts (62 main-deck proxies with Fell the Profane's two faces, 3 sideboard, tokens filling
page 8). Built on specs 0272 to 0278.

*(2026-12-26, a documentation check: Gate A passed. `/api/print` takes any signed-in player since spec 0282.)*

## What players see

Only administrators until Gate A, on both pages.

- **Print proxies** (Q1 A): on the Deck Builder's open deck, on the Saved line beside Download (any working deck,
  finished or not); on a deck's Deck Depot page, in its header after Edit.
- **The print window** (Q2 A), "Print proxies: <deck name>", in the printings window's frame, 1000 wide:
  - the line "Nine cards a page on US Letter paper, each at real card size, 2.5 x 3.5 in. Print at 100% (Actual size)
    and cut along the thin borders.";
  - three ticks, all on at first: **Main deck** (its proxies; a line naming any two-faced card that prints both faces),
    **Sideboard** (naming its cards), **Brought with the deck** (naming each token and Role sheet and what makes it);
    each with its number of proxies. Unticking leaves that section out of this PDF only, never out of the deck;
  - **the pages** drawn beside them, recounted on every tick: "8 pages · 72 cards · no empty places", each page a small
    sheet colored by section, with a legend;
  - **Cancel** and **Make the PDF**.
- **Tokens** (Q3 B): one of each token and Role sheet the deck brings (spec 0275's list), then the last page's empty
  places are filled with more of them in turn (Rakdos Goblins: 4 and 3 Goblins); tokens never add a page. Tokens that
  look different (Krenko's Goblin and Rabblemaster's Goblin) are separate proxies even with the same name.
- **A printing with no picture** (Q4 A): a red block at the top of the window, "Mogg Fanatic (SET NUM) has no picture:
  pick a printing that has one", with that card's pictured printings in rows (spec 0274's printing tiles). One click
  changes every copy of it in the deck, and the block goes. **Make the PDF** stays off while a block is left. A card with
  no pictured printing at all says so in its block and why ("no printing of it has a picture yet"), and is left out of
  this PDF, named.
  - From **Deck Depot**, the pick changes the Depot deck's printing and **keeps its wins and losses** (Decision 155):
    the cards are the same. Only the deck's owner (or an administrator) can save such a pick; anyone else's pick is used
    for this PDF only and says so.
- **Progress** (Q5 A): Make the PDF turns the window into a gold bar with its percent and **Cancel**, through two named
  steps: "Getting the card pictures: 12 of 21 pictures · Goblin Warchief", then "Laying out 8 pages, 72 cards". Closing
  the window cancels too. Then "<deck name> proxies.pdf is ready" with **Download PDF** and **Open in a new tab**;
  nothing happens to the file until Pat picks one.

## How it works

- **The server makes the PDF** by the Windows app's print rules (`Proxic_Deck_Builder` `mtgdb/printing/renderer.py`
  and `service.py`, its PRN-001 to PRN-008, read only): US Letter, cards 2.5 x 3.5 in, a 3 x 3 grid of nine per page
  centered, the 0.04 in cutting gap, rounded hairline borders, pictures never stretched (aspect kept), main deck before
  sideboard, copies expanded, each face its own proxy, each exact printing's own picture.
- **No new library** (no software downloads): write the small PDF writer the job needs in Kotlin (pages, images,
  rounded rectangle paths). Pictures go in without losing quality (decoded pixels, Flate-compressed, transparent
  corners on white), as ReportLab does for the Windows app; say the PDF's size for the Rakdos Goblins deck.
- **Pictures** come from Scryfall's PNG of each printing and face, through the server's existing Scryfall client and
  pace, cached by exact printing; a cached file older than Scryfall's image stamp is fetched again (PRN-006). A file
  that fails to read as a PNG is fetched once more, then the card is named in the window as not fetched.
- **One print job per player at a time**; Cancel stops it and removes its partial files (PRN-003, PRN-008); the PDF is
  only offered once complete. The fetched PNGs and finished PDFs go in the server's daily clean-up.
- **The picked printing** goes through the working deck's own save (Deck Builder) or the Depot deck's own printing
  change (Deck Depot) with no new version and no record restart (Decision 155 narrows Decision 140 Q7).

## Checks

- **The PDF measured from the file** (as the Windows app's renderer tests do): for the fixed Rakdos Goblins deck, 8
  pages, 72 card places, each 180 x 252 points, the 3 x 3 grid's positions and gaps in points, both faces of Fell the
  Profane, the two Goblin tokens filling page 8; unticking Sideboard and Brought with the deck gives 7 pages; a deck of
  9 gives 1 page; no picture is stretched. Port the Windows app's renderer and service tests.
- **The record kept:** a printing picked from Deck Depot leaves the deck's version and its wins and losses unchanged.
- **Browser test, real clicks**, at 1920 x 1080 and 1920 x 947, with Scryfall stood in for by the test (no test touches
  Scryfall): Print proxies from the Deck Builder and from Deck Depot; the ticks recount the pages; a seeded printing
  with no picture shows the red block and one click clears it; Make the PDF shows the two steps, then Download PDF
  gives a PDF with the right page count; Cancel mid-way leaves no PDF. It seeds its own cards and cleans up, so it
  passes on CI's stack without the full card list.
- **Screenshots** at 1920 x 1080 into `local/notes/p0279-shots/`, compared by eye with the canvas: print-window,
  no-picture-block, progress, ready, deck-depot-header-button, and the first page of the PDF.

## Not in this step

Paper sizes, bleed, cut lines or gap choices (the Windows app has none); a number per card (Q2 C was not picked).

## Departures (as built)

- **"9 cards a page" and "has 2 faces, so its 2 copies print 4"**: digits, not number words, as the wording check asks
  of player text. The sizes read "2.5 × 3.5 in".
- **The PDF for the real Rakdos Goblins deck is 27.1 MB** (8 pages, 72 places, 21 pictures; stack E, real Scryfall
  PNGs). Pictures go in lossless as the spec says, so the size is the PNGs' own; each card picture sits in its 180 x 252
  point place, aspect kept (Scryfall's 745 x 1040 gives 180 x 251.3, centered).
- **Brought with the deck counts the whole deck's makers, sideboard included** (Rakdos Goblins: 4 Goblins from Krenko,
  3 from Goblin Rabblemaster, who is in the sideboard), as spec 0275's list does. Only tokens and Role sheets are
  printed from that list; the page fill deals them in turn and never adds a page.
- **The ready line names what went in** ("8 pages, 72 cards: 62 main deck, 3 sideboard, 7 tokens. Kept until
  tomorrow's clean-up.") and any picture that could not be fetched, by name, so Pat knows before printing.
- **The pictures to get show from the start** ("0 of 21 pictures"), before the first one arrives.
- **A card with no pictured printing at all** gets its block with "no printing of it has a picture yet" and is left out
  of this PDF, named in the footer; the PDF can still be made.
- **The Depot pick is its own route** (`PUT /api/print/decks/{deckId}/printing`): the deck's printing, art crops and
  pictures change in place under a row lock, its version and record untouched. A non-owner's pick ("used for this PDF
  only") cannot happen until Gate A opens Deck Depot to other players' shared decks for printing; the window handles
  the answer already.
- **`/api/print` is a guarded route** (signed in; administrators only until Gate A, in the routes), AGENTS CARD-004.
- **No test touches Scryfall**: the server takes a stand-in Scryfall address in tests only (`PROXIC_TEST_SCRYFALL_URL`,
  set by `docker-compose.ci.yml` and `ci/local-stack.sh` when the card list is off, checked by
  `scripts/check-test-switch.py`); the browser test serves the pictures itself. With it unset, only https Scryfall is
  fetched.
- **The mini sheets** draw each place as a colored block with no cutting gap; the real gap is in the PDF.
- **No software index row**: no library was added (the PDF writer is `server/.../deck/print/ProxyPdf.kt`).
