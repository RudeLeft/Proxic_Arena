// @vitest-environment jsdom

// Spec 0157 (owner, by prompt, 2026-12-06; canvas
// lobby-voice-chat-words-hourglass, section 5 "B: glass only") -- the time
// counter's badge draws hourglass B, and with several on the board each
// badge's fills point at its own gradients (a shared id would leave one
// badge's fill empty once the copy it pointed at left the page).

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type BoardCard } from "./boardTypes";

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let next = 1;
function permanent(over: Partial<BoardCard>): BoardCard {
  return {
    id: `card:${next++}`,
    seat: 1,
    name: "Grizzly Bears",
    kind: "creature",
    types: "Creature — Bear",
    tapped: false,
    attacking: false,
    blocking: false,
    sick: false,
    faceDown: false,
    known: true,
    power: 2,
    toughness: 2,
    keywords: [],
    counters: [],
    attachedTo: null,
    art: null,
    ...over,
  };
}

function draw(battlefield: BoardCard[]) {
  return render(<Board battlefield={battlefield} hand={[]} viewerSeat={1} artUrl={(a) => a} />)
    .container;
}

const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!;

describe("spec 0157 -- the time badge's hourglass", () => {
  it("three cards with time counters: three hourglasses, nine gradient ids, none shared", () => {
    const cards = [1, 2, 3].map((n) => permanent({ counters: [{ name: "TIME", count: n }] }));
    const c = draw(cards);
    const glasses = cards.map((card) =>
      cardOf(c, card.id).querySelector<SVGSVGElement>('.bf-badge[data-counter="TIME"] svg')!,
    );
    const ids = glasses.flatMap((g) => [...g.querySelectorAll("linearGradient")].map((x) => x.id));
    expect(ids).toHaveLength(9);
    expect(new Set(ids).size).toBe(9);
    for (const g of glasses) {
      expect(g.getAttribute("viewBox")).toBe("0 0 24 24");
      const own = new Set([...g.querySelectorAll("linearGradient")].map((x) => x.id));
      for (const p of g.querySelectorAll("path")) {
        for (const v of [p.getAttribute("fill"), p.getAttribute("stroke")]) {
          if (v?.startsWith("url(")) expect(own.has(v.slice(5, -1))).toBe(true);
        }
      }
    }
    // The old crossed lines are gone.
    expect(c.innerHTML).not.toContain("M6.2 2.5 C6.2 7.5 13.8 12.5 13.8 17.5");
  });
});
