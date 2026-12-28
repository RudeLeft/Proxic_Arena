// @vitest-environment jsdom

// Spec 0258 item 1 -- the board's Tab order is the screen's: row by row, top
// to bottom, left to right, whatever order the cards came in. (The browser
// gate, on a real board at 1920 x 1080, is e2e/fixes0258.spec.ts.)

import { fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useFocusBy } from "../windows/keys";
import { screenOrder, useScreenTabOrder } from "./tabOrder";

const box = (left: number, top: number, h = 140) => ({ left, top, bottom: top + h });

describe("F-0258-K · item 1: screen order", () => {
  it("their row, then yours; each row left to right; a tapped card's lower top stays in its row", () => {
    // Came in: your Forest, their Bears, your Lions, their Giant, your tapped Mountain.
    const boxes = [box(300, 600), box(500, 200), box(100, 600), box(200, 200), box(500, 640, 100)];
    expect(screenOrder(boxes)).toEqual([3, 1, 2, 0, 4]);
  });
});

// Spec 0262 (A-01, A-09, C-01) -- the hook itself, on a hand-built board: an
// Aura's tab and "Change split" are stops after their card, and only a Tab
// (the page's own focus record, reset by any pointer) steers.
describe("F-0262-K · the board's Tab stops", () => {
  const place = (el: HTMLElement, left: number, top: number) => {
    el.getBoundingClientRect = () =>
      ({ left, top, bottom: top + 140, right: left + 100 }) as DOMRect;
    el.getClientRects = () => [el.getBoundingClientRect()] as unknown as DOMRectList;
  };
  const button = (parent: HTMLElement, cls: string, words: string, at?: [number, number]) => {
    const b = document.createElement("button");
    b.className = cls;
    b.textContent = words;
    parent.appendChild(b);
    place(b, ...(at ?? [0, 900]));
    return b;
  };
  const setUp = () => {
    const board = document.createElement("div");
    document.body.appendChild(board);
    // In the page: the Lions (right), the Lions' Aura tab, the Bears (left), "Change split" on the Lions.
    const lions = button(board, "bf-card", "Lions", [500, 600]);
    lions.dataset.objectId = "7";
    const aura = button(board, "bf-tag", "Pacifism", [560, 700]);
    const bears = button(board, "bf-card", "Bears", [100, 600]);
    const split = button(board, "bf-split", "Change split", [520, 620]);
    split.dataset.split = "7";
    const after = button(document.body, "gs-icon-button", "Game menu");
    const ref = { current: board };
    const hook = renderHook(() => {
      useFocusBy();
      useScreenTabOrder(ref);
    });
    return { board, lions, aura, bears, split, after, hook };
  };
  const tab = (back = false) =>
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Tab", shiftKey: back });

  afterEach(() => {
    document.body.innerHTML = "";
  });

  const nextTurn = () => new Promise((done) => setTimeout(done));

  it("Tab reaches the Aura's tab and Change split after their card, in screen order, both ways", async () => {
    const { lions, aura, bears, split, after } = setUp();
    bears.focus();
    const seen = [document.activeElement];
    for (let i = 0; i < 4; i += 1) {
      tab();
      seen.push(document.activeElement);
    }
    expect(seen.map((el) => el?.textContent)).toEqual([
      "Bears",
      "Lions",
      "Pacifism",
      "Change split",
      "Game menu",
    ]);
    await nextTurn();
    split.focus();
    tab(true);
    expect(document.activeElement).toBe(aura);
    tab(true);
    tab(true);
    expect(document.activeElement).toBe(bears);
    void lions;
    void after;
  });

  it("tabbing in from outside lands on the first stop; a later focus, or a click after Tab, is not moved", async () => {
    const { lions, bears, after } = setUp();
    after.focus();
    tab();
    lions.focus();
    expect(document.activeElement).toBe(bears);
    await nextTurn();
    // Tab's key-up never came (focus went to the address bar); later the code, or a click, focuses the Lions.
    after.focus();
    lions.focus();
    expect(document.activeElement).toBe(lions);
    after.focus();
    tab();
    fireEvent.pointerDown(lions);
    lions.focus();
    expect(document.activeElement).toBe(lions);
  });
});
