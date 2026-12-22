# 0190 — No beam to a stack card's target; a pointer above the target

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 18: "D: pointer above" and
"Always, front card")**, Phase 12 Decision 62. **Released in 1.99.0.**
**Follows:** spec 0069 (the beam and its ripple), spec 0088 (the four sight corners), spec 0100
items 3-9 (whose beam, kicked, overloaded, evoked, shares, the swing), spec 0181 (every stack
item's beam, the owner's edge colours), Decision 61 / spec 0189 (no source thread).
**Canvas:** Canvas 18, option D (`local/notes/phase-12/canvases/canvas-18-target-mark.html`).
*(2026-12-21, a documentation check: two changes since. "Magenta" is dark red (spec 0192, Decision 64, the same release). On a table card the pointer now sits inside its target, just under the name (spec 0212, Decision 86 F-B, `TargetPointer.tsx` `pointerTop`), so it no longer stands over the row above; a stack card's and the life shield's stay above. The open point at the end was settled by Decision 66: kept.)*

## What the player sees (plain English)

- **No beam.** Nothing is drawn from a spell or ability on the stack to what it targets. The words
  under the stack ("→ Meriadoc Brandybuck") and the plaque already say what it aims at.
- **A pointer above the target.** The target wears a small glowing arrow just above it, pointing
  down at it and bobbing gently, and a thin outline round it. Gold when the spell or ability is
  yours, magenta when it is the other player's -- the colours of the stack cards' own edges.
  Today's corners and the small ring in the middle of the card are gone.
- **Always the front one.** The front stack card's targets always wear it. Pointing at a lower
  stack card shows that one's targets instead, while you point.
- **A player target:** the arrow above their life shield, and the thin outline follows the shield's
  own shape. **A stack card target** (a counterspell's): the arrow above that stack card.
- **While you choose targets for your own spell,** each card (or player) you have chosen wears the
  same pointer, gold. The other player's choices are never shown before they are sent (Decision 39).
- **Reduced motion:** the arrow stands still.

## Calls I made

- **Every beam from a stack card goes**, not only the one to a target: the overloaded fan (its
  cards all wear the pointer, as they all wore the corners), the kicked spell's second strand and
  the evoked spell's grey beam to its graveyard. Kicked and evoked are now said only in the stack
  card's close-up (`SpellMarks.tsx`'s words there), not on the board. With no beams, the gold stud
  they left from (spec 0066 item 2) goes too.
