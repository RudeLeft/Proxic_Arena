# The plate-rules test deck

A legal 60-card Open Format deck for spec 0252's real-click game
(`frontend/e2e/match-plate-rules.spec.ts`): one card for each rule on a
player, Relentless Assault for "Extra combat next", Curse of Opulence for the
Curse's light, and three Disenchants to end the ones that stay.

Both seats bring it; spec 0098's test deal gives the host the cards in the
order they are played, with its lands on the battlefield. The guest holds
lands only. CI builds it from `ci/tests/decks.json`; locally:

    node ci/tests/ci-decks.mjs --only plate-rules-deck.zip
