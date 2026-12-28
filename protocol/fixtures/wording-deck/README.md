# The wording test deck

A legal 60-card Open Format deck for a real-click game.

```text
Wording Test Deck.txt   28 Island
                        24 Swamp
                        4 Nagging Thoughts: "Look at the top two cards of your
                          library. Put one of them into your hand and the other
                          into your graveyard." (its report window)
                        4 Weaponcraft Enthusiast: Fabricate 2, whose cost is
                          "Put 2 +1/+1 counters on Weaponcraft Enthusiast?" (its cost window)
```

Both seats bring it; the test deal gives the host Islands, Swamps,
Nagging Thoughts and Weaponcraft Enthusiast, with an Island and a Swamp as
the two cards Nagging Thoughts looks at, and the guest lands only. Used by
`frontend/e2e/match-wording.spec.ts`. CI builds the package with
`scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/wording-deck.zip" protocol/fixtures/wording-deck
