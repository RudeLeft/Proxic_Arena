# The Gate 9 batch 4 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=4` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 4 recipe (`scripts/card-groups/recipes/groups-4.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in it: the deal takes the named cards from the deck.

```text
Groups 4 Deck.txt   97 cards: 18 basic lands (7 Forest, 4 Mountain, 3 Swamp, 2 Island, 2 Plains)
                    and one of each of the 78 other cards the 65 recipes deal (two Bruvac)
```

Those 65 were the batch when the deck was made. Since spec 0237 DUR-PERMANENT brings `groups-lasting`
(its Mind Bend is still here), and the eight recipes added since bring their own decks (`"fixture"`).

Each card appears as many times as one seat's deal in one recipe names it (both seats bring this
deck, and a deal takes its cards from the seat's own copy). The recipes' lands were chosen so the
whole batch fits one Open Format deck (100 cards at most).
Open Format: 60-100 cards, at most 4 of a card that is not a basic land; a batch whose cards will
not fit one deck splits it (a second fixture, or a guest deck).

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-4-deck.zip" protocol/fixtures/groups-4`.
