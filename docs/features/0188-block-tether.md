# 0188 — The block clasp becomes a blue tether

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 14: "A: blue tether")**, Phase 12
Decision 56. **Built (on main), not released.**
**Follows:** spec 0186 (the blue block clasp it replaces), Decision 51 D8b, Phase 10 A-12 (a
blocker stands in line with its attacker).
**Canvas:** Canvas 14, option A (`local/notes/phase-12/canvases/canvas-14-block-look.html`).

## What the player sees (plain English)

- **A blue tether per fight.** A short blue line (the block blue, about 3 px, round ends) runs from
  the foot of each blocker -- the middle of its edge facing the attacker -- curving to its
  attacker. All the lines of one fight meet at one small blue shield (about 9 px across the
  middle, a block-blue rim, a light shield on it) in the gap just above the attacker.
- **The same for one, two or three blockers**, for either player, on either side of the table.
  With one blocker straight above its attacker the line is short and the shield is most of what
  you see, as on the canvas.
- **Never over a name.** The shield sits wholly above the lower card of the fight -- the attacker
  when it stands below its blockers, the blockers when they stand below it -- so it never covers a
  card's name. It may rest on the upper card's foot.
- **Kept:** the blue and orange rims, the centre sigils, blockers lining up with their attacker,
  and pointing at a card of a fight brightens its tether and dims the others. A blocker not in line
  with its attacker (one blocking several) keeps its block line.
- **Nothing jumps.** The tether arrives once the cards have glided into line, and fades when combat
  ends. If the table moves under a fight, the old tether fades out as the new one fades in.
  With "reduce motion" it is simply there.

## Calls I made

- The line starts at the blocker's middle (as on the canvas), not at the overlap with the
  attacker, so two blockers make two curves into one shield.
- The shield's ring stops 1 px above the lower card's top edge, read along its width (a tapped
  attacker leans).
- Only opacity moves (spec 0069's rule for the board's marks); the shape is drawn where the cards
  end up.

## How it is built

- `frontend/src/battlefield/Board.tsx`: the fight's geometry (`blockTethers`) in place of the
  clasp, and its drawing in the arrows' SVG (`data-block-tether`), lines under the shield. The
  fade-out of a tether that goes uses the board's leaving lines (spec 0063).
- `battlefield.css`: `.bf-block-tether*` -- arrival, glow, brighten and dim, reduced motion.
- Colours from `colours.ts` only: `block` (lines and rim), `blue20` (shield), `blue12` (its dark
  ring), `blockInk` (the shield picture). No corner radii (circles and lines).

## Checks

- `Board.test.tsx` F-0188-A: one, two, three, four and five blockers and the one-on-one fight,
  from both seats: one tether per fight, a line per blocker from its foot to one shield, the
  shield's ring and every line clear of every card's name bar, the shield just above the lower
  card. F-0188-B: no arrow to blockers; pointing brightens and dims. Mutation checks: the shield
  moved onto the name, the lines removed, the tether removed, the canvas's gap-centred spot --
  each caught.
- `fixes0066.test.tsx` (fades when combat ends), `fixes0069.test.tsx` (reduce motion).
- `e2e/match-states.spec.ts` on stack B: both pages, a two-on-one and a one-on-one fight; the
  shield's size, place and clearance from every name bar measured in the real page.
  `e2e/battlefield.spec.ts`: every fight tied once by a tether or a block line.
- Shots in `local/notes/phase-12/shots/0188/`.
