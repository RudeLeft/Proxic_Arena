# 0255 — The act button: one place, one size, one shape, always there

**Status:** **Approved by the owner 2026-12-20 (Decision 122, by prompt on Canvas 53).** Built, released in 1.115.0 (2026-12-20).

The drawing is the target: `local/notes/phase-12/canvases/canvas-53-act-standard/` (sections 2, 5, 6, 7).

## What changes

1. **One place, one size, one shape.** Every act button (pass, countdown, paused, waiting, Passing, One moment, Cancel, discard,
   attack, block, game over, leave, pause screen, catching up, Your move) is the same box: 216 x 58 at the same spot in the plate
   column, 12 px corners, 1 px edge, the coin in the same spot. None grows or shrinks; "Passing" is no longer a pill; Cancel no
   longer grows upward. A heading of one line; under it one line. Nothing ends in "…" in the game's own words (a test checks each
   fits in the widest letters, CI's Linux); a player's long name may still end in "…" as today.
2. **Short words** (Canvas 53 section 5): Next / To Main 2 (or To attacks, To damage, To your main phase); Pass / On to Main 2 (the
   next step, no name); End turn / Their turn next; To blocks / 2 attackers, 5 power; To damage / 3 power gets through; Resolve /
   Your spell or Their spell (or ability); Resolves in 5 / Click to resolve now; Paused / Resolve when you're ready; RudeLeft's move
   / Choosing a target (Making a choice, May respond, Choosing attackers...; no card name); Passing / Nothing to play; One moment /
   Nobody can respond; Cancel / Back to your hand (Esc) (the cancel's own short result for other cancels); Attack with two / 5
   power; Block with one / 2 power gets through. Discard, game over, pause screen and catching up keep their words where they fit.
   *(2026-12-21, a documentation check: as built, Paused's second line is "Resolve when ready", and its hover note says
   "Resolve your ... when you're ready.": `GameScreen.tsx`, the `windowPaused` button. Since spec 0256 the hover note names
   every target, and the Next label under the button says what resolves next.)*
3. **A hover note on every act button** (UI-017's one note), carrying what left the button: the card's name ("For Boggart
   Shenanigans", "Your Lightning Bolt"), why you're passing (the server's reason), "Nothing can attack", what Cancel undoes and that
   nothing is spent, how to change an attack. The screen reader keeps a full sentence (`aria-label`), as today.
4. **"Your move" while a window holds your choice** and Cancel isn't allowed (keeping your hand, scry, choose one, a "may", a
   trigger's target...): a quiet button like the other player's waiting line, the sheet's "ask" picture, heading "Your move", under
   it what the window asks in a few words ("Keep your hand?", "Scry 1", "Choose one", "Choose a target"). Not clickable.
5. **While List choices is open the combat and Cancel buttons stay,** held (greyed, unclickable) until the list closes (the list
   carries their answers); Next and Pass stay live, since the list has no Pass of its own on your move.
6. **Hover notes get the windows' 12 px corners** (every hover note).
7. "Attack with everything" and "Let it all resolve" stay above the button, as today.

## Proof

- A unit test renders every kind of act button and checks the shared box rules (one place, one size, 12 px corners, nothing that
  lets it grow).
- A test feeds every sentence the button can show through the widest letters and checks each fits its one line.
- A real game: every frame from the deal to a win has exactly one act button, always at the same box, through a window choice,
  List choices, combat, Cancel and passing.
- AGENTS UI-020 and its check.

*(2026-12-22, a documentation check: the act button's full sentence for a screen reader (`aria-label`) went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed, and its hover note carries the details.)*
