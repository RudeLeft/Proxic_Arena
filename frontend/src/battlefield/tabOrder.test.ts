// Spec 0258 item 1 -- the board's Tab order is the screen's: row by row, top
// to bottom, left to right, whatever order the cards came in. (The browser
// gate, on a real board at 1920 x 1080, is e2e/fixes0258.spec.ts.)

import { describe, expect, it } from "vitest";
import { screenOrder } from "./tabOrder";

const box = (left: number, top: number, h = 140) => ({ left, top, bottom: top + h });

describe("F-0258-K · item 1: screen order", () => {
  it("their row, then yours; each row left to right; a tapped card's lower top stays in its row", () => {
    // Came in: your Forest, their Bears, your Lions, their Giant, your tapped Mountain.
    const boxes = [box(300, 600), box(500, 200), box(100, 600), box(200, 200), box(500, 640, 100)];
    expect(screenOrder(boxes)).toEqual([3, 1, 2, 0, 4]);
  });
});
