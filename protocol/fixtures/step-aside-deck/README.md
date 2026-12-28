# The step-aside test deck

A legal 80-card Open Format deck for a real-click game
(`frontend/e2e/match-cast-step-aside.spec.ts`).

```text
Step Aside Test Deck.txt   24 Forest
                           4 each of thirteen different cheap green creatures
                           (Llanowar Elves last): a creature line long enough
                           to reach the stack column, so the Elves stand under
                           the card being cast at the stack spot
                           4 Craw Wurm: the spell paid with them
```

The card being cast waits at the stack's next slot, over only the
right-hand end of a line, and identical cards stack, so the line needs that many different creatures.
Both seats bring it; the test deal gives the host its cards. CI
builds the package with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/step-aside-deck.zip" protocol/fixtures/step-aside-deck
