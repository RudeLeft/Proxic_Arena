// @vitest-environment jsdom

// The owner's choice (the fire arrow): the attack arrow's shape (its stud on
// the edge facing where it goes, never inside its card; smooth, joined curves;
// one head), the pointer's arrow while choosing attackers or blockers, and the
// settled attack: it strikes, fades, and shows again on pointing.

import { act, fireEvent, render } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AimLayerContext } from "./AimPointer";
import { Board } from "../board/Board";
import { CombatAim } from "./CombatAim";
import { routePoints, type Route } from "../motion/arcs";
import { fireArrow, insideCard, type ArrowCard, type ArrowEnd } from "./fireArrow";
import { combatScript } from "../dev/fixture";
import { geometry } from "../board/geometry";
import { TAPPED_ORIGIN } from "../board/sizes";
import { type Box } from "../board/layoutTypes";
import type { Point } from "../motion/motion";

const size = { width: 1920, height: 1080 };
const H = 127;
const W = 90;
const card = (x: number, y: number, rotation = 0): ArrowCard => ({
  box: { x, y, w: W, h: H, scale: 1, rotation, z: 0 },
  origin: TAPPED_ORIGIN,
});
/** Your attackers in a row near the bottom (the canvas's table), and the other player's near the top. */
const row = (n: number, y = 700, x0 = 900) =>
  Array.from({ length: n }, (_, i) => card(x0 + i * 110, y));

/** The angle (degrees) the route turns by between each sample and the next. */
function turns(r: Route): number[] {
  const p = routePoints(r, 48);
  const out: number[] = [];
  for (let i = 2; i < p.length; i++) {
    const a = Math.atan2(p[i - 1]!.y - p[i - 2]!.y, p[i - 1]!.x - p[i - 2]!.x);
    const b = Math.atan2(p[i]!.y - p[i - 1]!.y, p[i]!.x - p[i - 1]!.x);
    let d = ((b - a) * 180) / Math.PI;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    out.push(d);
  }
  return out;
}
const heading = (a: Point, b: Point) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

describe("the fire arrow's shape", () => {
  const ends: [string, ArrowEnd][] = [
    ["the life shield up right", { ring: { x: 1850, y: 70 }, r: 40 }],
    ["up left", { point: { x: 150, y: 120 } }],
    ["straight up", { point: { x: 1060, y: 150 } }],
    ["a planeswalker above", { card: card(1010, 300), gap: 4 }],
    ["level, to the right", { point: { x: 1700, y: 760 } }],
  ];
  for (const n of [1, 2, 3])
    for (const [what, end] of ends)
      it(`${n} attacker${n > 1 ? "s" : ""} to ${what}: studs on the facing edge, smooth, one head`, () => {
        const cards = row(n);
        const shape = fireArrow(cards, end, H)!;
        expect(shape).not.toBeNull();
        // One head, one stud per card, one line from each when several.
        expect(shape.head.match(/M/g)).toHaveLength(1);
        expect(shape.studs).toHaveLength(n);
        expect(shape.feeds).toHaveLength(n > 1 ? n : 0);
        for (const [i, s] of shape.studs.entries()) {
          const b = cards[i]!.box;
          const onTop = Math.abs(s.y - b.y) < 0.01 && s.x >= b.x && s.x <= b.x + b.w;
          const onSide =
            (Math.abs(s.x - b.x) < 0.01 || Math.abs(s.x - b.x - b.w) < 0.01) &&
            s.y >= b.y &&
            s.y <= b.y + b.h;
          // Above: the top edge; level (one card only): the side facing it.
          expect(what.startsWith("level") && n === 1 ? onSide : onTop, `stud ${i}`).toBe(true);
        }
        const pieces = [...shape.feeds, shape.trunk];
        for (const r of pieces) {
          // Never back across its own cards (nor a neighbour's).
          for (const p of routePoints(r, 48).slice(1))
            for (const c of cards) expect(insideCard(c, p), `${p.x},${p.y}`).toBe(false);
          // No corner: no sample turns by more than a few degrees.
          const t = turns(r);
          expect(Math.max(...t.map(Math.abs))).toBeLessThan(8);
          // No S: each piece bends one way only.
          const bends = t.filter((d) => Math.abs(d) > 0.01);
          expect(bends.every((d) => Math.sign(d) === Math.sign(bends[0] ?? 0))).toBe(true);
        }
        // Each line meets the trunk going its way: no corner at the join.
        const j = shape.trunk[0]!;
        for (const f of shape.feeds) {
          const c = f[0]!;
          expect(Math.abs(heading(c.c2, c.end) - heading(j.start, j.c1))).toBeLessThan(0.5);
        }
      });

  it("from the other side of the table: the other player's attackers leave by their bottom edge", () => {
    const cards = row(3, 200);
    const shape = fireArrow(cards, { ring: { x: 1850, y: 1000 }, r: 40 }, H)!;
    for (const [i, s] of shape.studs.entries()) expect(s.y).toBeCloseTo(cards[i]!.box.y + H, 5);
    const j = shape.trunk[0]!.start;
    expect(j.y).toBeGreaterThan(200 + H);
  });

  it("a tapped (leaning) attacker: its stud on its edge as drawn, the arrow never inside it", () => {
    const c = card(900, 700, 5);
    const shape = fireArrow([c], { point: { x: 1600, y: 100 } }, H)!;
    const s = shape.studs[0]!;
    // On the edge: just outside along its way out, just inside back in.
    const out = {
      x: s.x + Math.sin((5 * Math.PI) / 180) * 2,
      y: s.y - Math.cos((5 * Math.PI) / 180) * 2,
    };
    const back = {
      x: s.x - Math.sin((5 * Math.PI) / 180) * 2,
      y: s.y + Math.cos((5 * Math.PI) / 180) * 2,
    };
    expect(insideCard(c, out)).toBe(false);
    expect(insideCard(c, back)).toBe(true);
    for (const p of routePoints(shape.trunk, 48).slice(1)) expect(insideCard(c, p)).toBe(false);
  });

  it("the pointer on the chosen card itself: no arrow", () => {
    expect(fireArrow(row(1), { point: { x: 940, y: 760 } }, H)).toBeNull();
  });
});

