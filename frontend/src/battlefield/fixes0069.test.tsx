// @vitest-environment jsdom

// Spec 0069 -- arrows with effects. Here: the beam and its ripple on a card
// (F-0069-B), something on the stack as the target (F-0069-D), the pointer's
// beam while choosing targets (F-0069-E), the tab preview for an Aura or
// Equipment (F-0069-G) and the still pictures of "reduce motion" (F-0069-H).
// The attack arrow (spec 0254's, fixes0254arrow.test.tsx) and the block marks are Board.test.tsx (F-0069-A, -F, -G);
// the beam at a player is effects.test.ts (F-0069-C). Since spec 0190 no
// stack card draws a beam: the target wears the pointer (fixes0190.test.tsx).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AimPointer, aimPath } from "./AimPointer";
import { TargetBeam } from "./Arrows";
import { Board, type StackView } from "./Board";
import { combatScript } from "./fixture";
import { geometry, inCombat, layout } from "./layout";

const size = { width: 1920, height: 1080 };
let reduced = false;
beforeEach(() => {
  reduced = false;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
  // jsdom has no PointerEvent: one that carries where the pointer is.
  vi.stubGlobal("PointerEvent", class extends MouseEvent {});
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

const art = (a: string) => a;
const s8 = combatScript(8);
const shock = s8.stack[0]!; // Shock at White Knight (card:202), on top
const bolt = s8.stack[1]!;
function board(stack: StackView[], extra: Partial<Parameters<typeof Board>[0]> = {}) {
  return (
    <Board
      battlefield={s8.board.battlefield}
      hand={s8.board.hand}
      viewerSeat={s8.board.viewerSeat}
      artUrl={art}
      combat={s8.combat}
      stack={stack}
      {...extra}
    />
  );
}
const out = layout(
  s8.combat ? { ...s8.board, battlefield: inCombat(s8.board.battlefield, s8.combat) } : s8.board,
  size,
);
const g = out.geometry;

// Spec 0190 (Phase 12 Decision 62): no beam from a stack card to what it
// targets; the target wears the pointer (fixes0190.test.tsx). The beam's
// look (F-0069-B) is still a copy's on its way (spec 0082), drawn here alone.
describe("the beam and its ripple (F-0069-B; since 0190 a waiting copy's only)", () => {
  it("no beam from a stack card at a card: the target wears the pointer instead", () => {
    const c = render(board([shock, bolt])).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    const knight = c.querySelector('button[data-object-id="card:202"]')!.closest(".bf-slot")!;
    expect(knight.querySelector("[data-pointer]")).not.toBeNull();
  });

  it("the beam's own look: glow, body and flowing light, one arc, the ripple's rings and sparks", () => {
    const route = [
      { start: { x: 10, y: 10 }, c1: { x: 40, y: 0 }, c2: { x: 80, y: 0 }, end: { x: 120, y: 60 } },
    ];
    const c = render(
      <svg>
        <TargetBeam route={route} aim={{ at: { x: 120, y: 90 }, r: 20 }} w={3} reduced={false} />
      </svg>,
    ).container;
    expect(c.querySelectorAll(".bf-beam-aura, .bf-beam-body, .bf-beam-flow")).toHaveLength(3);
    expect(c.querySelectorAll("polygon, text")).toHaveLength(0);
    expect(c.querySelector(".bf-beam-body")!.getAttribute("d")!.match(/C/g)).toHaveLength(1);
    expect(c.querySelectorAll(".bf-ripple .bf-ripple-ring")).toHaveLength(3);
    expect(c.querySelectorAll(".bf-ripple .bf-ripple-spark")).toHaveLength(8);
  });

  it("no beam from a stack card at a player either", () => {
    for (const seat of [1, 2]) {
      const spell: StackView = { ...shock, targets: [{ player: seat }] };
      const c = render(board([spell])).container;
      expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
      document.body.innerHTML = "";
    }
  });
});

describe("something on the stack as the target (F-0069-D; 0190)", () => {
  it("a counterspell: no beam; the targeted stack card wears the pointer, above it", () => {
    const counter: StackView = {
      ...shock,
      id: "stack:9",
      name: "Counterspell",
      targets: [{ object: bolt.id }],
    };
    const c = render(board([counter, bolt])).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    const target = c.querySelector(`[data-object-id="${bolt.id}"]`)!.closest(".bf-stack-slot")!;
    expect(target.querySelector("[data-pointer] [data-pointer-arrow]")).not.toBeNull();
    const own = c.querySelector('[data-object-id="stack:9"]')!.closest(".bf-stack-slot")!;
    expect(own.querySelector("[data-pointer]")).toBeNull();
  });
});

describe("choosing targets (F-0069-E, F-0069-G)", () => {
  const geo = geometry(size);
  const from = { x: 838, y: 365, w: 244, h: 350, scale: 2.5, rotation: 0, z: 0 };
  /** A board with a choosable card and a choosable life shield, where the test says they are. */
  function table(attach: string | null) {
    const view = render(
      <div className="bf-board">
        <button className="bf-card" data-object-id="card:7" data-choosable="true" />
        <button className="bf-card" data-object-id="card:8" />
        <button className="gs-life" data-object-id="player:2" data-choosable="true" />
        <AimPointer geometry={geo} from={from} attach={attach} />
      </div>,
    );
    const c = view.container;
    const rect = (x: number, y: number, w: number, h: number) =>
      ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect;
    const el = (q: string) => c.querySelector<HTMLElement>(q)!;
    vi.spyOn(el(".bf-board"), "getBoundingClientRect").mockReturnValue(rect(0, 0, 1920, 1080));
    vi.spyOn(el('[data-object-id="card:7"]'), "getBoundingClientRect").mockReturnValue(
      rect(300, 200, 100, 140),
    );
    vi.spyOn(el('[data-object-id="card:8"]'), "getBoundingClientRect").mockReturnValue(
      rect(500, 200, 100, 140),
    );
    vi.spyOn(el('[data-object-id="player:2"]'), "getBoundingClientRect").mockReturnValue(
      rect(1838, 40, 55, 65),
    );
    return { c, el, unmount: view.unmount };
  }
  const moveTo = (target: Element, x: number, y: number) =>
    fireEvent.pointerMove(target, { clientX: x, clientY: y });

  it("the beam follows the pointer from the card being cast; the ripple shows on what is pointed at", () => {
    const { c, el } = table(null);
    const beam = el(".bf-pointer-beam");
    const ripple = el(".bf-pointer-ripple");
    // Nothing until the pointer moves; the layer never takes a click.
    expect(beam.dataset.off).toBe("true");
    expect(ripple.dataset.off).toBe("true");
    expect(el(".bf-pointer").getAttribute("aria-hidden")).toBe("true");
    // Over the empty table: the beam from the card's edge to just short of the pointer.
    moveTo(el(".bf-board"), 200, 900);
    expect(beam.dataset.off).toBe("false");
    expect(ripple.dataset.off).toBe("true");
    const ds = [...beam.querySelectorAll("path")].map((p) => p.getAttribute("d")!);
    expect(ds).toHaveLength(3);
    expect(new Set(ds).size).toBe(1);
    const n = ds[0]!.match(/-?[\d.]+/g)!.map(Number);
    // It starts on the card's edge (its left side, toward the pointer)...
    expect(n[0]).toBeCloseTo(from.x, 0);
    // ...and ends within a twentieth of a card of the pointer.
    expect(Math.hypot(n[4]! - 200, n[5]! - 900)).toBeLessThan(geo.cardH * 0.05);
    // It follows: a new place, a new end.
    moveTo(el(".bf-board"), 1500, 150);
    const m = beam
      .querySelector("path")!
      .getAttribute("d")!
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(Math.hypot(m[4]! - 1500, m[5]! - 150)).toBeLessThan(geo.cardH * 0.05);
    expect(m[0]).toBeCloseTo(from.x + from.w, 0);
    // On a card that can be chosen: the ripple on its picture, the beam to its rim.
    moveTo(el('[data-object-id="card:7"]'), 310, 210);
    expect(ripple.dataset.off).toBe("false");
    expect(ripple.dataset.on).toBe("card:7");
    expect(ripple.getAttribute("transform")).toContain("translate(350.0 258.8) scale(1.000)");
    const k = beam
      .querySelector("path")!
      .getAttribute("d")!
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect(Math.hypot(k[4]! - 350, k[5]! - 258.8)).toBeCloseTo(geo.cardH * 0.1, 0);
    // On a card that cannot: no ripple, the beam at the pointer.
    moveTo(el('[data-object-id="card:8"]'), 510, 210);
    expect(ripple.dataset.off).toBe("true");
    // On a player's life shield: the ripple round the whole shield.
    moveTo(el('[data-object-id="player:2"]'), 1850, 50);
    expect(ripple.dataset.on).toBe("player:2");
    const scale = Number(/scale\(([\d.]+)\)/.exec(ripple.getAttribute("transform")!)![1]);
    expect(scale * geo.cardH * 0.1).toBeGreaterThanOrEqual(65 / 2);
    expect(ripple.getAttribute("transform")).toContain("translate(1865.5 72.5)");
    // Inside the card being cast, over nothing: no stub of a beam.
    moveTo(el(".bf-board"), 960, 540);
    expect(beam.dataset.off).toBe("true");
    expect(c.querySelector("[data-testid='tab-preview']")).toBeNull();
  });

  it("the path is one gentle arc", () => {
    const d = aimPath({ x: 100, y: 500 }, { x: 700, y: 500 }, 140);
    expect(d).toBe("M100.0 500.0 Q400.0 430.0 700.0 500.0");
  });

  it("an Aura or Equipment: no line; the creature pointed at shows the tab the card will sit in", () => {
    const { c, el } = table("Bonesplitter");
    expect(c.querySelector(".bf-pointer")).toBeNull();
    expect(c.querySelectorAll("path")).toHaveLength(0);
    const tab = el("[data-testid='tab-preview']");
    expect(tab.textContent).toBe("Bonesplitter");
    expect(tab.dataset.off).toBe("true");
    moveTo(el('[data-object-id="card:7"]'), 310, 210);
    expect(tab.dataset.off).toBe("false");
    expect(tab.dataset.on).toBe("card:7");
    // On the creature's right edge, its height: where its tab will be.
    expect(tab.style.left).toBe("400px");
    expect(tab.style.top).toBe("200px");
    expect(tab.style.height).toBe("140px");
    // Not on a player, nor on a card that cannot be chosen.
    moveTo(el('[data-object-id="player:2"]'), 1850, 50);
    expect(tab.dataset.off).toBe("true");
    moveTo(el('[data-object-id="card:7"]'), 310, 210);
    moveTo(el('[data-object-id="card:8"]'), 510, 210);
    expect(tab.dataset.off).toBe("true");
  });

  it("no card to point from: nothing is drawn", () => {
    const c = render(<AimPointer geometry={geo} from={null} attach={null} />).container;
    expect(c.innerHTML).toBe("");
  });
});

describe("reduce motion: still pictures (F-0069-H)", () => {
  it("the attack arrow has no running light, the ripple no growing rings or sparks; the looks are still drawn", () => {
    reduced = true;
    const s = combatScript(2);
    const c = render(
      <Board
        battlefield={s.board.battlefield}
        hand={s.board.hand}
        viewerSeat={s.board.viewerSeat}
        artUrl={art}
        combat={s.combat}
        stack={[shock]}
      />,
    ).container;
    // The attack arrow at the planeswalker (spec 0254): its shape, no running light.
    const fire = c.querySelector('[data-line="attack"]')!;
    expect(fire.querySelector(".bf-fire-body")).not.toBeNull();
    expect(fire.querySelectorAll(".bf-fire-run")).toHaveLength(0);
    // Spec 0190: no beam from the stack; the target's pointer is drawn.
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(c.querySelectorAll("[data-pointer]").length).toBeGreaterThan(0);
    // A beam drawn still (a waiting copy's): the ripple's ring, no moving parts.
    const beam = render(
      <svg>
        <TargetBeam
          route={[
            {
              start: { x: 10, y: 10 },
              c1: { x: 40, y: 0 },
              c2: { x: 80, y: 0 },
              end: { x: 120, y: 60 },
            },
          ]}
          aim={{ at: { x: 120, y: 90 }, r: 20 }}
          w={3}
          reduced
        />
      </svg>,
    ).container;
    expect(beam.querySelector(".bf-beam-body")).not.toBeNull();
    expect(beam.querySelectorAll(".bf-ripple circle")).toHaveLength(1);
    expect(beam.querySelectorAll(".bf-ripple-ring, .bf-ripple-spark, animateMotion")).toHaveLength(
      0,
    );
    // The block tethers (spec 0188): drawn, still shapes, there at once.
    expect(c.querySelectorAll("[data-block-tether] .bf-block-tether-line").length).toBe(3);
    expect(c.querySelectorAll("[data-block-tether] .bf-block-tether-shield").length).toBe(2);
    // The pointer while choosing: a still ring.
    const aim = render(
      <div className="bf-board">
        <AimPointer
          geometry={g}
          from={{ x: 0, y: 0, w: 10, h: 10, scale: 1, rotation: 0, z: 0 }}
          attach={null}
        />
      </div>,
    ).container;
    expect(aim.querySelectorAll(".bf-ripple-ring, .bf-ripple-spark")).toHaveLength(0);
    expect(aim.querySelectorAll(".bf-ripple circle")).toHaveLength(1);
  });

  it("the stylesheet stops every arrow animation when motion is reduced", () => {
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf-8");
    const blocks = css.split("@media (prefers-reduced-motion: reduce)").slice(1).join("\n");
    for (const name of [
      ".bf-fire",
      ".bf-fire-run",
      ".bf-beam",
      ".bf-beam-flow",
      ".bf-block-tether",
      ".bf-block-tether-in",
      ".bf-tab-preview",
    ])
      expect(blocks, name).toMatch(new RegExp(`\\${name}[,\\s]`));
  });
});
