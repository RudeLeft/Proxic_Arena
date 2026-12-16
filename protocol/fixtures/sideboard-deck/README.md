# The optional sideboard deck (spec 0215)

The deck both seats bring to `frontend/e2e/match-sideboard.spec.ts` (Phase 12 Decision 90,
`docs/features/0215-optional-sideboard.md`): a wish, a companion, and the sideboard they use.

```text
Sideboard Deck.txt  60 cards: 56 basic lands (20 Mountain, 20 Plains, 16 Swamp) and four
                    Burning Wish
// Sideboard        4 cards: Lurrus of the Dream-Den (a companion: every permanent card in
                    the deck has mana value 2 or less), Lava Axe and Flame Slash (the
                    sorceries Burning Wish may take) and Lightning Bolt (an instant it
                    may not)
```

Open Format: 60-100 cards, at most 4 of a card that is not a basic land; a sideboard of up to
15, kept because Burning Wish and Lurrus use it.

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/sideboard-deck.zip" protocol/fixtures/sideboard-deck`.
For the local shots, real pictures under `local/` (docs/testing/GATE_9_REAL_PICTURES.md):

```text
node scripts/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" local/group-decks/p0215/sideboard-deck.zip protocol/fixtures/sideboard-deck
```

and `PROXIC_SIDEBOARD_DECKS=<main checkout>/local/group-decks/p0215`.
