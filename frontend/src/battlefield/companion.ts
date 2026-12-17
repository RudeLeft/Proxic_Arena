// Spec 0215 (Phase 12 Decision 90, S2 B) -- a chosen companion waits as a
// small face-up card beside its player's plate: "one card's width taken
// beside each plate that has one" (Canvas 37). The board keeps its box clear
// (the table's geometry carries it: `Geometry.companions`, set by layout.ts
// from `LayoutInput.companions`): that side's lines end left of it, its hand
// closes up and its pile fan (spec 0087) stands left of it, and the stack's
// lane -- its cards, its plaque, the casting card's place with its pay row --
// runs between the two players' companions, below the other player's and
// above yours. Nothing on the table is ever drawn under a companion.
//
// As built (game.css `.gs-companion`), in the rail's 900-pixel units, like
// motion.ts's plates: the block is COMPANION_W wide and COMPANION_H tall
// (the 64 x 88 card, 4 apart, then two 14-unit lines: "Companion" and, on
// your own, "Pay {3}"), its right edge COMPANION_GAP left of the plate's
// padding box (COMPANION_TABS_GAP past a plate's Curse tabs), its top 8
// below the plate's top border. Change one, change both
// (companion0215.test.ts reads game.css).

import type { Geometry, Rect, Side } from "./layout";

export const COMPANION_W = 72;
export const COMPANION_CARD_W = 64;
export const COMPANION_CARD_H = 88;
export const COMPANION_LINE_H = 14;
export const COMPANION_H = COMPANION_CARD_H + 4 + 2 * COMPANION_LINE_H;
export const COMPANION_GAP = 8;
export const COMPANION_TABS_GAP = 30;
export const COMPANION_TOP = 8;

// The plate (game.css `.gs-seat`): its left edge, its 1 px side and 2 px top
// borders, and each side's top (spec 0038).
const PLATE_LEFT = 7.4;
const PLATE_TOP: Record<Side, number> = { opponent: 26, viewer: 675 };

export interface CompanionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a side's companion block stands on the screen, in the board's pixels. */
export function companionRect(g: Geometry, side: Side, curses: boolean): CompanionRect {
  const at = (v: number) => (v / 900) * g.height;
  const right = PLATE_LEFT + 1 - (curses ? COMPANION_TABS_GAP : COMPANION_GAP);
  return {
    x: g.rail.x + at(right - COMPANION_W),
    y: at(PLATE_TOP[side] + 2 + COMPANION_TOP),
    w: at(COMPANION_W),
    h: at(COMPANION_H),
  };
}

/** The sides with a companion waiting (and whether that plate has Curse tabs). */
export type CompanionSides = Partial<Record<Side, { curses: boolean }>>;

/** The geometry with each waiting companion's box (the table keeps it clear). */
export function withCompanions(g: Geometry, sides: CompanionSides | undefined): Geometry {
  const boxes: Partial<Record<Side, Rect>> = {};
  for (const side of ["viewer", "opponent"] as const) {
    const at = sides?.[side];
    if (at) boxes[side] = companionRect(g, side, at.curses);
  }
  return Object.keys(boxes).length > 0 ? { ...g, companions: boxes } : g;
}

/**
 * Where a side's cards end on the right (px): the table's edge, or a margin
 * (the table's inset) left of that side's companion.
 */
export function rightEdge(g: Geometry, side: Side): number {
  const edge = g.play.x + g.play.w - g.inset;
  const c = g.companions?.[side];
  return c ? Math.min(edge, c.x - g.inset) : edge;
}

/**
 * How far a side's hand keeps in from the table's edges (handFan's `keep`):
 * the pile fan's reach, and clear of that side's companion.
 */
export function handKeep(g: Geometry, side: Side, fanReach = 0): number {
  const c = g.companions?.[side];
  const companion = c ? g.play.x + g.play.w - c.x + g.inset : 0;
  return Math.max(fanReach, companion);
}

/**
 * The stack's lane (px): below the other player's companion and above
 * yours, a gap clear of each; the whole height with none.
 */
export function stackLane(g: Geometry): { top: number; bottom: number } {
  const gap = 2 * g.inset;
  const c = g.companions;
  return {
    top: c?.opponent ? c.opponent.y + c.opponent.h + gap : -Infinity,
    bottom: c?.viewer ? c.viewer.y - gap : Infinity,
  };
}
