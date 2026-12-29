# The card-group batch 5 second deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/card-groups/recipes/groups-5.json`) marked `"fixture": "groups-5b"`: every ZMALL group but
ZMALL:Several>Battlefield and ZMALL:Several>Hand (which bring `groups-5e`), and the command-zone moves.
Batch 5's cards do not fit one Open Format deck; the rest are in `protocol/fixtures/groups-5`.

```text
Groups 5b Deck.txt  66 cards: 30 basic lands (6 Forest, 6 Island, 9 Mountain, 4 Plains, 5 Swamp)
                    and 36 other cards (two Myr Servitor): those the recipes deal, and Cantankerous
                    Keepers and Random Encounter, whose recipes bring groups-5e
```

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy).
Open Format: 60-100 cards, at most 4 of a card that is not a basic land.

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-5b-deck.zip" protocol/fixtures/groups-5b`.
