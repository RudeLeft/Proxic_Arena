# 0323 — Who is playing, in a game for 3 or 4

**Status:** **Approved by the owner 2027-01-01 (by prompts)**: Canvas 127. Built; released in 1.165.0.
**Owner decision:** Decision 210.

## What the player sees
- **Every opponent has 1 color and a face, all game.** The color is on their plate, around their side of the table, and on their name. A
  computer shows its commander's face; a person their portrait. You stay gold.
- **The computers have names**, such as Rook, Wren and Flint, drawn at random for each game.
- **The big card says who played it.** A banner above it has the player's face and name and what they do: Casts, Trigger, Ability or
  Counters. The card's edge has their color, and their plate lights up.
- **The table shows whose turn it is.** A banner crosses it as a turn begins, and that player's side keeps a soft light until it ends.
- **A fight between 2 others meets in the middle** at a good size. Each blocked attacker has its own fight; the others hit together with
  1 total. Equal tokens are 1 card with a count.
- **Reports that are not about you fold away** after 6 seconds into a Reports button at the bottom left; a click opens them.
- **Commander damage** shows faces and bars in the players' colors.

## Small faults
1. Out while the game asks you something: the question and its choices go at once.
2. Conceding with others still playing says "You conceded. The others play on."
3. A player who is out has no "Next draw loses".
4. "Choose a Player" says where: "Choose a player at the right."
5. A question waits until the table has turned.
6. Council's Judgment: 1 short line for each vote, then the result.
7. A card waiting in line is named, never counted as "1 more".
8. Suspended, seen by another player, is the standard report with the count as a digit.
9. Mind Bend's window has no empty "Choose" line.
10. Long card names under small pictures go on to a second line.

## Rules
- A game for 2 has none of this but the small faults.
- The colors are teal, violet and rose: red, orange and blue already mean a target, an attack and a block.
- Nothing collides: the banner stands clear of the Commander box, the plate stays in its column, nothing touches the gold border, and no
  banner covers a card's name.
- A computer's name for a game is the game's own copy (`display_name_snapshot`); its account keeps "The Computer".
- The fights' clock has the same limit as today, and a click skips.
- Only a fight you have no part in meets in the middle. In a combat where you attack or are attacked, all of it plays as in a game for 2.
  A spectator has no part in any, so every fight there meets in the middle.
- 2 creatures fighting because of a spell or an ability, outside combat, are shown as before.
- What a blocked trampler sends on to the player counts in the last total.
- Your own plate lights up without growing: it carries your Commander box.
- Whose turn it is passes under a spell on the stack and under the windows.

## What the games showed
400 Commander games were asked for: 200 of the computer against itself, 200 on the screen. Two faults in the worker came out of the
first 200; both are fixed here.
- **A game could end as the computer paid.** Thought Partition makes a card cost {5} for good; the coins for that payment were counted
  against the cost printed on the card. `check-computer.py` "changed".
- **A game could stop for ever as attackers were declared.** A card that was no longer a creature still counted as one that had to
  attack, so no attack was allowed. `AttackRefreshTest`.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The names | Server tests: 3 or 4 seats get names, 2 keep "The Computer", no name twice or a player's |
| 2 | Colors and faces: plates, side strips, name chips, words, Commander damage | Page tests; a real game for 4 seen on the screen |
| 3 | The banner on the big card and the lit plate | Page tests; measured clear of the Commander boxes |
| 4 | Whose turn | Page tests; seen in a film |
| 5 | Fights in the middle | Page tests for 1, 2 and 12 attackers; seen in a film |
| 6 | Reports fold away | Page tests: about you stays, about others goes |
| 7 | The 10 small faults | A test each that fails without its fix |
