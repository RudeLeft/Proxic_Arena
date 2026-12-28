// Spec 0258 item 6 (Decision 125, Canvas 57 S13 C) -- graveyard targets stand
// beside the spell at table-card size, inside the space the readable spell
// card takes (so nothing new is covered), the spell stepped down to 1.5 at
// that space's top. F-0258-S.

import { describe, expect, it } from "vitest";
import {
  STACK_READ_SCALE,
  STACK_SCALE,
  WITH_SPELL_LABEL,
  stackSpotBoxes,
  withSpellBoxes,
} from "./stackPlaces";
import { geometry } from "../board/geometry";
import { type Box } from "../board/layoutTypes";

const meets = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Box, r: Box) =>
  a.x >= r.x - 1e-6 &&
  a.y >= r.y - 1e-6 &&
  a.x + a.w <= r.x + r.w + 1e-6 &&
  a.y + a.h <= r.y + r.h + 1e-6;

describe("F-0258-S · item 6: graveyard targets with the spell", () => {
  for (const [width, height] of [
    [1920, 1080],
    [2560, 1440],
  ] as const)
    for (const n of [2, 3, 5])
      it(`${width}x${height}, ${n} targets: table-card size, inside the spell's space, every name bar showing`, () => {
        const g = geometry({ width, height });
        const region = stackSpotBoxes(g, 1, STACK_READ_SCALE)[0]!;
        const spell = stackSpotBoxes(g, 1, STACK_SCALE, true)[0]!;
        const out = withSpellBoxes(g, 1, n);
        expect(out).toHaveLength(n);
        // The spell steps down to the top of its big space.
        expect(spell.y).toBeCloseTo(region.y, 6);
        expect(spell.w).toBeCloseTo(g.cardW * STACK_SCALE, 6);
        for (const [i, { box, labelled }] of out.entries()) {
          expect([box.w, box.h]).toEqual([g.cardW, g.cardH]);
          // Its card and its label line stay in the space the big spell took.
          const label = labelled ? g.cardH * WITH_SPELL_LABEL : 0;
          expect(inside({ ...box, y: box.y - label, h: box.h + label }, region), `${i}`).toBe(true);
          expect(meets(box, spell), `${i} under the spell`).toBe(false);
          // Clear of the plates' column.
          expect(box.x + box.w).toBeLessThanOrEqual(g.rail.x);
        }
        const boxes = out.map((o) => o.box);
        if (n <= 3)
          for (let i = 0; i < n; i++)
            for (let j = i + 1; j < n; j++)
              expect(meets(boxes[i]!, boxes[j]!), `${i}/${j}`).toBe(false);
        // Overlapping, each one's name bar (its top 12%) shows below the one before.
        else
          for (let i = 1; i < n; i++)
            expect(boxes[i]!.y - boxes[i - 1]!.y).toBeGreaterThanOrEqual(0.12 * g.cardH);
      });
});
