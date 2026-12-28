# A sideboard nothing uses (spec 0215)

Sent by `frontend/e2e/match-sideboard.spec.ts` to see "Leave them out" (Phase 12 Decision 90):
nothing in this deck reaches outside the game and the sideboard holds no companion, so Arena
keeps no sideboard (no lines, no pictures) and answers the send with the note
"Sideboard left out: nothing in this deck uses it."

```text
Sideboard Unused Deck.txt  60 cards: 28 Mountain, 28 Plains, four Shock
// Sideboard               2 cards: Lava Axe, Flame Slash (left out)
```

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/sideboard-unused-deck.zip" protocol/fixtures/sideboard-unused-deck`.
