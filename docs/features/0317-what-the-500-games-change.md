# 0317 — What the 500 games change

**Status:** **Approved by the owner 2027-01-01 (by prompt)**: Canvas 121, 15 of its 17 choices. Built; released in 1.162.0.
**Owner decision:** Decision 204.

## What the player sees
You keep a hand with Leyline of the Void, and the game shows you the card and asks if you begin with it. Your Fireball stops glowing at
targets you can't pay for. Counterspell lights up only the spells it can hit. 1 click spends the mana you already made.

## Rules
- Who may choose what, and when, stays with the rules engine. A question that is left out is one whose answer was already given (the
  energy of Harnessed Lightning), or a target the player can't pay for (601.2h: the spell would be taken back).
- Dividing damage: each target gets at least 1 (601.2d), so each starts with 1.
- Reports stay until they are closed, and "Choose Which Effect Applies" is asked every time: the owner left both as they are.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | "Begin with It on the Battlefield?" shows | The browser check keeps a hand with a Leyline and sees the card and both buttons |
| 2 | A second click on a land whose "Which Mana?" is open changes nothing | A page test and a browser check click Aether Hub twice |
| 3 | A spell that costs more for each target offers only what can be paid, and says why | A worker test: 5 Mountains, X = 4, 1 target |
| 4 | While you choose a spell on the stack only the ones you can choose glow, the others go dark, and the one you point at comes to the front | Browser check with a trigger on top of the spell |
| 7 | Energy: 1 window, 1 answer | Worker test with Harnessed Lightning, 0 and 3 |
| 8 | Divided damage starts with 1 on each target | Page test |
| 9 | 1 click uses all the mana of that color that fits | Worker test |
| 10 | 1 look for every "do you want this extra?" | Page tests; photographed for entwine, discover, casualty and energy |
| 11 | A reveal is a standard report, only for the other players, and only once the card was shown | Worker test with Delver of Secrets |
| 12 | A finished plaque for what has no card picture on the stack | Photographed: The Initiative, a dungeon room, a token |
| 13 | The 10 broken sentences | Worker and page tests with the words of Canvas 121 |
| 14 | Mindslaver: the usual title, with "Playing for …" in small letters above it | Page test |
| 15 | Commander for 3 or 4: the mulligan button's number, and "Who goes first?" | Page tests for 2, 3 and 4 players |
| 16 | "Only these can be chosen." says what to choose and where; a No that costs something says what | Page tests |
| 17 | The 8 small fixes of Canvas 121's last table | A test each |

The numbers are Canvas 121's. Its choices 5 and 6 stay as they are today.

## Decisions for the owner
None open.
