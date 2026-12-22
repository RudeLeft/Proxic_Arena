# The Gate 9 batch 3 deck, part b

Part b of batch 3's deck (see `../groups-3/README.md` for why there are two): 60 cards, 41 names,
for these 27 recipes of `scripts/phase12/recipes/groups-3.json`:

```text
EF-PHASE-OUT EF-PUMP-ALL EF-DEBUFF EF-ANIMATE EF-TEXT EF-PERPETUAL EF-TRANSFORM EF-FLIP EF-FACE-UP
EF-FACE-DOWN EF-MELD EF-CONTROL EF-CONTROL-PLAYER EF-ATTACH EF-TURNS EF-COMBAT-CHANGE EF-MUST-BLOCK
EF-MANA-FIXED EF-MANA-CHOICE EF-MANA-OTHER EF-GAME-END EF-RESTART EF-MONARCH EF-INITIATIVE EF-RING
EF-DAYNIGHT EF-VENTURE
```

Every other batch 3 recipe plays with part a, but EF-SPEED, which brings `groups-0213`. Not built on CI (the shots are local); build it with
`node scripts/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" <folder>/groups-3-pictures.zip protocol/fixtures/groups-3b`.
