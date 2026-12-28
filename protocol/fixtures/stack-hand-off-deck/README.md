# The stack hand-off test deck

A legal 64-card Open Format deck for spec 0174's real-click game
(F-0174-F).

```text
Stack Hand-off Test Deck.txt  24 Mountain, 24 Island
                              4 Shock: the host's spell at the guest's Raging Goblin
                              4 Counterspell: the guest's answer at Shock
                              4 Abrade: the host's modal spell (choose one)
                              4 Raging Goblin: the guest's creature both spells aim at
```

Both seats bring it; spec 0098's test deal gives each seat its cards,
whoever goes first. Used by `frontend/e2e/match-stack-hand-off.spec.ts`,
`match-cast-moves.spec.ts`, `match-mana-take-back.spec.ts`,
`match-mode-cancel.spec.ts` and `match-stack-read.spec.ts`.
CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/stack-hand-off-deck.zip" protocol/fixtures/stack-hand-off-deck
