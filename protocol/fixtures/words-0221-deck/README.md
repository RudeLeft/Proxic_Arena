# The words test deck (spec 0221)

A legal 60-card Open Format deck for the two spec 0221 changes a player sees most: the attack
refusal that names the card and the rule (Mogg Flunkies attacking alone), and a yes-or-no in our
sentence for its kind (Consecrated Sphinx's "you may draw two cards": "Draw 2 Cards?", with
"Draw 2 Cards" / "Don't Draw"; digits since spec 0232).

```text
Words 0221 Test Deck.txt   20 Mountain, 20 Island
                           4 Mogg Flunkies, 4 Consecrated Sphinx
                           4 Raging Goblin, 4 Goblin Piker, 4 Opt
```

Dealt (spec 0098): the host begins with Mogg Flunkies and Consecrated Sphinx on the battlefield.
Used by `frontend/e2e/match-words-0221.spec.ts`. Locally:

    node scripts/decks/make-ci-deck.mjs "Test Deck/words-0221-deck.zip" protocol/fixtures/words-0221-deck
