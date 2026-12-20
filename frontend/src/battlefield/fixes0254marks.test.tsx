// @vitest-environment jsdom
// Spec 0254 item 7 (owner 2026-12-20, Canvas 51 section 5, "fix both"):
// nothing gold rises off a card when a counter lands. Mushroom Watchdogs'
// ability puts a +1/+1 counter on it and gives it vigilance: the vigilance
// square grows in place in its own tile (no gold square rising off the
// card), and the counter's number changes as the ability reaches the card,
// not before. Pointing at the stack lights its source and targets where they
// are: no lift. The real Board, handed one board and then the next as the
// game screen hands them; the board's clocks are the test's.

import { cloneElement } from "react";
import { act, render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard, type StackView } from "./Board";
import { COMBAT_POP_MS } from "./markMotion";
import { endSizeSteps, redrawSizes, sizeChanges, type SizeChanges } from "./sizeTicks";

const size = { width: 1920, height: 1080 };
type Call = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  animation: Animation & { currentTime: number };
};
const calls: Call[] = [];
let still = false;
beforeEach(() => {
  calls.length = 0;
  still = false;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? still : false,
  }));
  (Element.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    const call = { element: this, frames, options } as unknown as Call;
    call.animation = {
      onfinish: null,
      oncancel: null,
      cancel() {},
      playState: "running",
      currentTime: 0,
      playbackRate: 1,
      id: options.id ?? "",
      effect: {
        getComputedTiming: () => ({
          endTime: Number(options.duration ?? 0) + Number(options.delay ?? 0),
          iterations: options.iterations ?? 1,
        }),
      },
      updatePlaybackRate() {},
    } as unknown as Call["animation"];
    calls.push(call);
    return call.animation;
  };
  (Element.prototype as unknown as { getAnimations: unknown }).getAnimations = function (
    this: Element,
  ) {
    return this.classList.contains("bf-board")
      ? calls.filter((c) => this.contains(c.element)).map((c) => c.animation)
      : [];
  };
});
afterEach(() => {
  endSizeSteps();
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  delete (Element.prototype as unknown as { getAnimations?: unknown }).getAnimations;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const WATCHDOGS: BoardCard = {
  id: "card:1",
  seat: 1,
  name: "Mushroom Watchdogs",
  kind: "creature",
  types: "Creature — Elemental Dog",
  tapped: false,
  attacking: false,
  blocking: false,
  sick: false,
  faceDown: false,
  known: true,
  power: 3,
  toughness: 3,
  basePower: 2,
  baseToughness: 2,
  keywords: [],
  counters: [{ name: "P1P1", count: 1 }],
  attachedTo: null,
  art: null,
};
/** After its ability: one more +1/+1 counter, and vigilance until the turn's end. */
const GROWN: BoardCard = {
  ...WATCHDOGS,
  power: 4,
  toughness: 4,
  counters: [{ name: "P1P1", count: 2 }],
  keywords: ["Vigilance"],
  gained: ["Vigilance"],
};
const ABILITY: StackView = {
  id: "stack:1",
  name: "Mushroom Watchdogs",
  kind: "ability",
  source: WATCHDOGS.id,
  card: null,
  seat: 1,
  targets: [{ object: WATCHDOGS.id }],
};

function draw(battlefield: BoardCard[], stack: StackView[] = [], sizes: SizeChanges | null = null) {
  return (
    <Board
      battlefield={battlefield}
      hand={[]}
      opponentHand={[]}
      opponentName="Bob"
      viewerSeat={1}
      artUrl={(a) => a}
      arrivals={new Map()}
      departures={new Map()}
      returns={new Map()}
      tileMoves={[]}
      countered={new Set()}
      stack={stack}
      combat={null}
      damage={null}
      sizeChanges={sizes}
    />
  );
}
let round = 0;
const changesOf = (before: BoardCard[], after: BoardCard[]): SizeChanges => ({
  key: `round:${++round}`,
  changes: sizeChanges(before, after, { wornOff: false, struck: new Set() }),
  last: new Map(),
});
const cardOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!;
const vigilance = (c: HTMLElement) =>
  c
    .querySelector(`[data-object-id="${WATCHDOGS.id}"]`)!
    .closest(".bf-slot")!
    .querySelector<HTMLElement>('.bf-mark[data-mark="kw:vigilance"]');
const shownCount = (c: HTMLElement) =>
  cardOf(c, WATCHDOGS.id).querySelector('[data-counter="P1P1"] .bf-badge-n')!.textContent;
const sizeClock = () => calls.filter((x) => x.options.id === "size-clock").at(-1)!;

/** The ability resolves: the board the game screen hands over next. */
function resolve() {
  const view = render(draw([WATCHDOGS], [ABILITY]));
  calls.length = 0;
  const el = draw([GROWN], [], changesOf([WATCHDOGS], [GROWN]));
  view.rerender(el);
  return { view, el };
}

describe("F-0254-G · a new mark grows in place; nothing rises off the card", () => {
  it("vigilance: no square drawn off the card, its own tile grows in as the ability arrives", () => {
    const { view } = resolve();
    const c = view.container;
    // Nothing drawn over the board for it (spec 0085's gold riser).
    expect(c.querySelector(`[data-fight][data-of="${WATCHDOGS.id}"]`)).toBeNull();
    const tile = vigilance(c)!;
    expect(tile).toBeTruthy();
    const grow = calls.filter((x) => x.element === tile);
    expect(grow).toHaveLength(1);
    expect(grow[0]!.options.duration).toBe(COMBAT_POP_MS);
    // Unseen until the ability reaches the card, then grows where it stands.
    expect(grow[0]!.options.fill).toBe("backwards");
    expect(grow[0]!.frames[0]!.opacity).toBe(0);
    for (const f of grow[0]!.frames) expect(String(f.transform)).toMatch(/^scale\([\d.]+\)$/);
    // Not at once: it waits for the ability to travel back into its card.
    expect(Number(grow[0]!.options.delay)).toBeGreaterThan(0);
  });

  it("reduce motion: the tile is simply there", () => {
    still = true;
    const { view } = resolve();
    const tile = vigilance(view.container)!;
    expect(tile).toBeTruthy();
    expect(calls.filter((x) => x.element === tile)).toHaveLength(0);
  });
});

describe("F-0254-H · the counter's number changes when the ability arrives", () => {
  it("shows 1 while the ability travels, 2 from the moment its change plays", () => {
    const { view, el } = resolve();
    const c = view.container;
    const tile = vigilance(c)!;
    const arrives = Number(calls.find((x) => x.element === tile)!.options.delay);
    expect(shownCount(c)).toBe("1");
    sizeClock().animation.currentTime = arrives - 1;
    view.rerender(cloneElement(el));
    act(() => redrawSizes());
    expect(shownCount(c)).toBe("1");
    sizeClock().animation.currentTime = arrives;
    view.rerender(cloneElement(el));
    act(() => redrawSizes());
    expect(shownCount(c)).toBe("2");
    // Its number pops right then (spec 0078), not before.
    const n = cardOf(c, WATCHDOGS.id).querySelector('[data-counter="P1P1"] .bf-badge-n')!;
    expect(calls.find((x) => x.element === n)!.options.delay).toBe(arrives);
  });

  it("the clock done (or hurried): the board's number", () => {
    const { view } = resolve();
    act(() => endSizeSteps());
    expect(shownCount(view.container)).toBe("2");
  });
});

describe("F-0254-I · pointing at the stack lights its cards where they are", () => {
  const css = readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf8");
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1]!.trim(),
    body: m[2]!,
  }));

  it("a lit card has its gold glow and is neither moved nor grown", () => {
    const lit = rules.filter((r) => /\.bf-lifted\b/.test(r.selector));
    expect(lit.some((r) => /0 0 0 2px var\(--c-gold-81b\)/.test(r.body))).toBe(true);
    for (const r of lit)
      expect(r.body, r.selector).not.toMatch(/\b(translate|scale|transform)\s*:/);
  });

  it("a lit target's arrow stays over its card, where it is (the lit rules above)", () => {
    const arrow = rules.find((r) => r.selector.endsWith(".bf-tpointer:has(+ .bf-card.bf-lifted)"));
    expect(arrow?.body).toMatch(/z-index:\s*var\(--inside-high\)/);
  });
});