- **Divided damage** (spec 0100 item 4: Arc Lightning's "2" and "1" stood on the beams) now stands
  in a small round tag beside each target's arrow, so that number is not lost.
- **The beam's swing** to a new target (spec 0100 item 8) went with the beam: the pointer simply
  moves to the new target. The game screen still holds that board a moment (`RETARGET_HOLD_MS`,
  1.2 s; was `SWING_HOLD_MS`, the swing's length, at most 1.5 s), now with reduced motion too, so
  the caster sees its spell's pointer on the new target before the spell resolves (owner
  2026-11-18; without it the real game showed the Bolt resolved before it was ever seen on
  Spellskite).
- **When it shows:** as soon as the item is on the stack, also while a trigger is still rising onto
  it; never while the other player's cast is still hidden on its way (HID-005), and never their
  targets before they are sent (Decision 39).
- **It is drawn over the row above.** At 1920 x 1080 the rows are a few pixels apart, so the arrow
  stands over the foot of the card above; the targeted card draws over its neighbours
  (`LEVEL.marked`, as a card picked to attack or block does) so the arrow is never hidden under
  that row. On a stack card the arrow stands over the bottom of the strip of the card behind it.
- **A stack card is drawn at the table's card size and scaled up to be read** (spec 0181): its
  pointer undoes that scale, so its arrow and outline are the same size as on a table card. A
  close-up drawn larger keeps the arrow at most a 160-high card's.
- **Spec 0189's gold lift** on the targets of a stack card you point at stays; it and the pointer
  are worn together.
- **Kept, not stack beams:** a card of copies waiting beside the stack (spec 0082) still draws its
  beam from where it waits -- it is not on the stack yet; the beam that follows your mouse while you
  choose (spec 0069 items 5 and 7, `AimPointer`); the counterspell's strike, a fizzle's beam and a
  copy's spark as the spell resolves (specs 0074, 0079: they happen once, as it leaves); attack
  blades and block tethers.
- Sizes from the canvas's 128-high card, as fractions of the card's height: a 22 x 14 arrow, its
  point 10 px above the card, bobbing 5 px every 1.4 s; a 2 px outline. On the life shield, as on a
  96-high card.

## How it is built

- `frontend/src/battlefield/TargetPointer.tsx`: the pointer (outline, arrow, share tag), in place of
  `Sight.tsx`. Used by table cards, stack cards, the peek card out of a graveyard tile, the fans and
  the zone viewer.
- `frontend/src/battlefield/Board.tsx`: the stack items' beam loop, the studs and the swing removed;
  `targeted` (the focused item's targets and hits) and the chosen targets wear the pointer
  (`Marks.targeted`, `.theirs`, `.share`) and draw at `LEVEL.marked`.
- `frontend/src/battlefield/GameScreen.tsx`: `plateFacts` says whose item targets the player
  (`targetedBy`) and its share; the life shield wears the pointer; the swing hold is now
  `RETARGET_HOLD_MS`.
- `battlefield.css` `.bf-tpointer*` (only transform animates; the glow is a still drop shadow, spec
  0090); `game.css` the shield's outline (`.gs-targeted`, `.gs-targeted-theirs`). Colours
  `gold-edge` and `theirs` (spec 0181's edges).

## Checks

- `fixes0190.test.tsx` F-0190-A..E: no beam drawn for a stack item's targets (nor a stud, an
  overloaded fan, an evoked grey beam); the pointer above the front item's target, gold for yours
  and magenta for theirs; pointing at a lower item moves it to that one's targets; a player target's
  pointer above the life shield in the item's colour; chosen targets wear it gold; the share tag;
  reduced motion stops the bob and only transform animates; a stack card's scale undone; the
  targeted card over its neighbours. Each mutation-checked.
- Updated: `fixes0069`, `fixes0088`, `fixes0100`, `fixes0100screen`, `fixes0181b`, `fixes0108screen`,
  `look.test.ts`, `motion.test.ts`; e2e `battlefield.spec.ts` (no target lines for the stack),
  `match-stack-read.spec.ts` (no beams, no studs; the pointer on the front item's target),
  `match-spell-choices.spec.ts` (no beams; magenta pointers with their shares on the Ogre and above
  the shield; the chosen Ogre gold while choosing; the Bolt's gold pointer on Spellskite; the peek
  card wears the pointer). `fixes0100screen` item 8: the board held `RETARGET_HOLD_MS`.
- Shots in `local/notes/phase-12/shots/0190/`.
- **Added at Gate 9 (2026-12-12), F-0190-G:** the "When it shows" guard had no bite test of its own
  (HID-004, TEST-004). `fixes0190.test.tsx` F-0190-G: their Shock while its card is hidden on its
  way wears no pointer and does once it has landed; with the hidden item in front, no pointer at
  all; their copies still being aimed beside the stack (spec 0082, `copying`) put none on their
  targets, and do once sent onto the stack. `fixes0179screen.test.tsx` F-0190-G, the real game
  screen: Bob's Shock at Alice's Bears and at Alice -- no pointer on the Bears or above her life
  shield while his back turns over, is held and glides in; both wear his once it lands.
  Mutation checks, each caught: the board's `hiddenStack` filter removed (3 tests fail);
  `plateFacts` ignoring `stackHidden` (the screen test fails); copies on their way feeding the
  pointer (1 fails).

## As built / open

- **The stack-pile pointer over the strip of the card behind -- awaiting owner (recorded at Gate
  9, 2026-12-12).** As built above ("It is drawn over the row above"): on a stack card, the
  pointer's arrow stands over the bottom of the strip of the card behind it, so it can cover part
  of that card's strip text (its "→ ..." line). Seen in the 0190 shots; no owner decision, ROADMAP
  row or Discovery entry recorded it until now. Choices for the owner (a short canvas): accept it,
  nudge the arrow, or clip it at the strip. Not changed until the owner picks (Decision 4: a
  canvas first).
