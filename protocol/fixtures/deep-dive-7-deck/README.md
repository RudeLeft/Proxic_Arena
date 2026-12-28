# The deep dive 7 test deck

A legal 60-card Open Format deck for spec 0264's real-click game (deep dive 7
fixes, Decision 131).

```text
Deep Dive 7 Test Deck.txt   16 Island, 10 Swamp, 10 Mountain
                            item 1:  4 Saw It Coming (foretold, then cast
                                     from exile at a Lightning Bolt)
                            item 2:  4 Demonic Tutor (the search tray beside
                                     the stack)
                            item 3:  4 Brainstorm (the put-back and its order)
                            5b:      4 Thoughtseize (the hand choice's act line)
                            spare:   4 Lightning Bolt, 4 Opt
```

Used by `frontend/e2e/match-deep-dive-7.spec.ts`. CI builds the package with
`scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/deep-dive-7-deck.zip" protocol/fixtures/deep-dive-7-deck
