# 0249 — A cast moves as one card

**Status:** **Approved by the owner 2026-12-19, by prompt: "Yes, build them now"** (Phase 12 Decision 114).
Built, released in 1.112.0.

Four things the owner saw while playing. Each is one fault, fixed where it starts: no new look, word or option.

## What changes

1. **No small copy goes to the graveyard when you cast a card.** The table treated a card gone from your hand with no
   known destination as "gone to the graveyard". A card being cast, or on the stack already (a free spell), is the big
   card or the stack's card; nothing else of it moves.
2. **Cancel a spell and only the big card goes back to your hand.** Its place in the hand stays open until the big card
   lands on it. That place can be clicked all the while, to cast the card again.
3. **The box about the card comes when the card is at its place**: to pay, to choose a target, a mode or an extra cost.
   Lit lands and targets, Cancel and Escape answer from the first moment. The box always comes: at once with reduced
   motion, and 1.8 seconds after the cast at most, when nothing says the card has landed (a hidden tab). A click or a key
   hurries the card, so the box comes sooner.
4. **The mana orb leaves the land you clicked and lands on the circle it pays.** It used to leave the place the land
   takes among your tapped lands, and to aim at where the circle was while the card was still rising. The other player
   sees the same.

## Rules check

Nothing about a rule changes: the game asks the same questions at the same moments and takes the same answers. Only
when the box is drawn, and where pictures move, is different.

## Noticed, not changed

The "Next" plaque comes about 0.2 seconds after the card lands on the stack. Your own free creature (Ornithopter) does
not rise as the big card; it slides onto the stack. While the box is on its way, Escape does not press a "no" that only
the box has; where Cancel is offered, it works.

*(2026-12-21, a documentation check: the "Next" plaque is gone since spec 0256 (item 1); the Next label under the act
button took its place. Item 4's orb was put right again by spec 0253 (item 2), for the last land of a payment.)*

## Checks

| | |
|---|---|
| 1 to 4 | `match-cast-moves.spec.ts`: a real game at 1920 x 1080 and 2560 x 1440, every frame: the card drawn in one place, the box only once the card is still, the orb's first and last place |
| 3 | `fixes0109screen.test.tsx`: no box while the card has not landed, and one after 1.8 seconds when it never says so |
| 4 | `fixes0062.test.tsx`: the orb's first and last place, the land already tapped and the card still rising |
| 3 | `match-mode-cancel`, `match-one-move` and `match-lands-stay-put` now wait for the box before they answer it; what they check is unchanged |
