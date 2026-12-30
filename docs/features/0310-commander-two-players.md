# 0310 — Commander for 2 players

**Status:** **Approved by the owner 2026-12-30 (by prompt)**: Canvases 109 and 110, Decision 193, "Start commander". Built; released in 1.155.0. The owner's own game (F-0310-J) is still to come.
**Owner decisions:** Decisions 193 and 194.

## What the player sees
You paste a Commander deck in the Deck Builder. Raffine goes into a red box above the list, and the box counts the deck to
100. Adding Black Lotus is refused: "Black Lotus was not added. It is banned in Commander." You put the deck in Deck Depot,
open a room, choose Commander, and only your Commander decks can be chosen.

The game starts at 40 life. A red box beside your plate holds Raffine, ringed gold when you can pay. You click it and
Raffine is cast. It dies, one question asks where it goes, and you send it back to the box, which now asks 2 more mana. Pat's
box holds Krenko and says "You 14 of 21". At 21 you lose, and the end of the game says why.

## Scope
In: decks with 1 or 2 commanders, the strict check, the room's format, the game with 2 players, the commander's box, commander
damage, the 2 "where does it go" questions, the crown on a commander on the battlefield, Commander games in the Hall.
Out (and why): 3 and 4 players (the second release, with its own canvas and spec); Two-Headed Giant; Brawl, Oathbreaker and
the other formats (not asked for); Brackets and Game Changers as a rule (they are guidance, not the format's rules).

## Rules and boundaries
- CR 903 (Commander), 702.124 (partner and its kinds), 103.4 (life), 704.6c and 704.6d (the damage and the move back),
  903.9 (hand and library).
- **Forge plays it, unpatched (VEND-001, ARCH-002).** Arena hands Forge the commanders and turns its Commander rules on. The
  tax, the damage, the moves and the loss are Forge's. No Forge source or patch changes.
- **Arena checks the deck (FMT-002):** exactly 100 cards with the commander; one copy but for basic lands and cards that say
  otherwise; every card inside the commander's colors; every card legal in Commander in Arena's card list; a card that may
  lead; 2 that may lead together; no sideboard, except for 1 companion (CR 702.139: outside the 100, inside the colors, its
  condition met by the commander too). A card whose legality is not known is refused, never let through.
- **Checked where decks are checked today,** on the server: Put in Deck Depot, import and match setup. The page is told; it
  never decides (hidden information and server authority rules stand).
- **Hidden information:** a commander, its casts and its damage are open to everyone. Nothing else about the command zone or a
  hidden zone is sent. A commander in a hand or a library says nothing about which card it is.
- **Open Format does not change:** its rules, its decks and its games stay exactly as they are.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | Change the project's own rules, which forbid building Commander | AGENTS, OPEN_FORMAT and CLAUDE say what is now allowed |
| 2 | Start a game as Commander in the Forge worker | A real game starts at 40 life with both commanders in the command zone |
| 3 | Send what the table needs | Each seat's board has the commander, its cost now, its place and its damage |
| 4 | Store the commander with a deck and a working deck | Decks saved today are unchanged |
| 5 | The strict check | Each rule above has a test, and a wrong deck says everything wrong with it |
| 6 | The box in the Deck Builder, and pasted lists that keep their commander | As Canvas 110, choice 4 A |
| 7 | Commander decks in Deck Depot | It shows which decks are for Commander, and who leads them |
| 8 | The room's format | Only decks that fit can be chosen; changing it lets go of a deck that no longer fits |
| 9 | The box on the table | As Canvas 110: beside the plate, red, always there, partners share one |
| 10 | Cast from the box | Click, pay with the extra mana, and it flies to the stack |
| 11 | Where a commander goes | 1 question with 2 buttons, in Arena's own words |
| 12 | Commander damage | On the box that dealt it, red from 16, and in the words when it ends a game |
| 13 | The Hall counts Commander games | As Canvas 111: 5 records of its own, and 2 badges at 60 and 50 life |
| 14 | Play it | Partners, stolen, copied, merged, melded and countered commanders, a color chosen before the game, and a loss to 21 damage, in real games |

## Acceptance tests
| ID | Test | Evidence it needs |
|---|---|---|
| F-0310-A | A game starts at 40 life, commanders in the command zone, 99 or 98 cards in the library and hand | Real game |
| F-0310-B | The second cast from the command zone costs 2 more, and the board says so | Real game |
| F-0310-C | 21 combat damage from one commander loses; 20 from one and 20 from another does not | Real game |
| F-0310-D | Every deck rule refuses the deck that breaks it, and a legal deck passes | Unit |
| F-0310-E | A banned card is refused in the Deck Builder with the reason, and never saved | Unit, browser |
| F-0310-F | An Open Format deck cannot be chosen in a Commander room, nor the other way round | Unit, browser |
| F-0310-G | The box shows its 5 states and is never empty while its commander is elsewhere | Browser |
| F-0310-H | Nothing about a hidden card is sent with the commander's details | Unit, real game |
| F-0310-I | Every Open Format test passes unchanged | All suites |
| F-0310-J | The owner plays a full game on the live site | Owner |

## Decisions for the owner
None open.
