// @vitest-environment jsdom

// Spec 0261 (Phase 12 Decision 126, Canvas 58 A) -- the stack card's line of
// words goes: a spell aiming at one target, and one aiming at three, show no
// words under their name bar; what they aim at wears the target pointer and
// the Next label names it (Decisions 62 and 123, unchanged). What a player
// sees, on the real board (TEST-014).
//
// F-0261-A  one target and three: no words under the name bar; the pointer on
//           the front item's targets, a lower item's while it is pointed at;
//           the Next label names the front item's targets.

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { type StackView } from "./boardTypes";
import { combatScript } from "../dev/fixture";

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
const named = (id: string) => s8.board.battlefield.find((c) => c.id === id)!.name;

/** Bree's Fireball at three of your creatures, on top of Bree's Shock at one. */
const fireball: StackView = {
  id: "stack:31",
  name: "Fireball",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [],
};
const shock: StackView = {
  id: "stack:30",
  name: "Shock",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [],
};

function view(stack: StackView[]) {
  return render(
    <Board
      battlefield={s8.board.battlefield}
      hand={s8.board.hand}
      viewerSeat={s8.board.viewerSeat}
      opponentName="Bree"
      artUrl={(a) => a}
      stack={stack}
    />,
  ).container;
}
/** The words a stack card's spot shows, all of them. */
const shown = (c: Element, id: string) =>
  c.querySelector(`[data-object-id="${id}"]`)!.closest(".bf-stack-slot")!.textContent;
/** The battlefield cards wearing the target pointer, by name. */
const pointed = (c: Element) =>
  [...c.querySelectorAll(".bf-slot:not(.bf-stack-slot)")]
    .filter((slot) => slot.querySelector("[data-pointer]"))
    .map((slot) => slot.querySelector(".bf-name")!.textContent)
    .sort();

describe("F-0261-A · Decision 126: no line of words on a stack card", () => {
  it("one target and three: nothing under the name bar; the pointer and the Next label say what they aim at", () => {
    const mine = s8.board.battlefield.filter((c) => c.seat === 1).map((c) => c.id);
    expect(mine.length).toBeGreaterThanOrEqual(3);
    const three = mine.slice(0, 3);
    const c = view([
      { ...fireball, targets: three.map((object) => ({ object })) },
      { ...shock, targets: [{ object: mine[0]! }] },
    ]);
    // Each card says its name, its kind and its place in the pile -- no target, no arrow.
    for (const [id, name] of [
      ["stack:31", "Fireball"],
      ["stack:30", "Shock"],
    ] as const) {
      const words = shown(c, id);
      expect(words).toContain(name);
      expect(words).not.toContain("→");
      for (const target of three) expect(words).not.toContain(named(target));
    }
    // The front item's three targets wear the pointer.
    expect(pointed(c)).toEqual(three.map(named).sort());
    // The Next label names them.
    const next = c.querySelector(".gs-next")!.textContent;
    for (const target of three) expect(next).toContain(named(target));
    // Pointing at the lower Shock: its one target wears the pointer.
    fireEvent.pointerEnter(c.querySelector('[data-object-id="stack:30"]')!);
    expect(pointed(c)).toEqual([named(mine[0]!)]);
  });
});
