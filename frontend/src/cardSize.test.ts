// Spec 0285 -- the card-size slider's places: rows from edge to edge at every
// stop, and the card at the top left still there after a change.

import { describe, expect, it } from "vitest";
import { FEWEST, firstInSight, MOST, placesOf, scrollTo } from "./cardSize";

const WIDTH = 965;
const STOPS = Array.from({ length: MOST - FEWEST + 1 }, (_, i) => FEWEST + i);

describe("spec 0285: the card-size slider", () => {
  it("fills the row from edge to edge at every stop, no two cards touching", () => {
    for (const perRow of STOPS) {
      const p = placesOf(perRow, WIDTH);
      expect(p.left(0)).toBe(22);
      expect(p.left(perRow - 1) + p.tileW).toBeCloseTo(WIDTH - 22);
      expect(p.left(1) - p.left(0) - p.tileW).toBeCloseTo(16);
      expect(p.top(perRow) - p.top(0)).toBeGreaterThan(p.tileH);
    }
  });

  it("keeps the top left card in the top row, whichever stop it goes to", () => {
    for (const from of STOPS)
      for (const to of STOPS) {
        const a = placesOf(from, WIDTH);
        const b = placesOf(to, WIDTH);
        const card = firstInSight(a, a.top(from * 4));
        expect(card).toBe(from * 4);
        const top = b.top(card) - scrollTo(b, card, 900, 760);
        expect(top).toBeCloseTo(14);
      }
  });

  it("does not scroll past the last row", () => {
    const p = placesOf(2, WIDTH);
    expect(scrollTo(p, 9, 10, 760)).toBeCloseTo(p.height(10) - 760);
    expect(scrollTo(placesOf(8, WIDTH), 9, 10, 760)).toBe(0);
  });
});
