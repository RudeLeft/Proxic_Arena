# The Gate 9 batch 5 fifth deck: creatures to mill and reveal

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/card-groups/recipes/groups-5.json`) marked `"fixture": "groups-5e"`: ZMALL:Several>Battlefield (Random
Encounter) and ZMALL:Several>Hand (Cantankerous Keepers), whose moves the groups-5b deck did not
show on screen (the Canvas 36 tool gaps, Phase 12
Decision 88).

```text
Groups 5e Deck.txt  63 cards: 8 Mountain, 8 Forest, Random Encounter, Cantankerous Keepers,
                    Game Preserve (spare), and 44 creatures, four each of 11 (five Elves among them)
```

Random Encounter shuffles before it mills four, so most of the deck is creatures; Cantankerous
Keepers mills four from the top, which its recipe deals as Llanowar Elves. Open Format: 60-100
cards, at most 4 of a card that is not a basic land.

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-5e-deck.zip" protocol/fixtures/groups-5e`.
