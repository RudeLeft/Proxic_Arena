// @vitest-environment jsdom

// Spec 0256 -- the battlefield holds still, on the real Board. The places
// themselves (items 2, 7, 11, 13) are in layout.test.ts; what the browser
// paints is e2e/match-battlefield-steady.spec.ts.

import { act, fireEvent, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard, type PiledCard, type StackView } from "./Board";
import { withSpellBoxes } from "./effects";
import { geometry } from "./layout";
import { HURRY_MS, MOVE_MS, hurry } from "./motion";
import type { FanCard } from "./pileFan";

const size = { width: 1920, height: 1080 };
let measure = () => {};

type Run = {
  element: Element;
  frames: Keyframe[];
  options: { duration: number; delay?: number };
  playState: string;
  currentTime: number;
  playbackRate: number;
  onfinish: null | (() => void);
  oncancel: null | (() => void);
};
let runs: Run[] = [];

beforeEach(() => {
  size.width = 1920;
  size.height = 1080;
  runs = [];
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(() => size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        measure = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  Element.prototype.animate = function (
    this: Element,
    frames: Keyframe[],
    options: number | KeyframeAnimationOptions,
  ) {
    const timing = (typeof options === "number" ? { duration: options } : options) as {
      duration: number;
      delay?: number;
    };
    const run = {
      element: this,
      frames,
      options: timing,
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      onfinish: null,
      oncancel: null,
      effect: {
        target: this,
        getTiming: () => ({ delay: timing.delay ?? 0 }),
        getComputedTiming: () => ({
          delay: timing.delay ?? 0,
          iterations: 1,
          endTime: (timing.delay ?? 0) + timing.duration,
        }),
      },
      updatePlaybackRate(rate: number) {
        run.playbackRate = rate;
      },
      cancel() {
        run.playState = "idle";
        (run as Run).oncancel?.();
      },
      finish() {},
    };
    runs.push(run);
    return run as unknown as Animation;
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

let entered = 0;
function card(id: string, seat: number, name: string, extra: Partial<BoardCard> = {}): BoardCard {
  return {
    id,
    seat,
    name,
    kind: "creature",
    types: `Creature — ${name}`,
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
    enteredAt: ++entered,
    art: null,
    ...extra,
  };
}
const flyer = (id: string, seat: number, name: string) =>
  card(id, seat, name, { keywords: ["Flying"] });
const land = (id: string, seat: number, name: string, extra: Partial<BoardCard> = {}) =>
  card(id, seat, name, {
    kind: "land",
    types: `Basic Land — ${name}`,
    power: null,
    toughness: null,
    ...extra,
  });

type Extra = Partial<Parameters<typeof Board>[0]>;
const draw = (battlefield: BoardCard[], extra: Extra = {}) => (
  <Board
    battlefield={battlefield}
    hand={[]}
    opponentHand={[]}
    opponentName="Bob"
    viewerSeat={1}
    artUrl={(art) => art}
    {...extra}
  />
);

const slotOf = (c: ParentNode, id: string) =>
  c.querySelector<HTMLElement>(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;
const numbers = (text: string) =>
  (text.replace("translate3d", "translate").match(/-?[\d.]+(e-?\d+)?/g) ?? []).map(Number);
/** A transform's place and turn: where it puts the card's corner, its angle, its size. */
function placed(transform: unknown) {
  const [x, y, , r, s] = numbers(String(transform)) as [number, number, number, number, number];
  return { x, y, r, s };
}
const runOf = (element: Element) => runs.find((run) => run.element === element);
const lastRunOf = (element: Element) => runs.filter((run) => run.element === element).at(-1);
const ghostOf = (c: ParentNode, id: string) =>
  c.querySelector<HTMLElement>(`[data-ghost-of="${id}"]`)!;

/** The browser drawing [drawn]'s cards somewhere else than at rest, as mid-move. */
function drawnAt(where: (el: HTMLElement) => string | null, hover = "none") {
  vi.stubGlobal("getComputedStyle", (el: HTMLElement) => ({
    transform: where(el) ?? el.style.transform,
    translate: el.classList.contains("bf-fly") ? hover : "none",
    rotate: "none",
  }));
  vi.stubGlobal(
    "DOMMatrixReadOnly",
    class {
      a: number;
      b: number;
      e: number;
      f: number;
      constructor(text: string) {
        const at = placed(text);
        const t = (at.r * Math.PI) / 180;
        [this.a, this.b] = [at.s * Math.cos(t), at.s * Math.sin(t)];
        [this.e, this.f] = [at.x, at.y];
      }
    },
  );
}

describe("F-0256-4 · an attacking creature shows no zZz", () => {
  it("a creature that came in this turn drifts them, until it attacks", () => {
    const goblin = card("card:1", 1, "Goblin", { sick: true });
    const view = render(draw([goblin]));
    const zz = () => slotOf(view.container, "card:1").querySelector(".bf-zz");
    expect(zz()?.textContent).toBe("zzz");
    view.rerender(draw([{ ...goblin, attacking: true }]));
    expect(zz()).toBeNull();
  });
});

describe("F-0256-5 · an attacker's swords stand whole in the part of it that shows", () => {
  it("where the next attacker overlaps it", () => {
    const attackers = Array.from({ length: 42 }, (_, i) =>
      card(`card:${i}`, 1, `Soldier ${i}`, { attacking: true }),
    );
    const c = render(draw(attackers)).container;
    const slots = attackers
      .map((a) => slotOf(c, a.id))
      .map((slot) => ({ slot, at: placed(slot.style.transform) }))
      .sort((a, b) => a.at.x - b.at.x);
    const left = slots[4]!;
    const shows = slots[5]!.at.x - left.at.x;
    const cardH = parseFloat(left.slot.style.height) * left.at.s;
    expect(shows).toBeLessThan(parseFloat(left.slot.style.width) * left.at.s * 0.9);
    const strip = left.slot.querySelector<HTMLElement>('.bf-strip[data-strip^="attacking"]')!;
    const at = parseFloat(strip.style.getPropertyValue("--strip-left")) * cardH;
    const wide = parseFloat(strip.style.getPropertyValue("--sigil-h")) * cardH;
    expect(at).toBeGreaterThanOrEqual(0);
    expect(at + wide).toBeLessThanOrEqual(shows);
  });
});

describe("F-0256-8 · a click hurries moving cards, never a countdown", () => {
  it("the glide finishes at once, the rings keep their time", () => {
    const run = (animationName?: string) => {
      const a = {
        animationName,
        playState: "running",
        currentTime: 0,
        playbackRate: 1,
        effect: { getComputedTiming: () => ({ iterations: 1, endTime: 4000 }) },
        updatePlaybackRate(rate: number) {
          a.playbackRate = rate;
        },
      };
      return a;
    };
    const glide = run();
    const clocks = ["bf-stack-rest-drain", "gs-coin-drain", "gs-reveal-drain"];
    const rings = clocks.map(run);
    hurry({ getAnimations: () => [glide, ...rings] } as unknown as Element);
    expect(glide.playbackRate).toBe(4000 / HURRY_MS);
    expect(rings.map((ring) => ring.playbackRate)).toEqual([1, 1, 1]);
  });

  it("the names are the style sheets' own countdowns", () => {
    const css = ["battlefield.css", "game.css"]
      .map((file) => readFileSync(join(process.cwd(), "src", "battlefield", file), "utf8"))
      .join("\n");
    for (const name of ["bf-stack-rest-drain", "gs-coin-drain", "gs-reveal-drain"])
      expect(css).toContain(`@keyframes ${name} {`);
  });
});

describe("F-0256-9 · the window changing size mid-move", () => {
  it("a card on its way goes on from where it is drawn, in the time it had left", () => {
    const bears = card("card:1", 1, "Grizzly Bears");
    const view = render(draw([bears]));
    view.rerender(draw([bears, card("card:2", 1, "Hill Giant")]));
    const slot = slotOf(view.container, "card:1");
    const first = runOf(slot)!;
    /** The middle of the card, as a transform draws it at the slot's size now. */
    const middle = (transform: unknown) => {
      const at = placed(transform);
      const [ox, oy] = numbers(slot.style.transformOrigin) as [number, number];
      const [w, h] = [parseFloat(slot.style.width), parseFloat(slot.style.height)];
      return {
        x: at.x + ox + (w / 2 - ox) * at.s,
        y: at.y + oy + (h / 2 - oy) * at.s,
        w: w * at.s,
      };
    };
    // A third of the way there.
    first.currentTime = MOVE_MS / 3;
    const mid = String(first.frames[7]!.transform);
    const was = middle(mid);
    drawnAt((el) => (el === slot ? mid : null));
    size.width = 1600;
    size.height = 900;
    act(() => measure());
    const next = lastRunOf(slot)!;
    expect(next).not.toBe(first);
    // The same spot on the screen, then its place at the new size.
    const from = middle(next.frames[0]!.transform);
    expect(from.x).toBeCloseTo(was.x, 0);
    expect(from.y).toBeCloseTo(was.y, 0);
    expect(from.w).toBeCloseTo(was.w, 0);
    const [to, rest] = [placed(next.frames.at(-1)!.transform), placed(slot.style.transform)];
    expect(to.x).toBeCloseTo(rest.x, 3);
    expect(to.y).toBeCloseTo(rest.y, 3);
    expect(next.options.duration).toBeCloseTo((MOVE_MS * 2) / 3, 3);
    expect(slot.classList.contains("bf-moving")).toBe(true);
  });
});

describe("F-0256-12 · Switch sides", () => {
  it("each player's lands are laid from that player's own row", () => {
    const names = ["Forest", "Island", "Swamp", "Plains"];
    const lands = names.flatMap((name, i) => [
      land(`card:${i}`, 1, name),
      land(`card:${10 + i}`, 2, name),
    ]);
    const xs = (c: ParentNode) =>
      lands.map((l) => {
        const slot = c
          .querySelector(`[data-object-id="${l.id}"]`)
          ?.closest<HTMLElement>(".bf-slot");
        return slot ? Math.round(placed(slot.style.transform).x) : null;
      });
    // Seat 1 taps two of its lands this turn: its row keeps their places.
    const turn: Extra = { turnNow: { turn: 3, activeSeat: 1, phase: "MAIN1" } };
    const view = render(draw(lands, turn));
    const tapped = lands.map((l) =>
      l.id === "card:0" || l.id === "card:1" ? { ...l, tapped: true } : l,
    );
    view.rerender(draw(tapped, turn));
    view.rerender(draw(tapped, { ...turn, viewerSeat: 2 }));
    // As the same turn seen from that side all along: no hole left by the other row.
    const fresh = render(draw(lands, { ...turn, viewerSeat: 2 }));
    fresh.rerender(draw(tapped, { ...turn, viewerSeat: 2 }));
    expect(xs(view.container)).toEqual(xs(fresh.container));
  });
});

describe("F-0256-14 · a card leaves from where it is drawn", () => {
  const gone = (id: string) => ({ departures: new Map([[id, "viewer:graveyard"]]) }) as Extra;

  it("a flyer that dies sets off from where it floats", () => {
    const view = render(draw([flyer("card:1", 1, "Wind Drake"), card("card:2", 1, "Bears")]));
    const at = placed(slotOf(view.container, "card:1").style.transform);
    drawnAt(() => null, "0px -11px");
    view.rerender(draw([card("card:2", 1, "Bears")], gone("card:1")));
    const from = placed(runOf(ghostOf(view.container, "card:1"))!.frames[0]!.transform);
    expect(from.x).toBeCloseTo(at.x, 1);
    expect(from.y).toBeCloseTo(at.y - 11 * at.s, 1);
  });

  it("a card that dies while it moves sets off from where it is", () => {
    const [bears, giant] = [card("card:1", 1, "Bears"), card("card:2", 1, "Hill Giant")];
    const view = render(draw([bears]));
    view.rerender(draw([bears, giant]));
    const slot = slotOf(view.container, "card:1");
    const mid = String(runOf(slot)!.frames[8]!.transform);
    drawnAt((el) => (el === slot ? mid : null));
    view.rerender(draw([giant], gone("card:1")));
    const from = placed(runOf(ghostOf(view.container, "card:1"))!.frames[0]!.transform);
    expect(from.x).toBeCloseTo(placed(mid).x, 1);
    expect(from.y).toBeCloseTo(placed(mid).y, 1);
  });
});

describe("F-0256-16 · two targets in one graveyard", () => {
  const dead = (id: string, name: string): PiledCard => ({
    id,
    seat: 1,
    zone: "graveyard",
    name,
    art: null,
    faceDown: false,
    look: "creature",
  });
  const fanned: FanCard = {
    id: "card:9",
    side: "viewer",
    zone: "graveyard",
    how: "cast",
    mine: true,
    name: "Think Twice",
    kind: "instant",
    types: "Instant",
    power: null,
    toughness: null,
    manaCost: "{1}{U}",
    art: null,
    crop: null,
    faceDown: false,
    known: true,
    time: null,
    square: null,
    at: 1,
  };

  it("show as two cards, side by side, clear of the fan and each other -- beside the spell (spec 0258 item 6)", () => {
    const spell: StackView = {
      id: "stack:1",
      card: "card:50",
      name: "Macabre Waltz",
      kind: "sorcery",
      seat: 1,
      art: null,
      targets: [{ object: "card:7" }, { object: "card:8" }],
    } as unknown as StackView;
    const c = render(
      draw([], {
        stack: [spell],
        piled: new Map([
          ["card:7", dead("card:7", "Gray Ogre")],
          ["card:8", dead("card:8", "Hill Giant")],
        ]),
        fans: [fanned],
      }),
    ).container;
    const peeks = [...c.querySelectorAll<HTMLElement>("[data-peek-of]")];
    expect(peeks.map((p) => p.textContent)).toEqual([
      expect.stringContaining("Gray Ogre"),
      expect.stringContaining("Hill Giant"),
    ]);
    const box = (el: HTMLElement) => ({
      left: parseFloat(el.style.left),
      right: parseFloat(el.style.left) + parseFloat(el.style.width),
      top: parseFloat(el.style.top),
      bottom: parseFloat(el.style.top) + parseFloat(el.style.height),
    });
    const [first, second] = peeks.map(box) as [ReturnType<typeof box>, ReturnType<typeof box>];
    const fan = placed(
      c
        .querySelector<HTMLElement>('[data-fan-card="card:9"], [data-object-id="card:9"]')!
        .closest<HTMLElement>("[style*='translate']")!.style.transform,
    );
    // Spec 0258 item 6: beside the spell at table size, inside its big space --
    // side by side, clear of each other and of the fan.
    const g = geometry(size);
    const beside = withSpellBoxes(g, 1, 2).map((b) => b.box);
    for (const [n, b] of [first, second].entries()) {
      expect(b.left).toBeCloseTo(beside[n]!.x, 0);
      expect(b.top).toBeCloseTo(beside[n]!.y, 0);
      expect(b.right - b.left).toBeCloseTo(g.cardW, 0);
    }
    expect(second.right).toBeLessThanOrEqual(first.left);
    for (const b of [first, second])
      expect(b.bottom <= fan.y || b.top >= fan.y + g.cardH || b.right <= fan.x).toBe(true);
  });
});

describe("F-0256-17 · Change split covers no card's name", () => {
  it("it stands on its attacker's picture, between its name and its attack sign", () => {
    const trampler = card("card:1", 1, "Craw Giant", { attacking: true, tapped: true });
    const c = render(
      draw([trampler, card("card:2", 1, "Bears")], {
        splits: [{ attacker: "card:1", actionId: "split:card:1" }],
      }),
    ).container;
    const button = c.querySelector<HTMLElement>(".bf-split")!;
    const slot = slotOf(c, "card:1");
    const cardH = parseFloat(slot.style.height);
    const card1 = placed(slot.style.transform);
    const from = (parseFloat(button.style.top) - card1.y) / cardH;
    // Its words' line and the sheet's 0.4em above and below.
    const to = from + (parseFloat(button.style.fontSize) * 1.8 + 2) / cardH;
    expect(from).toBeGreaterThan(0.132); // the name bar's foot (.bf-bar)
    expect(to).toBeLessThan(0.45);
  });
});

describe("F-0256-18 · an attack does not restart the other flyers", () => {
  /** The slots the browser moved in the page: a moved one's animations restart. */
  function movedBy(c: HTMLElement, change: () => void) {
    const watch = new MutationObserver(() => {});
    watch.observe(c.querySelector(".bf-cards")!, { childList: true });
    change();
    return watch
      .takeRecords()
      .flatMap((r) => [...r.addedNodes].filter((n) => n instanceof Element));
  }
  it("when a flyer attacks, no card's element moves in the page", () => {
    const mine = Array.from({ length: 4 }, (_, i) => flyer(`card:${i}`, 1, `Drake ${i}`));
    const theirs = Array.from({ length: 4 }, (_, i) => flyer(`card:${10 + i}`, 2, `Bird ${i}`));
    const view = render(draw([...mine, ...theirs]));
    const attack = [
      ...mine.map((m) => (m.id === "card:2" ? { ...m, attacking: true, tapped: true } : m)),
      ...theirs,
    ];
    expect(movedBy(view.container, () => view.rerender(draw(attack)))).toEqual([]);
  });

  it("a row of smaller cards that do not overlap sways as normal", () => {
    // A crowd behind them makes the whole side smaller; the four attackers stand clear.
    const crowd = Array.from({ length: 120 }, (_, i) => card(`card:${100 + i}`, 1, `Bear ${i}`));
    const drakes = Array.from({ length: 4 }, (_, i) => ({
      ...flyer(`card:${i}`, 1, `Drake ${i}`),
      attacking: true,
    }));
    const c = render(draw([...crowd, ...drakes])).container;
    const at = drakes
      .map((d) => slotOf(c, d.id))
      .map((slot) => ({ slot, ...placed(slot.style.transform) }))
      .sort((a, b) => a.x - b.x);
    expect(at[0]!.s).toBeLessThan(1);
    const wide = parseFloat(at[0]!.slot.style.width) * at[0]!.s;
    for (const [i, one] of at.entries()) {
      if (i > 0) expect(one.x - at[i - 1]!.x).toBeGreaterThanOrEqual(wide);
      expect(one.slot.querySelector(".bf-fly")!.classList.contains("bf-fly-bob")).toBe(false);
    }
  });
});

describe("F-0256-19 · a land played by mouse", () => {
  it("glides from the hand though the pointer is on it", () => {
    const forest = {
      id: "card:5",
      name: "Forest",
      kind: "land",
      types: "Basic Land — Forest",
      known: true,
      art: null,
    } as unknown as NonNullable<Extra["hand"]>[number];
    const view = render(draw([], { hand: [forest] }));
    const inHand = view.container.querySelector<HTMLElement>('[data-object-id="card:5"]')!;
    fireEvent.pointerEnter(inHand);
    fireEvent.pointerMove(inHand);
    fireEvent.mouseEnter(inHand);
    runs = [];
    view.rerender(draw([land("card:5", 1, "Forest")]));
    const glide = runOf(slotOf(view.container, "card:5"));
    expect(glide?.options.duration).toBe(MOVE_MS);
  });
});

describe("F-0256-21 · in catch-up the effects run at the cards' speed", () => {
  // The times the page works out itself and hands the sheet.
  const HANDED =
    /var\(--(fx-delay|late|tether-ms|pull-ms|sweep-ms|merge-ms|merge-flash-ms|merge-ring-ms|merge-slam|spark-ms|crack-at|gone-at|step-at|step-ms)\b/;

  it("every one of them is shortened with the screen's --pa-catch-up", () => {
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf8");
    const timed = [...css.matchAll(/animation(?:-delay)?:([^;]+);/g)]
      .map((m) => m[1]!.replace(/\s+/g, " "))
      .filter((value) => HANDED.test(value));
    expect(timed.length).toBeGreaterThan(15);
    const caught =
      /calc\(var\(--[a-z-]+(?:, (?:0ms|var\(--t-\d+\)))?\) \* var\(--pa-catch-up, 1\)\)/g;
    for (const value of timed) expect(value.replace(caught, "")).not.toMatch(HANDED);
  });

  it("the damage numbers too, and their waits", () => {
    const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf8");
    const number = /\.bf-number \{[^}]*animation: ([^;]+);/.exec(css)![1]!;
    expect(number.match(/--pa-catch-up/g)).toHaveLength(2);
  });
});
