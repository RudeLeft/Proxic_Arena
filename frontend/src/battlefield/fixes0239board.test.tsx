// @vitest-environment jsdom

// Spec 0239 (Phase 12 Decision 103) -- the board's own faults found by reading
// the code: what a first board replays (G11), a chain of attachments (G7), the
// small movement faults (G18), and what a screen reader and the keyboard get
// (G22). The real Board, handed one board and then the next.

import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type BoardCard, type StackView } from "./Board";
import { layout, type LayoutCard } from "./layout";

type Props = Parameters<typeof Board>[0];
const size = { width: 1920, height: 1080 };
type Call = {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  rate: number[];
  animation: Animation & { currentTime: number };
};
const calls: Call[] = [];
let still = false;
let clock = 0;
beforeEach(() => {
  clock = 1_000;
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  calls.length = 0;
  still = false;
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  // Where things are on the screen (jsdom has no layout): a 24-pixel box.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(0, 0, 24, 24),
  );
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
    const call = { element: this, frames, options, rate: [] as number[] } as unknown as Call;
    const animation = {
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
      updatePlaybackRate: (rate: number) => call.rate.push(rate),
    } as unknown as Call["animation"];
    call.animation = animation;
    calls.push(call);
    return animation;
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
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  delete (Element.prototype as unknown as { getAnimations?: unknown }).getAnimations;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const creature = (id: string, seat: number, over: Partial<BoardCard> = {}): BoardCard =>
  ({
    id,
    seat,
    name: id,
    kind: "creature",
    types: "Creature",
    keywords: [],
    power: 2,
    toughness: 2,
    tapped: false,
    faceDown: false,
    token: false,
    known: true,
    sick: false,
    counters: [],
    attachedTo: null,
    attacking: false,
    blocking: false,
    ...over,
  }) as BoardCard;
const BOLT: StackView = {
  id: "stack:1",
  name: "Lightning Bolt",
  kind: "spell",
  source: null,
  card: "card:41",
  seat: 1,
  by: "Alice",
  targets: [],
};
const draw = (over: Partial<Props> = {}) => (
  <Board
    battlefield={[]}
    hand={[]}
    opponentHand={[]}
    opponentName="Bob"
    viewerSeat={1}
    artUrl={(art) => art}
    arrivals={new Map()}
    departures={new Map()}
    returns={new Map()}
    tileMoves={[]}
    countered={new Set()}
    stack={[]}
    combat={null}
    damage={null}
    life={null}
    {...over}
  />
);
const fights = (c: HTMLElement) => [...c.querySelectorAll("[data-fight]")];

describe("F-0239-K · G11: a first board replays nothing that has already been seen", () => {
  const bears = creature("card:9", 2);
  const played: [string, Partial<Props>][] = [
    [
      "a life change",
      {
        life: {
          key: "life:5",
          changes: [{ player: 2, kind: "loss", amount: 3, source: "card:41" }],
        },
      },
    ],
    [
      "a spell's damage",
      {
        battlefield: [bears],
        damage: {
          key: "damage:5",
          hits: [{ source: "card:41", target: { object: "card:9" }, amount: 1 }],
        },
      },
    ],
    [
      "a fight's damage",
      {
        battlefield: [bears, creature("card:8", 1)],
        damage: {
          key: "damage:6",
          combat: "regular",
          hits: [{ source: "card:8", target: { object: "card:9" }, amount: 1 }],
        },
      },
    ],
    [
      "a creature saved",
      {
        battlefield: [bears],
        survive: {
          key: "survive:5",
          survived: new Map([["card:9", "indestructible"]]),
          phased: new Map(),
        } as unknown as NonNullable<Props["survive"]>,
      },
    ],
  ];
  for (const [name, over] of played) {
    it(`${name}: not on the first board`, () => {
      const c = render(draw(over)).container;
      expect(fights(c)).toHaveLength(0);
    });
    it(`${name}: the same on a later board plays`, () => {
      const view = render(draw({ battlefield: over.battlefield ?? [] }));
      view.rerender(draw(over));
      expect(fights(view.container).length).toBeGreaterThan(0);
    });
  }
});

describe("F-0239-L · G7: a chain of attachments is all on the table", () => {
  const table = (c: BoardCard) => ({ ...c, enteredAt: 0 }) as unknown as LayoutCard;
  const viewport = { width: 1920, height: 1080 };
  const run = (cards: BoardCard[]) =>
    layout({ battlefield: cards.map(table), hand: [], viewerSeat: 1 }, viewport);

  it("an Aura on an Equipment a creature wears: a tab of its own, on that creature", () => {
    const l = run([
      creature("card:1", 1),
      creature("card:2", 1, { kind: "other", types: "Artifact — Equipment", attachedTo: "card:1" }),
      creature("card:3", 1, { kind: "other", types: "Enchantment — Aura", attachedTo: "card:2" }),
    ]);
    expect(l.boxes.get("card:3")).toEqual(l.boxes.get("card:1"));
    expect(l.slots.find((s) => s.ids.includes("card:1"))!.attached).toEqual(["card:2", "card:3"]);
  });

  it("two cards on each other (never legal, never a hang): nothing loops", () => {
    const l = run([
      creature("card:1", 1, { attachedTo: "card:2" }),
      creature("card:2", 1, { attachedTo: "card:1" }),
    ]);
    expect(l.slots.flatMap((s) => [...s.ids, ...s.attached])).toEqual([]);
  });
});

describe("F-0239-M · G18: small movement faults", () => {
  const trigger = (id: string): StackView => ({
    id,
    name: "Apex Devastator",
    by: "Alice",
    kind: "trigger",
    source: null,
    leftFrom: "card:41",
    card: null,
    seat: 1,
    targets: [],
    riseFrom: "spell:card:41",
  });

  it("two triggers of one spell both lift off it when it lands", () => {
    const view = render(draw());
    const on = { stack: [trigger("stack:3"), trigger("stack:2"), BOLT] };
    view.rerender(draw({ ...on, hiddenStack: "stack:1" }));
    const waits = () => calls.filter((c) => c.options.id === "await-spell");
    expect(waits()).toHaveLength(2);
    const before = calls.length;
    view.rerender(draw({ ...on, hiddenStack: null }));
    const lifted = calls.slice(before).filter((c) => waits().some((w) => w.element === c.element));
    expect(new Set(lifted.map((c) => c.element)).size).toBe(2);
  });

  it("a creature a spell hit, leaving on a later board, doesn't wait for that hit again", () => {
    const bears = creature("card:9", 2);
    const hit = {
      key: "damage:5",
      hits: [{ source: "card:41", target: { object: "card:9" }, amount: 1 }],
    };
    const gone = new Map([["card:9", "opponent:exile"]]) as NonNullable<Props["departures"]>;
    const leaves = (later: boolean) => {
      calls.length = 0;
      const view = render(draw({ battlefield: [bears] }));
      if (later) {
        view.rerender(draw({ battlefield: [bears], damage: hit }));
        clock += 60_000;
        view.rerender(draw({ battlefield: [bears] }));
      }
      const before = calls.length;
      view.rerender(draw({ battlefield: [], departures: gone }));
      const delays = calls.slice(before).map((c) => Number(c.options.delay ?? 0));
      view.unmount();
      return delays;
    };
    expect(leaves(true)).toEqual(leaves(false));
  });
});

describe("F-0239-O · G18: two leaving pictures of one card", () => {
  it("each is its own picture: React never mixes them up", () => {
    const said = vi.spyOn(console, "error").mockImplementation(() => {});
    const bears = creature("card:9", 2);
    const gone = new Map([["card:9", "opponent:exile"]]) as NonNullable<Props["departures"]>;
    const back = new Map([["card:9", "opponent:exile"]]) as NonNullable<Props["arrivals"]>;
    const view = render(draw({ battlefield: [bears] }));
    view.rerender(draw({ battlefield: [], departures: gone }));
    view.rerender(draw({ battlefield: [bears], arrivals: back }));
    view.rerender(draw({ battlefield: [], departures: gone }));
    expect(said.mock.calls.map((c) => String(c[0])).filter((m) => m.includes("same key"))).toEqual(
      [],
    );
  });
});

describe("F-0239-N · G22: what a screen reader and the keyboard get", () => {
  it("a fight's words are outside every part hidden from a screen reader", () => {
    const view = render(draw({ battlefield: [creature("card:9", 2), creature("card:8", 1)] }));
    view.rerender(
      draw({
        battlefield: [creature("card:9", 2), creature("card:8", 1)],
        damage: {
          key: "damage:6",
          combat: "regular",
          fights: [{ attacker: "card:8", defender: { player: 2 }, blockers: ["card:9"] }],
          hits: [{ source: "card:8", target: { object: "card:9" }, amount: 1 }],
        },
      }),
    );
    const said = [...view.container.querySelectorAll('[data-fight="caption"]')];
    expect(said.length).toBeGreaterThan(0);
    for (const el of said) expect(el.closest('[aria-hidden="true"]')).toBeNull();
  });

  it("a card picked to attack, block or discard keeps the white keyboard ring", () => {
    const css = readFileSync("src/battlefield/game.css", "utf8");
    // Stronger than `.bf-card.bf-choosable.bf-marked` (and -picked), their own look.
    const ring =
      /\.gs-screen :is\(\.bf-marked, \.bf-picked\)\.bf-card:focus-visible \{\s*outline: var\(--border-2\) solid var\(--c-focus\)/;
    expect(css).toMatch(ring);
  });
});
