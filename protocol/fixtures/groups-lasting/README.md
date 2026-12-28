# The spec 0213 shots deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with `PROXIC_GROUP_BATCH=lasting`:
the six things Phase 12 Decision 87 shows (spec 0213, `docs/features/0213-six-more-things-shown.md`),
each played in a real game by a recipe in `scripts/card-groups/recipes/groups-lasting.json`.

```text
Groups 0213 Deck.txt  62 cards: 50 basic lands (10 of each) and the 12 other cards the recipes
                      deal: Hunt Down, Grizzly Bears, Wind Drake, Opt (must block); Davriel's
                      Withering, Hill Giant (perpetual); Mind Bend, Black Knight (a changed
                      text); Streaking Oilgorger (speed); Dryad of the Ilysian Grove, Reliquary
                      Tower (more land plays, no maximum hand size); Eon Hub (a skipped step)
```

Open Format: 60-100 cards, at most 4 of a card that is not a basic land.

The shots are local: build the package with real pictures under `local/` (never in `Test Deck/`,
docs/build-and-test/GATE_9_REAL_PICTURES.md):

```text
node scripts/decks/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" local/group-decks/groups-lasting-pictures.zip protocol/fixtures/groups-lasting
```

and play it with `PROXIC_GROUP_DECKS=<main checkout>/local/group-decks`. No CI job plays it: the
marks' machine proof is the worker's `LastingEffectsTest` and the page's `lastingEffects.test.tsx`.
