# Card list test files (AGENTS CARD-001, CARD-002)

- `default-cards-slice.json.gz` -- 2,081 printings in the shape of Scryfall's
  `default_cards` bulk file, cut from the Windows Deck Builder's own card
  library (`Proxic_Deck_Builder/mtgdb/data/cards.db`, Scryfall's file of
  2026-10-02, read only): 25 of every layout, the odd cases (B.F.M., accented
  names, other languages, crossover sets, hybrid / Phyrexian / X costs, back
  faces, colour indicators, `*` power, no picture) and a spread of the rest.
  Card text, no pictures.
- `expected-derived.json.gz` -- every worked-out search field for those
  printings, computed by the Windows Deck Builder's own importer
  (`mtgdb.database.bulk_import._extract_row`) from the same objects, and
  its counts of cards, tokens, emblems and art series. `CardRowTest` and
  `CardListUpdateTest` compare Arena's answers with these.
- `catalogs.json` -- Scryfall's eleven catalogs as that library kept them.
- `rules-page.html`, `rules.txt` -- hand-made stand-ins for Wizards' rules
  page and the Comprehensive Rules TXT: only the lines the list reads.
- `deck-rules-pool.json` -- three cards in the shape of the card pool, for
  `CardSearchTest`.

`ScryfallStandIn` serves these files, so the tests give the same answer every
run. That is a test-design choice, not a ban (Decision 145, AGENTS CARD-002).