// --- the board ------------------------------------------------------------------------------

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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("while choosing: the arrow follows the pointer", () => {
  const geo = geometry(size);
  const rect = (x: number, y: number, w: number, h: number) =>
    ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, x, y }) as DOMRect;
  function Layer({ children }: { children: ReactNode }) {
    const [layer, setLayer] = useState<SVGGElement | null>(null);
    return (
      <div className="bf-board">
        <button className="bf-card" data-object-id="card:9" data-choosable="true" />
        <button className="gs-life" data-object-id="player:2" data-choosable="true" />
        <svg>
          <g ref={setLayer} />
        </svg>
        <AimLayerContext.Provider value={layer}>{children}</AimLayerContext.Provider>
      </div>
    );
  }
  const boxes: Box[] = [
    { x: 800, y: 700, w: W, h: H, scale: 1, rotation: 0, z: 0 },
    { x: 910, y: 700, w: W, h: H, scale: 1, rotation: 0, z: 0 },
  ];
  function table(tone: "attack" | "block") {
    const drawn = (from: readonly Box[]) => (
      <Layer>
        <CombatAim
          geometry={geo}
          from={from}
          targets={new Set(["card:9", "player:2"])}
          tone={tone}
        />
      </Layer>
    );
    const view = render(drawn(boxes));
    const again = () => view.rerender(drawn([...boxes, { ...boxes[1]!, x: 1020 }]));
    const c = view.container;
    const el = (q: string) => c.querySelector<HTMLElement>(q)!;
    vi.spyOn(el(".bf-board"), "getBoundingClientRect").mockReturnValue(rect(0, 0, 1920, 1080));
    vi.spyOn(el('[data-object-id="card:9"]'), "getBoundingClientRect").mockReturnValue(
      rect(600, 250, W, H),
    );
    vi.spyOn(el('[data-object-id="player:2"]'), "getBoundingClientRect").mockReturnValue(
      rect(1838, 40, 55, 65),
    );
    return { c, el, again };
  }
  const tipOf = (c: Element) =>
    c
      .querySelector(".bf-fire-head")!
      .getAttribute("d")!
      .match(/-?[\d.]+/g)!
      .slice(0, 2)
      .map(Number);

  it("another attacker chosen: the arrow stays at the pointer", () => {
    const { c, el, again } = table("attack");
    fireEvent.pointerMove(el(".bf-board"), { clientX: 1000, clientY: 400 });
    const tip = tipOf(c);
    again();
    expect(el(".bf-combat-aim").dataset.off).toBe("false");
    expect(Math.abs(tipOf(c)[0]! - tip[0]!)).toBeLessThan(40);
    expect(Math.abs(tipOf(c)[1]! - tip[1]!)).toBeLessThan(40);
  });

  it("from both chosen attackers, one joined arrow to the pointer; it snaps onto what may be attacked", () => {
    const { c, el } = table("attack");
    const aim = el(".bf-combat-aim");
    expect(aim.dataset.off).toBe("true");
    fireEvent.pointerMove(el(".bf-board"), { clientX: 400, clientY: 150 });
    expect(aim.dataset.off).toBe("false");
    // Two studs, one head, at the pointer.
    expect(aim.querySelectorAll(".bf-fire-stud")).toHaveLength(2);
    expect(aim.querySelectorAll(".bf-fire-head")).toHaveLength(1);
    const [x, y] = tipOf(c);
    expect(Math.hypot(x! - 400, y! - 150)).toBeLessThan(0.5);
    // It follows.
    fireEvent.pointerMove(el(".bf-board"), { clientX: 1500, clientY: 300 });
    const [x2, y2] = tipOf(c);
    expect(Math.hypot(x2! - 1500, y2! - 300)).toBeLessThan(0.5);
    // Over the life shield: onto its rim, not the pointer.
    fireEvent.pointerMove(el('[data-object-id="player:2"]'), { clientX: 1845, clientY: 45 });
    const [x3, y3] = tipOf(c);
    expect(Math.hypot(x3! - 1865.5, y3! - 72.5)).toBeGreaterThan(20);
    expect(Math.hypot(x3! - 1845, y3! - 45)).toBeGreaterThan(5);
    // Over a planeswalker: a hair off its edge (the side facing the arrow), never on it.
    fireEvent.pointerMove(el('[data-object-id="card:9"]'), { clientX: 640, clientY: 300 });
    const [x4, y4] = tipOf(c);
    const off = Math.max(600 - x4!, x4! - (600 + W), 250 - y4!, y4! - (250 + H));
    expect(off).toBeGreaterThan(0);
    expect(off).toBeLessThan(geo.cardH * 0.03 + 1);
    // Back on the chosen cards: nothing.
    fireEvent.pointerMove(el(".bf-board"), { clientX: 850, clientY: 760 });
    expect(aim.dataset.off).toBe("true");
  });

  it("blocking: the same arrow, in blue; onto an attacker standing just above the blockers too", () => {
    const { el } = table("block");
    vi.spyOn(el('[data-object-id="card:9"]'), "getBoundingClientRect").mockReturnValue(
      rect(860, 560, W, H),
    );
    fireEvent.pointerMove(el('[data-object-id="card:9"]'), { clientX: 900, clientY: 600 });
    expect(el(".bf-combat-aim").dataset.off).toBe("false");
    const head = el(".bf-fire-head");
    expect(el(".bf-fire").classList.contains("bf-fire-block")).toBe(true);
    expect(head.style.fill).toBe("rgb(234, 244, 255)"); // COLOUR.blue96
    expect(el(".bf-fire-stud circle").style.fill).toBe("rgb(58, 168, 255)"); // COLOUR.block
  });

  it("reduce motion: no running light, the rest drawn", () => {
    reduced = true;
    const { el, c } = table("attack");
    fireEvent.pointerMove(el(".bf-board"), { clientX: 400, clientY: 150 });
    expect(c.querySelector(".bf-fire-run")).toBeNull();
    expect(c.querySelector(".bf-fire-body")).not.toBeNull();
  });
});

