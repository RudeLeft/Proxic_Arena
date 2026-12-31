// The owner's choice: a chosen companion waits as a
// small face-up card beside its player's plate: "one card's width taken
// beside each plate that has one". The board keeps its box clear
// (the table's geometry carries it: `Geometry.companions`, set by layout.ts
// from `LayoutInput.companions`): that side's lines end left of it, its hand
// closes up and its pile fan stands left of it, and the stack's
// lane -- its cards, the casting card's place with its pay row --
// runs between the two players' companions, below the other player's and
// above yours. Nothing on the table is ever drawn under a companion.
//
// As built (game.css `.gs-companion`), in the rail's 900-pixel units, like
// motion.ts's plates: the block is COMPANION_W wide and COMPANION_H tall
// (the 64 x 88 card, 4 apart, then two 14-unit lines: "Companion" and, on
// your own, "Pay {3}"), its right edge EDGE_GAP left of the plate's
// padding box; the other player's hangs 8 below their plate's top border,
// yours stands 8 above your plate's bottom one (the edges that
// never move). Change one, change both
// (companion.test.ts reads game.css).

import type { Snapshot } from "../../match/board";
import { cornerButtons } from "../plate/cornerButtons";
import type { Box, Geometry, Rect } from "./layoutTypes";
import { isWing } from "./around";
import type { Place, Side } from "./sizes";
import { PLATE_BOTTOM, PLATE_LEFT, PLATE_TOP } from "../plate/plate";

export const COMPANION_W = 72;
export const COMPANION_CARD_W = 64;
export const COMPANION_CARD_H = 88;
export const COMPANION_LINE_H = 14;
export const COMPANION_H = COMPANION_CARD_H + 4 + 2 * COMPANION_LINE_H;
export const COMPANION_GAP = 10;
export const COMPANION_TOP = 8;
/** How far left of the plate the first block beside it stands: clear of the table's edge and corner. */
export const EDGE_GAP = 38;
/** And a commander's box, in from its plate's end. */
const COMMAND_END = 8;

/**
 * What stands beside a plate. The commander's box (the owner's choice: a red
 * banner beside each player's plate, always there) keeps its room the same
 * way: its heading, its card, its cost and the damage it dealt; two partners
 * share one wider box (commander.css draws the same numbers). A companion of a
 * deck with a commander waits left of the box.
 */
type CommandBox = "commander" | "partners";
export type Beside = "companion" | CommandBox | `${CommandBox} companion`;
export const COMMAND_CARD_W = 81;
export const COMMAND_CARD_H = 113;
export const COMMAND_CARD_TOP = 27;
/** Each block: its size, how far left of the plate it stands, and how far in from the plate's end. */
export const BESIDE: Record<Beside, { w: number; h: number; gap: number; end: number }> = {
  companion: { w: COMPANION_W, h: COMPANION_H, gap: EDGE_GAP, end: COMPANION_TOP },
  commander: { w: 147, h: 223, gap: EDGE_GAP, end: COMMAND_END },
  partners: { w: 230, h: 223, gap: EDGE_GAP, end: COMMAND_END },
  "commander companion": {
    w: 147 + COMPANION_GAP + COMPANION_W,
    h: 223,
    gap: EDGE_GAP,
    end: COMMAND_END,
  },
  "partners companion": {
    w: 230 + COMPANION_GAP + COMPANION_W,
    h: 223,
    gap: EDGE_GAP,
    end: COMMAND_END,
  },
};

interface CompanionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a side's block stands on the screen, in the board's pixels. */
export function companionRect(g: Geometry, side: Side, what: Beside = "companion"): CompanionRect {
  const at = (v: number) => (v / 900) * g.height;
  const { w, h, gap, end } = BESIDE[what];
  return {
    // Beside the plate, or left of the player who sits at that side.
    x: g.halves[side].x + g.halves[side].w + at(PLATE_LEFT + 1 - gap - w),
    y: at(side === "opponent" ? PLATE_TOP + 2 + end : PLATE_BOTTOM - 1 - end - h),
    w: at(w),
    h: at(h),
  };
}

/** The sides with a companion waiting, or a commander's box. */
export type CompanionSides = Partial<Record<Side, Beside>>;

/** The geometry with what stands beside each plate (the table keeps it clear), and each commander's box. */
export function withCompanions(g: Geometry, sides: CompanionSides | undefined): Geometry {
  const boxes: Partial<Record<Side, Rect>> = {};
  const commandBoxes: Partial<Record<Side, Rect>> = {};
  for (const side of ["viewer", "opponent"] as const) {
    const what = sides?.[side];
    if (!what) continue;
    boxes[side] = companionRect(g, side, what);
    if (what !== "companion")
      commandBoxes[side] = companionRect(g, side, what.split(" ")[0] as CommandBox);
  }
  return Object.keys(boxes).length > 0 ? { ...g, companions: boxes, commandBoxes } : g;
}

/** A commander's place in its owner's box: the first, or its partner beside it. */
export type CommandSpot = "command" | "partner";

/** Where [card] stands in its owner's box; null: it leads no deck. */
export function commandSpot(
  board: Pick<Snapshot, "commanders"> | null | undefined,
  card: string | null | undefined,
): CommandSpot | null {
  const all = board?.commanders ?? [];
  const mine = all.find((c) => c.card.id === card);
  if (!mine) return null;
  return all.find((c) => c.seat === mine.seat) === mine ? "command" : "partner";
}

/** A commander's picture in the box, where a cast rises from and a commander goes back to. */
export function commandCardBox(g: Geometry, side: Place, spot: CommandSpot): Box | null {
  // At the sides of the table there is no box: the card stands small in its strip.
  const c = isWing(side) ? undefined : g.commandBoxes?.[side];
  if (!c) return null;
  const k = g.height / 900;
  const w = COMMAND_CARD_W * k;
  // Two partners share the box, half each.
  const half = c.w > BESIDE.commander.w * k + 1 ? c.w / 2 : c.w;
  return {
    x: c.x + (half - w) / 2 + (spot === "partner" ? half : 0),
    y: c.y + COMMAND_CARD_TOP * k,
    w,
    h: COMMAND_CARD_H * k,
    scale: 1,
    rotation: 0,
    z: 0,
  };
}

/**
 * Where a side's cards end on the right (px): the table's edge, or a margin
 * (the table's inset) left of that side's companion.
 */
export function rightEdge(g: Geometry, side: Side): number {
  const edge = g.halves[side].x + g.halves[side].w - g.edge;
  const c = g.companions?.[side];
  return c ? Math.min(edge, c.x - g.inset) : edge;
}

/**
 * How far a side's hand keeps in from the table's edges (handFan's `keep`):
 * the pile fan's reach, clear of that side's companion, and yours clear of the
 * corner buttons -- its end cards lean out by about an inset.
 */
export function handKeep(g: Geometry, side: Side, fanReach = 0): number {
  return Math.max(handRightKeep(g, side, fanReach), handCornerKeep(g, side));
}

/** How far the end card of a large hand leans out past its place, in card widths. */
const HAND_LEAN = 0.4;

/** handKeep's right side alone: the pile fan's reach and the companion. */
export function handRightKeep(g: Geometry, side: Side, fanReach = 0): number {
  const c = g.companions?.[side];
  return Math.max(
    fanReach,
    c ? g.halves[side].x + g.halves[side].w - c.x + HAND_LEAN * g.cardW : 0,
  );
}

/** handKeep's left side alone: your corner buttons. */
export function handCornerKeep(g: Geometry, side: Side): number {
  return side === "viewer" ? cornerButtons(g).w + 2 * g.inset : 0;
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
