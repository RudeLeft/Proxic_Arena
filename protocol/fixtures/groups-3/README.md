# The Gate 9 batch 3 decks (part a)

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=3` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 3 recipe (`scripts/phase12/recipes/groups-3.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in the deck that recipe is played with: the deal takes
the named cards from the deck.

Batch 3's 75 recipes name 86 different cards (a 76th, EF-SPEED, came with spec 0213 and brings
`groups-0213`), more than one Open Format deck holds (60-100 cards, at
most 4 of a card that is not a basic land), so the batch is split in two:

```text
groups-3/   Groups 3 Deck.txt    92 cards, 61 names: the first 48 recipes (EF-DRAW ... EF-PUMP)
groups-3b/  Groups 3b Deck.txt   60 cards, 41 names: the other 27 (EF-PHASE-OUT ... EF-VENTURE)
```

Each deck holds, for each name, the most any one recipe deals to one seat (both seats bring the same
deck), and at least four of each basic land it uses. Which recipe goes with which deck is the
recipe's place in `groups-3.json`: part a's recipes are listed in `groups-3b/README.md` as the
complement of part b's.

CI builds part a with `scripts/make-ci-deck.mjs "Test Deck/groups-3-deck.zip" protocol/fixtures/groups-3`.
The shots are local: build each part (with `--pictures`, docs/testing/GATE_9_REAL_PICTURES.md) as
`groups-3-pictures.zip` in its own folder, and play the part's recipes with `PROXIC_GROUP_ONLY`.
The host keeps a deck by its package name, so delete the host's `groups-3-pictures` deck between
the two parts.
