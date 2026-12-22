// Spec 0184 (Phase 12 Standard 5 items 7 and 9; Decisions 46 E5 A and 47 E7 b)
// -- leaving the stack, and an ability paid like a spell: the pure parts.

import { STACK_SCALE } from "./effects";
import { EASE, T } from "./lookValues";

/**
 * E7 b -- an activated ability's own card while it is paid: about 1.5 times
 * the old small paying card (2.25 table cards against a spell's big card's
 * 2.5), so landing on the readable stack (3) is almost a pure move.
 */
export const ABILITY_PAY_SCALE = STACK_SCALE * 1.5;

/**
 * E7 b -- a stack card rises from the ability's paying card only when that
 * card was drawn this recently (the board that put it on the stack follows
 * the last payment step at once; anything later is a new ability).
 */
export const PAY_RISE_FRESH_MS = T[4000]; // not paced: a wait (spec 0106)

/**
 * E7 b -- how long the ability's paying card stays once nothing holds it any
 * more (the question over, its last ball landed): the stack card's board
 * comes within it, so there is never a frame with neither.
 */
export const PAY_LINGER_MS = T[400]; // not paced: a wait (spec 0106)

/** E5 A -- how high a resolving spell's card lifts off the stack while its spark runs, as a share of a card. */
export const LIFT_SHARE = 0.06;
/** E5 A -- and how much it swells meanwhile. */
export const LIFT_GROW = 1.04;

/**
 * E5 A -- the resolving spell's card (inside its ghost, transform only):
 * it lifts and swells a little over [liftMs] while it waits on the stack,
 * holds that for the first part of its glide, and is back to itself as it
 * lands in its pile ([moveMs]).
 */
export function liftFrames(liftMs: number, moveMs: number, cardH: number): Keyframe[] {
  const total = liftMs + moveMs;
  const up = `translateY(${-cardH * LIFT_SHARE}px) scale(${LIFT_GROW})`;
  const rest = "translateY(0px) scale(1)";
  return [
    { offset: 0, transform: rest, easing: EASE.settle },
    { offset: liftMs / total, transform: up },
    { offset: (liftMs + moveMs * 0.3) / total, transform: up },
    { offset: 1, transform: rest },
  ];
}

/**
 * E7 b -- the activated ability being paid for, as Board draws it: only while
 * its payment question is asked ([asked]), only an activated ability (a
 * trigger or a spell is not paid this way), and only with its card known.
 */
export function payingAbility(
  asked: boolean,
  about:
    | {
        kind: string;
        name: string;
        card?: string | null;
        effect?: string | null;
        keyword?: string | null;
      }
    | null
    | undefined,
): { id: string; name: string; does: string | null; keyword?: string } | null {
  if (!asked || !about || about.kind !== "ability" || !about.card) return null;
  // Spec 0258 item 19 -- a foretell is named on its card ("Foretell", not "Ability").
  const keyword = about.keyword === "Foretell" ? { keyword: about.keyword } : {};
  return { id: about.card, name: about.name, does: about.effect ?? null, ...keyword };
}

/**
 * Spec 0254 (Decision 120) -- the other player's activated ability while its
 * mana flies to it, drawn as the payer sees it: its card, by the card the
 * payment is for, only when that card is on this viewer's battlefield (its
 * name and picture are public there; nothing else is guessed, HID-001), with
 * their edge.
 */
export function watchedAbility(
  board: { seat: number; battlefield: readonly { id: string; name: string }[] } | null,
  payment: { for: string | null; seat: number },
): { id: string; name: string; does: null; theirs: true } | null {
  if (!board || payment.seat === board.seat || !payment.for) return null;
  const card = board.battlefield.find((c) => c.id === payment.for);
  return card ? { id: card.id, name: card.name, does: null, theirs: true } : null;
}
