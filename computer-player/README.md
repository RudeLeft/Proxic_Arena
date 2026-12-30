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
  random. The exception is the engine's own: when a card has it name a card, or choose the most common type, it reads the
  other player's real library, as if it had been shown the deck list. That is how the engine ships it.
- The engine can let it arrange its own library. That stays off: `levels/` and the game's rules both say so.
- Any wait it adds goes through `DecisionGate.waitOut`, so a paused game waits.
