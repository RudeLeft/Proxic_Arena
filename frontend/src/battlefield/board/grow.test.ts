import { describe, expect, it } from "vitest";
import { grownSize } from "./grow";
import { layout } from "./layout";
import type { LayoutCard, LayoutInput } from "./layoutTypes";

const vp = { width: 1920, height: 1080 };
let next = 0;
const cards = (n: number, seat: number, kind: "creature" | "land" | "other"): LayoutCard[] =>
  Array.from({ length: n }, () => ({
    id: `c${++next}`,
    seat,
    name: `${kind} ${next}`,
    types: kind === "creature" ? "Creature" : kind === "land" ? "Land" : "Artifact",
    creature: kind === "creature",
    land: kind === "land",
    tapped: false,
    attacking: false,
    blocking: false,
    attachedTo: null,
    counters: {},
  })) as unknown as LayoutCard[];
const table = (mine: number, theirs: number, lands = 4): LayoutInput => ({
  battlefield: [
    ...cards(mine, 1, "creature"),
    ...cards(lands, 1, "land"),
    ...cards(theirs, 2, "creature"),
    ...cards(lands, 2, "land"),
  ],
  hand: [],
  viewerSeat: 1,
});

describe("bigger cards while there is room", () => {
  it("is 40% bigger on a quiet table, for both sides, and Normal on a full one", () => {
    expect(grownSize(table(2, 3), vp)).toBe(1.4);
    expect(grownSize(table(2, 30), vp)).toBeUndefined();
  });

  it("covers nothing: every bigger card is on the table and clear of the others", () => {
    for (const [mine, theirs] of [
      [0, 0],
      [3, 1],
      [6, 6],
      [9, 4],
    ] as const) {
      const input = table(mine, theirs);
      const grown = grownSize(input, vp);
      if (!grown) continue;
      const out = layout({ ...input, grown }, vp);
      const boxes = out.slots.map((s) => s.box);
      for (const [i, a] of boxes.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(0);
        expect(a.x + a.w).toBeLessThanOrEqual(out.geometry.play.w);
        expect(a.y + a.h).toBeLessThanOrEqual(out.geometry.handTop);
        for (const b of boxes.slice(i + 1))
          expect(
            a.x + a.w <= b.x + 0.5 ||
              b.x + b.w <= a.x + 0.5 ||
              a.y + a.h <= b.y + 0.5 ||
              b.y + b.h <= a.y + 0.5,
            `${mine} against ${theirs}`,
          ).toBe(true);
      }
    }
  });

  it("keeps its size while cards come in, and a side that gave it up waits for the next turn", () => {
    const quiet = table(2, 2);
    const first = layout({ ...quiet, grown: 1.4 }, vp);
    expect(first.scales).toEqual({ viewer: 1.4, opponent: 1.4 });
    const more = { ...quiet, battlefield: [...quiet.battlefield, ...cards(5, 1, "creature")] };
    const second = layout({ ...more, grown: 1.4, previousScale: first.scales }, vp);
    expect(second.scales.viewer).toBe(1.4);
    const back = layout({ ...quiet, grown: 1.4, previousScale: { viewer: 1, opponent: 1.4 } }, vp);
    expect(back.scales).toEqual({ viewer: 1, opponent: 1.4 });
  });
});
