# The stack leave test deck

A legal 60-card Open Format deck for spec 0184's real-click game
(leaving the stack, and an ability paid like a spell).

```text
Stack Leave Test Deck.txt  22 Mountain, 22 Island
                           4 Shock: the host's spell at the guest's Raging Goblin (resolves)
                           4 Counterspell: the guest's answer at the host's Raging Goblin (countered)
                           4 Raging Goblin: the creature that lands, and the one equipped
                           4 Bonesplitter: the host's Equip {1}, paid like a spell
```

Both seats bring it; spec 0098's test deal gives each seat its cards,
whoever goes first. Used by `frontend/e2e/match-stack-leave.spec.ts`.
CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/stack-leave-deck.zip" protocol/fixtures/stack-leave-deck
