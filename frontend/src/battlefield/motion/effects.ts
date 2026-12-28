// Combat effects — BATTLEFIELD_RENDERING.md §7 step 5: where a life total is,
// and how big a hit and its number are drawn. The lines are arcs.ts; where the
// stack's cards stand is stackPlaces.ts.

import type { Geometry } from "../board/layoutTypes";
import type { Point } from "./motion";
import { T } from "../look/lookValues";

// Stacking: every layer number is a name in layers.ts (spec 0170, Phase 12
// Standard 1); Z_MARKED, Z_LINES and Z_EFFECTS lived here until then.

/** A spell's damage number (AMENDMENT 7 item 5). Combat's fights are fights.ts
 * (Phase 10 A-13), which replaced AMENDMENT 7's swoop. */
export const NUMBER_MS = T[1000]; // not paced: a wait (spec 0106)

/** Where a player's life total is, for lines and hits that point at them. */
export function playerPoint(seat: number, viewerSeat: number, where: Record<string, Point>): Point {
  return where[`${seat === viewerSeat ? "viewer" : "opponent"}:life`]!;
}

/** How big the impact burst and the damage number are, from the card. */
export function effectSizes(g: Geometry) {
  return {
    burst: g.cardW, // AMENDMENT 7 item 4: about a card wide
    number: g.cardH * 0.22,
    line: Math.max(2, g.cardH * 0.035),
  };
}
