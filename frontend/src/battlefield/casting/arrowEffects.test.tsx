// @vitest-environment jsdom

// Arrows with effects. Here: the beam and its ripple on a card, something on the
// stack as the target, the pointer's beam while choosing targets, the tab preview
// for an Aura or Equipment and the still pictures of "reduce motion". The attack
// arrow is attackArrow.test.tsx, the block marks are Board.test.tsx; the beam at
// a player is effects.test.ts. No stack card draws a beam: the target wears the
// pointer (targetPointer.test.tsx).

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AimPointer, aimRoute } from "./AimPointer";
import { Ribbon } from "./Arrows";
import { ribbon, spotOn } from "./bands";
import { Board } from "../board/Board";
import { type StackView } from "../board/boardTypes";
import { combatScript } from "../dev/fixture";
import { geometry } from "../board/geometry";
import { inCombat } from "../board/membership";
import { layout } from "../board/layout";
import { gameText } from "../../testing/gameFiles";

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

// The owner's choice: no line from a stack card to what it targets; the target wears
// the corners (targetPointer.test.tsx). The ribbon is a waiting copy's, drawn here alone.
describe("the ribbon (a waiting copy's only)", () => {
  it("no beam from a stack card at a card: the target wears the pointer instead", () => {
    const c = render(board([shock, bolt])).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    const knight = c.querySelector('button[data-object-id="card:202"]')!.closest(".bf-slot")!;
    expect(knight.querySelector("[data-pointer]")).not.toBeNull();
  });

  const route = [
    { start: { x: 10, y: 10 }, c1: { x: 40, y: 0 }, c2: { x: 80, y: 0 }, end: { x: 120, y: 60 } },
  ];

  it("ends in a fine point on its target, a glint running along it", () => {
    const c = render(
      <svg>
        <Ribbon shape={ribbon(route, 140)} k={1} reduced={false} />
      </svg>,
    ).container;
    const [x, y] = c
      .querySelector(".bf-ribbon-head")!
      .getAttribute("d")!
      .match(/-?[\d.]+/g)!
      .map(Number);
    expect([x, y]).toEqual([120, 60]);
    expect(c.querySelectorAll(".bf-glint")).toHaveLength(1);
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

describe("something on the stack as the target", () => {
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
    expect(target.querySelector("[data-pointer] [data-pointer-corners]")).not.toBeNull();
    const own = c.querySelector('[data-object-id="stack:9"]')!.closest(".bf-stack-slot")!;
    expect(own.querySelector("[data-pointer]")).toBeNull();
  });
});

describe("choosing targets", () => {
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

  it("the ribbon follows the pointer from the card being cast; the corners hold what is pointed at", () => {
    const { c, el } = table(null);
    const beam = el(".bf-pointer-beam");
    const corners = el(".bf-pointer-corners");
    /** Where the ribbon's point is, and where it leaves the card. */
    const tip = () =>
      el(".bf-pointer-beam .bf-ribbon-head")
        .getAttribute("d")!
        .match(/-?[\d.]+/g)!
        .slice(0, 2)
        .map(Number);
    const pieces = () =>
      [...c.querySelectorAll(".bf-pointer-corners .bf-corners > g")].map((g) =>
        g.getAttribute("transform")!,
      );
    // Nothing until the pointer moves.
    expect(beam.dataset.off).toBe("true");
    expect(corners.dataset.off).toBe("true");
    // Lying where the card was clicked, or stirring there: it points at nothing yet.
    moveTo(el(".bf-board"), 600, 1000);
    moveTo(el(".bf-board"), 604, 1000);
    expect(beam.dataset.off).toBe("true");
    // Over the empty table: the beam from the card's edge to just short of the pointer.
    moveTo(el(".bf-board"), 200, 900);
    expect(beam.dataset.off).toBe("false");
    expect(corners.dataset.off).toBe("true");
    expect(Math.hypot(tip()[0]! - 200, tip()[1]! - 900)).toBeLessThan(geo.cardH * 0.05);
    // It follows: a new place, a new end.
    moveTo(el(".bf-board"), 1500, 150);
    expect(Math.hypot(tip()[0]! - 1500, tip()[1]! - 150)).toBeLessThan(geo.cardH * 0.05);
    // On a card that can be chosen: the 4 corners just outside it, the point at its edge.
    moveTo(el('[data-object-id="card:7"]'), 310, 210);
    expect(corners.dataset.off).toBe("false");
    expect(corners.dataset.on).toBe("card:7");
    expect(corners.getAttribute("transform")).toBe("translate(350.0 270.0)");
    expect(pieces()).toHaveLength(4);
    const first = /translate\((-?[\d.]+) (-?[\d.]+)\)/.exec(pieces()[0]!)!;
    expect(Number(first[1])).toBeCloseTo(-50 - geo.cardH * 0.021, 0);
    expect(Number(first[2])).toBeCloseTo(-70 - geo.cardH * 0.021, 0);
    expect(tip()[0]).toBeGreaterThan(400);
    expect(tip()[0]).toBeLessThan(400 + geo.cardH * 0.05);
    // On a card that cannot: no corners, the ribbon at the pointer.
    moveTo(el('[data-object-id="card:8"]'), 510, 210);
    expect(corners.dataset.off).toBe("true");
    // On a player's life shield: round the whole shield.
    moveTo(el('[data-object-id="player:2"]'), 1850, 50);
    expect(corners.dataset.on).toBe("player:2");
    expect(corners.getAttribute("transform")).toBe("translate(1865.5 72.5)");
    // Inside the card being cast, over nothing: no stub of a beam.
    moveTo(el(".bf-board"), 960, 540);
    expect(beam.dataset.off).toBe("true");
    expect(c.querySelector("[data-testid='tab-preview']")).toBeNull();
  });

  it("the path is one gentle arc", () => {
    expect(spotOn(aimRoute({ x: 100, y: 500 }, { x: 700, y: 500 }, 140), 0.5)).toMatchObject({
      x: 400,
      y: 465,
    });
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

describe("reduce motion: still pictures", () => {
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
    // The attack arrow at the planeswalker: its shape, no running light.
    const fire = c.querySelector('[data-line="attack"]')!;
    expect(fire.querySelector(".bf-blade-body")).not.toBeNull();
    expect(fire.querySelectorAll(".bf-glint")).toHaveLength(0);
    // No beam from the stack; the target's pointer is drawn.
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(c.querySelectorAll("[data-pointer]").length).toBeGreaterThan(0);
    // The block tethers: drawn, still shapes, there at once.
    expect(c.querySelectorAll("[data-block-tether] .bf-block-tether-line").length).toBe(3);
    expect(c.querySelectorAll("[data-block-tether] .bf-block-tether-shield").length).toBe(2);
    // The ribbon while choosing: no glint.
    const aim = render(
      <div className="bf-board">
        <AimPointer
          geometry={g}
          from={{ x: 0, y: 0, w: 10, h: 10, scale: 1, rotation: 0, z: 0 }}
          attach={null}
        />
      </div>,
    ).container;
    expect(aim.querySelector(".bf-ribbon")).not.toBeNull();
    expect(aim.querySelectorAll(".bf-glint")).toHaveLength(0);
  });

  it("the stylesheet stops every arrow animation when motion is reduced", () => {
    const css = gameText("battlefield.css");
    const blocks = css.split("@media (prefers-reduced-motion: reduce)").slice(1).join("\n");
    for (const name of [
      ".bf-blade",
      ".bf-ribbon",
      ".bf-tpointer-corners",
      ".bf-block-tether",
      ".bf-block-tether-in",
      ".bf-tab-preview",
    ])
      expect(blocks, name).toMatch(new RegExp(`\\${name}[,\\s]`));
  });
});
