# 0251 — Message boxes: even margins, no search box on cards, one note look

**Status:** **Approved by the owner 2026-12-19 (Decision 116, by prompt on Canvas 48).** Built, released in 1.112.0.

The drawing is the target: `local/notes/phase-12/canvases/canvas-48-message-boxes/` (`shots/*-new.png`). The measurements of
today's windows, and where each fault is in the code: `local/notes/phase-12/owner-fixes-2026-12-19/windows/REPORT-WINDOWS.md`.

## What changes

1. **Every game window has the same space on its left and its right.** Its cards, piles, dice, colors and short answers are
   centered, each wrapped row too. Words start at the left and wrap. The cards set the width, with a least width for the
   words; a long title wraps instead of widening the window. Peek stands at the bottom left, the buttons at the bottom right.
   This holds for every window the report lists as faulty, the graveyard and exile viewer included (no fixed 1180 px).
2. **No search box over card pictures:** library, top cards, sideboard, cards from several places, graveyard, exile,
   battlefield. The All, Spells and Lands buttons stay. The box stays for long lists of words (creature types), where it is
   ready to type in when the window opens, and for naming a card.
3. **One note look.** The refusal beside the act button ("Mogg Flunkies can't attack alone"), "This card can't do anything
   right now" and the wrong-click reason take the standard green note: a title, and the reason below when there is one. Same
   places, same times, same shake, same spoken alert.
4. **The game menu's problem line** takes the orange the other windows use.

Unchanged: the connection, reconnecting, invitation and update cards (one family on every page); the windows that are already
even; seven cards of a hand in one row (spec 0104).

## Rules check

No question, option or answer changes: every card the game offers is still in the window, by scrolling.

*(2026-12-22, a documentation check: the boxes' spoken alert went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
