// Spec 0245 (Phase 12 Decision 107 S8) -- how far a long stack is rolled, and where each card is then.
// The board itself, with the wheel, a drag and a click: fixes0245.test.tsx.

import { describe, expect, it } from "vitest";
import { STACK_READ_SCALE, stackPlaces, stackSpotBoxes, stripStep } from "../motion/stackPlaces";
import { geometry } from "./geometry";
import { rolledNow, wheelStrips } from "./stackRoll";

const g = geometry({ width: 1920, height: 1080 });

describe("F-0245-A · where every card of a long stack is", () => {
  it("while everything fits, each has its own place and nothing is covered", () => {
    const at = stackPlaces(g, 4, STACK_READ_SCALE, 0);
    expect(at.boxes).toEqual(stackSpotBoxes(g, 4, STACK_READ_SCALE));
    expect(at.covered).toEqual([false, false, false, false]);
    expect([at.above, at.below]).toEqual([0, 0]);
  });

  it("the front card never moves; the strips roll one place each; counts are true", () => {
    const count = 18;
    const rest = stackPlaces(g, count, STACK_READ_SCALE, 0);
    const slots = rest.slots;
    expect(slots).toBeLessThan(count);
    const most = count - slots;
    expect([rest.above, rest.below]).toEqual([most, 0]);
    for (let roll = 0; roll <= most; roll += 1) {
      const at = stackPlaces(g, count, STACK_READ_SCALE, roll);
      expect(at.boxes[0], "the next to happen").toEqual(rest.boxes[0]);
      expect(at.place[0]).toBe(0);
      expect(at.covered[0]).toBe(false);
      expect([at.above, at.below]).toEqual([most - roll, roll]);
      // Exactly the places there are, each once; a covered one lies right behind a drawn one.
      const seen = at.place.filter((_, i) => !at.covered[i]);
      expect(seen).toEqual(Array.from({ length: slots }, (_, p) => p));
      at.boxes.forEach((b) => expect(rest.boxes.slice(0, slots)).toContainEqual(b));
    }
  });

  it("no card moves more than one strip for one notch: it glides, it never jumps", () => {
    const step = stripStep(g, 18, STACK_READ_SCALE);
    expect(step).toBeGreaterThan(0);
    for (let roll = 0; roll < 5; roll += 1) {
      const a = stackPlaces(g, 18, STACK_READ_SCALE, roll).boxes;
      const b = stackPlaces(g, 18, STACK_READ_SCALE, roll + 1).boxes;
      a.forEach((box, i) => {
        expect(Math.abs(box.y - b[i]!.y)).toBeLessThanOrEqual(step + 0.01);
        expect(box.x).toBe(b[i]!.x);
      });
    }
  });
});

describe("F-0245-B · how far it is rolled", () => {
  const ids = ["a", "b", "c", "d", "e", "f"];
  const held = { list: ids.join(" "), roll: 2 };

  it("kept while the list is the same, back to rest when it changed", () => {
    expect(rolledNow(ids, 3, held, null)).toBe(2);
    expect(rolledNow(ids, 1, held, null), "fewer out of sight now").toBe(1);
    expect(rolledNow(["new", ...ids], 4, held, null)).toBe(0);
    expect(rolledNow(ids.slice(1), 2, held, null)).toBe(0);
  });

  it("a strip being pressed keeps its place whatever is added or goes", () => {
    const press = { id: "d", place: 1 }; // rolled by 2: entry 3 at place 1
    expect(rolledNow(["new", ...ids], 4, held, press)).toBe(3);
    expect(rolledNow(ids.slice(1), 2, held, press)).toBe(1);
    expect(rolledNow(["x"], 0, held, press), "it is gone: nothing to keep").toBe(0);
  });

  it("the wheel: a notch is one strip; a touchpad's small steps add up", () => {
    expect(wheelStrips(-100, 0, 0)).toEqual([1, 0]);
    expect(wheelStrips(120, 0, 0)).toEqual([-1, 0]);
    expect(wheelStrips(3, 1, 0)).toEqual([-1, 0]);
    expect(wheelStrips(-15, 0, 0)).toEqual([0, -15]);
    expect(wheelStrips(-15, 0, -30)).toEqual([1, -5]);
  });
});
