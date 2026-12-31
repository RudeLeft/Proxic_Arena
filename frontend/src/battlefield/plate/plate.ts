// The owner's choice: a player plate's fixed places, in the
// rail's 900-pixel units (the rail is drawn on a 900-high board and scaled).
// The other player's plate hangs from the top of the column and yours stands
// on its bottom, so the life total and the piles never move: the rows of marks
// grow from each toward the middle. game.css draws the same numbers
// (`.gs-seat`, `.gs-seat-head`, `.gs-zones`); change one, change both
// (plateRows.test.tsx reads them).

import type { Side } from "../board/sizes";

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
const HEAD_H = 68;
export const PILE_H = 44;
const PILE_GAP = 4;
const LIFE_W = 58;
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

/**
 * In a game of 3 or 4 every other player has a small plate, in turn order from the top
 * (rail.css `.gs-seat-small`): the picture, the name and the life, and under them a row of
 * counts (hand, library, graveyard, exile) with their marks at its end. Three of them end
 * above the turn.
 */
export const SMALL_H = 105;
const SMALL_STEP = 112;
const SMALL_PAD = 6;
const SMALL_HEAD_H = 56;
const SMALL_ROW_H = 30;
export const SMALL_LIFE_W = 46;
export const smallTop = (nth: number): number => PLATE_TOP + nth * SMALL_STEP;
/** The middle of its life shield, and of a count in its row. */
export const smallLife = (nth: number): { x: number; y: number } => ({
  x: PLATE_LEFT + PLATE_W - SIDE - PAD - SMALL_LIFE_W / 2,
  y: smallTop(nth) + EDGE + SMALL_PAD + SMALL_HEAD_H / 2,
});
export const SMALL_COUNTS = ["hand", "library", "graveyard", "exile"] as const;
export const smallCount = (nth: number, i: number): { x: number; y: number } => ({
  x: INNER_LEFT + (INNER_W * (i + 0.5)) / (SMALL_COUNTS.length + 1),
  y: smallTop(nth) + SMALL_H - SIDE - SMALL_PAD - SMALL_ROW_H / 2,
});

/** Four piles across: each as wide as its name asks (game.css `.gs-zones` with your Sideboard). */
export const FOUR_PILES = [44, 54, 35, 53] as const;

/** The [i]th pile's width in a row of [n] (the Library's by default). */
export const pileW = (n: number, i = 0) =>
  n === 4 ? FOUR_PILES[i]! : (INNER_W - (n - 1) * PILE_GAP) / n;
/** The middle of the [i]th of [n] in the row. */
export function pileX(i: number, n: number): number {
  let left = INNER_LEFT;
  for (let before = 0; before < i; before++) left += pileW(n, before) + PILE_GAP;
  return left + pileW(n, i) / 2;
}
