# Battlefield Layout Contract

Where everything on the battlefield stands, and why. This document is the authority for the geometry; how it is drawn is
`BATTLEFIELD_RENDERING.md`. The code is `frontend/src/battlefield/board`: `layout.ts` is the one entry, `sizes.ts` holds
the measures, `lines.ts`, `landRow.ts` and `sides.ts` place the cards, `membership.ts` says what a card is and what piles.
The choices below are the owner's unless the text says otherwise. The proof is `layout.test.ts`, whose groups carry the
names used here.

## 1. Rules of the layout engine

```text
layout(input, viewport) -> positions
```

- **Pure function.** The same input and viewport always give the same positions. Nothing is stored as coordinates and
  nothing is hidden: what the layout remembers from the last board (land places, pile order, who stood on the middle line)
  is passed in with the input.
- **No game decisions.** It never works out legality, card behavior or available actions. It places what it is given.
- **Independent of resolution.** Every measure is a fraction of the board's height, never a table of known screen sizes.
  Supported screens are 1920×1080 and above (AGENTS UI-006).
- **Keyed by the engine's object id**, so a card can move between places instead of vanishing and coming back.
- **Provable without a person looking.** No two cards overlap beyond the allowed sliver, nothing leaves its band, nothing
  touches the stack or the hand, and the two halves mirror. These are tests, not opinions about screenshots.

Stored coordinates were tried first and could not hold a real game: every zone of that drawing was exactly full, so a ninth
land had nowhere to go. The rules here generate the coordinates instead. Its proportions, which the owner tuned by hand, are
kept in the constants below.

## 2. The measures

All are shares of the board's height unless it says otherwise. The names are the constants in `sizes.ts`.

| Measure | Value |
| --- | --- |
| Middle of the table | 0.5 |
| Height of a line at full size | `ZONE_H` 0.1333 (2/15) |
| Card height | `CARD_H_OF_ZONE` 0.9479 of the line |
| Card shape, width to height | `CARD_ASPECT` 0.7143 (5:7) |
| Least gap between cards, and a line's inset | `INSET` 0.00347 |
| From one card's left edge to the next, at rest | `REFERENCE_PITCH` 0.09375 (a card and the least gap) |
| Top of a resting hand | `HAND_BASELINE` 0.9167 |
| Between the land line and the hand's top | `LAND_GAP` 4/1080 |
| Where the side rail starts, across a 16:9 board | `RAIL_X` 0.8529 of the width |
| The table's gold edge: its width, and the room every card keeps from it | `EDGE_W` 11/1080, `EDGE_ROOM` 20/1080 |
| A corner piece of the edge | `EDGE_CORNER` 26/1080 |

At 1920×1080 a card is 97.5 × 136.5. Card size follows the height only; a wider window gives longer lines.

Each side of the table is one **band** of lines that run the whole play width. The other player's band reaches from
`BAND_EDGE` to 0.4975; yours is its mirror about the middle. A line holds one kind of card, with creatures nearest the
middle and lands at the player's own edge.

The land line sits 4 px above the hand's resting top at 1920×1080, so lands are easy to reach. The gap is measured from the
line, whose height holds a tapped land's corners, so nothing of a land ever touches the hand.

