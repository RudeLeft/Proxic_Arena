# The player-sigils test deck

A legal 60-card Open Format deck for spec 0185's real-click game
(`frontend/e2e/match-player-sigils.spec.ts`): the plate's player sigils.

```text
Player Sigils Test Deck.txt   48 Plains
                              4 Leyline of Sanctity
                              4 Angel's Grace
                              4 Teferi's Protection
```

Both seats bring it; spec 0098's test deal gives the host Leyline of
Sanctity in the opening hand (begun on the battlefield: "can't be
targeted"), Angel's Grace ("can't lose", until end of turn) and Teferi's
Protection ("life can't change" until the host's next turn, and protection
from everything). The guest holds Plains only.

CI builds the package with `scripts/decks/make-ci-deck.mjs`, which generates
placeholder art; locally:

    node scripts/decks/make-ci-deck.mjs "Test Deck/player-sigils-deck.zip" protocol/fixtures/player-sigils-deck
