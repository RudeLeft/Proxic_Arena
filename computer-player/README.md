# The computer player

A seat played by the rules engine's own computer player (`docs/features/0311-computer-opponent.md`).

| Here | What it is |
|---|---|
| `src/` | Our part: the seat, its pace, and what it tells the table. Built into the Forge worker (`forge-worker/pom.xml`) |
| `levels/` | Easy and Hard. Each holds only what differs from the engine's own `Default.ai`, so an engine update improves both |
| `patches/` | Our fixes to the engine's computer player. See its README |

The computer player itself is the engine's `forge-ai`, at the commit in `forge-pin.properties`. It is never copied here
(AGENTS VEND-003): `ComputerController` extends it. A move to a new engine version brings its newer computer player with it.

- It runs inside the game's process, has no page and sends nothing, so nothing it knows reaches a player.
- It plays from what a player could see, and thinks on copies of the game in which the unseen cards are dealt again at
  random.
- It guesses fairly (`SeenCards`, the owner's choice). Asked for a card name, a creature type or a color, the engine's
  own answer counts the other player's hidden cards; ours counts only what has been seen, then its own deck. Still the
  engine's: 3 cards on their own (Cemetery Gatekeeper, Volrath's Shapeshifter and the vote for a color), and Hard's
  planning, which knows which cards are in the other deck but not where they are.
- The engine can let it arrange its own library. That stays off: `levels/` and the game's rules both say so.
- Any wait it adds goes through `DecisionGate.waitOut`, so a paused game waits.
