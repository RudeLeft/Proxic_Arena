// Spec 0250 (Phase 12 Decision 115) -- a player plate's fixed places, in the
// rail's 900-pixel units (the rail is drawn on a 900-high board and scaled).
// The other player's plate hangs from the top of the column and yours stands
// on its bottom, so the life total and the piles never move: the rows of marks
// grow from each toward the middle. game.css draws the same numbers
// (`.gs-seat`, `.gs-seat-head`, `.gs-zones`); change one, change both
// (plate0250.test.tsx reads them).

import type { Side } from "./layout";

/** The plate's left edge and width: the same margin on both sides of the 235.4 column. */
export const PLATE_LEFT = 9.7;
export const PLATE_W = 216;
/** The other plate's top edge and your plate's bottom edge. */
export const PLATE_TOP = 10;
export const PLATE_BOTTOM = 890;
/** The plate's top border (2) and its other borders (1), its padding, and the gap between its parts. */
const EDGE = 2;
const SIDE = 1;
const PAD = 8;
const GAP = 8;
const HEAD_H = 55;
export const PILE_H = 44;
const PILE_GAP = 4;
const LIFE_W = 47;
/** Its content, left to right. */
export const INNER_LEFT = PLATE_LEFT + SIDE + PAD;
export const INNER_W = PLATE_W - 2 * (SIDE + PAD);

/** Each side's head (picture, name, life) and row of piles: top and bottom. */
export const HEAD: Record<Side, { top: number; bottom: number }> = {
  opponent: { top: PLATE_TOP + EDGE + PAD, bottom: PLATE_TOP + EDGE + PAD + HEAD_H },
  viewer: {
    top: PLATE_BOTTOM - SIDE - PAD - PILE_H - GAP - HEAD_H,
    bottom: PLATE_BOTTOM - SIDE - PAD - PILE_H - GAP,
  },
};
export const PILES: Record<Side, { top: number; bottom: number }> = {
  opponent: { top: HEAD.opponent.bottom + GAP, bottom: HEAD.opponent.bottom + GAP + PILE_H },
  viewer: { top: HEAD.viewer.bottom + GAP, bottom: HEAD.viewer.bottom + GAP + PILE_H },
};
/** The life shield's middle. */
export const LIFE_X = INNER_LEFT + INNER_W - LIFE_W / 2;
export const LIFE_Y: Record<Side, number> = {
  opponent: (HEAD.opponent.top + HEAD.opponent.bottom) / 2,
  viewer: (HEAD.viewer.top + HEAD.viewer.bottom) / 2,
};

/** One pile's width, and the middle of the [i]th of [n] in the row. */
export const pileW = (n: number) => (INNER_W - (n - 1) * PILE_GAP) / n;
export const pileX = (i: number, n: number) =>
  INNER_LEFT + i * (pileW(n) + PILE_GAP) + pileW(n) / 2;
