# The halves test deck

A legal 60-card Open Format deck for a real game
(`frontend/e2e/match-halves.spec.ts`; `picture-words.spec.ts` uses it too).

```text
Halves Test Deck.txt   24 Mountain
                       12 Island
                        4 Bonecrusher Giant    an adventure: Stomp on the stack
                        4 Fire // Ice          a split card: Ice on the stack
                        4 Akki Lavarunner      a flip card: Tok-Tok, Volcano Born
                        4 Blazing Firesinger   a prepare card: Seething Song
                        4 Hill Giant           the guest's target
                        4 Raging Goblin        filler
```

CI builds it with `--no-picture=Ice`, so each two-part card has the picture of its
first part only: one for Bonecrusher Giant, one for Fire
// Ice under its first half "Fire", one for Akki Lavarunner (none for Tok-Tok)
and one for Blazing Firesinger (none for Seething Song):

    node scripts/decks/make-ci-deck.mjs "Test Deck/halves-deck.zip" protocol/fixtures/halves-deck "--no-picture=Ice"
