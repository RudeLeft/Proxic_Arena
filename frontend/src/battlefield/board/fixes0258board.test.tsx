// @vitest-environment jsdom

// Spec 0258 (Phase 12 Decision 125, Canvas 57) -- the board's own items, on a
// real Board at 1920 x 1080 (jsdom: what is drawn where, by its layer and
// box). The browser gates are e2e/fixes0258.spec.ts.
//
// F-0258-L  item 5: a picked attacker stands over the steal tether.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { combatScript } from "../dev/fixture";
import { LAYER, LEVEL } from "../look/layers";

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
const slotOf = (c: HTMLElement, id: string) =>
  c.querySelector<HTMLElement>(`button[data-object-id="${id}"]`)!.closest<HTMLElement>(".bf-slot")!;

describe("F-0258-L · item 5: the picked attacker over the steal tether", () => {
  it("a card picked to attack draws one step above the raised cards, over the tether's layer", () => {
    const mine = s8.board.battlefield.find(
      (c) => c.seat === s8.board.viewerSeat && c.kind === "creature",
    )!;
    const c = render(
      <Board
        battlefield={s8.board.battlefield}
        hand={s8.board.hand}
        viewerSeat={s8.board.viewerSeat}
        opponentName="Bree"
        artUrl={(a) => a}
        marked={[mine.id]}
      />,
    ).container;
    const z = Number(slotOf(c, mine.id).style.zIndex);
    expect(z).toBe(LAYER.raised + 1);
    // The tether is drawn on the table light's layer (battlefield.css .bf-tethers).
    expect(z).toBeGreaterThan(LAYER.light);
    expect(LEVEL.picked).toBe(z);
  });
});
