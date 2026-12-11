# 0188 — The block clasp becomes a blue tether

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 14: "A: blue tether")**, Phase 12
Decision 56. **Built (on main), not released.** The owner approved a wider gap during blocks
(by prompt, 2026-12-11, after the first shots): about 28 px instead of the table's 12.
**Follows:** spec 0186 (the blue block clasp it replaces), Decision 51 D8b, Phase 10 A-12 (a
blocker stands in line with its attacker).
**Canvas:** Canvas 14, option A (`local/notes/phase-12/canvases/canvas-14-block-look.html`).

## What the player sees (plain English)

- **A blue tether per fight.** A short blue line (the block blue, about 3 px, round ends) runs from
  the foot of each blocker -- the middle of its edge facing the attacker -- curving to its
  attacker. All the lines of one fight meet at one small blue shield (about 9 px across the
  middle, a block-blue rim, a light shield on it) in the gap just above the attacker.
- **A wider gap while blocks are set (owner, 2026-12-11).** Each side's creature lines -- the
  fight row nearest the middle and the creature lines behind it -- glide out from the middle, so the
  gap between a fight's blockers and its attacker opens from about 12 px to 28 px (scaling with the
  screen). They use only the spare room before the next line that stays: lands, other permanents
  (spec 0163), the hands and the rail never move, and no line comes nearer another. Where a side has
  no spare room the gap opens less, and the shield still keeps off every name. After combat the
  cards glide back.
- **The same for one, two or three blockers**, for either player, on either side of the table.
  With one blocker straight above its attacker the line is short and the shield is most of what
  you see, as on the canvas.
- **Touching no words.** The shield sits centred in the gap, a pixel clear of both cards: no name,
  no bottom line. Each line drops about 14 px to it, so the curves show. Where the gap is too
  narrow for that, the shield keeps off the lower card's name first.
- **Kept:** the blue and orange rims, the centre sigils, blockers lining up with their attacker,
  and pointing at a card of a fight brightens its tether and dims the others. A blocker not in line
  with its attacker (one blocking several) keeps its block line.
- **Nothing jumps.** The tether arrives once the cards have glided into line, and fades when combat
  ends. If the table moves under a fight, the old tether fades out as the new one fades in.
  With "reduce motion" it is simply there.

## Calls I made

- The line starts at the blocker's middle (as on the canvas), not at the overlap with the
  attacker, so two blockers make two curves into one shield.
- The shield is centred in the gap, its ring at least 1 px from each card's edge read along its
  width (a tapped attacker leans).
- The room is made by the existing placement (`layout.ts`, `spreadFights`, after every line is
  placed): whole creature lines step out together, never one card, so the line-up and the
  stay-home creatures at the front line's right end (spec 0164) keep their rows.
- Only opacity moves (spec 0069's rule for the board's marks); the shape is drawn where the cards
  end up.

## How it is built

- `frontend/src/battlefield/layout.ts`: `FIGHT_GAP` (28 px at 1920x1080) and `spreadFights`.
- `frontend/src/battlefield/Board.tsx`: the fight's geometry (`blockTethers`) in place of the
  clasp, and its drawing in the arrows' SVG (`data-block-tether`), lines under the shield. The
  fade-out of a tether that goes uses the board's leaving lines (spec 0063).
- `battlefield.css`: `.bf-block-tether*` -- arrival, glow, brighten and dim, reduced motion.
- Colours from `colours.ts` only: `block` (lines and rim), `blue20` (shield), `blue12` (its dark
  ring), `blockInk` (the shield picture). No corner radii (circles and lines).

## Checks

- `Board.test.tsx` F-0188-A: one, two, three, four and five blockers and the one-on-one fight,
  from both seats: one tether per fight, a line per blocker from its foot to one shield, the
  shield's ring and every line clear of every card's name bar; the gap at least 26 px; the shield
  touching neither card; each line dropping at least 10 px. F-0188-B: no arrow to blockers;
  pointing brightens and dims. `layout.test.ts` F-0188-C: the gap 28 px while blocks are set and
  the table's own after combat, lands, noncreatures and the hand unmoved, nothing overlapping;
  the A-11 sweep (thousands of boards, tilt included) still finds no line or card covering
  another. Mutation checks, each caught: the shield moved onto the name, the lines removed, the
  tether removed; then a 14 px gap, no spread at all, the shield on the lower card's name, the
  shield on the upper card's bottom line, flat lines.
- `fixes0066.test.tsx` (fades when combat ends), `fixes0069.test.tsx` (reduce motion).
- `e2e/match-states.spec.ts` on stack B: both pages, a two-on-one and a one-on-one fight; the
  shield's size and place, the gap down the shield's line (at least 26 px), the shield's clearance
  from every name and bottom line, each line's drop, all measured in the real page; after combat
  the tethers go and the gap is the table's own again.
  `e2e/battlefield.spec.ts`: every fight tied once by a tether or a block line.
- Shots in `local/notes/phase-12/shots/0188/`.
