// @vitest-environment jsdom

// Spec 0181 (Phase 12 Standard 5 items 5 and 6; Decision 46 E3 A and its
// red side answer, Decision 47 E4 a) -- the readable pile and the plaque:
// F-0181-A the red edge, F-0181-B each strip's words, F-0181-C (since
// spec 0190 no arrows; nothing moves on pointing),
// F-0181-D the plaque, F-0181-E "+N" for what does not fit. The real-click
// game is `e2e/match-stack-read.spec.ts` (F-0181-F).

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { resolve } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { combatScript } from "./fixture";
import { moveSaid, nextSaid, plain, stripSaid, type Speaker } from "./stackRead";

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
// Four items from both players, as on Canvas 11 v2: Bree's Counterspell at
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

describe("F-0181-A · theirs red", () => {
  it("the other player's items wear a red edge (their aim's colour), yours gold", () => {
    const css = withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
    expect(css).toMatch(/\.bf-stack-theirs \{\s*outline: 2px solid var\(--c-theirs\);/);
    expect(css).toMatch(/\.bf-stack-mine \{\s*outline: 2px solid var\(--c-gold-edge\);/);
    const c = render(board(pile)).container;
    expect(c.querySelector('[data-object-id="stack:14"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:13"]')!.className).toContain("bf-stack-mine");
  });
});

describe("F-0181-B · each strip says whose it is and what it aims at", () => {
  it("on every item, under its name bar, in its owner's colour", () => {
    const c = render(board(pile)).container;
    const said = (id: string) => c.querySelector(`[data-stack-aim="${id}"]`)!.textContent;
    expect(said("stack:14")).toBe("Bree's → your Shock");
    expect(said("stack:13")).toBe("yours → Bree");
    expect(said("stack:12")).toBe("Bree's → you");
    expect(said("stack:2")).toBe("Bree's → White Knight");
    // Whose, coloured: Bree's red, yours gold.
    const aim = c.querySelector('[data-stack-aim="stack:14"]')!;
    // One run of words inside the (flex) strip: a flex box would drop the
    // spaces round the arrow and draw "Bree's→your Shock".
    expect(aim.children).toHaveLength(1);
    expect(aim.firstElementChild!.className).toBe("bf-stack-aim-words");
    expect(getComputedStyle(aim.firstElementChild!).display).not.toBe("flex");
    expect(aim.querySelector(".bf-said-theirs")!.textContent).toBe("Bree's");
    expect(aim.querySelector(".bf-said-mine")!.textContent).toBe("your Shock");
    // Inside the strip each card shows (the top 20%), never beside it.
    const css = withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
    const rule = /\.bf-stack-aim \{([^}]*)\}/.exec(css)![1]!;
    const top = Number(/top: ([0-9.]+)%/.exec(rule)![1]);
    const height = Number(/height: ([0-9.]+)%/.exec(rule)![1]);
    expect(top + height).toBeLessThanOrEqual(20);
  });

  it("the words, pure: nothing aimed at, more than one target, a spectator", () => {
    const sp: Speaker = {
      viewerSeat: 1,
      viewerName: null,
      nameOf: (s) => (s === 2 ? "Pat" : null),
    };
    const none = () => null;
    // Spec 0189 (Decision 58): nothing aimed at, no words ("Pat's trigger" is gone).
    expect(stripSaid({ ...trigger, by: "Pat", targets: [] }, none, sp)).toEqual([]);
    expect(stripSaid({ ...myShock, targets: [] }, none, sp)).toEqual([]);
    expect(
      plain(stripSaid({ ...myShock, targets: [{ player: 2 }, { player: 1 }] }, none, sp)),
    ).toBe("yours → Pat (and one more)");
    // A spectator watching seat 1 (Ash): names, never "you" or "yours".
    const watching: Speaker = {
      viewerSeat: 1,
      viewerName: "Ash",
      nameOf: (s) => (s === 1 ? "Ash" : "Pat"),
    };
    expect(plain(stripSaid({ ...myShock, targets: [{ player: 1 }] }, none, watching))).toBe(
      "Ash's → Ash",
    );
  });
});

// Spec 0190 (Phase 12 Decision 62) overturned 0181's "every item's arrow":
// no stack card draws a beam or a stud; the focused item's targets wear the
// pointer (fixes0190.test.tsx). Pointing still moves nothing.
describe("F-0181-C · no item's arrow (0190); pointing moves nothing", () => {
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

describe("F-0181-D · the plaque under the stack", () => {
  it("what resolves next and at what, names in their owner's colour; then whose move", () => {
    const c = render(
      board(pile, {
        stackMove: { mine: true, name: null, countdown: 4 },
        clock: "7",
        clockMs: 5000,
      }),
    ).container;
    const next = c.querySelector(".bf-stack-next")!;
    expect(next.textContent).toBe("Next: Bree's Counterspell, at your Shock");
    expect(next.querySelector(".bf-said-theirs")!.textContent).toBe("Bree's Counterspell");
    expect(next.querySelector(".bf-said-mine")!.textContent).toBe("your Shock");
    const move = c.querySelector(".bf-stack-move")!;
    expect(move.textContent).toBe("Your turn to respond · 4");
    // The white ring, running for the countdown.
    expect(move.querySelector(".bf-stack-move-ring")).not.toBeNull();
    // Owner 2026-12-11: ONE countdown -- no ring round the front card any more.
    expect(c.querySelectorAll('[style*="--clock-ms"]')).toHaveLength(1);
    const css = withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
    expect(css).toMatch(/\.bf-stack-move-ring circle \{[^}]*stroke: var\(--c-white\);/);
  });

  it("their move: '<name> may respond', no ring; nobody known: the first line alone", () => {
    // Even with a countdown somewhere on the page (another question's): no ring on their move.
    const view = render(
      board(pile, {
        stackMove: { mine: false, name: "Bree", countdown: null },
        clock: "7",
        clockMs: 5000,
      }),
    );
    const move = view.container.querySelector(".bf-stack-move")!;
    expect(move.textContent).toBe("Bree may respond");
    expect(move.querySelector(".bf-stack-move-ring")).toBeNull();
    view.rerender(board(pile, { stackMove: null }));
    expect(view.container.querySelector(".bf-stack-move")).toBeNull();
    expect(view.container.querySelector(".bf-stack-next")!.textContent).toBe(
      "Next: Bree's Counterspell, at your Shock",
    );
  });

  it("the plaque wears the window's frame, and no word pill's gold", () => {
    const css = withLookTokens(readFileSync(resolve(__dirname, "battlefield.css"), "utf8"));
    const next = /\.bf-stack-next,\s*\.bf-stack-move \{([^}]*)\}/.exec(css)![1]!;
    expect(next).toContain("background: var(--c-window);");
    expect(next).toContain("border-inline: 2px solid var(--c-window-edge);");
    expect(moveSaid({ mine: true, name: null, countdown: null })).toBe("Your turn to respond");
    expect(moveSaid(null)).toBeNull();
    const sp: Speaker = { viewerSeat: 1, viewerName: null, nameOf: () => "Pat" };
    expect(
      plain(nextSaid({ ...trigger, by: "Pat", targets: [{ player: 1 }] }, () => null, sp)),
    ).toBe("Next: Pat's trigger, at you");
  });
});

describe("F-0181-E · what does not fit is counted, '+N'", () => {
  it("past the name bars that fit, the last strip drawn says how many more", () => {
    const many: StackView[] = Array.from({ length: 12 }, (_, i) => ({
      ...theirShock,
      id: `stack:${100 + i}`,
      targets: [],
    }));
    const c = render(board(many)).container;
    const drawn = c.querySelectorAll('[data-zone="stack"]').length;
    expect(drawn).toBeLessThan(12);
    const more = c.querySelectorAll("[data-stack-more]");
    expect(more).toHaveLength(1);
    expect(more[0]!.textContent).toBe(`+${12 - drawn}`);
    expect(
      more[0]!.closest(".bf-stack-slot")!.querySelector(`[data-order="${drawn}"]`),
    ).not.toBeNull();
    // Fewer than fit: no "+N".
    const few = render(board(pile)).container;
    expect(few.querySelectorAll("[data-stack-more]")).toHaveLength(0);
  });
});

describe("F-0189-D · Decision 58: no whose-only line on a stack card", () => {
  const noTarget = (seat: number, id: string): StackView => ({
    ...trigger,
    id,
    seat,
    by: seat === 2 ? "Bree" : "Ash",
    targets: [],
  });
  it("a trigger aimed at nothing: no strip, no band, from either seat's trigger; the outline and plaque kept", () => {
    const c = render(board([noTarget(2, "stack:21"), noTarget(1, "stack:20")])).container;
    expect(c.querySelector('[data-stack-aim="stack:21"]')).toBeNull();
    expect(c.querySelector('[data-stack-aim="stack:20"]')).toBeNull();
    expect(c.querySelector(".bf-stack-aim")).toBeNull();
    // The plaque still says it ("Next: Bree's trigger"); nothing else does.
    expect(c.textContent).not.toMatch(/yours trigger/);
    expect(c.textContent.match(/Bree's trigger/g)).toHaveLength(1);
    expect(c.textContent).toContain("Next: Bree's trigger");
    // Its owner's outline stays.
    expect(c.querySelector('[data-object-id="stack:21"]')!.className).toContain("bf-stack-theirs");
    expect(c.querySelector('[data-object-id="stack:20"]')!.className).toContain("bf-stack-mine");
  });
  it("an aimed trigger keeps its line", () => {
    const c = render(board([trigger])).container;
    expect(c.querySelector('[data-stack-aim="stack:12"]')!.textContent).toBe("Bree's → you");
  });
});
