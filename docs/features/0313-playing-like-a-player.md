# 0313 — Playing like a player

**Status:** **Approved by the owner 2026-12-30 (by prompt)**: Canvas 115, and "The improvements first".
Items 1 to 8 (rows A to H and K) are out in 1.157.0, 2026-12-31. Items 9 to 12 (rows I and J) are built and wait for the owner's look.
**Owner decision:** Decision 198 (the 12 choices).

## What the player sees
You play Blue Control against the computer. You click your Islands once and Mulldrifter is paid. It rests on the stack for a
moment, and a click goes on. You point at the computer's creature and read it. You click your only attacker, then "Attack
with 1". On the computer's turn you press "Pass Until My Turn", and the game stops by itself when a creature attacks you.
Your cards are large while few are in play, on a green table with a gold edge. You win, and press "Play Again".

## Scope
In: the 12 choices of Decision 198, and 1 clear fault found while playing: a double click on a card with several modes opened
2 windows for the same card.
Out (and why): "Pay for Me" (not chosen); the table for 3 and 4 players (spec 0312, built after this on the new sizes).

## Rules and boundaries
- **The rules engine decides everything it decided before (VEND-001, ARCH-002).** No question is left out unless it has 1
  possible answer or repeats one just given. Forge's code and its patches are not touched.
- **Paying:** 1 click for several lands only when every permanent that could pay is the same card, so no choice is hidden.
- **Passing until your turn** is this player's own passes, made for them. It never blocks, never answers and never chooses.
- **Hidden information:** the full card shown by pointing is one that player can already open by a right click.
- **Layout:** the size rule is in `BATTLEFIELD_LAYOUT_CONTRACT.md`; nothing on the table may touch the gold edge or a corner.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | Waiting, attacking, paying, passing until your turn | Each is played in a real game against the computer |
| 2 | Asked once, and the double window | Rebound, a mulligan and a start are played on the real screen |
| 3 | Reading, covering and the words | Each case of Canvas 115 is photographed again and nothing covers |
| 4 | Release 1, asked first | The owner has it |
| 5 | Card size, and the table's edge and light | The layout tests, and the owner sees the real table |
| 6 | The player box, the start and the end, "Play Again" | Played with the computer and with 2 players |
| 7 | Release 2, asked first | The owner has it |

## Acceptance tests
| ID | Test | Evidence it needs |
|---|---|---|
| F-0313-A | Against the computer a spell nobody can answer rests 3.2 s and not 5.9, and a click ends it; between 2 people it rests as before | Worker, browser |
| F-0313-B | With 1 thing to attack, 1 click on a creature attacks it, and a second takes it back; with 2 the player still chooses | Unit, browser |
| F-0313-C | 1 click pays 4 from 5 Islands; with a different land that could pay, a click pays 1 | Unit, browser |
| F-0313-D | "Pass Until My Turn" passes a whole turn, stops for a block and for something aimed at you, and stops when clicked | Worker, browser |
| F-0313-E | Rebound asks 1 question before its target; a mulligan keeps with 1 click; a game against the computer starts with 1 | Worker, browser |
| F-0313-F | Pointing at any card on the table shows it in full beside it; a click on one that can't act opens the close look | Unit, browser |
| F-0313-G | No report, question, note or countdown covers lands, the hand or a card's words | Unit, browser |
| F-0313-H | The 6 wordings are the canvas's | Unit, wording check |
| F-0313-I | Cards grow while there is room and change size only between turns; nothing meets the edge or a corner | Layout tests, browser |
| F-0313-J | The start names who goes first; the end shows the winner; "Play Again" starts a game with the same 2 decks | Server, browser |
| F-0313-K | A double click on a card with several modes opens 1 window | Unit |
| F-0313-L | The owner plays a full game on the live site | Owner |

## Decisions for the owner
None open.
