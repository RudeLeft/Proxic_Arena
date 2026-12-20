# 0254 — The attack arrow, the tapped sign, paying for an ability, and four more of the owner's notes

**Status:** **Approved by the owner 2026-12-20 (Decision 120, by prompt on Canvas 51; item 9 Decision 121, Canvas 52).** Built, released in 1.114.0 (2026-12-20).

The owner's words and pictures: `local/notes/phase-12/owner-feedback-2026-12-20b/` (OWNER_WORDS.md, ANSWERS.md). The drawing is
the target: `local/notes/phase-12/canvases/canvas-51-arrow-tap-hourglass/`.

## What changes

1. **The attack arrow follows the mouse.** From the moment you pick an attacker (or several), a fire arrow (today's molten
   colours, a real arrowhead, light running toward its end) runs from it to the mouse, and snaps to a player's life shield or a
   planeswalker or battle as you point at it. It starts at a round orange stud on the attacker's edge that faces where it goes,
   so it never crosses its own card. Several attackers going to the same place join into one arrow: their lines meet above
   them in smooth curves and go on as one, with one head. Arcs are smooth, with no corners or odd bends.
2. **After you choose, it strikes, then fades** in about a second. Pointing at an attacker shows its arrow again. An attack at
   a planeswalker or battle still shows all the time (spec 0069).
3. **Blocking the same way, in blue.** Picking a blocker, a blue arrow follows the mouse to the attacker; once chosen, today's
   blue tether and shield (spec 0188).
4. **The tapped sign is the owner's Tapped.svg** (the tap symbol printed on cards): its turned card and arrow, in ivory on the
   dark face of today's silver tile, the same size and place as now.
5. **The waiting button's hourglass is the lobby's** (spec 0157's gold caps, glass and sand), filling its circle.
6. **Paying for an ability shows on its own card,** at the stack's next spot, also when the stack is not empty (it sat on the
   front stack card, which is another card). The words "Still to pay" go. Small cost circles stand under the card; each mana
   paid flies there and its symbol stays in the circle (a Forest's green tree). A trigger's cost is paid the same way, under its
   own card.
7. **Nothing gold rises off a card when a counter lands.** A new mark (vigilance from Mushroom Watchdogs) grows in place in its
   silver tile; it no longer rises off the card in a gold-edged square and drops back. Pointing at the stack lights its source
   and targets gold where they are; they no longer lift (and so never snap back down). A counter's number changes when the
   effect arrives, not before.
8. **"This turn" is one button** under each player's name. One click opens the list of the turn; it stays open until the button
   is clicked again, a click lands elsewhere, or Esc is pressed. The three small pictures go.

9. **The act button's coins carry the owner's pictures** (Decision 121, Canvas 52 D): a dark coin, its ring in the button's
   own colour, each picture fitted inside the circle; the waiting coin takes the sheet's hourglass (so item 5's lobby hourglass
   is not on the button after all). The paused screen's pause and waiting coins use the same pictures; play, the check ("is back,
   the game goes on") and fast-forward (catching up) are the owner's own, sent the same day.

## Rules check

Presentation only: what may attack or block, what is paid and what a counter does are the game's own answers, unchanged. The
arrow and circles show only what both players may see: attacks and blocks are public, an ability's cost is public.

## Proof

Unit tests for each, real games on a test server with each picture looked at (slow motion for the counter), and Firefox for the
arrow and the button.
