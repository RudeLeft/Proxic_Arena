# The pages test deck

A legal 60-card Open Format deck for spec 0114's real-click test of the
player pages' words (F-0114-F).

```text
Pages Test Deck.txt   56 Mountain
                      4 Lightning Bolt
```

Three packages are built from it:

- `Test Deck/pages-deck.zip`, as is: imported, then given a fifth Lightning
  Bolt in the database (with `PROXIC_E2E_CONTAINER`), so the lobby refuses it
  with W2-105's one sentence, "Open Format allows at most 4 copies of
  "Lightning Bolt". This deck has 5." (an import refuses five copies
  itself, so no package can carry them into a room).
- `Test Deck/pages-bad-picture-deck.zip`, with Lightning Bolt's picture made
  a few bytes of text: the import refuses it with W2-086 / W2-087's words,
  "The picture for Lightning Bolt is not a WebP file." (spec 0165; "... not a
  PNG, JPEG or WebP file." before).
- `Test Deck/pages-old-pictures-deck.zip` (spec 0165), with PNG pictures as
  Deck Builders before 1.4.8 sent them: sent to `POST /api/decks/import`, it is
  refused whole with the one sentence "This deck's pictures are in an older
  format that Proxic Arena no longer takes. Update Proxic Deck Builder to 1.4.9
  or later, then send the deck again." (`OLD_PICTURE_FORMAT`).

Used by `frontend/e2e/match-wording-pages.spec.ts`. CI builds all three with
`scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/pages-deck.zip" protocol/fixtures/pages-deck
    node scripts/decks/make-ci-deck.mjs "Test Deck/pages-bad-picture-deck.zip" protocol/fixtures/pages-deck "--not-a-picture=Lightning Bolt"
    node scripts/decks/make-ci-deck.mjs "Test Deck/pages-old-pictures-deck.zip" protocol/fixtures/pages-deck --old-pictures
