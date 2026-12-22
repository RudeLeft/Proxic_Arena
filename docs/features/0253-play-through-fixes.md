# 0253 — Nine fixes from the owner's play-through of 1.112.0

**Status:** **Approved by the owner 2026-12-20 (Decision 119, by prompt on Canvas 50).** Built 2026-12-20, released in 1.113.0.

The owner's words and pictures: `local/notes/phase-12/owner-feedback-2026-12-20/`. The drawing is the target:
`local/notes/phase-12/canvases/canvas-50-play-through-fixes/`.

## What changes

1. **A hand card pointed at rises in its place (Firefox).** In a window taller than 1080, Firefox first drew the big card near
   the bottom of the screen. The same fault moved a card arriving on the stack and the known top cards of a library.
2. **The mana orb leaves from the land that was clicked.** A click moves the land to the tapped lands before the game says what
   it paid, and the last land of a payment sent its orb from there.
3. **Pointing at the Ring on a plate shows its four lines,** the reached ones lit, as its window does.
4. **Nothing changes for the order of Meriadoc's and the Ring's triggers:** both trigger on the attack, and their controller
   orders them (CR 603.3b).
5. **"List choices" closes by a cross in its corner or a click outside it.** That click does nothing else. "Hide the list" goes.
6. **Blocking says why not.** A creature that can block none of the attackers is no longer offered; clicking it says which rule
   stops it ("It can't block Frodo Baggins: a Ring-bearer can't be blocked by creatures with greater power."). Pointing a
   blocker at an attacker it can't block says why, and it stays chosen. It never blocks another attacker instead. When none of
   your creatures can block, the game goes on without asking, as before.
7. **A lifted target has one gold outline:** the outline and its arrow move with the card.
8. **A target keeps its outline until its counter shows.** It went as the spell left the stack, before the counter came.
9. **The button at the side has one shape,** and Cancel has the card's name on its own line in plain letters, whole however long.
   "Choose what they block. Esc takes them back." replaces a sentence that was cut off.
10. **A shield is always on a blue button, a sword on an orange one:** "To blocks" and "To damage" too.

*(2026-12-21, a documentation check: two items were changed by later specs. Item 7: since spec 0254 (item 7) a target lights
gold where it is and no longer lifts. Item 9: since spec 0255 the side button is one 216 x 58 box with a short heading; Cancel
says "Back to your hand (Esc)" and the card's name moved to its hover note, as did "Choose what they block. Esc takes them
back.")*

## Rules check

- Which blocks are legal is the game's own answer, unchanged. Only the offer and the words change.
- The reason is the stopping ability's own text, or its keyword's reminder text. When the game has none: "It can't block ...".
- Nothing hidden is sent: attackers and their abilities are public, and a face-down attacker is called "the face-down creature".

## Proof

Unit tests for each (`fixes0253`, `fixes0062`, `combatPlan`, `plate0250`, `wording0113a`, `WhyNotBlock0253Test`), real games on
a test server with each picture looked at, and item 1 in real Firefox.
