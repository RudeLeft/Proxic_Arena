// @vitest-environment jsdom

// Spec 0181b -- the plaque reads at the body size and arrows keep clear of
// all of its frame (F-0181b-A); every stack number is drawn over the sight
// corners a targeted stack card wears (F-0181b-B). The routes round the
// plaque are effects.test.ts (F-0066-B); the real-click game is
// `e2e/match-stack-read.spec.ts` (F-0181b-C).

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { resolve } from "node:path";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { combatScript } from "./fixture";
import { PLAQUE_FONT, PLAQUE_H, stackPlaqueBox } from "./effects";
import { REST_RING, REST_RING_X, REST_RING_Y } from "./Board";
import { moveSaid } from "./stackRead";
import { RESTING_WORDS } from "./stops";
import { geometry } from "./layout";
import { INSIDE } from "./layers";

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
const css = () => withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
// Every rule for exactly this selector (on its own line), joined.
const rule = (sel: string) => {
  const found = css()
    .split(/\n(?=\S)/)
    .filter((block) => block.startsWith(`${sel} {`));
  expect(found.length, sel).toBeGreaterThan(0);
  return found.join("\n");
};

describe("F-0181b-A · the plaque at the reading size, all of it kept clear", () => {
  it("its text is the type scale's body size, 16 px, and its frame is PLAQUE_H high", () => {
    expect(rule(".bf-stack-caption")).toMatch(/font-size: var\(--pa-size-base\);/);
    expect(readFileSync(resolve(__dirname, "../styles.css"), "utf8")).toMatch(
      /--pa-size-base: 1rem;/,
    );
    expect(PLAQUE_FONT).toBe(16);
    // Lines of 1.25; padding 0.4 + 0.15 (first) and 0.15 + 0.45 (second); 2 + 2 px of edge.
    expect(rule(".bf-stack-caption")).toMatch(/line-height: 1\.25;/);
    expect(rule(".bf-stack-next")).toMatch(/padding-block: 0\.4em 0\.15em;/);
    expect(rule(".bf-stack-move")).toMatch(/padding-block: 0\.15em 0\.45em;/);
    expect(rule(".bf-stack-next")).toMatch(/border-top: 2px solid/);
    expect(rule(".bf-stack-move")).toMatch(/border-bottom: 2px solid/);
    // Three lines at most: "Next: ...," / "at ..." / whose move.
    expect(PLAQUE_H).toBeCloseTo(16 * (3.75 + 0.4 + 0.15 + 0.15 + 0.45) + 4, 5);
  });

  it("the plaque is drawn where the arrows keep clear of: its box, no inline text size", () => {
    const c = render(board(pile)).container;
    const plaque = c.querySelector<HTMLElement>(".bf-stack-caption")!;
    expect(plaque.style.fontSize).toBe("");
    const left = parseFloat(plaque.style.left);
    const top = parseFloat(plaque.style.top);
    const width = parseFloat(plaque.style.width);
    const keep = Number(plaque.dataset.keepBottom);
    expect(keep - top).toBeCloseTo(PLAQUE_H, 2);
    const g = geometry(size);
    // "at ..." on its own line: the same words, read the same.
    expect(c.querySelector(".bf-stack-next")!.textContent).toBe(
      "Next: Bree's Counterspell, at your Shock",
    );
    expect(c.querySelector(".bf-stack-next .bf-stack-at")!.textContent).toBe("at your Shock");
    expect(rule(".bf-stack-at")).toMatch(/display: block;/);
    const front = c
      .querySelector<HTMLElement>('[data-object-id="stack:14"]')!
      .closest<HTMLElement>(".bf-stack-slot")!;
    expect(front).not.toBeNull();
    expect(left + width).toBeGreaterThan(0);
    expect(g.cardH).toBeGreaterThan(0);
    // (stackPlaqueBox is what Board, the arrows and the windows all read.)
    expect(
      stackPlaqueBox({ x: 0, y: 0, w: 100, h: 100, scale: 1, rotation: 0, z: 0 }, g).y1 -
        stackPlaqueBox({ x: 0, y: 0, w: 100, h: 100, scale: 1, rotation: 0, z: 0 }, g).y0,
    ).toBeCloseTo(PLAQUE_H, 2);
  });
});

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

describe("F-0181b-D · the plaque and the act button never disagree", () => {
  it("resting (nobody asked): the move line is the button's words, whoever has priority", () => {
    expect(moveSaid({ mine: false, name: "Pat", countdown: null, resting: true })).toBe(
      RESTING_WORDS,
    );
    expect(moveSaid({ mine: true, name: null, countdown: 4, resting: true })).toBe(RESTING_WORDS);
    expect(moveSaid({ mine: false, name: "Pat", countdown: null, resting: false })).toBe(
      "Pat may respond",
    );
  });

  it("resting: no white ring, even with the move and a clock", () => {
    const c = render(
      board(pile, {
        stackMove: { mine: true, name: null, countdown: 4, resting: true },
        clock: "c1",
        clockMs: 5000,
      }),
    ).container;
    const move = c.querySelector<HTMLElement>("[data-stack-move]")!;
    expect(move.textContent).toBe(RESTING_WORDS);
    expect(move.dataset["stackMove"]).toBe("resting");
    expect(c.querySelector(".bf-stack-move-ring")).toBeNull();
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
