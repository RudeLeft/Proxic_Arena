// Spec 0070 (owner 2026-11-09) -- click-to-pay Ribbons. A cost paid by
// picking cards one at a time (tap five Elves, sacrifice two Mountains,
// return an Island...) marks each card the moment it is picked: a Ribbon in
// the cost's colour (since Amendment 1 a corner sign, PaySign.tsx; its word
// not drawn, kept for a screen reader), and a card picked to tap leans 5 degrees
// (TAPPED_TILT) -- never sideways before the cost is paid. Clicking a picked
// card again takes it back.
//
// What is picked, and what the cost does, is the game's
// (`decision.picking`); the page only draws it. The other player is never
// sent it, so their table shows nothing until the cost is paid. Pure, so it
// is tested without a board.

import type { Decision } from "../match";
import { T } from "./lookValues";

/** One card picked to pay: its Ribbon, whether it leans, and the answer that takes it back. */
export interface PayMark {
  word: string;
  tone: PayTone;
  lean: boolean;
  /** The answer that un-picks it ("unpick:card:12"). */
  actionId: string;
  /**
   * Spec 0210 -- picked for a mana payment (a land, mana rock or mana
   * creature tapped while "Pay the mana" is asked; since spec 0210b a
   * creature or artifact tapped for Convoke, Improvise or Waterbend). Spec
   * 0183's call (Decision 84 for the convoked): such a
   * card wears its TAP sign and never a numbered gem. Kept on the mark, so
   * it holds while the answer travels and through PAY_HOLD_MS, when there is
   * no question left to read it from.
   */
  mana: boolean;
}

/** The Ribbon's colours (game.css `bf-pay-<tone>`), by what the cost does. */
export const PAY_TONES = [
  "tap",
  "untap",
  "sacrifice",
  "exile",
  "hand",
  "library",
  "reveal",
  "discard",
  "other",
] as const;
export type PayTone = (typeof PAY_TONES)[number];

function toneOf(tone: string): PayTone {
  return (PAY_TONES as readonly string[]).includes(tone) ? (tone as PayTone) : "other";
}

/** No card picked to pay: one map, so "none" is never a new object (spec 0131). */
export const NO_MARKS: ReadonlyMap<string, PayMark> = new Map();

/** Each card picked so far for the cost being paid, by object id ("card:12"). */
export function payMarks(decision: Decision | null | undefined): ReadonlyMap<string, PayMark> {
  const picking = decision?.picking;
  if (!picking || picking.picked.length === 0) return NO_MARKS;
  const tone = toneOf(picking.tone);
  const mana = paysMana(decision);
  return new Map(
    picking.picked.map((p) => [
      p.objectId,
      { word: picking.word, tone, lean: picking.lean, actionId: p.actionId, mana },
    ]),
  );
}

/**
 * Spec 0210 -- whether [decision] pays a cost's mana: the mana payment ("Pay
 * the mana") or, since spec 0210b (Decision 84), the creatures and artifacts
 * tapped to help pay it (Convoke, Improvise, Waterbend: the worker's
 * `chooseCardsForConvokeOrImprovise`, asked for nothing else). Their picks
 * wear the TAP sign and no numbered gem. A cost that taps as a cost
 * ("Tap an untapped creature you control", `CostTapType`) is a counted pick
 * and keeps its gems.
 */
export function paysMana(decision: Decision | null | undefined): boolean {
  return (
    decision?.kind === "applyManaToCost" || decision?.kind === "chooseCardsForConvokeOrImprovise"
  );
}

/** What a screen reader hears on a picked card. */
export function payWords(mark: PayMark): string {
  return `chosen to ${mark.word.toLowerCase()}. Click again to take it back.`;
}

/**
 * Between a pick and the game's next question the page holds the marks,
 * with the card just clicked added (or the one taken back gone) -- so no
 * Ribbon flickers off and no leaning card tips back and forth while the
 * answer travels. Dropped this long after the last question if no new
 * one comes (the next question normally replaces them at once).
 */
export const PAY_HOLD_MS = T[1500]; // not paced: a wait (spec 0106)

/**
 * The marks with [objectId] picked for the cost [picking] describes; [mana]
 * when the question answered is the mana payment (spec 0210, `paysMana`).
 */
export function withPick(
  marks: ReadonlyMap<string, PayMark>,
  picking: NonNullable<Decision["picking"]>,
  objectId: string,
  mana: boolean,
): ReadonlyMap<string, PayMark> {
  const out = new Map(marks);
  out.set(objectId, {
    word: picking.word,
    tone: toneOf(picking.tone),
    lean: picking.lean,
    actionId: `unpick:${objectId}`,
    mana,
  });
  return out;
}

/** The marks without [objectId]. */
export function withoutPick(
  marks: ReadonlyMap<string, PayMark>,
  objectId: string,
): ReadonlyMap<string, PayMark> {
  const out = new Map(marks);
  out.delete(objectId);
  return out;
}
