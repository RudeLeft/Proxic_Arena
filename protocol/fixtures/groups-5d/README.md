# The Gate 9 batch 5 fourth deck: a Contraption deck and an Attraction deck

The deck both seats bring to `frontend/e2e/match-groups.spec.ts` for the batch 5 recipes
(`scripts/card-groups/recipes/groups-5.json`) marked `"fixture": "groups-5d"`: the Un-set groups whose
browser shots needed a Contraption or an Attraction deck (the Canvas 36 tool gaps, Phase 12
Decision 88): MECH:AdvanceCrank, MECH:AssembleContraption, MECH:OpenAttraction and
MECH:ClaimThePrize.

```text
Groups 5d Deck.txt  60 main-deck cards: 28 Mountain, 28 Swamp, Wrench-Rigger,
                    Clock of DOOOOOOOOOOOOM!, Steamflogger Boss, Step Right Up;
                    15 Contraptions, one of each (Goblin Slingshot and 14 others);
                    10 Attractions, one of each (Pick-a-Beeble and 9 others)
```

Open Format (Phase 8 Amendment 3): Contraptions and Attractions sit outside the 60-100, at least
15 Contraptions or 10 Attractions, one copy of each. The game shuffles them into their own decks,
so which Contraption is assembled or which Attraction is opened is the shuffle's choice; the Lab's
recipes keep their own 15 Goblin Slingshots, 10 Pick-a-Beebles, or (MECH:ClaimThePrize) ten different
Attractions (a Lab deal is not a legal deck).

CI builds the package with `scripts/decks/make-ci-deck.mjs "Test Deck/groups-5d-deck.zip" protocol/fixtures/groups-5d`.
