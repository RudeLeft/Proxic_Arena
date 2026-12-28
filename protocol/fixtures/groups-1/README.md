# The Gate 9 batch 1 deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` with
`PROXIC_GROUP_BATCH=1` (Phase 12 Gate 9, `local/notes/phase-12/gate-9/GROUP_VERIFICATION_PLAN.md`).
Every card a batch 1 recipe (`scripts/card-groups/recipes/groups-1.json`) deals -- to the hand, the
top or the battlefield (spec 0195) -- must be in it: the deal takes the named cards from the deck.

```text
Groups 1 Deck.txt   99 cards: every card batch 1's recipes deal, as many as one seat's deal
                    names at most, with 20 basics (4 Forest, 4 Island, 3 Mountain, 6 Plains,
                    3 Swamp)
```

BASE-ATTRACTION, BASE-CONTRAPTION, KW-ONE-OFF and FACE-SPECIALIZE are shot with
`../groups-1-second/` instead (an Attraction or Contraption deck too small to be legal; Panglacial
Wurm asking at every library search; Skanos, Dragon Vassal, which this deck does not hold).

It fits under 100 because the recipes' land deals were mixed (a Room paid with five Plains and three Forests, its two doors needing three white,
ten permanents of four basics for Ascend) so the whole batch fits one deck. A recipe that
deals more of a card than the deck holds fails at the deal (`LabDeal.problem`).
Open Format: 60-100 cards, at most 4 of a card that is not a basic land; a batch whose cards will
not fit one deck splits it (a second fixture, or a guest deck).

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-1-deck.zip" protocol/fixtures/groups-1`.
