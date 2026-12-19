// @vitest-environment jsdom

// Spec 0238 (Phase 12 Decision 103) -- the game-screen defects deep dive 3 found.
//
// F-0238-A  reduced motion: the casting card goes to its place, and to the stack, at once;
//           the other player's is face up for as long as it is held; motion on, unchanged.
// F-0238-C  an opening window takes the keyboard and a closing one gives it back; typing is
//           never interrupted; a window the pointer closed leaves the keyboard on nothing.
// F-0238-D  the pause says itself once: its clock is out of the live text.
// F-0238-E  the waiting words while the other player answers "play first or draw first?".
// F-0238-F  "an 8-sided die": one article helper.
// (The sheets and every other movement: ci/check-motion.mjs and e2e/reduced-motion.spec.ts.)

import { act, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SnapshotCard } from "../match";
import { CastingCard, HOLD_MS } from "./CastingCard";
import { snapshot } from "./catalog/madeUp";
import { Die3D } from "./Die3D";
import { holdingWindow, useHoldsFocus } from "./focusHold";
import { geometry } from "./layout";
import { anchors, boxAt } from "./motion";
import { PauseAct, type PauseLook } from "./pause";
import { waitingLine } from "./stops";

let reduce = false;
let animated = 0;
beforeEach(() => {
  reduce = false;
  animated = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: reduce }));
  (Element.prototype as unknown as { animate: unknown }).animate = () => {
    animated += 1;
    return {
      cancel() {},
      finish() {},
      commitStyles() {},
      onfinish: null,
      finished: new Promise(() => {}),
    };
  };
});
afterEach(() => {
  delete (Element.prototype as unknown as { animate?: unknown }).animate;
  delete document.documentElement.dataset["focusBy"];
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// --- F-0238-A -------------------------------------------------------------------------------

const g = geometry({ width: 1920, height: 1080 });

describe("F-0238-A · the casting card obeys reduced motion", () => {
  const bolt = {
    id: "card:1",
    name: "Lightning Bolt",
    seat: 1,
    owner: 1,
    kind: "other",
    types: "Instant",
    known: true,
    manaCost: "{R}",
  } as unknown as SnapshotCard;
  const place = { x: 900, y: 300, w: 200, h: 280, scale: 1, rotation: 0, z: 0 };
  const draw = (more: Partial<Parameters<typeof CastingCard>[0]>) =>
    render(
      <CastingCard
        card={bolt}
        geometry={g}
        box={place}
        from={null}
        owing={null}
        artUrl={(a) => a}
        {...more}
      />,
    ).container;
  const leave = (reveal: boolean, onDone: () => void) => ({
    key: 1,
    to: boxAt(anchors(g)["viewer:graveyard"], g),
    reveal,
    landing: false,
    fromOffset: null,
    onDone,
  });

  it("rises out of the hand with motion on, is simply there with it off", () => {
    draw({ from: { x: 0, y: 900, w: 100, h: 140, scale: 1, rotation: 0, z: 0 } });
    expect(animated).toBeGreaterThan(0);
    animated = 0;
    reduce = true;
    draw({ from: { x: 0, y: 900, w: 100, h: 140, scale: 1, rotation: 0, z: 0 } });
    expect(animated).toBe(0);
  });

  it("goes to the stack with motion on, is there at once with it off", () => {
    const done = vi.fn();
    draw({ leave: leave(false, done) });
    expect(animated).toBeGreaterThan(0);
    expect(done).not.toHaveBeenCalled();
    animated = 0;
    reduce = true;
    draw({ leave: leave(false, done) });
    expect(animated).toBe(0);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("the other player's is face up at once and held, never turning", () => {
    vi.useFakeTimers();
    reduce = true;
    const done = vi.fn();
    const c = draw({ hiddenBy: "Bob", leave: leave(true, done) });
    const [face, back] = [...c.querySelectorAll<HTMLElement>(".gs-cast-turn")];
    expect(face!.style.transform).toBe("none");
    expect(back!.style.visibility).toBe("hidden");
    expect(animated).toBe(0);
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(done).toHaveBeenCalledTimes(1);
  });
});

// --- F-0238-C -------------------------------------------------------------------------------

function Win({ name, modal = false }: { name: string; modal?: boolean }) {
  const self = useRef<HTMLDivElement | null>(null);
  useHoldsFocus(self, modal);
  return (
    <div ref={self} role="dialog" aria-label={name}>
      <button type="button">{name} button</button>
    </div>
  );
}
const Scene = ({ open = [] }: { open?: readonly { name: string; modal?: boolean }[] }) => (
  <>
    <button type="button" id="card">
      Grizzly Bears
    </button>
    <div className="gs-chat">
      <button type="button" id="send">
        Send
      </button>
    </div>
    <input id="search" />
    {open.map((w) => (
      <Win key={w.name} {...w} />
    ))}
  </>
);
const at = () => document.activeElement?.getAttribute("aria-label") ?? document.activeElement?.id;
const put = (id: string) => act(() => document.getElementById(id)!.focus());

describe("F-0238-C · a window takes the keyboard and gives it back", () => {
  it("opens with the keyboard in the window itself, closes with it back on the card", () => {
    const r = render(<Scene />);
    put("card");
    r.rerender(<Scene open={[{ name: "A" }]} />);
    expect(at()).toBe("A");
    r.rerender(<Scene />);
    expect(at()).toBe("card");
  });

  it("one window after another, then back to the card the first one was opened from", () => {
    const r = render(<Scene />);
    put("card");
    r.rerender(<Scene open={[{ name: "A" }]} />);
    r.rerender(<Scene open={[{ name: "B" }]} />);
    expect(at()).toBe("B");
    r.rerender(<Scene />);
    expect(at()).toBe("card");
  });

  it("a close-up over a window: the keyboard goes back to the window, then to the card", () => {
    const r = render(<Scene />);
    put("card");
    r.rerender(<Scene open={[{ name: "A" }]} />);
    r.rerender(<Scene open={[{ name: "A" }, { name: "Close-up", modal: true }]} />);
    expect(at()).toBe("Close-up");
    r.rerender(<Scene open={[{ name: "A" }]} />);
    expect(at()).toBe("A");
    r.rerender(<Scene />);
    expect(at()).toBe("card");
  });

  it("never takes it from someone typing, nor from the chat", () => {
    const r = render(<Scene />);
    for (const id of ["search", "send"]) {
      put(id);
      r.rerender(<Scene open={[{ name: "A" }]} />);
      expect(at()).toBe(id);
      r.rerender(<Scene />);
      expect(at()).toBe(id);
    }
  });

  it("closed by a click in it, the keyboard is left on nothing (Space presses no old button)", () => {
    const r = render(<Scene />);
    put("card");
    r.rerender(<Scene open={[{ name: "A" }]} />);
    document.documentElement.dataset["focusBy"] = "pointer";
    fireEvent.pointerDown(holdingWindow()!.querySelector("button")!);
    r.rerender(<Scene />);
    expect(document.activeElement).toBe(document.body);
  });
});

// --- F-0238-D, E, F -------------------------------------------------------------------------

describe("F-0238-D · the pause is said once", () => {
  it("the clock is out of the live text", () => {
    const look = {
      dropped: { seat: 2, name: "Bob", at: { key: 1, since: 0, back: false } },
      shown: true,
      goesOn: null,
      now: 4000,
      poke: () => {},
      poked: 0,
      endLook: () => {},
    } as unknown as PauseLook;
    const c = render(<PauseAct look={look} />).container;
    const live = c.querySelector<HTMLElement>('[role="status"]')!;
    expect(live.textContent).toBe("Connection droppedBob · game paused · 0:04");
    for (const el of live.querySelectorAll('[aria-hidden="true"]')) el.remove();
    expect(live.textContent).toBe("Connection droppedBob · game paused");
  });
});

describe("F-0238-E · the other player chooses to play or draw first", () => {
  const line = (doing: string | null) => {
    const board = { ...snapshot(), turn: 0, stack: [] };
    return waitingLine(board, 1, { seat: 2, doing }, 2, false).sub;
  };
  it("is not told as choosing an opening hand", () => {
    // Spec 0245 (Decision 107 S10) -- and says what is being chosen (the server's words, AskingWords.kt).
    expect(line("Choosing who goes first")).toBe("Choosing who goes first");
    expect(line("Making a choice")).toBe("Making a choice");
    expect(line("Choosing")).toBe("Choosing their opening hand");
    expect(line(null)).toBe("Choosing their opening hand");
  });
});

describe("F-0238-F · a die's name", () => {
  it.each([
    [6, "a 6-sided die showing 3"],
    [8, "an 8-sided die showing 3"],
    [20, "a 20-sided die showing 3"],
  ])("%i sides", (sides, words) => {
    const c = render(<Die3D sides={sides} value={3} />).container;
    expect(c.querySelector("[aria-label]")!.getAttribute("aria-label")).toBe(words);
  });
});
