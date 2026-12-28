# The deck of the last 24 cards (Gate 9)

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the recipes marked
`"fixture": "groups-4b"` in `scripts/card-groups/recipes/groups-1.json`,
`groups-4.json` and `groups-5.json`: the
behaviour groups made from the 24 cards the register had as unknown (Phase 12 Decision 8). The
same cards are played without a browser by `scripts/lab/check-worked-cards.py`.

```text
Groups 4b Deck.txt  66 cards: 28 basic lands (8 Forest, 6 Island, 2 Mountain, 8 Plains, 4 Swamp)
                    and 38 others (four Storm Crow, one of each other), and a sideboard of four
                    for the cards that look outside the game
```

Open Format: 60-100 cards, at most 4 of a card that is not a basic land, a sideboard of up to 15.

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-4b-deck.zip" protocol/fixtures/groups-4b`.
