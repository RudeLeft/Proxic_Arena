# The Gate 9 batch 5 second deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/card-groups/recipes/groups-5.json`) marked `"fixture": "groups-5b"`: every ZMALL group but
ZMALL:Several>Battlefield and ZMALL:Several>Hand (which bring `groups-5e`), and the command-zone moves (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Batch 5's cards do not fit one Open Format deck; the rest are in `protocol/fixtures/groups-5`.

```text
Groups 5b Deck.txt  66 cards: 30 basic lands (6 Forest, 6 Island, 9 Mountain, 4 Plains, 5 Swamp)
                    and the 36 other cards those recipes deal (two Myr Servitor)
```

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy).
Open Format: 60-100 cards, at most 4 of a card that is not a basic land.

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-5b-deck.zip" protocol/fixtures/groups-5b`.
