// @vitest-environment jsdom

// Spec 0066 -- arrows arrive with their card (F-0066-A); start at the stud,
// under the stack's words (F-0066-B, also Board.test.tsx); "Still to pay"
// keeps its size until it goes (F-0066-E); no "Died" on the table (F-0066-F,
// the worker's ThrownAwayTest and Lab check-moves). The arcs' geometry is
// effects.test.ts (F-0066-C); the swords Board.test.tsx (F-0066-D).

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { LANDED_FADE_MS, RISE_MS, STACK_IN_MS } from "../motion/boardTimes";
import { type StackView } from "./boardTypes";
import { paced } from "../motion/motion";
import { castOnItsWay, spellOf } from "../casting/castOnItsWay";
import { combatScript } from "../dev/fixture";
import { inCombat } from "./membership";
import { layout } from "./layout";
import { STACK_READ_SCALE } from "../motion/stackPlaces";
import { boardFromSnapshot } from "./fromSnapshot";
import type { Snapshot } from "../../match/board";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import type { PayPip } from "../casting/manaBalls";

const size = { width: 1920, height: 1080 };
const calls: {
  element: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  finish: () => void;
}[] = [];
let reduced = false;
beforeEach(() => {
  calls.length = 0;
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
  (HTMLElement.prototype as unknown as { animate: unknown }).animate = function (
    this: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
  ) {
    let finish = () => {};
    const finished = new Promise<void>((resolve) => {
      finish = resolve;
    });
    calls.push({ element: this, frames, options, finish });
    return {
      finished,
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

const art = (a: string) => a;
const s8 = combatScript(8);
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
const lines = (c: Element, kind: string) =>
  [...c.querySelectorAll(`[data-line="${kind}"]`)].map(
    (g) => `${g.getAttribute("data-from")}>${g.getAttribute("data-to")}`,
  );
// Spec 0190 (Decision 62) -- no beam from a stack card: what wears the pointer.
const pointed = (c: Element) =>
  [...c.querySelectorAll<HTMLElement>("[data-pointer]")]
    .map(
      (p) =>
        p.parentElement!.querySelector<HTMLElement>("button[data-object-id]")!.dataset.objectId,
    )
    .sort();
const shock = s8.stack[0]!; // Shock at White Knight (card:202), on top
const bolt = s8.stack[1]!;

// Spec 0190 (Decision 62): no arrow at all from a stack card; the target's
// pointer never runs ahead of the table (HID-005) -- not while the card is
// still hidden on its way.
describe("arrows wait for their card (F-0066-A; no arrows since 0190)", () => {
  it("your cast: no pointer while the card flies hidden, then on its target; never an arrow", () => {
    vi.useFakeTimers();
    const view = render(board([bolt]));
    view.rerender(board([shock, bolt], { hiddenStack: shock.id, quietStack: new Set([shock.id]) }));
    expect(lines(view.container, "target")).toEqual([]);
    expect(pointed(view.container)).toEqual([]);
    view.rerender(board([shock, bolt], { hiddenStack: null, quietStack: new Set([shock.id]) }));
    act(() => {
      vi.advanceTimersByTime(LANDED_FADE_MS + 4);
    });
    expect(lines(view.container, "target")).toEqual([]);
    expect(pointed(view.container)).toEqual(["card:202"]);
  });

  it("the other player's cast is hidden on the stack while it turns over, is held and flies too", () => {
    const reveal = { card: { id: "card:77" }, hidden: false };
    // Its reveal flight (spec 0066: no longer left out).
    expect(castOnItsWay(reveal, null, null, null)).toBe("card:77");
    // The first frame after the cast, before the flight exists: hidden then too.
    expect(castOnItsWay(null, null, "card:77", null)).toBe("card:77");
    // A cancelled hidden cast flies back face down: no stack card waits for it.
    expect(castOnItsWay({ card: { id: "card:77" }, hidden: true }, null, null, null)).toBe(null);
    expect(castOnItsWay(null, null, null, null)).toBe(null);
    // The spell is the stack object from that card -- not the trigger of the
    // permanent it became (same source): that one rises from the table.
    expect(spellOf({ source: "card:77", kind: "spell" }, "card:77")).toBe(true);
    expect(spellOf({ source: "card:77" }, "card:77")).toBe(true);
    expect(spellOf({ source: "card:77", kind: "trigger" }, "card:77")).toBe(false);
    // Its card lingering face down while its mana balls fly: hidden too.
    expect(castOnItsWay(null, "card:77", null, "card:77")).toBe("card:77");
    // Still being cast (the same card): nothing yet on its way.
    expect(castOnItsWay(null, null, "card:77", "card:77")).toBe(null);
  });

  it("a trigger rises out of its card to the stack; no arrow, its target's pointer shows as it rises", async () => {
    vi.useFakeTimers();
    const trigger: StackView = {
      id: "stack:9",
      name: "Serra Angel",
      by: "Bree",
      seat: 2,
      kind: "trigger",
      source: "card:201",
      targets: [{ object: "card:215" }],
    };
    const view = render(board([bolt]));
    calls.length = 0;
    view.rerender(board([trigger, bolt]));
    const c = view.container;
    // No arrow (nor thread back to the Angel); the Emperor wears the pointer.
    expect(lines(c, "target")).toEqual([]);
    expect(lines(c, "source")).toEqual([]);
    expect(pointed(c)).toEqual(["card:215"]);
    const slot = c.querySelector('[data-object-id="stack:9"]')!.closest<HTMLElement>(".bf-slot")!;
    expect(slot.dataset.rising).toBe("true");
    expect(slot.style.animation).toBe("none"); // not the pop-in
    const rise = calls.find((call) => call.element === slot)!;
    expect(rise.options.duration).toBe(RISE_MS);
    expect(rise.frames[0]!.opacity).toBe(0);
    // It starts on the Angel, the size of a card on the table.
    const out = layout(
      s8.combat
        ? { ...s8.board, battlefield: inCombat(s8.board.battlefield, s8.combat) }
        : s8.board,
      size,
    );
    const angel = out.boxes.get("card:201")!;
    expect(String(rise.frames[0]!.transform)).toContain(
      `translate3d(${angel.x}px, ${angel.y}px, 0)`,
    );
    // Waiting while it rises (however long that takes: a click hurries it,
    // slow motion stretches it) -- until its rise has finished.
    act(() => {
      vi.advanceTimersByTime(RISE_MS * 4);
    });
    expect(lines(c, "target")).toEqual([]);
    await act(async () => {
      rise.finish();
      await Promise.resolve();
    });
    expect(lines(c, "target")).toEqual([]);
    expect(pointed(c)).toEqual(["card:215"]);
    // Spec 0189 (Decision 61): no thread back to the Angel, ever.
    expect(lines(c, "source")).toEqual([]);
  });

  it("a stack card with no card to rise from slides in; no arrow, before or after", () => {
    vi.useFakeTimers();
    const view = render(board([bolt]));
    view.rerender(board([shock, bolt]));
    expect(lines(view.container, "target")).toEqual([]);
    act(() => {
      vi.advanceTimersByTime(STACK_IN_MS + 20);
    });
    expect(lines(view.container, "target")).toEqual([]);
    expect(pointed(view.container)).toEqual(["card:202"]);
  });

  it("with reduced motion nothing rises, and the pointer is not held back", () => {
    vi.useFakeTimers();
    reduced = true;
    const view = render(board([bolt]));
    view.rerender(board([shock, bolt]));
    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(lines(view.container, "target")).toEqual([]);
    expect(pointed(view.container)).toEqual(["card:202"]);
    expect(view.container.querySelectorAll("[data-rising]")).toHaveLength(0);
  });
});

describe("no thread back to an ability's source (spec 0189, Decision 61; was spec 0066)", () => {
  it("a trigger from a permanent on the table: no dotted line to it, its aim still drawn", () => {
    const s9 = combatScript(9);
    const c = render(
      <Board
        battlefield={s9.board.battlefield}
        hand={s9.board.hand}
        viewerSeat={s9.board.viewerSeat}
        artUrl={art}
        combat={s9.combat}
        stack={s9.stack}
      />,
    ).container;
    // The stack has an item whose source is on the table.
    const onTable = new Set(s9.board.battlefield.map((card) => card.id));
    expect(s9.stack.some((s) => s.source && onTable.has(s.source))).toBe(true);
    expect(c.querySelector('[data-line="source"]')).toBeNull();
    expect(c.querySelectorAll(".bf-line-thread circle")).toHaveLength(0);
  });
});

describe("the pay pips keep their size until they go (F-0066-E)", () => {
  const pips: PayPip[] = [
    { symbol: "1", paid: false },
    { symbol: "G", paid: true, colour: "G", ball: "7:0" },
  ];
  const scaleOf = (c: Element, id: string) =>
    c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!.style.transform;

  // Spec 0184 (Standard 5 item 9, Decision 47 E7 b) overturns the step back
  // while paying: the stack keeps its one readable size (spec 0179), the
  // ability's own card paying at ABILITY_PAY_SCALE instead.
  it("the stack keeps its readable size while the pill is held after the question", () => {
    const ability: StackView = { ...shock, id: "stack:5", kind: "ability", targets: [] };
    // Asked (paying): readable.
    const view = render(board([ability], { asking: true, stackPay: pips, stackPayLive: true }));
    expect(scaleOf(view.container, "stack:5")).toContain(`scale(${STACK_READ_SCALE})`);
    // The question is over, the pill held for its last ball: still that size.
    view.rerender(board([ability], { asking: false, stackPay: pips, stackPayLive: false }));
    expect(scaleOf(view.container, "stack:5")).toContain(`scale(${STACK_READ_SCALE})`);
    expect(view.container.querySelectorAll(".bf-owe-pips")).toHaveLength(1);
    // The pill gone: the stack is readable again.
    view.rerender(board([ability], { asking: false, stackPay: null }));
    expect(scaleOf(view.container, "stack:5")).toContain(`scale(${STACK_READ_SCALE})`);
    expect(view.container.querySelectorAll(".bf-owe-pips")).toHaveLength(0);
  });

  it("never alone in an empty stack slot once the question is over", () => {
    const view = render(board([], { stackPay: pips, stackPayLive: true }));
    expect(view.container.querySelectorAll(".bf-stack-paying .bf-owe-pips")).toHaveLength(1);
    view.rerender(board([], { stackPay: pips, stackPayLive: false }));
    expect(view.container.querySelectorAll(".bf-owe-pips")).toHaveLength(0);
  });
});

describe("the block tethers fade when combat ends (P10-R1; spec 0188)", () => {
  it("each tether goes over 160 ms, outside the tethers' count", () => {
    vi.useFakeTimers();
    const s2 = combatScript(2);
    const props = {
      battlefield: s2.board.battlefield,
      hand: s2.board.hand,
      viewerSeat: s2.board.viewerSeat,
      artUrl: art,
    };
    const view = render(<Board {...props} combat={s2.combat} />);
    expect(view.container.querySelectorAll("[data-block-tether]")).toHaveLength(2);
    view.rerender(<Board {...props} combat={null} />);
    expect(view.container.querySelectorAll("[data-block-tether]")).toHaveLength(0);
    expect(view.container.querySelectorAll(".bf-line-out[data-block-tether-leaving]")).toHaveLength(
      2,
    );
    act(() => {
      vi.advanceTimersByTime(paced(160) + 10);
    });
    expect(view.container.querySelectorAll("[data-block-tether-leaving]")).toHaveLength(0);
    // Pointing at nothing does not leave a mark behind either.
    fireEvent.pointerLeave(view.container);
  });
});

describe("no Died, Destroyed or Sacrificed on the table (F-0066-F)", () => {
  function snapshot(revision: number, state: Record<string, unknown>): Snapshot {
    return reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: {
        stateRevision: revision,
        gameEpoch: 1,
        turn: 4,
        phase: "MAIN1",
        activeSeat: 1,
        seat: 1,
        players: [
          { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 50 },
          { seat: 2, name: "Bob", life: 20, handCount: 3, libraryCount: 50 },
        ],
        battlefield: [],
        hand: [],
        graveyard: [],
        exile: [],
        stack: [],
        ...state,
      },
    }).board!;
  }
  const bears = {
    id: "card:50",
    seat: 2,
    name: "Grizzly Bears",
    tapped: false,
    faceDown: false,
    known: true,
  };

  it("a creature that died carries no tag (the game sends its why only); nor, spec 0075, a cycled card", () => {
    const before = snapshot(1, { battlefield: [bears] });
    const after = snapshot(2, {
      graveyard: [bears],
      moves: [
        {
          card: "card:50",
          from: { zone: "battlefield", seat: 2 },
          to: { zone: "graveyard", seat: 2 },
          why: "destroyed",
        },
        {
          card: "card:60",
          from: { zone: "hand", seat: 1 },
          to: { zone: "graveyard", seat: 1 },
          why: "cycled",
          said: "Cycled",
        },
      ],
    });
    const data = boardFromSnapshot(after, before);
    expect(data.departures.get("card:50")).toBe("opponent:graveyard"); // the shatter plays
    // Spec 0075: nor a cycled card -- the report window explains it.
    expect("graves" in data).toBe(false);
  });
});
