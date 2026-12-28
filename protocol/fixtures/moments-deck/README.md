# The moments test deck

A legal 60-card Open Format deck for Phase 11 P11-B6's real-click game
(`frontend/e2e/match-moments.spec.ts`): the moments no browser game had
clicked before.

```text
Moments Test Deck.txt   12 Forest, 12 Swamp, 12 Plains
                        4 Ranger Class: a Class, cast and levelled
                        4 Deadly Dispute: a creature sacrificed, a Treasure made
                        4 Palace Jailer: the monarch, and the creature it exiles
                        4 Lingering Souls: cast again from the graveyard (flashback)
                        4 Smitten Swordmaster: Curry Favor, then the Knight cast from exile
                        4 Grizzly Bears: the guest's creatures
```

Both seats bring it; spec 0098's test deal gives the host what each moment
needs and the guest lands and Grizzly Bears. CI builds the package with
`scripts/decks/make-ci-deck.mjs`:

    node scripts/decks/make-ci-deck.mjs "Test Deck/moments-deck.zip" protocol/fixtures/moments-deck
