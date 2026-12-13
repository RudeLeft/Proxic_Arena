// @vitest-environment jsdom

// Spec 0190 (Phase 12 Decision 62, Canvas 18 D) -- no beam from a stack card
// to its target; a pointer above the target instead. F-0190-A no beam (nor a
// stud, an overloaded fan or an evoked grey beam); F-0190-B the pointer on
// the front item's targets in its owner's colour, and on a stack card;
// F-0190-C a lower item's targets while it is pointed at; F-0190-D the
// targets you choose wear it gold, a share beside it; F-0190-E its look:
// above the card, only transform moves, no bob with reduced motion; F-0190-G
// never ahead of the table (HID-005, Decision 39). The player's life shield is
// in fixes0100screen.test.tsx (item 9 / F-0190-F); F-0190-G's game-screen half
// in fixes0179screen.test.tsx.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { combatScript } from "./fixture";
import { LEVEL } from "./layers";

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
// Bree's Counterspell at your Shock, your Shock at Bree, your
// trigger at your Walking Corpse, Bree's Shock at her White Knight.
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
const myTrigger: StackView = {
  id: "stack:12",
  name: "Bonesplitter",
  by: "Ash",
  seat: 1,
  kind: "trigger",
  source: null,
  targets: [{ object: "card:214" }],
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
const pile = [counter, myShock, myTrigger, theirShock];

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
/** Every pointer on the board: the id of the card it is on, and whose colour. */
const pointers = (c: Element) =>
  [...c.querySelectorAll<HTMLElement>("[data-pointer]")]
    .map((p) => {
      const holder = p.parentElement!;
      const card =
        holder.querySelector<HTMLElement>(":scope > button[data-object-id]") ??
        holder.querySelector<HTMLElement>("button[data-object-id]");
      return `${card?.dataset["objectId"] ?? "?"} ${p.dataset["pointer"]}`;
    })
    .sort();

describe("F-0190-A · no beam from a stack card", () => {
  it("no target line, no stud, for any stack item", () => {
    const c = render(board(pile)).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(c.querySelectorAll("[data-stud], .bf-stack-stud")).toHaveLength(0);
    // The corners and the ripple are gone too.
    expect(c.querySelectorAll("[data-sight], .bf-ripple")).toHaveLength(0);
  });

  it("an overloaded spell draws no fan: everything it would hit wears the pointer", () => {
    const rift: StackView = {
      id: "stack:20",
      name: "Cyclonic Rift",
      by: "Ash",
      seat: 1,
      kind: "spell",
      source: null,
      targets: [],
      extra: ["overloaded"],
      hits: ["card:201", "card:202", "card:203"],
    };
    const c = render(board([rift])).container;
    expect(c.querySelectorAll('[data-line="target"]')).toHaveLength(0);
    expect(pointers(c)).toEqual(["card:201 mine", "card:202 mine", "card:203 mine"]);
  });

  it("an evoked spell draws no grey beam to its graveyard", () => {
    const mull: StackView = {
      id: "stack:21",
      name: "Mulldrifter",
      by: "Bree",
      seat: 2,
      kind: "spell",
      source: null,
      targets: [],
      extra: ["evoked"],
    };
    const c = render(board([mull])).container;
    expect(c.querySelectorAll("[data-line]")).toHaveLength(0);
  });
});

describe("F-0190-B · the pointer on the front item's targets, in its owner's colour", () => {
  it("your trigger at your creature: gold, on that creature, nowhere else", () => {
    const c = render(board([myTrigger])).container;
    expect(pointers(c)).toEqual(["card:214 mine"]);
    // On the card's own slot: it goes where the card goes.
    const bears = c.querySelector<HTMLElement>('button[data-object-id="card:214"]')!;
    expect(bears.closest(".bf-slot")!.querySelector("[data-pointer]")).not.toBeNull();
    expect(bears.closest(".bf-slot")!.querySelector("[data-pointer-arrow]")).not.toBeNull();
  });

  it("the card wearing it draws over its neighbours (LEVEL.marked): the arrow is never under the row above", () => {
    const slotOf = (c: HTMLElement, id: string) =>
      c
        .querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!
        .closest<HTMLElement>(".bf-slot")!;
    const c = render(board([myTrigger])).container;
    expect(slotOf(c, "card:214").style.zIndex).toBe(String(LEVEL.marked));
    expect(slotOf(c, "card:202").style.zIndex).not.toBe(String(LEVEL.marked));
  });

  it("their spell at a creature: red", () => {
    const c = render(board([theirShock])).container;
    expect(pointers(c)).toEqual(["card:202 theirs"]);
  });

  it("always the front item's: their Counterspell's target, your Shock on the stack, red", () => {
    const c = render(board(pile)).container;
    expect(pointers(c)).toEqual(["stack:13 theirs"]);
    const shock = c.querySelector('[data-object-id="stack:13"]')!.closest(".bf-stack-slot")!;
    expect(shock.querySelector('[data-pointer="theirs"] [data-pointer-arrow]')).not.toBeNull();
  });

  it("on a stack card scaled up to be read, the pointer undoes its scale (a table card's size)", () => {
    const c = render(board(pile)).container;
    const slot = c
      .querySelector<HTMLElement>('[data-object-id="stack:13"]')!
      .closest<HTMLElement>(".bf-stack-slot")!;
    const scale = Number(/scale\(([\d.]+)\)/.exec(slot.style.transform)![1]);
    const mark = slot.querySelector<HTMLElement>("[data-pointer]")!;
    if (scale === 1) expect(mark.style.getPropertyValue("--tp-scale")).toBe("");
    else expect(Number(mark.style.getPropertyValue("--tp-scale"))).toBeCloseTo(scale, 5);
    expect(scale, "the pile here is drawn larger than the table").not.toBe(1);
  });
});

describe("F-0190-C · pointing at a lower stack card shows its targets instead", () => {
  it("point at Bree's Shock: the White Knight wears it, your Shock no longer; let go: back", () => {
    const c = render(board(pile)).container;
    const lower = c.querySelector('[data-object-id="stack:2"]')!;
    fireEvent.pointerEnter(lower);
    expect(pointers(c)).toEqual(["card:202 theirs"]);
    fireEvent.pointerLeave(lower);
    expect(pointers(c)).toEqual(["stack:13 theirs"]);
    // Your own trigger, lower down: gold on your Walking Corpse.
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:12"]')!);
    expect(pointers(c)).toEqual(["card:214 mine"]);
  });
});

describe("F-0190-D · while you choose, and divided damage", () => {
  it("the targets you have chosen wear the pointer, gold, with no stack at all", () => {
    const c = render(board([], { chosenTargets: new Set(["card:202"]) })).container;
    expect(pointers(c)).toEqual(["card:202 mine"]);
  });

  it("chosen while their spell is in front: gold on what you chose, red on theirs", () => {
    const c = render(board([theirShock], { chosenTargets: new Set(["card:201"]) })).container;
    expect(pointers(c)).toEqual(["card:201 mine", "card:202 theirs"]);
  });

  it("Arc Lightning 2 / 1: each share beside its target's pointer", () => {
    const arc: StackView = {
      id: "stack:22",
      name: "Arc Lightning",
      by: "Ash",
      seat: 1,
      kind: "spell",
      source: null,
      targets: [{ object: "card:201" }, { object: "card:202" }],
      shares: { "card:201": 2, "card:202": 1 },
    };
    const c = render(board([arc])).container;
    const share = (id: string) =>
      c
        .querySelector(`button[data-object-id="${id}"]`)!
        .closest(".bf-slot")!
        .querySelector("[data-share]")?.textContent;
    expect(share("card:201")).toBe("2");
    expect(share("card:202")).toBe("1");
  });
});

// Gate 9 (2026-12-12): the guard "never while the other player's cast is
// hidden, never their targets before they are sent" (HID-005, Decision 39)
// had no test of its own (HID-004, TEST-004). The game screen's half (their
// card still turning over and flying in) is F-0190-G in fixes0179screen.
describe("F-0190-G · never ahead of the table (HID-005, Decision 39)", () => {
  it("their Shock while its card is still hidden on its way: no pointer on its target; landed: there", () => {
    const view = render(board([theirShock], { hiddenStack: theirShock.id }));
    expect(pointers(view.container)).toEqual([]);
    expect(view.container.querySelector(".bf-targeted")).toBeNull();
    // The same board once it has landed: the guard is what held it back.
    view.rerender(board([theirShock], { hiddenStack: null }));
    expect(pointers(view.container)).toEqual(["card:202 theirs"]);
  });

  it("the hidden one is in front: no pointer anywhere, not even on a card the next item aims at", () => {
    const c = render(board([theirShock, myTrigger], { hiddenStack: theirShock.id })).container;
    expect(pointers(c)).toEqual([]);
  });

  it("their copies still being aimed beside the stack: none of their targets wears it", () => {
    const aiming: StackView = {
      ...theirShock,
      id: "stack:30",
      copy: true,
      copyOf: theirShock.id,
      waiting: true,
      aiming: true,
      targets: [{ object: "card:214" }],
    };
    const c = render(board([], { copying: [aiming] })).container;
    expect(pointers(c)).toEqual([]);
    // Sent onto the stack with that target: now it does.
    const sent = render(board([{ ...aiming, waiting: false, aiming: false }])).container;
    expect(pointers(sent)).toEqual(["card:214 theirs"]);
  });
});

describe("F-0190-E · its look (Canvas 18 D)", () => {
  const css = readFileSync(resolve(__dirname, "battlefield.css"), "utf8");
  const rule = (sel: string) => {
    const at = css.indexOf(`${sel} {`);
    expect(at, sel).toBeGreaterThanOrEqual(0);
    return css.slice(at, css.indexOf("}", at));
  };

  it("the arrow stands above the card; the outline is round it; gold and red from spec 0181's edges", () => {
    expect(rule(".bf-tpointer-arrow")).toMatch(/bottom: calc\(100% \+ var\(--tp-h\) \* 0\.0781\);/);
    // Its scale: the card's height, never larger than a table card's and a little.
    expect(rule(".bf-tpointer")).toMatch(
      /--tp-h: calc\(min\(var\(--card-h\), 160px\) \/ var\(--tp-scale, 1\)\);/,
    );
    expect(rule(".bf-tpointer-outline")).toMatch(
      /box-shadow: 0 0 0 calc\(2px \/ var\(--tp-scale, 1\)\) var\(--pointer\);/,
    );
    expect(rule(".bf-tpointer")).toMatch(/--pointer: var\(--c-gold-edge\);/);
    expect(rule(".bf-tpointer-theirs")).toMatch(/--pointer: var\(--c-theirs\);/);
  });

  it("it bobs by transform only, its glow a still shadow; with reduced motion it does not bob", () => {
    expect(rule(".bf-tpointer-arrow")).toMatch(/animation: bf-tpointer-bob /);
    const frames = /@keyframes bf-tpointer-bob \{([\s\S]*?)\n\}/.exec(css)![1]!;
    const props = [...frames.matchAll(/([a-z-]+):/g)].map((m) => m[1]);
    expect(new Set(props)).toEqual(new Set(["transform"]));
    const reduced = [...css.matchAll(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/g)]
      .map((m) => m[1]!)
      .join("\n");
    expect(reduced).toMatch(/\.bf-tpointer-arrow \{\s*animation: none;/);
  });
});
