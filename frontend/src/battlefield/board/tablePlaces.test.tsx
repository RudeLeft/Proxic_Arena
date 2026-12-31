// @vitest-environment jsdom

// The owner's choice: where things stand on the table.
//
// item 2: the library search tray stands left of the stack card it
//           is about and of the stack's badges, its notch's tip 8 px from
//           them, aimed at the card's middle.
// item 5e: a target under another stack card wears its outline on
//           the strip in sight, and the arrow has a dark rim.
// item 5f: the card being cast over a stack clears the stack's
//           caster pictures and order numbers.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import {
  stackBadgeRects,
  stackSpotBoxes,
  STACK_READ_SCALE,
  STACK_SCALE,
} from "../motion/stackPlaces";
import { trayBeside, trayNotch } from "../windows/GameWindow";
import { geometry } from "./geometry";
import { NOTCH_DEPTH, NOTCH_END, NOTCH_GAP, stackKeep } from "../casting/pointing";
import { castingStackBox } from "../casting/stepAside";
import { gameText } from "../../testing/gameFiles";

interface R {
  x: number;
  y: number;
  w: number;
  h: number;
}
const meets = (a: R, b: R) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;

const SCREENS = [
  { width: 1920, height: 1080 },
  { width: 2580, height: 1080 },
];

describe("the search tray stops short of the stack", () => {
  for (const screen of SCREENS)
    for (const n of [1, 3])
      it(`${screen.width} wide, ${n} on the stack: clear of every stack card and badge`, () => {
        const g = geometry(screen);
        const spots = stackSpotBoxes(g, n, STACK_READ_SCALE);
        const keep = stackKeep(spots, g);
        const card = spots[0]!;
        const left = Math.min(card.x, ...keep.map((r) => r.x));
        const by = trayBeside({ card, left }, g);
        // The tray's right edge, then its notch's tip: 8 px short of the stack's leftmost piece.
        const tip = by.x + NOTCH_DEPTH;
        expect(left - tip).toBeCloseTo(NOTCH_GAP, 6);
        const tray = { x: by.x - by.maxWidth, y: 0, w: by.maxWidth, h: g.height };
        for (const r of keep) expect(meets(tray, r)).toBe(false);
        expect(by.maxWidth).toBeGreaterThan(300);
      });

  it("about a card on the table: at its roomier side, inside the table", () => {
    const g = geometry(SCREENS[0]!);
    const at = (x: number) =>
      trayBeside({ card: { x, y: 550, w: 135, h: 190 }, left: x, right: g.play.x + g.play.w }, g);
    expect(at(1400)).toMatchObject({ side: "left" });
    expect(at(1400).x).toBeLessThan(1400);
    expect(at(200)).toMatchObject({ side: "right" });
    expect(at(200).x).toBeGreaterThan(335);
    expect(at(200).x + at(200).maxWidth).toBeLessThan(g.play.x + g.play.w);
  });

  it("the notch aims at the card's middle, never past its ends", () => {
    const card = { x: 1500, y: 300, w: 200, h: 280 };
    expect(trayNotch(card, 100, 600)).toBe(340);
    expect(trayNotch(card, 420, 600)).toBe(NOTCH_END);
    expect(trayNotch(card, 600, 600)).toBeNull();
  });
});

// --- on the board --------------------------------------------------------------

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
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const counter: StackView = {
  id: "stack:14",
  name: "Counterspell",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [{ object: "stack:13" }],
};
const grapeshot: StackView = {
  id: "stack:13",
  name: "Grapeshot",
  by: "Ash",
  seat: 1,
  kind: "spell",
  source: null,
  targets: [{ player: 2 }],
};
/** A slot's box from its transform: translate3d(x, y, 0) scale(s), the card's own size times s. */
function boxOf(slot: HTMLElement): R {
  const t = slot.style.transform;
  const m = /translate3d\(([-\d.e]+)px,\s*([-\d.e]+)px[^)]*\)\s*scale\(([-\d.e]+)\)/.exec(t);
  if (!m) throw new Error(`not a slot transform: ${t}`);
  const s = Number(m[3]);
  return {
    x: Number(m[1]),
    y: Number(m[2]),
    w: parseFloat(slot.style.width) * s,
    h: parseFloat(slot.style.height) * s,
  };
}

describe("a pointer to a buried stack card", () => {
  it("its outline goes round the strip in sight", () => {
    const c = render(
      <Board
        battlefield={[]}
        hand={[]}
        viewerSeat={1}
        opponentName="Bree"
        artUrl={(a) => a}
        stack={[counter, grapeshot]}
      />,
    ).container;
    const slotOf = (id: string) =>
      c
        .querySelector(`[data-zone="stack"][data-object-id="${id}"]`)!
        .closest<HTMLElement>(".bf-stack-slot")!;
    const front = boxOf(slotOf("stack:14"));
    const target = slotOf("stack:13");
    const box = boxOf(target);
    expect(front.y).toBeGreaterThan(box.y);
    const pointer = target.querySelector<HTMLElement>("[data-pointer]")!;
    const shown = Number(pointer.style.getPropertyValue("--tp-shown"));
    // The outline's foot: inside what the front card leaves in sight, and all of it.
    expect(box.y + shown * box.h).toBeCloseTo(front.y, 3);
  });

  it("the outline reads the strip, and the arrow wears a dark rim", () => {
    const css = gameText("battlefield.css");
    const outline = /\n\.bf-tpointer-outline \{([^}]*)\}/.exec(css)![1]!;
    expect(outline).toMatch(/bottom: calc\(100% \* \(1 - var\(--tp-shown, 1\)\)\)/);
    const svg = /\n\.bf-tpointer-arrow svg \{([^}]*)\}/.exec(css)![1]!;
    expect(svg).toMatch(/stroke: var\(--c-slate-4\)/);
    expect(svg).toMatch(/paint-order: stroke/);
  });
});

describe("the card being cast clears the stack's badges", () => {
  for (const screen of SCREENS)
    for (const n of [1, 2, 4])
      it(`${screen.width} wide, ${n} on the stack`, () => {
        const g = geometry(screen);
        const cast = castingStackBox(g, n);
        const spots = stackSpotBoxes(g, n, STACK_SCALE);
        for (const b of stackBadgeRects(spots, g.cardH))
          expect(meets(cast, { x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 })).toBe(false);
        for (const s of spots) expect(meets(cast, s)).toBe(false);
      });
});
