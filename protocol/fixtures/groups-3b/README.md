# The card-group batch 3 deck, part b

Part b of batch 3's deck (see `../groups-3/README.md` for why there are two): 60 cards, 37 names,
for these 24 recipes of `scripts/card-groups/recipes/groups-3.json`:

```text
EF-DEBUFF EF-TEXT EF-PERPETUAL EF-TRANSFORM EF-FLIP EF-FACE-UP EF-FACE-DOWN EF-MELD EF-CONTROL
EF-CONTROL-PLAYER EF-ATTACH EF-TURNS EF-COMBAT-CHANGE EF-MUST-BLOCK EF-MANA-FIXED EF-MANA-CHOICE
EF-MANA-OTHER EF-GAME-END EF-RESTART EF-MONARCH EF-INITIATIVE EF-RING EF-DAYNIGHT EF-VENTURE
```

Every other batch 3 recipe plays with part a, but EF-SPEED, which brings `groups-lasting`. Not built on CI (the shots are local); build it with
`node scripts/decks/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" <folder>/groups-3-pictures.zip protocol/fixtures/groups-3b`,
and the same again as `<folder>/groups-3b-pictures.zip` for EF-COMBAT-CHANGE, the one recipe that
names `groups-3b` as its `fixture`.
