// @vitest-environment jsdom

// Spec 0256 item 1 (Decision 123, Canvas 55 A) -- the Next label: whose spell
// or ability resolves next and every target by name, in the room down to your
// plate. On a real page: e2e/match-next-label.spec.ts.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard, type StackView } from "./Board";

/** Where your plate's top stands, and how tall the label is at each fit. */
let plateTop = 1000;
const HEIGHTS: Record<string, number> = { full: 150, small: 110, counted: 70, none: 70 };
beforeEach(() => {
  plateTop = 1000;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const fit = /gs-next-(full|small|counted|none)/.exec(this.className)?.[1];
    if (fit) return new DOMRect(0, 600, 216, HEIGHTS[fit]);
    return this.className === "gs-seat-viewer"
      ? new DOMRect(0, plateTop, 216, 100)
      : new DOMRect(0, 0, 0, 0);
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const creature = (
  id: string,
  name: string,
  seat = 2,
  over: Partial<BoardCard> = {},
): BoardCard => ({
  id,
  name,
  seat,
  kind: "creature",
  types: "Creature",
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
});
const table = [
  creature("card:1", "Grizzly Bears"),
  creature("card:2", "Grizzly Bears"),
  creature("card:3", "Hill Giant", 1),
  creature("card:4", "Face-down", 2, { faceDown: true, known: false }),
  creature("card:5", "Face-down", 2, { faceDown: true, known: false }),
];
const item = (over: Partial<StackView>): StackView => ({
  id: "stack:1",
  name: "Hex",
  by: "Pat",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [],
  ...over,
});
const at = (...ids: string[]) => ids.map((object) => ({ object }));

function label(stack: StackView[]) {
  const c = render(
    <Board
      battlefield={table}
      hand={[]}
      viewerSeat={1}
      opponentName="Pat"
      artUrl={(a) => a}
      stack={stack}
      rail={<div className="gs-seat-viewer" />}
    />,
  ).container;
  return c.querySelector<HTMLElement>(".gs-next");
}
const said = (el: Element | null) => [...el!.children].map((line) => line.textContent.trim());

describe("spec 0256 item 1 · the Next label's words", () => {
  it("names a trigger by its card and its owner, in the owner's colour", () => {
    const mine = label([item({ name: "Hero of Bladehold", kind: "trigger", seat: 1, by: "Ash" })]);
    expect(said(mine)).toEqual(["Next", "Your Hero of Bladehold's trigger"]);
    expect(mine!.querySelector(".gs-next-name")!.className).toContain("bf-said-mine");
    const theirs = label([item({ targets: [{ player: 1 }] })]);
    expect(said(theirs)).toEqual(["Next", "Pat's Hex", "→ you"]);
    expect(theirs!.querySelector(".gs-next-name")!.className).toContain("bf-said-theirs");
  });

  it("names every target, the same name once, a stack target with whose it is", () => {
    const l = label([
      item({ targets: [...at("card:1", "card:3", "card:2", "stack:2"), { player: 2 }] }),
      item({ id: "stack:2", name: "Shock", seat: 1, by: "Ash" }),
    ]);
    expect(said(l)[2]).toBe("→ 2 Grizzly Bears, Hill Giant, your Shock and Pat");
  });

  it("says a card you may not know as a face-down card", () => {
    expect(said(label([item({ targets: at("card:4") })]))[2]).toBe("→ a face-down card");
    expect(said(label([item({ targets: at("card:4", "card:5") })]))[2]).toBe("→ 2 face-down cards");
    expect(said(label([item({ name: "Face-down", kind: "trigger" })]))[1]).toBe(
      "Pat's face-down card's trigger",
    );
  });

  it("is gone with the stack", () => {
    expect(label([])).toBeNull();
  });

  it("the stack card's own strip counts its targets instead", () => {
    label([item({ targets: at("card:1", "card:3") })]);
    expect(document.querySelector('[data-stack-aim="stack:1"]')!.textContent).toBe(
      "Pat's → 2 targets",
    );
  });
});

describe("spec 0256 item 1 · the Next label keeps off your plate", () => {
  const bolt = [item({ targets: at("card:1", "card:3") })];
  it.each([
    // [your plate's top, the fit, the targets' line]
    [1000, "full", "→ Grizzly Bears and Hill Giant"],
    [740, "small", "→ Grizzly Bears and Hill Giant"],
    [700, "counted", "→ 2 targets"],
    [650, "none", "→ Grizzly Bears and Hill Giant"],
  ])("a plate at %i: %s", (top, fit, targets) => {
    plateTop = top;
    const l = label(bolt);
    expect(l!.className).toBe(`gs-next gs-next-${fit}`);
    expect(said(l)[2]).toBe(targets);
  });
});
