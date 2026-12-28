# The sticker deck (spec 0218)

The deck both seats bring to `frontend/e2e/match-stickers.spec.ts` (Phase 12 Decision 92,
`docs/features/0218-stickers.md`): a card that uses stickers, so Arena gives the deck ten
sticker sheets at random and the game deals three of them.

```text
Stickers Deck.txt  60 cards: 56 Mountain and four _____ Goblin (when it enters, you may
                   put a name sticker on it; the word fills its blank)
```

The sheets are not in the list and not in the package: Arena gives them when the game
starts (never chosen, never counted, never a sideboard).

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/stickers-deck.zip" protocol/fixtures/stickers-deck`.
The local real-click game builds the same package into the worktree's own git-ignored
`Test Deck/`.
