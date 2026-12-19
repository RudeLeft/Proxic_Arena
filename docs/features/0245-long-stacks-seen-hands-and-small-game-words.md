# 0245 — Long stacks, seen hands and small game words

**Status:** **Approved by the owner 2026-12-18 (by prompt; Phase 12 Decision 107, S8 to S10).**
**Built, not released: the owner sees real pictures of the long stack first.**
**Follows:** Canvas 45 (`local/notes/phase-12/canvases/canvas-45-page-choices/`, on the owner's PC),
sections 8, 9 and 10; spec 0070 Amendment 1 (the seen eye); spec 0181 (the stack's strips); specs
0173 and 0207 (a card's own words). Worker, server and page; no engine patch.

## What the player sees

| Pick | Was | Now |
|---|---|---|
| **S8** a long stack | Past ten or so, the oldest stood behind a "+8" and could not be read or chosen | No "+N". An arrow mark says "8 more". The mouse wheel over the stack, a drag, or a click on a mark rolls the name strips; the card in front, the next to happen, never moves. The mark is gold while one out of sight there can be chosen, and a click chooses it once it is rolled into view. The numbers stay true (1 is next). Something added or resolved rolls it back, but never under a pressed pointer. While everything fits, nothing is different |
| **S9 B** a hand you have seen | The card that left was taken off the list, so a card played face down was named by what was missing | As soon as one leaves in a way you can't be sure of, the hand is card backs again and its list stays as you saw it: "Pat's hand, as you saw it", "You looked on turn 4", "Since then: 1 card played face down. It could be one of these, or a card drawn later." |
| **S10** who goes first | "Making a choice" | "Choosing who goes first" |
| **S10** piles | The player who splits read the caster's card: "Put one pile into your hand" | "Pat puts one pile into their hand and the other into their graveyard." Nothing where it can't be sure (below) |
| **S10** rebalanced cards | "A-Cauldron Familiar" | "Cauldron Familiar", in its rules text too; its window says "MTG Arena's rebalanced version of this card" |
| "Which resolves first?" | Two different triggers of one card were two identical pictures | Each shows its words |
| Target a player who does something | "Choose a target player draw a card." | "Choose a target player." |
| A search another player controls | The searched library's top card lay face up on the table | It doesn't; Courser of Kruphix and the like still show theirs |
| The card window | The white keyboard ring round Close was cut off on its right | Whole |

## How

### The long stack (page only)

- Every card of the stack is drawn, always. `stackPlaces` (`effects.ts`) gives each its place for a
  roll of N strips: the front card its own, the rest the strips, and those out of sight right behind
  the strip (or the front card) at their end. So a card rolled in glides out from under its
  neighbour, and nothing appears or jumps.
- `useStackRoll` (`stackRoll.ts`) holds the roll: the wheel (a notch is a strip, a touchpad's small
  steps add up), the drag, and the way back to rest when the list changes. A strip being pressed
  keeps its place until it is let go. The click that ends a drag does nothing.
- An arrow to or from a card out of sight ends at that end's mark. The marks stand over the card
  being cast, which waits beside the stack, so they are in reach while a target is chosen.
- A card out of sight is still drawn until it has glided behind the others: nothing fades.

### A seen hand (worker first)

- `SeenHands` keeps one look for each hand and each player who was shown it. It is **open** (the
  cards face up in `otherHands`, as before) while every card that left was one everybody saw leave.
  The first one nobody can be sure of **closes** it: `otherHands` is empty of that look, and
  `seenHands` carries the list as it was seen and the counts since. Whether that card was on the list
  is never asked, so closing says nothing. A drawn card alone doesn't close it.
- `WireIds`: a card that comes out of a zone hidden from a viewer (a hand, a library) goes to that
  viewer under a made-up number of its own, everywhere in the message, so its number can't be
  matched with the one it had while its face was shown. The engine's own number returns with nothing:
  what the page sends back is the number it was given.
- "Since then" is built from what is public: the zone it went to, its name when everybody could read
  it, and what became of a face-down one (turned up, died, returned).
- The table's public view (the spectators, the game record) never has a look.

### Small words

- `PileWords` makes the splitter's sentence from the card's own rule, for all the pile cards in the
  card files (`PileWordsTest` walks them), and says nothing for a rule it does not know: Raging River
  and Urza, Academy Headmaster get no line.
- `Rebalanced` takes the "A-" off every name and rule text the worker sends in a game and puts
  `rebalanced: true` beside the card's name. What must tell the two apart keeps it: the list of
  names a card asks you to choose from (and the name it then shows), deck files, the card lists a
  player picks from, and the game's own log for administrators. Two cards, one rebalanced, are never counted as
  copies of each other.
- `LibraryTops` sends no top card for a library that is only being searched.

## Differences from the canvas

- The owner's change to S8: the canvas's option B had the same roll with a "+8" button; there is none.
- A seen card that leaves in plain sight after an unknown draw also closes the hand: an Opt cast then
  may be the one seen or the one drawn.
- A card returned to the hand reads "1 card played face down, then returned to the hand."
- Plotted cards are named: plotting exiles them face up (CR 718.2).
- A hand looked at by a spell that says "reveals their hand" counts as a look as well.
- `check-hidden-hands.py` pairs a seen card with its owner's by name when its number was made up for
  the viewer (two creatures found by Tooth and Nail's entwine).
- Found on the way: the cards that let you vote again (spec 0243) were named in an order that changed
  by chance; now the oldest first.
- Found on the way: `check-hidden-hands.py` and `check-hidden-log.py` compared each board number in
  the first game that reached it only, so a run over many games skipped most of them. Each game has
  its own rounds now; nothing leaks in any of the 1,179 traces.
- The owner's eye stays on a seen card after the hand closes, until the card leaves it (spec 0070).
- Found on the way: Scroll Rack's line in the play log told the other player the exiled cards' ids.

## Proof

- **No leak:** `scripts/check-seen-worlds.py` plays each game twice, with a different hidden card, and
  compares everything the worker sends the player who looked and the spectators, line by line: 17
  games (two face-down creatures; a card drawn first; a second copy; put on top of the library; under
  it; exiled face down; Scroll Rack; foretold; hideaway; returned to hand and played again; a second
  look; it dies; it is turned up; in plain sight; plotted; playing his turn; Telepathy). The worker
  before this spec fails 14 of them. `SeenHandsTest`, `WireIdsTest`.
- **Words and the searched library:** `scripts/check-game-choices.py`, 8 games (6 fail before);
  `PileWordsTest`, `RebalancedTest`, `AskingWordsTest`, `MatchArt0245Test`.
- **The page:** `stackRoll.test.ts`, `fixes0245.test.tsx`.
- **Real games, two browsers at 1920x1080, real wheel and clicks:**
  `frontend/e2e/match-game-choices.spec.ts`: 18 on the stack, rolled by wheel, drag and marks with
  every frame measured, and Counterspell on the one at the bottom; Peek, then Battering Craghorn face
  down, and a reload; who goes first, Fact or Fiction and a rebalanced card.
