# The Gate 9 batch 3 decks (part a)

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=3` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 3 recipe (`scripts/card-groups/recipes/groups-3.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in the deck that recipe is played with: the deal takes
the named cards from the deck.

Batch 3's 75 recipes name 88 different cards besides basic lands (a 76th, EF-SPEED, came with spec 0213 and brings
`groups-lasting`), more than one Open Format deck holds (60-100 cards, at
most 4 of a card that is not a basic land), so the batch is split in two:

```text
groups-3/   Groups 3 Deck.txt    92 cards, 65 names: 51 recipes (EF-DRAW ... EF-PUMP-ALL, and EF-ANIMATE)
groups-3b/  Groups 3b Deck.txt   60 cards, 37 names: the other 24 (EF-DEBUFF ... EF-VENTURE, but EF-ANIMATE)
```

Each deck holds, for each name, the most any one recipe deals to one seat (both seats bring the same
deck), and at least four of each basic land it uses. Part b's recipes are listed in
`groups-3b/README.md`; every other recipe plays with part a. Of part b's, only EF-COMBAT-CHANGE
names its deck in `groups-3.json` (`"fixture": "groups-3b"`), so `match-groups.spec.ts` loads
`groups-3b-pictures.zip` (or `Test Deck/groups-3b-deck.zip`) for it; the rest load `groups-3-*`.

CI builds part a with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-3-deck.zip" protocol/fixtures/groups-3`.
The shots are local: build each part (with `--pictures`, docs/build-and-test/GATE_9_REAL_PICTURES.md) as
`groups-3-pictures.zip` in its own folder, and play the part's recipes with `PROXIC_GROUP_ONLY`.
The host keeps a deck by its package name, so delete the host's `groups-3-pictures` deck between
the two parts.
