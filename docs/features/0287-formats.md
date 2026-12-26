# 0287 — The formats (Phase 13, P13-14)

**Status:** Built, released in 1.131.0 (2026-12-25). Approved (Decision 164, 2026-12-25), under the locked Phase 13 paper (Decision 143), "Step 14". The
canvas is `local/notes/canvases/canvas-87-formats/index.html`.

*(2026-12-26, a documentation check: button words follow spec 0290's capitals since 1.135.0.)*

## What players see

Pat builds a Commander deck in Arena to play at the shop on Friday. Every game in Arena is still Open Format.

- **Under the deck's name**: "For any format" opens the list of formats; Pat picks Commander. It is kept with the deck,
  and a copy has it too.
- **Search follows the deck**: Format, under Card name, says "Commander, as this deck". Another can be picked for a
  search; opening the deck again sets Commander again. Each format has its count, and one with no card is greyed.
- **Under a picked format**: Can be played, Banned, Only one allowed. With Commander, Game Changers too: Any, None, Only.
- **"Commander check"**, a folded bar at the bottom of the deck: "3 to fix", or a green tick. A click says what:
  "The deck has 97 cards. Commander needs exactly 100, your commander included." Under it, the deck's Game Changers by
  name. A deck for any format has no such bar, and nothing here stops Put in Deck Depot.
- **Download** asks which file: a plain list (.TXT), or every card's details (.JSON) for other programs.

## How it works

- `V058__working_deck_format.sql` and `DeckFormats.kt`: a working deck's format, and the cards' details for the file.
- `Formats.kt`: the formats' names and order. The search file (format 2) holds each distinct set of statuses once
  and every printing points at one, so the counts are quick.
- `FormatCheck.kt`: the check; `frontend/src/search/engine.ts`: the filters; `decklists.ts` `deckToJson`: the file.
- `scripts/search-windows-expected.py` asks the Windows app 38 searches by format and Game Changer as well;
  `windows.test.ts` holds Arena to the same cards and counts.

## The Windows app's rules

| Rule | Here |
|---|---|
| SRCH-038 the filter's state: Playable, Banned, Restricted; no format offered that finds nothing | the three choices; a format with a count of 0 is greyed. `windows.test.ts`, `engine.test.ts` |
| SRCH-038, DECK-004 one readable name for a format everywhere | `Formats.kt` alone |
| DECK-004 deck size, sideboard, copies, banned, restricted, not legal, no status known | `FormatCheck.kt`, `WorkingDeckCheckTest`. A format whose deck rules are not known has only its cards checked, and says so |
| DECK-004 a commander's colors are not checked | the same, as the canvas says |
| Export JSON | the same names, with everything the card list keeps of a card. `decklists0278.test.tsx`; the page's own test in `deck-builder-0274.spec.ts` |
| The Game Changer choice among Product / status | its own line, for Commander only (Q3) |
