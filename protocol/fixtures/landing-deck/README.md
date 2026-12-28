# The landing test deck

Lands and creatures only: nobody ever holds an instant, so nobody can
answer a creature spell. The worker still rests the spell on the stack
first: the card flies to the stack, rests, and the creature
glides out of the stack card, drawn once.

```text
Landing Test Deck.txt   24 Forest, 36 creatures (Birds of Paradise flies; one-drops up to Craw Wurm)
```

Used by `frontend/e2e/match-cast-landing.spec.ts`, `match-cast-aside.spec.ts` and
`match-board-motion.spec.ts` (flying and summoning sickness), and
`match-damage-tray.spec.ts` and `match-reading-card.spec.ts`. CI builds the package
with `scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/landing-deck.zip" protocol/fixtures/landing-deck
