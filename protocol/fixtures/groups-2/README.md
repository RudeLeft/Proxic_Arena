# The Gate 9 batch 2 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=2` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 2 recipe (`scripts/phase12/recipes/groups-2.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in it: the deal takes the named cards from the deck.

```text
Groups 2 Deck.txt   52 Forest, 4 Grizzly Bears, 4 Giant Growth
```

Holds the Batch 0 sample TGT-PERM-1 (Giant Growth on Grizzly Bears); the batch adds its own cards.
Open Format: 60-100 cards, at most 4 of a card that is not a basic land; a batch whose cards will
not fit one deck splits it (a second fixture, or a guest deck).

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/groups-2-deck.zip" protocol/fixtures/groups-2`.
