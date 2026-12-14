# The Gate 9 batch 2 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=2` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 2 recipe (`scripts/phase12/recipes/groups-2.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in it: the deal takes the named cards from the deck.

```text
Groups 2 Deck.txt   88 cards: 26 basic lands and the 62 cards the TGT, CH and TR recipes deal
```

Each card is there as many times as the one seat of one recipe that needs the most of it (two
Grizzly Bears, seven Mountains for Karn Liberated); each game is its own, so nothing adds up.
Open Format: 60-100 cards, at most 4 of a card that is not a basic land.

One recipe is not in it: TR-UNSET (Wrench-Rigger and Goblin Slingshot) names its own Lab deck with a
Contraption deck, which no browser package carries yet; it runs in the Lab only.

CI builds the package with `scripts/make-ci-deck.mjs "Test Deck/groups-2-deck.zip" protocol/fixtures/groups-2`.
