# The Gate 9 batch 1 second deck

The browser half of four batch 1 recipes cannot use the main deck (`../groups-1/`):

- BASE-ATTRACTION and BASE-CONTRAPTION need an Attraction deck and a Contraption deck, and Open
  Format refuses an Attraction deck of fewer than ten Attractions or a Contraption deck of fewer
  than fifteen Contraptions ("..., or none"), more than the main deck has room for; both decks
  take one copy of each card.
- KW-ONE-OFF's Panglacial Wurm, anywhere in a library, makes every search of that library ask
  "Do you want to play Panglacial Wurm?", which the other recipes' searches (Invasion of
  Zendikar, Evolving Wilds...) do not expect. So the Wurm, and the Evolving Wilds that finds
  it, live here.
- Skanos, Dragon Vassal and two Plains, for FACE-SPECIALIZE (spec 0199: Specialize asks its
  colour; White discards a Plains, Black finds no card of its colour and is taken back).

```text
Groups 1 Second Deck.txt   61 main (20 Forest, 16 Mountain, 18 Island, 2 Plains, Coming Attraction,
                           Wrench-Rigger, Panglacial Wurm, Evolving Wilds, Skanos), ten different
                           Attractions (Clown Extruder among them) and fifteen different
                           Contraptions (Dispatch Dispensary among them)
```

The Attraction a player opens and the Contraption a Rigger assembles are the top of a shuffled
deck: the shot shows whichever came up. The Lab half does not read this file (a recipe's deal
names its own cards).

Built locally only, as `groups-1-pictures.zip` in a folder of its own (the spec takes the package
by that name, `docs/build-and-test/GATE_9_REAL_PICTURES.md`), after the stack's deck of that name is
removed: a stack reuses a deck it already holds by name.
