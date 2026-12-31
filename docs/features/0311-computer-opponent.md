# 0311 — A computer opponent

**Status:** **Approved by the owner 2026-12-30 (by prompt)**: Canvas 112, choices 1 A, 2 A, 3 A, 4 A and 6 A; 5 as the owner
changed it: the same pace as the table, no setting.
**Owner decisions:** Decision 195. Released in 1.156.0.

## What the player sees
You open a room. The empty seat has a button, "Play the Computer". You press it and The Computer sits down, with a cog for a
face. You choose the deck it plays, from your own decks and the ones shared with you, and Easy or Hard. The deck holds
Doomsday, so a line says "The computer doesn't know how to use Doomsday. It may play this deck badly." You press Start Game.

It plays as a person would: its land flies down, then its creature is cast, its coins fly, the creature rests on the stack,
then it attacks. You win. Your deck in Deck Depot now says "Against the computer: 1 won, 0 lost", and your rating is the same.

In Deck Depot and in the Deck Builder a deck has "Test This Deck": your room opens with that deck chosen and the computer
seated.

## Scope
In: 1 computer against 1 player, in Open Format and Commander; Easy and Hard; the 2 ways to start; the deck's own line;
watching such a game.
Out (and why): the engine's ready-made decks (they need pictures and a deck check; a later choice); 2 computers playing each
other; more than 1 computer at a table (comes with Commander for 3 and 4, and the seat is built for it); a pace setting (the
owner's choice).

## Rules and boundaries
- **The rules engine stays as it is (VEND-001, VEND-003).** Its computer player (`forge-ai`) is used by subclassing, never by
  copying. Our part lives in `computer-player/`: its code, its 2 levels, and `patches/` for its own patches (empty). A patch
  there needs the owner's yes (VEND-002), and a check stops the build when one changes a file outside `forge-ai`.
- **Hidden information (HID).** The computer runs inside the game's own process and sends nothing. What it reveals is told as
  a person's would be. Its thinking works on copies of the game in which the cards it can't see are dealt again at random; to
  name a card or the most common type it reads the other player's library, as the engine ships it (`computer-player/README.md`). Its
  setting that lets it cheat stays off, and a test holds it off.
- **Server authority.** The host asks for a computer seat, its deck and its level; the server decides. The deck must be one the
  host may use (`canUseDeck`), asked again at Start, as for a player.
- **The computer is an account nobody can sign in to:** a status of its own, so each list of players, each sign-in, invitation,
  chat and Hall query that asks for ACTIVE accounts leaves it out by itself.
- **It never counts:** no rating, Belt, season, record, badge or standing. Only the player's own deck keeps a line.
- **Pace:** any wait of ours on the game's thread goes through `DecisionGate.waitOut`, so a paused game waits.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The folder, its patch folder and the check on patches | The worker builds with it; a patch outside `forge-ai` fails |
| 2 | The computer's seat in the worker, and its levels | Whole games end, with no question asked for its seat |
| 3 | Its pace, its payments and its reports | Each of its moves is its own board, and its coins are told |
| 4 | The server: the account, the seat in a room, the game's mark | A room starts a game against it, and the Hall is unchanged |
| 5 | The room and the 2 deck buttons | As Canvas 112 |
| 6 | The line on the deck | Games against it count there and nowhere else |
| 7 | Cards it can't use well | The engine's own list, by name, before the start |
| 8 | Hundreds of games, and full games in a browser | Below |

## Acceptance tests
| ID | Test | Evidence it needs |
|---|---|---|
| F-0311-A | Several hundred games in both formats end, with no crash | Real games |
| F-0311-B | Hard wins clearly more than Easy with the same decks | Real games |
| F-0311-C | Nothing about the computer's hand or library reaches the player's page | Real games, the hidden-information check |
| F-0311-D | Its land, spell and attack each show before the next begins, and a pause stops it | Unit, browser |
| F-0311-E | Only the host seats, changes or removes it, with a deck the host may use | Unit |
| F-0311-F | Such a game changes no rating, record, badge or standing, and does change the deck's line | Unit |
| F-0311-G | Nobody can sign in as it, invite it, or write to it, and no list shows it | Unit |
| F-0311-H | A whole game is played from "Test This Deck" to its end | Browser |
| F-0311-I | Every game between people plays as before | All suites |
| F-0311-J | The owner plays it on the live site | Owner |

## Decisions for the owner
None open.
