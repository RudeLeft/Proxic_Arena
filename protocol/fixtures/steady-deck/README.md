# The steady deck (spec 0256)

The deck both seats bring to `frontend/e2e/match-battlefield-steady.spec.ts`
(`docs/features/0256-battlefield-check.md`): enough different artifacts and lands to fill a row,
three Prodigal Sorcerers that pile, flyers, and a trampling Craw Giant that two creatures block.
Both seats are dealt their cards, so every game plays the same.

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/steady-deck.zip" protocol/fixtures/steady-deck`.
