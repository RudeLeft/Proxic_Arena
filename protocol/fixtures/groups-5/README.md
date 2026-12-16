# The Gate 9 batch 5 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=5` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 5 recipe (`scripts/phase12/recipes/groups-5.json`) with no `fixture` deals --
to the hand, the top or the battlefield (spec 0195) -- must be in it: the deal takes the named
cards from the deck.

```text
Groups 5 Deck.txt   91 cards: 26 basic lands (6 Forest, 5 Island, 4 Mountain, 7 Plains, 4 Swamp)
                    and one of each of the 65 other cards those recipes deal
```

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy).
Open Format: 60-100 cards, at most 4 of a card that is not a basic land. Batch 5's cards do not fit
one deck: the recipes marked `"fixture": "groups-5b"` (every ZMALL group, and the command-zone
moves) bring `protocol/fixtures/groups-5b` instead; the wish groups (spec 0214) bring `groups-5c`, the
Contraption and Attraction groups `groups-5d`, and the Random Encounter and Cantankerous Keepers
groups `groups-5e` (MECH-PLUMBING brings batch 4's `groups-4`).

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/groups-5-deck.zip" protocol/fixtures/groups-5`.
