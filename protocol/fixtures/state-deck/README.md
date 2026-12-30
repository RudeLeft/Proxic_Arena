# The player-state test deck

A legal 60-card Open Format deck that exists to put Forge's PLAYER
state on the board: counters on a player and
designations, beyond the ordinary zones.

```text
State Test Deck.txt   20 Forest, 16 Plains
                      energy   4 Aether Hub, 4 Servant of the Conduit
                      poison   4 Glistener Elf, 4 Blight Mamba (infect)
                      monarch  4 Palace Jailer, 4 Palace Sentinels
```

Both seats are dealt Glistener Elf, Servant of the Conduit, Palace
Jailer and the lands for them, and both play the same way. The test
still has to cast them: Blight Mamba's regeneration can eat a player's
mana every turn. So the test casts
only "Name · {cost} · Type" options and tries the cards for whatever is
still unseen first. Used by `frontend/e2e/match-state.spec.ts`;
the worker-level check (`scripts/lab/check-player-state.py`) also covers
day/night and uses its own non-legal deck.
