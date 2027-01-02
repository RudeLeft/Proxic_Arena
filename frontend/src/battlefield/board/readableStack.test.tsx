// @vitest-environment jsdom

// The owner's choice: the readable pile: the other player's red edge, no
// arrows, nothing moving on pointing; what does not fit is counted on an
// arrow mark, and it rolls (gameChoices.test.tsx). The real-click
// game is `e2e/match-stack-read.spec.ts`.

import { withLookTokens } from "../look/lookTokens";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import { combatScript } from "../dev/fixture";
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
// Four items from both players: Bree's Counterspell at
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
const slotOf = (c: Element, id: string) =>
  c.querySelector(`[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-stack-slot")!;

describe("theirs red", () => {
  it("the other player's items wear a red edge (their aim's colour), yours gold", () => {
    const css = withLookTokens(gameText("battlefield.css"));
    expect(css).toMatch(/\.bf-stack-theirs \{\s*outline: 2px solid var\(--c-theirs\);/);
    expect(css).toMatch(/\.bf-stack-mine \{\s*outline: 2px solid var\(--c-gold-edge\);/);
    const c = render(board(pile)).container;
    expect(c.querySelector('[data-object-id="stack:14"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:13"]')!.className).toContain("bf-stack-mine");
  });
});

describe("choosing a spell on the stack", () => {
  const dark = (c: Element) =>
    [...c.querySelectorAll<HTMLElement>(".bf-stack-dark")].map((el) => el.dataset.objectId);

  it("only what can be chosen glows, the rest go dark; its strip pointed at brings it forward", () => {
    const c = render(board(pile, { choosable: new Set(["stack:13"]), onPick: vi.fn() })).container;
    expect(dark(c)).toEqual(["stack:14", "stack:12", "stack:2"]);
    const level = (id: string) => Number(slotOf(c, id).style.zIndex);
    expect(level("stack:13")).toBeLessThan(level("stack:14"));
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:13"]')!);
    expect(level("stack:13")).toBeGreaterThan(level("stack:14"));
    fireEvent.pointerLeave(c.querySelector('[data-object-id="stack:13"]')!);
    expect(level("stack:13")).toBeLessThan(level("stack:14"));
    // One that can't be chosen stays where it is.
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:12"]')!);
    expect(level("stack:12")).toBeLessThan(level("stack:13"));
  });

  it("nothing goes dark while you choose something else, or nothing", () => {
    expect(dark(render(board(pile)).container)).toEqual([]);
    const other = { choosable: new Set(["card:202"]), onPick: vi.fn() };
    expect(dark(render(board(pile, other)).container)).toEqual([]);
  });
});

describe("a trigger whose card has no picture", () => {
  const plaque = (over: Partial<StackView>) =>
    render(board([{ ...trigger, ...over }])).container.querySelector<HTMLElement>(
      ".bf-plaque-card",
    );

  it("is a plaque: its name, its own mark, all its words and what it is", () => {
    const words = "Scry 1. (Leads to: Goblin Bazaar)";
    const room = plaque({ name: "Dungeon Level", does: words })!;
    expect(room.querySelector(".bf-plaque-name")!.textContent).toBe("Dungeon Level");
    expect(room.querySelector("svg")!.dataset["emblem"]).toBe("gate");
    expect(room.querySelector(".bf-plaque-words")!.textContent).toBe(words);
    expect(room.querySelector(".bf-plaque-kind")!.textContent).toBe("Trigger");
    const food = plaque({ name: "Food Token", kind: "ability", does: "You gain 3 life." })!;
    expect(food.querySelector("svg")!.dataset["emblem"]).toBe("Food");
    expect(food.querySelector(".bf-plaque-kind")!.textContent).toBe("Ability");
  });

  it("with a picture it is the card; a spell Arena has no picture of is a plaque too", () => {
    expect(plaque({ does: "Gain 3 life.", art: "angel.jpg" })).toBeNull();
    expect(plaque({ does: "Gain 3 life.", kind: "spell" })!.textContent).toContain("Spell");
  });
});

describe("a card printed lying down", () => {
  const room: StackView = {
    ...theirShock,
    id: "stack:20",
    name: "Bottomless Pool",
    art: "pool.jpg",
  };
  const turned = (c: Element) => slotOf(c, "stack:20").style.transform.includes("rotate(90deg)");

  it("is turned to be read at the front of the stack, its number upright; behind another it stands", () => {
    const c = render(board([{ ...room, lying: true }, myShock])).container;
    expect(turned(c)).toBe(true);
    const number = slotOf(c, "stack:20").querySelector(".bf-stack-n")!;
    expect(number.closest<HTMLElement>(".bf-stack-upright")!.style.transform).toContain(
      "rotate(-90deg)",
    );
    expect(slotOf(c, "stack:13").style.transform).not.toContain("rotate");
    expect(turned(render(board([myShock, { ...room, lying: true }])).container)).toBe(false);
    expect(turned(render(board([room])).container)).toBe(false);
  });
});

// The owner's choice: no stack card draws a beam or a stud; the focused
// item's targets wear the
// pointer (targetPointer.test.tsx). Pointing still moves nothing.
describe("no item's arrow; pointing moves nothing", () => {
  it("no arrow and no stud on any item; the front's target wears the pointer", () => {
    const c = render(board(pile)).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(c.querySelectorAll("[data-stud]")).toHaveLength(0);
    expect(slotOf(c, "stack:13").querySelector('[data-pointer="theirs"]')).not.toBeNull();
  });

  it("pointing at a lower strip moves the pointer to its target; no card moves or comes forward, nothing fades", () => {
    const c = render(board(pile)).container;
    const before = pile.map((s) => {
      const slot = slotOf(c, s.id);
      return [slot.style.transform, slot.style.zIndex, slot.style.opacity];
    });
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:2"]')!);
    expect(slotOf(c, "stack:13").querySelector("[data-pointer]")).toBeNull();
    expect(
      c
        .querySelector('button[data-object-id="card:202"]')!
        .closest(".bf-slot")!
        .querySelector('[data-pointer="theirs"]'),
    ).not.toBeNull();
    expect(
      pile.map((s) => {
        const slot = slotOf(c, s.id);
        return [slot.style.transform, slot.style.zIndex, slot.style.opacity];
      }),
    ).toEqual(before);
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
  });
});

describe("what does not fit is counted", () => {
  it("past the name bars that fit, an arrow mark names the next one and says how many", () => {
    const many: StackView[] = Array.from({ length: 12 }, (_, i) => ({
      ...theirShock,
      id: `stack:${100 + i}`,
      targets: [],
    }));
    const c = render(board(many)).container;
    const seen = c.querySelectorAll(".bf-stack-slot:not([data-rolled])").length;
    expect(seen).toBeLessThan(12);
    const more = c.querySelectorAll("[data-stack-more]");
    expect(more).toHaveLength(1);
    expect(more[0]!.getAttribute("data-stack-more")).toBe(String(12 - seen));
    expect(more[0]!.textContent).toBe(`Then Shock, ${12 - seen} in all`);
    // While a card being cast stands beside it, there is only room for how many.
    const tight = render(board(many, { castingId: "card:900" })).container;
    expect(tight.querySelector("[data-stack-more]")!.textContent).toBe(`${12 - seen} cards`);
    // Fewer than fit: no mark.
    const few = render(board(pile)).container;
    expect(few.querySelectorAll("[data-stack-more]")).toHaveLength(0);
  });
});

describe("no whose-only line on a stack card", () => {
  const noTarget = (seat: number, id: string): StackView => ({
    ...trigger,
    id,
    seat,
    by: seat === 2 ? "Bree" : "Ash",
    targets: [],
  });
  it("a trigger aimed at nothing: no strip, no band, from either seat's trigger; the outline kept", () => {
    const c = render(board([noTarget(2, "stack:21"), noTarget(1, "stack:20")])).container;
    // The Next label still says it; nothing else does.
    expect(c.textContent).not.toMatch(/yours trigger/);
    expect(c.textContent.match(/Bree's Serra Angel's trigger/g)).toHaveLength(1);
    // Its owner's outline stays.
    expect(c.querySelector('[data-object-id="stack:21"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:20"]')!.className).toContain("bf-stack-mine");
  });
});