**Nothing meets the gold edge or a corner piece** (the owner's condition for having them): lines, piles beside a plate, the
stack, the casting card, the corner buttons, a commander's box, the strips of a game for 3 or 4, the chat and every window
keep `Geometry.edge` in: 9 px of clear velvet at 1080. A note or a list that opens from the side column is slid clear once it
is placed (`useClearOfEdge.ts`). The edge is open where the two
hands come in, as wide as the hand and its lean. `tableEdge.test.ts` holds this for every hand size, three screens, each
box beside a plate and 2 to 4 players; `clearOfGoldEdge` (`e2e/goldEdge.ts`) measures it on the real screen.

## 3. The sizes, and what gives way first

**Large while there is room.** Cards of both sides are drawn at 140%, then 120%, while each side shows every card whole and
would still do so in a fight (`grownSize` in `grow.ts`, `GROW_STEPS`). The size is chosen as a turn begins and is the same for
both sides. A side that runs out of room during the turn goes back to Normal and waits for the next turn; no side grows
during one.

From there a side's cards are **Normal (100%) or Compact (75%)**, never between (`SIZE_STEPS`). The band holds three lines at Normal and
four at Compact.

When a line has more cards than room:

1. Cards stand side by side with the least gap. A line that is not full is never spread wider.
2. They overlap, keeping at least the sliver showing: 33% of a card (`SLIVER`), so each can still be told apart and
   clicked. A card with tabs (section 6) is never overlapped: the next card starts past its tabs, and the other gaps squeeze
   further to make that room.
3. When Normal would show less than half of a card (`SHOW_MIN`), the side goes Compact. It comes back only when every card
   would show 60% (`GROW_SHOW`), so one card coming and going never flips the size.

A side never takes a size whose band holds fewer lines than it needs. Past the sliver at Compact, the side is called
overcrowded and squeezes evenly.

## 4. What stands where

- **Kinds.** The worker says what a card is; the page never guesses from a name. A creature is a creature whatever else it
  is. A land that is not a creature is a land. Everything else is an "other permanent": artifacts, enchantments,
  planeswalkers, battles, and anything unknown.
- A permanent that changes type moves to its new line at once.
- A face-down permanent is laid out for each viewer by what that viewer may know.

### Creatures

- Each row is centered and grows from the middle outward.
- Rows fill one at a time: a row holds every creature it can side by side before the next opens (`fillFirst`). When filling
  would overlap, the creatures are split evenly. A side takes as few rows as show every creature whole.

### Lands

- A side's land row grows **leftward from a fixed spot**: the left edge of a hand of seven cards at that size
  (`landAnchor`). It never follows the live hand, so drawing or playing a card moves no land. Both players' spots are at the
  same place across the screen.
- Lands are placed first, as if the side had no other permanents.
- The row is remembered between boards. Untapped piles keep their places, and an emptied place is held until that side's next
  untap step, when the row tidies.
- Tapped lands, and lands picked to pay, stand in a group at the row's far left. When the left stretch is already full the
  group goes to the row's right end instead, so no untapped pile moves.
- **Tapping lands moves only lands.** The row keeps room for up to three tapped piles from the start (`TAPPED_ROOM`), so where
  the other permanents stand never depends on what is tapped. A land that comes may widen that room, up to the same limit;
  tapping never does. The tapped group overlaps itself to fit, its tap mark and count showing, before any other card gives
  way.
- When the left stretch is full, the row goes on to the right of the spot if it shares its line with nobody, then wraps onto a
  spare line from the same spot, then squeezes; then the side goes Compact.

### Other permanents

- They stand at the **right end of the land row**, as many as fit side by side while every land keeps its line and its
  place. The order, from the lands outward (`regionRank`): tokens, other artifacts and enchantments, then planeswalkers and
  battles; oldest first in each.
- The rest stand at the **right end of the middle line**. When creatures need that line too they share it, creatures from the
  left and the rest from the right, half a card's step between them (`SHARE_GAP`). Both squeeze alike, and only when the line
  is full.
- One that stood on the middle line goes back to the land row only while one more card would still fit there, so a card at the
  edge does not hop to and fro.

## 5. Combat

While there is combat, each side's **front line**, the one nearest the middle, holds its fighters.

- **While you choose attackers nobody else moves**: a chosen creature steps toward the middle from its own place
  (`STEP_FORWARD`). The row arranges itself once, when the attack is sent.
- **Attackers step forward** onto their side's front line. The side's other creatures step back a line; a side whose every
  creature attacks needs no extra line.
- **Each blocker stands facing the attacker it blocks** (the first, if it blocks several), across the middle and never on it.
  Several blockers of one attacker stand side by side, centered on it, and the attackers' line makes room. A group that would
  overlap the one before it moves along; past the line's edge the groups move back; when they cannot stand side by side at
  all the line squeezes like any other.
- Blockers of one attacker stand in the order they came.
- **No land moves** before, during or after combat. A side's lands keep the lines they have out of combat.
- When that leaves no line for the creatures that stay home, they stand at the front line's right end. When there is no
  middle line, the other permanents that stood there keep the front line's right end too. From the left: fighters,
  creatures that stay home, other permanents, `SHARE_GAP` between the groups. The fighters stay centered on the whole line
  while they clear the others, then in their own stretch; when crowded, every group squeezes alike.
- Nothing covers anything where the two front lines meet. The gap across the middle opens while blocks are set (`FIGHT_GAP`),
  so the blocks' marks show.
- When combat ends, every card glides home.

## 6. Attached cards are side tabs

An Aura or Equipment on a permanent is a **tab on its host's right edge**, as tall as the card, `TAB_W` = 0.12 of the card's
height wide, with its name reading along it.

- The host's slot is wider by its tabs (`tabRoom`), so the next card makes room and no tab sits under it.
- Past four tabs (`TAB_FAN`) they fan over each other in the room of four and a little more (`FAN_EXTRA`).

## 7. Piles

- Identical permanents pile, at most 15 to a pile (`PILE_MAX`); the next starts another.
- Two cards pile only when **everything the board shows about them matches**, so a pile never hides a difference that could
  change a choice. Anything new the board learns about a card must be added to `identity`, or make the card stand alone in
  `pileKey`. Only the artwork is left out, on purpose. A copy piles only with copies of the same card, and a prepared creature
  only with prepared ones.
- These always stand alone: a face-down card, a card with an attachment or attached to another, a blocker that faces no pile
  of twins, a soulbond-paired card, a card holding others, and a card being paid with or held in place.
- Attackers pile when they attack the same thing. A pile of attackers whose blockers are twins faces a pile of those
  blockers.
- **Piles keep their order.** When cards tap, attack, block, change or leave, the pile that kept most of the old one's cards
  keeps its place (`keepOrder`), and the cards that left it stand right after it. A new permanent stands last. A tie goes to
  the older pile.
- Switch Sides hands each player's remembered rows to that player's side of the screen.

## 8. The card being cast

- The big card of a spell being cast, for either player and for a spectator, is drawn at the **stack's next slot**
  (`castingStackBox` in `casting/stepAside.ts`), so the middle of the table is never covered.
- It is two and a half table cards tall, at most half the window, and grows left from the stack's column. It stays under the
  turn track, its cost above the hand, and it never reaches the side rail.
- Over a stack it waits just left of the stack cards' caster pictures and numbers, so they stay in sight.
- The step aside, the aim line and the question window all measure from this one box.

## 9. A waiting companion

A companion waiting beside a plate has its own box in the table's geometry (`companion.ts`). That side's lines, hand and pile
fan, and the stack's lane, all keep clear of it. Every helper reads that one geometry and never works out its own.

## 10. Where the measures come from

They were measured on 2026-10-14 from the layout the owner had drawn by hand at 1920×1080, 2560×1440 and 3840×2160. The three
drawings were the same once divided by the height, and one half was the exact mirror of the other. Those proportions, turned
back into rectangles, matched all 36 of the drawings' boxes to within 0.15 px.

## 11. A game for 3 or 4: the Turning Table

Canvas 113. A game for 2 has none of this and is laid out as above, unchanged.

- `around.ts` says who sits where: 1 player across, the others at the left and right in turn order (whoever plays after you at
  your left). With 3, the 1 at the side stays on their own side as the table turns. A player who is out has no place.
- `useAcross.ts` turns it: to whoever's turn begins, never on your own turn, never while you are choosing something (it turns
  once you have). A click on a name or a plate turns it, and it stays until the next turn begins.
- Each strip at the side is 222 of 1080 wide and the top half high, its pane inside the gold edge; the half across keeps what is between them. `wings.ts`
  places its cards: the commander first and bigger, creatures, the others, then all lands on 1 pile with its count. Cards
  shrink when the strip is full; none leaves it.
- The stack stands left of the strip at the right (`stackRight`), and a small card pointed at is shown large beside its strip.
- Every other player has a small plate, in turn order (`plate.ts` `SMALL_H`).
