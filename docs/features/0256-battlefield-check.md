# 0256 — The battlefield check: the Next label, steady rows, Chat & Log, and the faults found

**Status:** **Approved by the owner 2026-12-21 (Decision 123, by prompt on Canvases 54 and 55).** Built, released in 1.116.0 (2026-12-21).

The drawings are the target: `local/notes/phase-12/canvases/canvas-54-battlefield/` and `canvas-55-label-and-chat/`. The evidence for
each fault is in `local/notes/phase-12/deep-dive-4-battlefield/` (`1-board-layout.md`, `2-board-motion.md`, `3-live.md`).

## What the owner chose

1. **The "Next" label** stands under the act button, as wide as it, 12 px corners, window colours, not clickable: a small "NEXT";
   the spell or ability with whose it is (yours gold, theirs red); then "→" and every target by name, wrapping. No "and N more", no
   count of what waits behind, no countdown line. It never moves the act button and never covers the player's plate. The strip on
   the stack card's edge says "2 targets" where it said "(and one more)".
   *(2026-12-21, a documentation check: as built, a label short of room first takes smaller words, then says its targets as
   a count ("2 targets"), and is not drawn at all when even that would reach the plate: `NextLabel.tsx`, `FITS`.)*
2. **Tapping lands moves only lands.** While a turn lasts, a side's artifacts, enchantments and the rest keep their places when
   lands tap; the tapped group overlaps itself to fit. The row tidies at that side's next untap.
3. **"Chat & Log"** is a button beside List choices, in the same button look, with the unread count in gold. A spectator's says
   "Play Log". The side tab goes. The window it opens is unchanged.
4. **No zZz on an attacking creature.**
5. **Swords show.** Where attackers overlap, the attack sign sits in the part of the card that shows, whole.
6. **One possible defender is not asked** for a token that enters attacking. Two or more (a planeswalker, a battle) still ask.
7. **A pile stays put** when one of its creatures (or other permanents) taps or leaves: the rest keep the pile's place and the one
   that changed steps out beside them.

## Faults fixed

8. A click or key no longer empties a countdown ring; it still hurries moving cards.
9. A window resize mid-move carries cards on to their new places without a snap.
10. An equipped creature keeps its shadow and its attack or block ring.
11. Blockers of one attacker keep their order when one changes.
12. Switch sides lays each player's lands from that player's own row.
13. A copy never piles with a card that isn't one, and keeps its mark; the same for a prepared creature.
14. A flyer that dies leaves from where it floats, and a card that dies while moving leaves from where it is drawn.
15. "Not enough mana right now" can be read and its button doesn't look ready; List choices never lies on a window's button.
16. Two targets in one graveyard show as two cards, not over a permanent's words.
17. "Change split" covers no card's name.
18. An attack, or a 13th flyer, doesn't restart or jerk other flyers; a row whose cards don't overlap sways as normal.
19. A land played by mouse travels like any other land played.
20. The graveyard target window doesn't move its cards after a pick.
21. In catch-up, the flashes, cracks and other effects run at the cards' speed.

## Proof

- Items 1-3 and 7-21: a test for each that fails on 1.115.0's code, checking what a player sees (places, sizes, words).
- Item 6: a worker game with Hero of Bladehold, one defender (not asked) and two (asked).
- Real games at 1920 x 1080 recording every frame for items 2, 7, 8, 9, 11, 14, 18; screenshots looked at.
