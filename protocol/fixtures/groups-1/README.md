# The Gate 9 batch 1 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=1` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 1 recipe (`scripts/phase12/recipes/groups-1.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in it: the deal takes the named cards from the deck.

```text
Groups 1 Deck.txt   30 Island, 30 Forest
```

Placeholder basics until batch 1 adds its cards.
Open Format: 60-100 cards, at most 4 of a card that is not a basic land; a batch whose cards will
not fit one deck splits it (a second fixture, or a guest deck).

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/groups-1-deck.zip" protocol/fixtures/groups-1`.
