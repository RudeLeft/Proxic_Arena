# 0312 — Commander for 3 and 4 players

**Status:** **Approved by the owner 2026-12-30 (by prompt)**: Canvas 114, A to all 6 choices, "Approve, build it". Built; released in 1.161.0. The owner's own game (F-0312-I) is still to come.
**Owner decisions:** Decision 196 (the table turns, Canvas 113) and 197 (the 6 choices, Canvas 114).

## What the player sees
You open a room, choose Commander and 4 players. Pat and Sam sit down, and the computer takes the last seat. The game starts
at 40 life each. Sam's turn begins, and the table turns: Sam sits across from you with full-size cards, Pat and the computer
at the sides with small ones. On your turn you click 2 creatures to attack Sam, turn the table to Pat, and click a third.
Pat loses, Pat's cards leave, Pat's side closes, and the rest of you play on until 1 is left.

## Scope
In: Commander rooms and games for 3 and 4; the Turning Table; attacks, blocks, targets, arrows and card movement between any
2 players; being out while the game goes on; a player who is gone; the computer in these games; how they count in the Hall.
Out (and why): Two-Headed Giant, more than 4 players, and Open Format for more than 2 (not asked for).

## What was measured (2026-12-30, this PC, the worker of 1.156.1's engine)
- 3 games of 4 computers: 2 ended with 1 winner (turns 50 and 44); a time limit cut off the third on turn 37.
- A seat conceded on turn 5 of a game for 4, and the other 3 were still playing on turn 44.
- `check-hidden-hands.py` on 2 of those games: 53,856 sightings, none of a card its viewer was not shown.
- The largest board sent was 47 kB.
- With the finished worker (2026-12-31), 12 games between computers, 6 for 3 and 6 for 4, each with 1,200 MB: 11 ended with 1 winner
  (turns 24 to 64), and a time limit cut off the last one on turn 96. No hidden card was sent to anyone.

## Rules and boundaries
- CR 903 (Commander), 800.4 (a player leaves), 802 (attacking several players), 103.5c (the free mulligan), 103.8 (the first draw).
- **Forge plays it, unpatched (VEND-001, ARCH-002),** and decides who acts, who may be attacked and who has lost.
- **FMT-005** forbids a game above 2 players until an approved spec owns it: approving this spec is that approval, for
  Commander and up to 4 only. The rule is changed in the same edit as the first task.
- **A game for 2 does not change,** in either format: its layout, words, records and tests stay as they are.
- **Hidden information:** a player who is out sees what a spectator sees. Nothing about a hidden zone is added.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | Rooms with 3 and 4 seats, and the computer in them | A game for 4 starts from the room |
| 2 | The worker tells the page who is out, who attacks whom and who is waited for | Real games for 3 and 4 pass, hidden hands checked |
| 3 | The page holds up to 4 sides, not "viewer" and "opponent"; the Turning Table | As Canvas 113; every layout test for 2 passes unchanged. The owner sees it before task 4 |
| 4 | Attacks, blocks, targets, arrows and card movement between any 2 players | Each is played on the real screen with 4 players |
| 5 | Out, leaving, gone, and the end of the game | The others can always finish |
| 6 | The Hall, the rating and the Belt | Games for 2 count exactly as before |
| 7 | Play-through and long runs with 4 computers | The acceptance tests hold |

All 7 are built. The owner approved the table (Decision 201); `match-commander-four` plays its turning on the real screen.

## Acceptance tests
| ID | Test | Evidence it needs |
|---|---|---|
| F-0312-A | A game for 3 and a game for 4 start from a room and end with 1 winner | Browser, real game |
| F-0312-B | The table turns to whoever's turn begins, stays after a click, and never turns while you choose | Unit, browser |
| F-0312-C | A target at the side is chosen with 1 click | Browser |
| F-0312-D | One player attacks 2 others in one combat, and each blocks only what attacks them | Real game, browser |
| F-0312-E | A player who loses or concedes leaves with their cards, and the others play on | Real game, browser |
| F-0312-F | No seat, and nobody who is out, is sent a card they may not see | Hidden-hands check, 3 and 4 players |
| F-0312-G | 21 damage is counted for each commander and each player apart | Real game |
| F-0312-H | Every test of a game for 2 passes unchanged | All suites |
| F-0312-I | The owner plays a full game for 3 or 4 on the live site | Owner |

## Decisions for the owner
None open.
