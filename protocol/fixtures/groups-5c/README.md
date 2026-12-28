# The Gate 9 batch 5 third deck: cards that reach outside the game

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/card-groups/recipes/groups-5.json`) marked `"fixture": "groups-5c"`: the four groups that
reach outside the game, ZM:Sideboard>Hand, ZM:Sideboard>Library, ZM:Sideboard>Exile and
ZM:Hand>Sideboard. Spec 0214 (Decision 88) showed them finding nothing; spec 0215 (Decision 90,
the optional sideboard) gives the deck a sideboard, so each makes its real move.

```text
Groups 5c Deck.txt  60 cards: 52 basic lands (12 Forest, 12 Island, 14 Mountain, 14 Plains),
                    Burning Wish, Research // Development, Mountain Mover, Wizened Arbiter,
                    two Grizzly Bears and two Opt
// Sideboard        5 cards: Flame Slash, Lava Axe (the sorceries Burning Wish may take),
                    Lightning Bolt (an instant it may not), a Mountain (Mountain Mover's)
                    and Swords to Plowshares (the white card Wizened Arbiter exchanges)
```

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy). Open Format: 60-100 cards, at most 4
of a card that is not a basic land; a sideboard of up to 15, kept because the deck's wishes use it.
The Lab recipes deal the same five cards to seat 1's sideboard (`"sideboard"` in each recipe).

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-5c-deck.zip" protocol/fixtures/groups-5c`.
