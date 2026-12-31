// Combat effects: where a life total is, and how big a hit and its number
// are drawn. The lines are arcs.ts; where the
// stack's cards stand is stackPlaces.ts.

import { placeOf, type Around } from "../board/around";
import type { Geometry } from "../board/layoutTypes";
import type { Point } from "./motion";
import { T } from "../look/lookValues";

// Stacking: every layer number is a name in layers.ts.

/** A spell's damage number. Combat's fights are fights.ts. */
export const NUMBER_MS = T[1000]; // not paced: a wait

/** Where a player's life total is, for lines and hits that point at them. */
export function playerPoint(
  seat: number,
  viewerSeat: number,
  where: Record<string, Point>,
  around: Around | undefined,
): Point {
  return where[`${placeOf(seat, viewerSeat, around)}:life`]!;
}

/** How big a damage number and a line are, from the card. */
export function effectSizes(g: Geometry) {
  return {
    number: g.cardH * 0.22,
    line: Math.max(2, g.cardH * 0.035),
  };
}
