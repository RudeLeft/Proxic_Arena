# The Next label test deck

A legal 60-card Open Format deck for spec 0256's real-click game.

```text
Next Label Test Deck.txt   20 Island, 12 Swamp
                           4 each Minamo, Okina and Shinka: long names to aim at
                           4 Sol Ring: a mana left floating
                           4 Early Frost: up to three target lands
                           4 Faerie Macabre: two targets in a graveyard, and a cast you can't pay for
                           4 Grizzly Bears
```

Both seats bring it. Used by `frontend/e2e/match-next-label.spec.ts`. CI
builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/next-label-deck.zip" protocol/fixtures/next-label-deck
