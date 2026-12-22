// @vitest-environment jsdom

// Spec 0181 (Phase 12 Standard 5 items 5 and 6; Decision 46 E3 A and its
// red side answer) -- the readable pile:
// F-0181-A the red edge, F-0181-C (since spec 0190 no arrows; nothing moves
// on pointing), (F-0181-B, each strip's words: gone with the strip, spec 0261),
// F-0181-E what does not fit is counted (since spec 0245
// on an arrow mark, and it rolls: fixes0245.test.tsx). The real-click
// game is `e2e/match-stack-read.spec.ts` (F-0181-F).

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { resolve } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { combatScript } from "./fixture";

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
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function () {
    return {
      finished: new Promise<void>(() => {}),
      onfinish: null,
      cancel() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: 0 }) },
    };
  };
});
afterEach(() => {
  delete (HTMLElement.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const s8 = combatScript(8);
// Four items from both players, as on Canvas 11 v2: Bree's Counterspell at
// your Shock, your Shock at Bree, Bree's Serra Angel trigger at you, Bree's
// Shock at White Knight (card:202).
const counter: StackView = {
  id: "stack:14",
  name: "Counterspell",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [{ object: "stack:13" }],
};
const myShock: StackView = {
  id: "stack:13",
  name: "Shock",
  by: "Ash",
  seat: 1,
  kind: "spell",
  source: null,
  targets: [{ player: 2 }],
};
const trigger: StackView = {
  id: "stack:12",
  name: "Serra Angel",
  by: "Bree",
  seat: 2,
  kind: "trigger",
  source: null,
  targets: [{ player: 1 }],
};
const theirShock: StackView = {
  id: "stack:2",
  name: "Shock",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [{ object: "card:202" }],
};
const pile = [counter, myShock, trigger, theirShock];

function board(stack: StackView[], extra: Partial<Parameters<typeof Board>[0]> = {}) {
  return (
    <Board
      battlefield={s8.board.battlefield}
      hand={s8.board.hand}
      viewerSeat={s8.board.viewerSeat}
      opponentName="Bree"
      artUrl={(a) => a}
      stack={stack}
      {...extra}
    />
  );
}
const slotOf = (c: Element, id: string) =>
  c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-stack-slot")!;

describe("F-0181-A · theirs red", () => {
  it("the other player's items wear a red edge (their aim's colour), yours gold", () => {
    const css = withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
    expect(css).toMatch(/\.bf-stack-theirs \{\s*outline: 2px solid var\(--c-theirs\);/);
    expect(css).toMatch(/\.bf-stack-mine \{\s*outline: 2px solid var\(--c-gold-edge\);/);
    const c = render(board(pile)).container;
    expect(c.querySelector('[data-object-id="stack:14"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:13"]')!.className).toContain("bf-stack-mine");
  });
});

// Spec 0190 (Phase 12 Decision 62) overturned 0181's "every item's arrow":
// no stack card draws a beam or a stud; the focused item's targets wear the
// pointer (fixes0190.test.tsx). Pointing still moves nothing.
describe("F-0181-C · no item's arrow (0190); pointing moves nothing", () => {
  it("no arrow and no stud on any item; the front's target wears the pointer", () => {
    const c = render(board(pile)).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(c.querySelectorAll("[data-stud]")).toHaveLength(0);
    expect(slotOf(c, "stack:13").querySelector('[data-pointer="theirs"]')).not.toBeNull();
  });

  it("pointing at a lower strip moves the pointer to its target; no card moves or comes forward, nothing fades", () => {
    const c = render(board(pile)).container;
    const before = pile.map((s) => {
      const slot = slotOf(c, s.id);
      return [slot.style.transform, slot.style.zIndex, slot.style.opacity];
    });
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:2"]')!);
    expect(slotOf(c, "stack:13").querySelector("[data-pointer]")).toBeNull();
    expect(
      c
        .querySelector('button[data-object-id="card:202"]')!
        .closest(".bf-slot")!
        .querySelector('[data-pointer="theirs"]'),
    ).not.toBeNull();
    expect(
      pile.map((s) => {
        const slot = slotOf(c, s.id);
        return [slot.style.transform, slot.style.zIndex, slot.style.opacity];
      }),
    ).toEqual(before);
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
  });
});

describe("F-0181-E · what does not fit is counted", () => {
  it("past the name bars that fit, an arrow mark says how many more", () => {
    const many: StackView[] = Array.from({ length: 12 }, (_, i) => ({
      ...theirShock,
      id: `stack:${100 + i}`,
      targets: [],
    }));
    const c = render(board(many)).container;
    const seen = c.querySelectorAll(".bf-stack-slot:not([data-rolled])").length;
    expect(seen).toBeLessThan(12);
    const more = c.querySelectorAll("[data-stack-more]");
    expect(more).toHaveLength(1);
    expect(more[0]!.textContent).toBe(`${12 - seen} more`);
    // Fewer than fit: no mark.
    const few = render(board(pile)).container;
    expect(few.querySelectorAll("[data-stack-more]")).toHaveLength(0);
  });
});

describe("F-0189-D · Decision 58: no whose-only line on a stack card", () => {
  const noTarget = (seat: number, id: string): StackView => ({
    ...trigger,
    id,
    seat,
    by: seat === 2 ? "Bree" : "Ash",
    targets: [],
  });
  it("a trigger aimed at nothing: no strip, no band, from either seat's trigger; the outline kept", () => {
    const c = render(board([noTarget(2, "stack:21"), noTarget(1, "stack:20")])).container;
    // The Next label still says it; nothing else does.
    expect(c.textContent).not.toMatch(/yours trigger/);
    expect(c.textContent.match(/Bree's Serra Angel's trigger/g)).toHaveLength(1);
    // Its owner's outline stays.
    expect(c.querySelector('[data-object-id="stack:21"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:20"]')!.className).toContain("bf-stack-mine");
  });
});
