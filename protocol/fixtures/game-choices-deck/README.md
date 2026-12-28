# The game choices test deck

A legal 90-card Open Format deck for spec 0245's real-click games
(`frontend/e2e/match-game-choices.spec.ts`).

```text
Game Choices Test Deck.txt    20 Island, 14 Plains, 12 Mountain, 6 Swamp, 4 Forest
                              Guttersnipe, Chrome Host Seedshark: 2 triggers for every spell, so 6 spells are 18 on the stack
                              Teferi's Protection, Opt, Brainstorm, Fog, Renewed Faith, Think Twice: those 6 spells
                              Counterspell: aimed at the one at the bottom, which has to be rolled to
                              Peek, Battering Craghorn, Willbender: a hand that was seen, and 2 cards played face down from it
                              Fact or Fiction: piles told to the player who splits them
                              A-Cauldron Familiar: MTG Arena's rebalanced card
                              Opposition Agent, Demonic Tutor: a search somebody else controls
```

Both seats bring it; spec 0098's test deal and spec 0195's battlefield give
each its cards. CI builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/game-choices-deck.zip" protocol/fixtures/game-choices-deck
