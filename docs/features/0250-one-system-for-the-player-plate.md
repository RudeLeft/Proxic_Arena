# 0250 — One system for the player plate

**Status:** **Approved by the owner 2026-12-19 (Decision 115, by prompt on Canvas 47 v1-v3).** Built, released in 1.112.0.

The drawing is the target: `local/notes/phase-12/canvases/canvas-47-player-plate-redesign/` (pictures `shots/R2-busy`,
`R2-mid`, `R2-full`, `S-on`, `XS-look`, `XD-list`, `XD-note`; the page that drew them in `tools/c47/`).

## What changes

1. **One place.** Every mark of a player is a row on their plate. Today's other places go: the strip, the round signs on
   the plate's top edge, the crown and the initiative on the picture, the poison ring and the prevention badge at the shield,
   the Curse tab, coolness in words. The shield holds only life; the picture only the player (item 12).
2. **One look.** A row is its own box: the approved cut-corner tile (Standard 6), the name in large text, and the number in
   a shaded end of the same box. Frame: violet hurts you (poison, rad, a Curse), ice protects you, bone is the rest. Never
   gold (gold means "you can choose").
3. **One order:** counts (poison, rad, energy, experience, tickets, the Ring, speed, coolness), then titles (monarch, initiative,
   city's blessing, dungeon with its finished count, emblems, Curses, stickers), then rules on the player (can't be targeted,
   can't lose, life can't change, prevent damage, more lands, no hand limit). A count with no picture of its own gets a plain tile.
4. **At most 6 rows, 5 while mana floats.** More than that: the last row says "+N more · See all". The rows kept are the ones
   that matter most: poison, can't lose, can't be targeted, monarch, initiative, energy, rad, Curses, emblems,
   prevent damage, life can't change, the Ring, speed, dungeon, experience, tickets, stickers, coolness, city's
   blessing, more lands, no hand limit. The kept rows still stand in the order of item 3.
5. **Pointing and clicking.** Pointing at a row shows its note. A click on a row or "See all" opens the player's list,
   every mark explained, in the same order, in the standard window look. A click on Stickers opens the sheets.
6. **Stickers** (replaces Decision 92 Q4 C). A player with sticker sheets has the row; a click shows that player's sheets,
   used ones marked, to both players: sheets are public. Looking only: nothing on them can be chosen there.
7. **Floating mana** has its own line at the plate's inner edge.
8. **The piles** stand in one row: Library, Graveyard, Exile, and your Sideboard when you have one.
9. **The turn is a bar:** whose turn, the day or night medal and the turn number; eight pieces; the step in large words with
   combat's part, or the next step. A skipped step is hatched. "Game 2" and who is watching have one line below.
10. **Nothing jumps.** Life, the piles, the turn bar and the main button have fixed places. Rows grow from each plate toward the
    middle. Cards still fly to and from the piles where the piles now are.
11. **Four faults go:** the target pointer stood on the life number; "Your turn" was cut off beside "(Game 2)"; the
    Sideboard tile pushed your plate off the screen; the "this turn" list had lost its window frame.

12. **The picture and the hand** (Decision 117). The plate shows a plain picture: no Hall ring, no Belt, and no hand count
    for anyone. Pointing at the picture shows it larger with the name ("That's you" on your own), then, only if true, the
    place in the Hall of Champions and the Champion's Belt. The lobby, the chat and the Hall keep their ring and Belt.
13. **A skipped step's note** (Decision 117) shows the card's picture, "Upkeep skipped", "This card skipped it:" and the
    card's name; each card when there are several; only the first line when the game can't name one.
14. **A split number** beside a target arrow (Arc Lightning: 2 to you, 1 to your creature) wears the one light number
    bubble, on players and on cards (Decision 117). The arrow keeps its colors.

**Also kept**, from today's plate: "Next draw loses" on an empty Library and its violet at 3 or fewer; the gold edge of a
pile you can play from; the Library's top card on its pile, and the cards you know on top when you point at it; the
active, waiting and choosable edges; the gem of a chosen player and of damage being assigned; the target pointer above the
shield; the attack glow with how many attack; the connection marks and words; the win and lose looks; the turn area before
turn 1 and during mulligans; every state of the main button; one row per emblem and Curse; a plain tile for a mark the app
has no drawing for; the Ring's earned lines, the dungeon's rooms and what made the floating mana, on pointing; and the
motions: life stepping down, the light along the plate at a new turn, the crown's flight, poison's pulse, prevented damage
counting down, the bar filling through the steps and gliding back for another combat.

Unchanged: the companion card on the table, the gold chain when someone else plays your turn, the connection mark, the win
and lose looks, this turn's counts under the name, the crown's flight between players.

*(2026-12-21, a documentation check: two parts were changed by later specs. Item 4's last row is "See all" with the
folded marks named under it, no count (spec 0257, Decision 124; `PlateRows.tsx`). "This turn's counts under the name" became
one "This turn" button that opens the list (spec 0254, item 8; `thisTurn.tsx`).)*

## Rules check

No rule, question, option or answer changes. Every mark and number is the game's own, as today. The sheets a player's row
shows are public (CR 123); nothing hidden is sent.
