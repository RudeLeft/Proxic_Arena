# The Gate 9 batch 5 third deck: cards that reach outside the game

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/phase12/recipes/groups-5.json`) marked `"fixture": "groups-5c"`: the four groups Phase 12
Decision 88 rules on with spec 0214 (a card that reaches outside the game and finds nothing says
so), ZM:Sideboard>Hand, ZM:Sideboard>Library, ZM:Sideboard>Exile and ZM:Hand>Sideboard.

```text
Groups 5c Deck.txt  60 cards: 52 basic lands (12 Forest, 12 Island, 14 Mountain, 14 Plains),
                    Burning Wish, Research // Development, Mountain Mover, Wizened Arbiter,
                    two Grizzly Bears and two Opt
```

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy). Open Format: 60-100 cards, at most 4
of a card that is not a basic land, no sideboard.

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/groups-5c-deck.zip" protocol/fixtures/groups-5c`.
