# 0030 — The turn's steps as a ladder between the plates

**Status:** Built in 1.16.0
**Owner decisions:** 2026-10-28 — option A, the Ladder, from the canvas
(https://claude.ai/artifact/8Bgc6Q6e4HvcWDfBfH59pq); the top of the
board is left to the cards.

## What the player sees

The bar of steps across the top of the board is gone. In the right-hand
column, in the space between the opponent's plate and the act button, the
turn reads top to bottom: "Turn 3" and whose turn it is ("Your turn" in
gold, or "Pat's turn"), then the eight steps — Untap, Upkeep, Draw,
Main 1, Combat, Main 2, End, Cleanup — one per row. The step the game is
in is a gold row; the steps already passed are dimmed; the ones to come
are plain. In combat the gold row also says which part: Attackers,
Blockers or Damage. The highlight still walks through the steps nobody
stopped at, a beat on each, as the bar did. Day or Night, and "Game 2"
after a restart, sit on the "Turn" line.

## Scope

In: the ladder in the column; removing the top bar; the one-line
question and notices that sat under the bar move up to where it was.

Out: the board's layout (the cards were already drawn under the bar);
stops (the gear menu keeps them).

## Rules and boundaries

- The step shown is the snapshot's phase, as before; nothing new is read
  from the game.
- The ladder stays above the combat extras ("All attack" and the red
  "can't attack" note) so neither covers it.
- Sizes are in the column's 900-pixel units and scaled with it, like the
  plates.

## Acceptance tests

| ID | Test | Evidence it needs |
|---|---|---|
| F-0030-A | The ladder shows the turn, whose turn, and the current step; the top bar is gone | browser (existing match tests read the step) |
| F-0030-B | It sits between the opponent's plate and the act button without touching either, at computer and laptop sizes | browser (measured) + screenshots |
| F-0030-C | In combat the row names the part of combat | unit |
| F-0030-D | It looks right in real games | owner |

## Decisions for the owner

All taken 2026-10-28 (see the top).

## Amendments

None. Note (2026-10-28, as built): the red "can't attack" note shows just
left of the column, on the board's edge, so it never covers the ladder.

*As of 2026-11-18 (a documentation check):* the opponent's turn reads
"Opponent's turn", not "Pat's turn" (owner 2026-10-29; only a spectator
sees a name, spec 0047) (code:
frontend/src/battlefield/GameScreen.tsx, `StepLadder`'s `whose`). Spec 0034 drew the
steps as gems on a rail, the glowing gem sweeping to the current step
(GameScreen.tsx, `StepLadder`), and spec 0083 added a sun/moon medallion
beside the steps; the "· Day"/"· Night" word stays on the Turn line
(GameScreen.tsx, `StepLadder`'s `gs-day` word and `DayMedallion`). The gear menu no longer keeps stops: spec
0035 removed them (see spec 0013's note).

*(2026-12-06, a documentation check: the other player's turn now reads
"Your opponent's turn" (spec 0113, W1-351, 47c89bba), and a restarted
game shows "(Game 2)" on the Turn line, `GameScreen.tsx` `StepLadderView`
`whose` `gs-game`.)*

*(2026-12-09, a documentation check: "Your opponent's turn" did not fit the
head's line at 1920x1080 and was cut to "YOUR OPPONENT'S T" with no sign
(Phase 12 Gate 2, F-SCR-06); spec 0169 (B1, owner, Canvas 3, Decision 17)
put the approved words back: "Opponent's turn".)*
