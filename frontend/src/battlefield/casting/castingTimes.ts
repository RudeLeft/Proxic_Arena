// The times of a spell being cast, and what is drawn while its card leaves.

import type { Box } from "../board/layoutTypes";
import { MOVE_EASING, paced } from "../motion/motion";
import type { Offset } from "./stepAside";
import { T } from "../look/lookValues";

/**
 * Spec 0072 -- the other player's card's Glide (A-00) into or out of its
 * place (spec 0110: the stack's next slot): from (or to) a place on the table, a table card turning about
 * `origin` there.
 */
export interface TheirGlide {
  box: Box;
  origin: { x: number; y: number };
}

/** Rises out of the hand, and flies away, in this long. */
export const FLY_MS = paced(T[560]);
/**
 * Owner 2026-11-01 (item 2) -- how long the cast card waits before it sets
 * off: long enough to hear that nobody answered and the permanent is
 * already on the battlefield (a few hundredths of a second in practice),
 * too short to notice.
 */
export const DECIDE_MS = T[150]; // not paced: a wait (spec 0106)
/** The short glide after landing when its place moved during the flight. */
export const SETTLE_MS = paced(T[140]);
/** The opponent's card: turning over, then held face up, before it flies. */
export const FLIP_MS = paced(T[420]);
export const HOLD_MS = T[650]; // not paced: a wait (spec 0106)
/**
 * Spec 0174 (Gate 7a E0 0.1) -- how solid the flight is as it lands on its
 * stack card: whole, so the card drawn under it in that frame takes over
 * with no dip (it was 0.35, then nothing, then a fade-in from 0).
 */
export const FLIGHT_END_OPACITY = 1;
/**
 * Spec 0179 (Decision 47 E1 A+) -- as it sets off, the card calms in this
 * long: the sway eases to straight, the sparks die down and the cost folds
 * into the card, while it already moves (Gate 7a E1 A: "over 250 ms").
 */
export const CALM_MS = paced(T[200]);
/** Spec 0179 -- the glide onto its place: Phase 10's easing (A-00), not the old flight's. */
export const JOURNEY_EASING = MOVE_EASING;

/**
 * Spec 0179 (Decision 47 E1 A+, Decision 46 E6 C) -- the casting card's
 * journey once it is cast or cancelled: where to ([to], read when it sets
 * off; null: its spell already gone -- spec 0216 (Decision 91 Q1 F5/F6): it
 * glides, solid, to [gone], its owner's graveyard or exile tile where the
 * card now is, and with no such tile it goes at once; it never fades), whether it
 * first turns face up there ([reveal]: the other player's back), whether
 * [to] is its battlefield place ([landing]), and where it was held aside
 * ([fromOffset]). [onDone] once it has arrived.
 */
export interface Leave {
  key: number;
  to: Box | null;
  reveal: boolean;
  landing: boolean;
  fromOffset: Offset | null;
  x?: number | undefined;
  /**
   * Spec 0216 (Decision 91 Q1 F5/F6) -- where its card went when its spell
   * left before this screen saw it on the stack (resolved at once): its
   * owner's graveyard or exile tile, as the board says; null when the board
   * does not put it there.
   */
  gone?: Box | null | undefined;
  onDone: () => void;
}

/** Spec 0266 item 6 -- a cast card's edge: the viewer's own gold, the other player's red. */
export type Edge = "mine" | "theirs";
