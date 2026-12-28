// @vitest-environment jsdom

// Spec 0181b -- every stack number is drawn over the sight corners a targeted
// stack card wears (F-0181b-B). The real-click game is
// `e2e/match-stack-read.spec.ts` (F-0181b-C).

import { withLookTokens } from "../look/lookTokens";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import { combatScript } from "../dev/fixture";
import { REST_RING, REST_RING_X, REST_RING_Y } from "../motion/boardTimes";
import { geometry } from "./geometry";
import { INSIDE } from "../look/layers";
import { gameText } from "../../testing/gameFiles";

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
const css = () => withLookTokens(gameText("battlefield.css"));
// Every rule for exactly this selector (on its own line), joined.
const rule = (sel: string) => {
  const found = css()
    .split(/\n(?=\S)/)
    .filter((block) => block.startsWith(`${sel} {`));
  expect(found.length, sel).toBeGreaterThan(0);
  return found.join("\n");
};

describe("F-0181b-B · every stack number fully seen", () => {
  it("the number and caster tag is drawn over a targeted stack card's pointer outline (0190)", () => {
    expect(rule(".bf-tpointer")).toMatch(/z-index: var\(--inside-low\);/);
    expect(rule(".bf-stack-tag")).toMatch(/z-index: var\(--inside-high\);/);
    expect(INSIDE.high).toBeGreaterThan(INSIDE.low);
    // Bree's Counterspell targets your Shock: the Shock wears the pointer and
    // its number, in the same slot, is drawn after them and above them.
    const c = render(board(pile)).container;
    const slot = c.querySelector('[data-object-id="stack:13"]')!.closest(".bf-stack-slot")!;
    expect(slot.querySelector(".bf-tpointer")).not.toBeNull();
    expect(slot.querySelector(".bf-stack-tag .bf-stack-n")!.textContent).toBe("2");
  });
});

describe("F-0181b-E · the resting ring inside the stack card's corner", () => {
  it("the ring and its 3 px dark edge sit inside the card's rounded corner", () => {
    const g = geometry(size);
    const W = g.cardW;
    const H = g.cardH;
    const r = (W * REST_RING) / 2 + 3;
    const cx = W * REST_RING_X;
    const cy = H * REST_RING_Y;
    expect(rule(".bf-card")).toMatch(/border-radius: calc\(var\(--card-h\) \* 0\.045\);/);
    const R = H * 0.045;
    expect(cx + r).toBeLessThanOrEqual(W);
    expect(cy + r).toBeLessThanOrEqual(H);
    // Past the corner's arc centre, the ring stays within the arc.
    const ax = W - R;
    const ay = H - R;
    if (cx > ax && cy > ay) expect(Math.hypot(cx - ax, cy - ay) + r).toBeLessThanOrEqual(R);
    // The same gap from the right and the bottom edge (40 px on the canvas's 293 x 410 card).
    expect(Math.round((1 - REST_RING_X) * 293)).toBe(Math.round((1 - REST_RING_Y) * 410));
  });
});