describe("after choosing: it strikes, then fades; pointing shows it again", () => {
  const art = (a: string) => a;
  const s = combatScript(1);
  const draw = (combat: typeof s.combat) => (
    <Board
      battlefield={s.board.battlefield}
      hand={s.board.hand}
      viewerSeat={s.board.viewerSeat}
      artUrl={art}
      combat={combat}
      stack={[]}
    />
  );
  const atPlayer = (c: Element) => c.querySelectorAll('[data-line="attack"][data-to^="player:"]');

  it("two attackers declared at you: one joined arrow for about a second, then it goes; pointing brings it back", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const view = render(draw(null));
    view.rerender(draw(s.combat));
    const c = view.container;
    // Serra Angel and White Knight attack you: ONE arrow, a stud each, one head.
    const lines = atPlayer(c);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.querySelectorAll(".bf-fire-stud")).toHaveLength(2);
    expect(lines[0]!.querySelectorAll(".bf-fire-head")).toHaveLength(1);
    // The Goblin token's at the planeswalker: its own arrow.
    expect(c.querySelectorAll('[data-line="attack"][data-to="card:215"]')).toHaveLength(1);
    // Still there just before the second is out...
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(atPlayer(c)).toHaveLength(1);
    // ...and gone (fading out) after it; the planeswalker's stays.
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(atPlayer(c)).toHaveLength(0);
    expect(c.querySelectorAll('.bf-line-out[data-line-leaving^="attack:player"]')).toHaveLength(1);
    expect(c.querySelectorAll('[data-line="attack"][data-to="card:215"]')).toHaveLength(1);
    // Pointing at either attacker shows the joined arrow again.
    const knight = c.querySelector('[data-object-id="card:202"]')!;
    fireEvent.pointerEnter(knight);
    expect(atPlayer(c)).toHaveLength(1);
    expect(atPlayer(c)[0]!.querySelectorAll(".bf-fire-stud")).toHaveLength(2);
    fireEvent.pointerLeave(knight);
    expect(atPlayer(c)).toHaveLength(0);
  });

  it("an attack already declared when the board first draws does not strike again", () => {
    const view = render(draw(s.combat));
    expect(atPlayer(view.container)).toHaveLength(0);
  });
});
