# The trample-walkers test deck

A legal 60-card Open Format deck for spec 0162's real-click game
(`frontend/e2e/match-trample-walkers.spec.ts`).

```text
Trample Walkers Test Deck.txt   23 Forest, 23 Swamp
                                4 Ornithopter: three cast first make Thrasta cost {1}{G}{G}
                                2 Thrasta, Tempest's Roar: 7/7 trample, haste, trample over planeswalkers
                                4 Liliana of the Veil: the planeswalker attacked (3 loyalty)
                                4 Grizzly Bears: the blocker
```

Both seats bring it; spec 0098's test deal gives the host Forests, three
Ornithopters and Thrasta, and the guest Swamps, a Forest, two Lilianas and
a Grizzly Bears. CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/trample-walkers-deck.zip" protocol/fixtures/trample-walkers-deck
