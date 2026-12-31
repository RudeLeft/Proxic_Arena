import { describe, expect, it } from "vitest";
import { offTheEdge } from "./useClearOfEdge";

const table = { left: 0, top: 0, right: 1638, bottom: 1080 };
const box = (left: number, top: number, w = 200, h = 80) => ({
  left,
  top,
  right: left + w,
  bottom: top + h,
});

describe("a note over the table", () => {
  it("beside the column slides left, clear of the gold edge and the corners", () => {
    expect(offTheEdge(box(1440, 300), table)).toEqual({ x: -30, y: 0 });
    expect(offTheEdge(box(1440, 4), table)).toEqual({ x: -30, y: 16 });
    expect(offTheEdge(box(1440, 1000), table)).toEqual({ x: -30, y: -20 });
  });
  it("from a card at the left slides right", () => {
    expect(offTheEdge(box(5, 300), table)).toEqual({ x: 23, y: 0 });
  });
  it("in the middle, or on the side column, stays where it is", () => {
    expect(offTheEdge(box(700, 300), table)).toEqual({ x: 0, y: 0 });
    expect(offTheEdge(box(1650, 2), table)).toEqual({ x: 0, y: 0 });
  });
});
