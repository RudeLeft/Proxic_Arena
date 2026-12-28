// Spec 0266 item 11 (Decision 134 Q11; B-05) -- a window's 8 px gap is
// measured from a leaning card's outline as drawn. F-0266-11.

import { describe, expect, it } from "vitest";
import { geometry } from "./geometry";
import { TAPPED_ORIGIN, TAPPED_TILT } from "./sizes";
import { NOTCH_GAP, placeWindow, tableFor, type Card, type Point } from "../casting/pointing";

/** The card as drawn: its corners turned by its lean about TAPPED_ORIGIN (the board's transform). */
function drawnCorners(c: Card): Point[] {
  const t = ((c.turn ?? 0) * Math.PI) / 180;
  const ox = c.x + TAPPED_ORIGIN.x * c.w;
  const oy = c.y + TAPPED_ORIGIN.y * c.h;
  return [
    [c.x, c.y],
    [c.x + c.w, c.y],
    [c.x + c.w, c.y + c.h],
    [c.x, c.y + c.h],
  ].map(([x, y]) => ({
    x: ox + (x! - ox) * Math.cos(t) - (y! - oy) * Math.sin(t),
    y: oy + (x! - ox) * Math.sin(t) + (y! - oy) * Math.cos(t),
  }));
}
/** The shortest distance from a point to the drawn outline. */
function gapTo(p: Point, corners: Point[]): number {
  return Math.min(
    ...corners.map((a, i) => {
      const b = corners[(i + 1) % 4]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const u = Math.max(
        0,
        Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)),
      );
      return Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy);
    }),
  );
}

describe("F-0266-11 · the notch's tip is 8 px from a leaning card's outline", () => {
  const big = 1e5;
  for (const size of [
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ])
    for (const side of ["right", "below"] as const)
      it(`Centaur Courser attacking (leaning ${TAPPED_TILT} degrees), its window ${side === "right" ? "beside" : "below"} it, ${size.width} x ${size.height}`, () => {
        const g = geometry(size);
        const table = tableFor(g);
        const k = size.height / 1080;
        const card: Card = { x: 400 * k, y: 300 * k, w: g.cardW, h: g.cardH, turn: TAPPED_TILT };
        // Below: beside it and above it the table is taken, as far down as its upright foot.
        const keep =
          side === "below" ? [{ x: -big, y: -big, w: 2 * big, h: big + card.y + card.h }] : [];
        const ask = { card, keep, yourLands: [], theirLands: [], rest: [] };
        const placed = placeWindow(ask, { w: 380, h: 200 }, table);
        expect(placed.side).toBe(side);
        expect(Math.abs(gapTo(placed.tip!, drawnCorners(card)) - NOTCH_GAP)).toBeLessThanOrEqual(
          0.5,
        );
        // An upright card: unchanged, its edge is its outline.
        const upright = placeWindow(
          { ...ask, card: { ...card, turn: 0 } },
          { w: 380, h: 200 },
          table,
        );
        expect(gapTo(upright.tip!, drawnCorners({ ...card, turn: 0 }))).toBeCloseTo(NOTCH_GAP, 6);
      });
});
