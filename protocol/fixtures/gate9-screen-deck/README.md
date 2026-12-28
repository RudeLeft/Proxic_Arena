# The gate 9 screen test deck

A legal 60-card Open Format deck for spec 0239's real-click game
(`frontend/e2e/match-gate9-screen.spec.ts`).

```text
Gate 9 Screen Test Deck.txt   18 Island, 22 Forest
                              4 Ponder: one Done that answers 2 questions (the order), and 2 known cards on top
                              4 Invasion of Zendikar: a Siege, attacked by the player who cast it
                              4 Grizzly Bears: the attacker
                              4 Bribery: a search of the other player's library
                              4 Fact or Fiction: 2 piles, told in the card's own words
```

Both seats bring it; spec 0098's test deal and spec 0195's battlefield give
the host its cards. CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/gate9-screen-deck.zip" protocol/fixtures/gate9-screen-deck
