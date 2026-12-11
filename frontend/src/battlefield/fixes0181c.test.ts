// Spec 0181c -- the dotted thread from an ability's source permanent to its
// stack card never crosses the plaque under the stack (stackPlaqueBox), from
// anywhere on the table, at both stack sizes and on every supported screen.
// The real-click game is e2e/match-stack-leave.spec.ts (the Equip's thread).

import { describe, expect, it } from "vitest";
import { geometry } from "./layout";
import {
  arc,
  crossesBox,
  routePoints,
  SOURCE_AT,
  sourceThread,
  STACK_READ_SCALE,
  STACK_SCALE,
  stackPlaqueBox,
  stackSpotBoxes,
  TIP_GAP,
} from "./effects";

const screens = [
  { width: 1920, height: 1080 },
  { width: 1920, height: 947 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
];

describe("F-0181c-A · the source thread round the plaque", () => {
  it("from any permanent's side, the thread never enters the plaque's box", () => {
    let rerouted = 0;
    let checked = 0;
    for (const size of screens) {
      const g = geometry(size);
      for (const scale of [STACK_SCALE, STACK_READ_SCALE]) {
        for (const count of [1, 3]) {
          const spots = stackSpotBoxes(g, count, scale);
          const front = spots[0]!;
          const plaque = stackPlaqueBox(front, g);
          for (const [i, box] of spots.entries()) {
            const to = { x: box.x - TIP_GAP * g.cardH, y: box.y + box.h * SOURCE_AT };
            // A permanent's side anywhere on the table but under the stack column and the plaque.
            for (let x = g.cardW; x < front.x + front.w; x += g.cardW / 2)
              for (let y = g.cardH * 0.5; y < size.height - g.cardH * 0.5; y += g.cardH / 3) {
                const at = { x, y };
                const underStack =
                  x > plaque.x0 - 4 &&
                  y > Math.min(...spots.map((b) => b.y)) - 4 &&
                  y < plaque.y1 + 4;
                if (underStack) continue;
                const right = to.x >= x;
                const from = { at, out: { x: right ? 1 : -1, y: 0 } };
                const route = sourceThread(from, to, g.cardH, plaque);
                const where = `${size.width}x${size.height} x${scale} ${count} card(s) #${i} from ${Math.round(x)},${Math.round(y)}`;
                expect(crossesBox(route, plaque), `${where}: across the plaque`).toBe(false);
                // It still starts at the permanent and ends at the stack card's left edge.
                expect(route[0]!.start).toEqual(at);
                expect(route[route.length - 1]!.end).toEqual(to);
                for (const p of routePoints(route, 24)) {
                  expect(p.y, `${where}: off the top`).toBeGreaterThan(0);
                  expect(p.y, `${where}: off the bottom`).toBeLessThan(size.height);
                }
                if (crossesBox(arc(from, to, g.cardH, g.cardH * 0.19), plaque)) rerouted++;
                checked++;
              }
          }
        }
      }
    }
    // The plain arc would have crossed it from some of these places (the Equip's Bonesplitter).
    expect(rerouted).toBeGreaterThan(20);
    expect(checked).toBeGreaterThan(2000);
  }, 60_000);

  it("no plaque (nothing landed yet): the plain thread, as before", () => {
    const g = geometry({ width: 1920, height: 1080 });
    const box = stackSpotBoxes(g, 1, STACK_SCALE)[0]!;
    const to = { x: box.x - 4, y: box.y + box.h * SOURCE_AT };
    const from = { at: { x: 1500, y: 900 }, out: { x: -1, y: 0 } };
    expect(sourceThread(from, to, g.cardH, null)).toEqual(arc(from, to, g.cardH, g.cardH * 0.19));
  });
});
