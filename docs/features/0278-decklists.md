# 0278 — Decklists in and out (Phase 13, P13-08)

**Status:** Built, released in 1.125.0 (2026-12-24; departures below). Approved to build (owner, 2026-12-24: "Keep going
unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 8 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 8 — Decklists
in and out") with **Decision 154** (the owner's picks on Canvas 80) for the look, and Decision 141 Q3 (picture-less
printings swapped, every swap listed back). The canvas is `local/notes/canvases/canvas-80-decklists/index.html`; its
"for the builder" lines give sizes and its Rakdos Goblins list is the worked example. Built on specs 0272 (working
decks), 0273 (the card file), 0274 (the page) and 0275 (the deck column, side decks). Deck Depot does not change.

*(2026-12-26, a documentation check: open to every player since spec 0282.)*

## What players see

Only administrators until Gate A.

- **From a list** (Q1 C), a button beside New deck in Your decks. It opens a window: the new deck's name (filled from
  a `// Name` first line when the list has one, else "Pasted deck"), a big list box, the **live reading** beside it,
  **Upload a .txt file**, and **Make the deck**.
  - **Pasting or typing** into the box reads the list as Pat goes (Q2 A). **Upload a .txt file**, or **dropping a .txt
    file onto the box** (Q5 B), puts the file's text in the box and reads it the same way.
  - **The live reading** (Q3 A): "56 of 60 main-deck cards found" (and the sideboard's); then, each by name, every line
    that names no card ("4 Goblin Guid: no card by this name"), every printing swapped for one with a picture ("Lightning
    Bolt (ASTX) 76s has no picture: using Lightning Bolt (PLST) CLB-187"), and every section skipped ("Maybeboard: 6
    lines not read"). Each such line is marked on its own line in the box (a red mark for no card, a gold one for a
    swap). No line is ever dropped without a word, and none is cut off: every one is named.
  - **Make the deck** makes a new working deck (Q2 A: never adds to or replaces the open one), opens it in the deck
    column, and closes the window. Lines that named nothing are left out of the deck, as the reading said. Make the deck
    is off while no line names a card.
- **Download** (Q1 C), on the open deck's Saved line, saves "<deck name>.txt" (Q4 A): a `Deck` heading and `4 Goblin
  Guide (ZEN) 126` lines (each line's picked printing), then `Sideboard` and the side decks under their headings when
  the deck has them. Pasting a downloaded file back gives the same deck, printings included.

## How it works

- **The reader is the Windows app's** (`Proxic_Deck_Builder/mtgdb/deck/io.py`, read only): every line style it reads
  (`4 Lightning Bolt`, `4x`, `[M11]`, `[M11:149]`, `(M11) 149` with `*F*` / `*E*`), the exact printing first, else one
  from the set, else the whole line as a name ("Hazmat Suit (Used)"); its headings (main, side and skipped words);
  byte-order marks and UTF-16 files. Where it differs, this spec wins: skipped sections are named (above),
  **Attractions** and **Contraptions** headings fill the deck's side decks (Decision 151 Q3), and every line that names
  nothing is named (the Windows app showed only the first 30).
- **A picture-less printing** is swapped for one with a picture: the same set if a printing there has one, else the
  newest English paper one (Decision 141 Q3).
- **In the browser, from the card file** (spec 0273), so the reading is live; reuse `POST /api/cards/lines` if it
  already resolves lines, rather than writing a second resolver. Whichever runs, the page and any server path use one
  reader.
- **The made deck is an ordinary working deck**: saved as Pat goes, checked by the deck column's warnings, sent with
  Put in Deck Depot.

## Checks

- **The Windows app's reader tests ported** (its tests that call `deck_from_text`, `read_deck_text`, `deck_to_text`)
  and passing against Arena's reader over the same card data; plus the Rakdos Goblins list from the canvas (56 of 60
  found; the Goblin Guid line named; the ASTX swap named) and a list with a Maybeboard and an Attractions section.
- **A downloaded list pasted back gives the same deck**, printings and side decks included (vitest and the browser
  test).
- **Browser test, real clicks**, at 1920 x 1080 and 1920 x 947: From a list, paste a Moxfield-style list, read the live
  reading's lines and the marks in the box, fix the typo and see the count change, Make the deck, the deck appears with
  the right printings; Upload a Moxfield-style .txt; drop a .txt onto the box; Download and read the file. It seeds its
  own cards and cleans up, so it passes on CI's stack without the full card list.
- **Screenshots** at 1920 x 1080 into `local/notes/p0278-shots/`, compared by eye with the canvas: from-a-list-window,
  live-reading-with-marks, deck-made, saved-line-download, dropped-file.

## Not in this step

The .json export (step 14); reading a list into the open deck (Q2 B and C were not picked).

## Departures (as built)

- **The one reader is the server's** (`POST /api/cards/lines`, `cards/CardLookup.kt`), as the spec allows: it already
  resolved lines from the live card list, so the page asks it 300 ms after typing stops (at once for a file) rather than
  reading the card file in the browser. It now answers each line by its place in the list, the `// Name` first line,
  every line that names no card, each skipped section with its line count, and each swap.
- **A bare line that names nothing is named** ("Not A Card Either: no card by this name"), unless it reads as a heading:
  it ends in a count in brackets or a colon ("Creatures (24)", "Lands:"). The Windows app took every such line for a
  heading without a word; the spec says no line is dropped without a word. "0 Island" asks for no copies and is left
  out, as in the Windows app.
- **A picture-less printing named by `(SET) NUMBER` is found even when it is not a card** (an Art Series card such as
  Lightning Bolt (ASTX) 76s), so it can be swapped and named; the Windows app passed such a line to the name lookup
  without a word. The swap is that set's best card printing with a picture, else the newest English paper one (the
  canvas's result, Lightning Bolt (PLST) CLB-187, on the full card list). A card with no picture on any printing keeps
  its printing (Put in Deck Depot waits for the picture, as before).
- **The name comes only from the first line**, and a format or count in brackets is left off ("// Burn (modern)" is
  Burn); the Windows app read any `// Name (format)` line. The name box starts as "Pasted deck" (the spec; the canvas
  drew it empty) and follows the list's name line until Pat types in it.
- **A name already taken** is said in the window with the free one offered ("... Try "Rakdos Goblins 2"."), and the
  deck made for it is removed; nothing is left behind.
- **New deck is the small button now**, beside From a list (both 32 high, as the canvas draws them).
- **The downloaded file** starts with the `// Name` line (the canvas's file), is UTF-8 without a byte-order mark, and
  ends its lines Windows' way (CR LF), as the Windows app's Save Deck As does on Windows; the reader takes either.
- **A dropped file that is not a .txt** says "That isn't a .txt decklist." in the window's bar (the canvas's words) and
  changes nothing.
- **Tokens and Stickers sections** are still not read, now named with their line counts like the other skipped ones.
