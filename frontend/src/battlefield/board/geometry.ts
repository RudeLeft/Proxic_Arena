// The screen's own numbers for a viewport: the lines' places, the card's size, and
// how the hand fans out.

import {
  BAND_EDGE,
  CARD_ASPECT,
  CARD_H_OF_ZONE,
  EDGE_ROOM,
  HALF_BOTTOM,
  HAND_BASELINE,
  HAND_PITCH,
  INSET,
  LINE_PITCH,
  RAIL_X,
  REFERENCE_PITCH,
  ZONE_H,
} from "./sizes";
import { UI_BASE_HEIGHT } from "./uiScale";
import type { Around } from "./around";
import type { Geometry, Rect, Viewport } from "./layoutTypes";

// --- geometry ---------------------------------------------------------------

/**
 * The fixed geometry for a viewport. Card size follows the HEIGHT; the
 * rail's width follows the height too; the lines stretch
 * across whatever width is left.
 */
export function geometry(viewport: Viewport): Geometry {
  const { width, height } = viewport;
  const railW = (1 - RAIL_X) * (16 / 9) * height;
  const playW = Math.max(0, width - railW);
  const zoneH = ZONE_H * height;
  // From the middle out to the land line's edge near the hand.
  const half = (HALF_BOTTOM - BAND_EDGE) * height;
  const cardH = CARD_H_OF_ZONE * zoneH;
  return {
    width,
    height,
    cardH,
    cardW: CARD_ASPECT * cardH,
    inset: INSET * height,
    referencePitch: REFERENCE_PITCH * height,
    play: { x: 0, y: 0, w: playW, h: height },
    rail: { x: playW, y: 0, w: railW, h: height },
    halves: {
      opponent: { x: 0, y: BAND_EDGE * height, w: playW, h: half },
      viewer: { x: 0, y: (1 - HALF_BOTTOM) * height, w: playW, h: half },
    },
    lineH: zoneH,
    edge: EDGE_ROOM * height,
    linePitch: LINE_PITCH * height,
    handTop: HAND_BASELINE * height,
  };
}

/** How wide a player's cards stand at the side of the table, and how far they reach down: to the middle. */
const WING_W = 210 / UI_BASE_HEIGHT;

/**
 * The geometry in a game of 3 or 4: a strip at each side for a player there, and the half of
 * the player across between them. A game for 2 is given back as it is.
 */
export function withAround(g: Geometry, around: Around | undefined): Geometry {
  if (!around) return g;
  const w = Math.min(WING_W * g.height, g.play.w / 4);
  const wing = (x: number): Rect => ({ x, y: 0, w, h: g.height / 2 });
  const left = around.left === undefined ? null : wing(g.play.x);
  const right = around.right === undefined ? null : wing(g.play.x + g.play.w - w);
  const half = g.halves.opponent;
  return {
    ...g,
    around,
    wings: { ...(left ? { left } : {}), ...(right ? { right } : {}) },
    halves: {
      ...g.halves,
      opponent: {
        ...half,
        x: half.x + (left ? w : 0),
        w: half.w - (left ? w : 0) - (right ? w : 0),
      },
    },
  };
}

/** The top of your land row, the lowest on the table. */
export const landTop = (g: Geometry): number =>
  g.halves.viewer.y + g.halves.viewer.h - g.lineH * (g.sizes?.viewer ?? 1);
/** The bottom of the other player's land row, the highest on the table. */
export const landBottom = (g: Geometry): number =>
  g.halves.opponent.y + g.lineH * (g.sizes?.opponent ?? 1);

// --- layout -------------------------------------------------------------------

// The layer numbers are layers.ts's: LAYER.cards (10, plus the
// line and place) and LAYER.hand (10000 + i, above every battlefield z, which
// is a few thousand at most).

/** A hand of [n] cards fanned across the play area: where the first
 * card's left edge is, the step between cards, and the middle index. */
export function handFan(
  n: number,
  g: Geometry,
  keep = 0,
  /** The stretch between your corner buttons and the right side's keep. */
  between?: { left: number; right: number },
  /** The stretch of the table it is centred in: its own side's. */
  across: Pick<Rect, "x" | "w"> = g.play,
): { left: number; pitch: number; mid: number } {
  // Centred as ever; a fan beside the plate narrows it on both
  // sides alike, so the hand never moves over, it only closes up.
  const room = across.w - 2 * Math.max(g.edge, keep) - g.cardW;
  if (room < 0 && between) {
    // A table too narrow to keep it centred clear of the
    // corner buttons (1280x720 at 150%): centred in the stretch right of them.
    const span = Math.max(0, between.right - between.left - g.cardW);
    const pitch = n > 1 ? Math.min(HAND_PITCH * g.cardW, span / (n - 1)) : 0;
    const groupW = Math.max(0, n - 1) * pitch + g.cardW;
    return {
      left: between.left + Math.max(0, span + g.cardW - groupW) / 2,
      pitch,
      mid: (n - 1) / 2,
    };
  }
  const pitch = n > 1 ? Math.min(HAND_PITCH * g.cardW, room / (n - 1)) : 0;
  const groupW = Math.max(0, n - 1) * pitch + g.cardW;
  return { left: across.x + (across.w - groupW) / 2, pitch, mid: (n - 1) / 2 };
}
