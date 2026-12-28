# The card-words test deck

A legal 60-card Open Format deck for spec 0220's real game
(`frontend/e2e/match-card-words.spec.ts`; Phase 12 Decision 95 S1-S4).

```text
Card Words Test Deck.txt   28 Plains
                           4 Knight of Grace      hexproof from black
                           4 Beloved Chaplain     protection from creatures
                           4 Tel-Jilad Chosen     protection from artifacts
                           4 Progenitus           protection from everything
                           4 Llanowar Elves       sent with NO picture
                           4 Drudge Skeletons     regeneration shields
                           4 Mountain Mover       sent with NO picture (spec 0227:
                                                  long words, cut with "…")
                           4 Doomskar             foretold (spec 0227: the fan's eye)
```

Both seats bring it; spec 0195's test deal puts the six creatures, Mountain
Mover and two Plains on the host's battlefield before turn 1, and Doomskar in
the host's hand to foretell (spec 0227). Llanowar Elves and Mountain Mover have no picture
in the package (`--no-picture=`), so the game shows their words in the picture's
place; every other card has its placeholder picture and shows none.

CI builds the package with `scripts/decks/make-ci-deck.mjs`; locally:

    node scripts/decks/make-ci-deck.mjs "Test Deck/card-words-deck.zip" protocol/fixtures/card-words-deck "--no-picture=Llanowar Elves" "--no-picture=Mountain Mover"
