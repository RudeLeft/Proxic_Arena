// @vitest-environment jsdom

// The owner's choice: one window shell. Every game window is
// drawn by `WindowShell` (GameWindow.tsx); here each one, drawn as the catalog
// draws it, is checked to keep Tab inside and to fade with Peek -- the two
// things the second deep dive could not say of the hand-built copies.
//
// every window drawn by the shell: its frame, Tab held inside, Peek fades it.
// the shell's own work: Escape at its place, a close-up's click-away, the placement.
// one button set: WindowButton's looks are the classes the sheet draws.

import { geometry as tableSizes } from "../board/geometry";
import { act, fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FAMILIES } from "../catalog/entries";
import { CtxContext, ctxOf } from "../catalog/stage";
import { holdingWindow } from "./focusHold";
import {
  Bubble,
  FRAMES,
  setPeeking,
  Tray,
  WindowButton,
  WindowShell,
  type Frame,
} from "./GameWindow";
import type { Geometry } from "../board/layoutTypes";
import { resetKeyOwners } from "./keys";
import { ESCAPE_ORDER } from "../look/layers";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
afterEach(() => {
  act(() => setPeeking(false));
  resetKeyOwners();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/**
 * Each window's catalog entry and the frame it is drawn in. `tab`: whether it
 * holds the keyboard; `peek`: whether Peek fades it. The three that do not
 * are today's behaviour, kept (nothing visible changes): the two game-over
 * windows stay while Space is held, and the reports column waits beside the
 * game while you play on, so Tab stays the table's.
 */
const WINDOWS: readonly { id: string; frame: Frame; tab: boolean; peek: boolean }[] = [
  { id: "win-choice", frame: "bubble", tab: true, peek: true },
  { id: "win-order", frame: "tray", tab: true, peek: true },
  { id: "win-away", frame: "away", tab: true, peek: true },
  { id: "win-pause", frame: "pause", tab: true, peek: true },
  { id: "win-concede", frame: "bubble", tab: true, peek: true },
  { id: "win-abandon", frame: "bubble", tab: true, peek: true },
  { id: "win-abandon-asked", frame: "away", tab: true, peek: true },
  { id: "win-abandon-declined", frame: "away", tab: true, peek: true },
  { id: "win-abandon-late", frame: "away", tab: true, peek: true },
  { id: "win-game-over", frame: "over", tab: true, peek: false },
  { id: "win-spectator-over", frame: "spectatorOver", tab: true, peek: false },
  { id: "win-action-popup", frame: "popup", tab: true, peek: true },
  { id: "win-closeup", frame: "closeUp", tab: true, peek: true },
  { id: "win-stack-inspect", frame: "closeUp", tab: true, peek: true },
  { id: "win-zone-viewer", frame: "zone", tab: true, peek: true },
  { id: "win-opening-hand", frame: "opening", tab: true, peek: true },
  { id: "win-status-list", frame: "status", tab: true, peek: true },
  { id: "win-report-column", frame: "reports", tab: false, peek: true },
];

/** A plain table for the two frames drawn here directly (their catalog entries need the whole board). */
const G = {
  ...tableSizes({ width: 1920, height: 1080 }),
  play: { x: 0, y: 0, w: 1700, h: 1080 },
  inset: 12,
  height: 1080,
};
const DIRECT: Record<string, () => React.ReactElement> = {
  "win-choice": () => (
    <Bubble
      anchor={{ x: 200, y: 400, w: 100, h: 140, scale: 1, rotation: 0, z: 0 }}
      geometry={G}
      from="Lightning Bolt"
      title="Choose a target"
      actions={<WindowButton look="main">Done</WindowButton>}
    />
  ),
  "win-order": () => (
    <Tray
      geometry={G}
      from="Your triggers"
      title="Put them in order"
      actions={<WindowButton look="main">Done</WindowButton>}
    >
      <button type="button">First</button>
    </Tray>
  ),
};

const entries = new Map(FAMILIES.flatMap((f) => f.entries).map((e) => [e.id, e]));
const selector = (frame: Frame) =>
  FRAMES[frame]
    .split(" ")
    .map((c) => `.${c}`)
    .join("");

function drawEntry(id: string): HTMLElement {
  const direct = DIRECT[id];
  if (direct) return render(direct()).container;
  const entry = entries.get(id);
  if (!entry) throw new Error(`no catalog entry ${id}`);
  const ctx = ctxOf(1920, false, false);
  return render(
    <MemoryRouter>
      <CtxContext.Provider value={ctx}>{entry.draw(ctx)}</CtxContext.Provider>
    </MemoryRouter>,
  ).container;
}

describe("every game window is drawn by the one shell", () => {
  it("every frame in FRAMES is one of these windows' (none left out of the check)", () => {
    expect(new Set(WINDOWS.map((w) => w.frame))).toEqual(new Set(Object.keys(FRAMES)));
  });

  for (const w of WINDOWS) {
    it(`${w.id}: its frame; Tab ${w.tab ? "held inside" : "left to the table"}; Peek ${w.peek ? "fades it" : "leaves it"}`, () => {
      const c = drawEntry(w.id);
      const frame = c.querySelector<HTMLElement>(selector(w.frame));
      expect(frame, w.id).not.toBeNull();
      expect(frame!.hasAttribute("data-window")).toBe(w.frame !== "reports");
      if (w.tab) {
        expect(holdingWindow()).toBe(frame);
        // From outside the window, Tab goes into it.
        act(() => (document.activeElement as HTMLElement | null)?.blur());
        fireEvent.keyDown(document.body, { key: "Tab" });
        expect(frame!.contains(document.activeElement), w.id).toBe(true);
      } else {
        expect(holdingWindow()).not.toBe(frame);
      }
      act(() => setPeeking(true));
      const faded = !!frame!.closest(".gs-win-peek");
      expect(faded, w.id).toBe(w.peek);
      act(() => setPeeking(false));
      expect(frame!.closest(".gs-win-peek")).toBeNull();
    });
  }
});

describe("the shell owns Escape, the click-away and the placement", () => {
  it("Escape closes the window at its place in the one order; a backdrop click closes it, a click inside does not", () => {
    const close = vi.fn();
    const c = render(
      <WindowShell
        frame="closeUp"
        holds="closeUp"
        escape={{ rank: ESCAPE_ORDER.closeUp, on: close }}
        backdrop={close}
      >
        <button type="button">Close</button>
      </WindowShell>,
    ).container;
    const win = c.querySelector<HTMLElement>(".gs-inspect")!;
    expect(win.parentElement!.className).toBe("gs-backdrop");
    fireEvent.click(win);
    expect(close).not.toHaveBeenCalled();
    fireEvent.click(win.parentElement!);
    expect(close).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(close).toHaveBeenCalledTimes(2);
  });

  it("a pointing window is placed beside its card, with its side, its step and the notch", () => {
    const c = render(DIRECT["win-choice"]!()).container;
    const bubble = c.querySelector<HTMLElement>(".gs-win.gs-bubble")!;
    const side = bubble.dataset.side!;
    expect(["left", "right", "above", "below"]).toContain(side);
    expect(bubble.className).toContain(`gs-bubble-${side}`);
    expect(bubble.dataset.step).toMatch(/^[1-4]$/);
    expect(bubble.style.left).not.toBe("");
    expect(bubble.querySelector(":scope > .gs-bubble-pointer")).not.toBeNull();
  });
});

describe("one button set", () => {
  it("WindowButton draws the window button's classes by its look, and is always type=button", () => {
    const c = render(
      <>
        <WindowButton look="main">Use it</WindowButton>
        <WindowButton look="second">Cancel</WindowButton>
        <WindowButton decline>Don't attack</WindowButton>
        <WindowButton className="gs-reveal-close">Close</WindowButton>
      </>,
    ).container;
    expect([...c.querySelectorAll("button")].map((b) => [b.className, b.type])).toEqual([
      ["gs-win-btn gs-win-btn-main", "button"],
      // Two looks, two names; the decline is the second look, marked.
      ["gs-win-btn gs-win-btn-second", "button"],
      ["gs-win-btn gs-win-btn-second gs-win-decline", "button"],
      ["gs-win-btn gs-win-btn-second gs-reveal-close", "button"],
    ]);
  });
});
