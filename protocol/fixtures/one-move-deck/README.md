# The one-move test deck

A legal 64-card Open Format deck for spec 0243's real-click games
(`frontend/e2e/match-one-move.spec.ts`).

```text
One Move Test Deck.txt   4 Polluted Delta: "Pay 1 life and sacrifice Polluted Delta?", one window
                         4 Yawgmoth, Thran Physician, 4 Storm Crow: one question that pays both parts
                         4 Zilortha, Strength Incarnate, 4 Ancient Carp, 4 Lightning Bolt: "7/3 7 to kill"
                         4 Plea for Power, 4 Ballot Broker, 4 Illusion of Choice: whose vote, and extra votes
                         28 basic lands
```

Both seats bring it; spec 0098's test deal and spec 0195's battlefield give
the host its cards. CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/one-move-deck.zip" protocol/fixtures/one-move-deck
