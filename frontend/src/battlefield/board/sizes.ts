// The board's measures: where the lines sit, how big a card is on each step, and
// how much room a tilt, a tab and a gap take (BATTLEFIELD_LAYOUT_CONTRACT).

import { UI_BASE_HEIGHT } from "./uiScale";

// --- the lines ---------------------------------------------------

/**
 * The owner's choice: each side of the table is a band of LINES running the whole play
 * width, and a line holds one kind only -- creatures nearest the middle,
 * then everything else, then lands at the player's own edge.
 *
 * The opponent's band, as fractions of the board's height; the viewer's is
 * its mirror about y = 0.5. It covers what the layout contract's three rows
 * cover, so a full-size line is one of those rows -- except that it reaches
 * on to the land line's edge, LAND_GAP from the hand (BAND_EDGE),
 * so the land line sits lower than the contract's row.
 *
 * The owner's choice: before a side shrinks for want of lines, the
 * other permanents share a line, each kind from its own end (planShared).
 *
 * The other (noncreature) permanents take no centred
 * line of their own under the creatures. They gather at the RIGHT end of the
 * land row, as many as fit beside the lands without costing the lands any
 * room (planRegionSide); the rest stand right-aligned at the right end of the
 * middle line, sharing it with the creatures' last row with a gap. Creature
 * rows fill one at a time (fillFirst). A side has two sizes, 100% and 75%.
 */

const HALF_TOP = 0.0964;
export const HALF_BOTTOM = 0.3642 + 0.1333;
export const LINE_PITCH = 0.2302 - HALF_TOP; // of board height, between line tops, at full size

export type Side = "viewer" | "opponent";
/** Beside the player across, in a game of 3 or 4: a player whose cards are small (wings.ts). */
export type Wing = "left" | "right";
/** Where a player sits, as you see the table. */
export type Place = Side | Wing;
export const PLACES: readonly Place[] = ["opponent", "left", "right", "viewer"];
export type Kind = "creature" | "land" | "other";
/** A line: its side, its kind, and its place among that kind's lines
 * (1 = nearest the middle for creatures, at the edge for lands; the rest's 1 is the land row's end, at the edge, and 2 on are nearer the
 * middle). */
export type RowId = `${Place}:${Kind}-${number}`;

/**
 * The owner's choice: a side's cards are Normal or Compact, nothing between.
 * 75% is where a fourth line opens, so Compact holds a whole line more.
 */
export const SIZE_STEPS = [1, 0.75] as const;
/**
 * The owner's choice: with few cards in play both sides' cards are bigger, the
 * largest of these that shows every card whole (grow.ts). It changes only when
 * a turn begins; a side that no longer fits goes to Normal at once.
 */
export const GROW_STEPS = [1.4, 1.2] as const;
/** A side goes Compact when a Normal layout would show less than this share of a card. */
export const SHOW_MIN = 0.5;
/**
 * A side returns to Normal only when every card would show this much: more
 * than SHOW_MIN, so one card coming and going at the
 * boundary never flips the size.
 */
export const GROW_SHOW = 0.6;

export const ZONE_H = 0.1333; // of board height (2/15): a line at full size
export const CARD_H_OF_ZONE = 0.9479;
export const CARD_ASPECT = 0.7143; // w / h, 5:7
export const INSET = 0.00347; // of board height: the minimum gap and the line inset
/**
 * The table's carved gold edge (tableEdge.tsx), at 1080 high: how thick it is, how far in
 * everything on the table keeps (clear air past it, that anyone can see), and the square each corner piece takes.
 * Nothing on the table may touch either (the owner's choice; tableEdge.test.tsx).
 */
export const EDGE_W = 11 / UI_BASE_HEIGHT;
export const EDGE_ROOM = 20 / UI_BASE_HEIGHT;
export const EDGE_CORNER = 26 / UI_BASE_HEIGHT;
export const REFERENCE_PITCH = 0.09375; // of board height; = card width + minimum gap
export const SLIVER = 0.33; // of card width (the owner's choice): the least ever showing
export const RAIL_X = 0.8529; // the rail starts here on the 16:9 board
export const HAND_BASELINE = 0.9167; // of board height: the top of a resting hand card
/**
 * (Option 1 "lands lower") the land
 * line's bottom edge sits this far above the hand's resting top (4 px at
 * 1920x1080, scaling with the board's height like everything else); the
 * other player's mirrors it. It was 0.0131 (14 px; a land's edge 18 px)
 * when the band ended at the contract's third row. The band reaches this
 * far on the player's edge only: the lines from the middle are unchanged,
 * and a tapped land's corner stays inside its line, so nothing of a land
 * touches the hand fan (layout.test.ts "the land line").
 */
export const LAND_GAP = 4 / UI_BASE_HEIGHT;
/** Where each side's band ends at the player's edge (the opponent's top). */
export const BAND_EDGE = 1 - (HAND_BASELINE - LAND_GAP);
// From the canvas (a 1600x900 board), as fractions of its height:
export const HAND_DIP = 5 / 900; // per card from the middle of the hand
export const HAND_TILT = 2.4; // degrees per card from the middle of the hand
export const HAND_PITCH = 0.78; // of card width
/** 5 degrees (was 15), so a tapped card fits its line and
 * nothing of it is cut. */
export const TAPPED_TILT = 5;
/**
 * The owner's choice: while blocks are set, the gap
 * between a fight's blockers and its attacker across the middle opens to
 * this (28 px at 1920x1080), so the blue tether's curves and shield show.
 */
export const FIGHT_GAP = 28 / UI_BASE_HEIGHT;
/** How far a creature chosen to attack steps toward the middle, of its height. */
export const STEP_FORWARD = 0.12;
/**
 * The owner's choice: an attached card is a TAB
 * on its host's right edge, the card's full height, this wide (of the card's
 * height: the old name tag's height). The host's slot is wider by its tabs,
 * so the cards beside it make room; past TAB_FAN the tabs fan over each
 * other in the room of TAB_FAN, plus FAN_EXTRA.
 */
export const TAB_W = 0.12;
export const TAB_FAN = 4;
export const FAN_EXTRA = 0.045;

/** The room n tabs take beside their host, as a share of the card's height. */
export function tabRoom(n: number): number {
  if (n <= 0) return 0;
  return n <= TAB_FAN ? n * TAB_W : TAB_FAN * TAB_W + FAN_EXTRA;
}

/** Where the i-th of n tabs starts, from the host's right edge, as a share
 * of the card's height (they fan past TAB_FAN). */
export function tabAt(i: number, n: number): number {
  if (n <= TAB_FAN) return i * TAB_W;
  return (i * (tabRoom(n) - TAB_W)) / (n - 1);
}

/** Where a tapped card and a hand card rotate about, as CSS
 * transform-origin percentages of the card box. */
export const TAPPED_ORIGIN = { x: 0.5, y: 0.92 } as const;
export const HAND_ORIGIN = { x: 0.5, y: 1.2 } as const;
/** The opponent's hand turns about a point above its cards. */
export const OPPONENT_HAND_ORIGIN = { x: 0.5, y: -0.2 } as const;
