// @vitest-environment jsdom

// The owner's choice: the game-screen defects deep dive 3 found.
//
// reduced motion: the casting card goes to its place, and to the stack, at once;
//           the other player's is face up for as long as it is held; motion on, unchanged.
// an opening window takes the keyboard and a closing one gives it back; typing is
//           never interrupted; a window the pointer closed leaves the keyboard on nothing.
// the waiting words while the other player answers "play first or draw first?".
// (The sheets and every other movement: ci/look/check-motion.mjs and e2e/reduced-motion.spec.ts.)

import { act, fireEvent, render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SnapshotCard } from "../../match/board";
import { CastingCard } from "./CastingCard";
import { HOLD_MS } from "./castingTimes";
import { snapshot } from "../catalog/madeUp";
import { holdingWindow, useHoldsFocus } from "../windows/focusHold";
import { geometry } from "../board/geometry";
import { anchors, boxAt } from "../motion/motion";
import { waitingLine } from "../plate/stops";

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

// --- -----------------------------------------------------------------------------

const g = geometry({ width: 1920, height: 1080 });

describe("the casting card obeys reduced motion", () => {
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

  it("one printed lying down is turned to be read; the other player's hidden one stands", () => {
    const lying = { ...bolt, lying: true };
    const at = (c: Element) => c.querySelector<HTMLElement>(".gs-cast")!;
    const mine = at(draw({ card: lying }));
    expect(mine.classList).toContain("gs-cast-lying");
    // Its right edge kept: half of what it is wider goes to the left.
    expect(mine.style.left).toBe("860px");
    const theirs = at(draw({ card: lying, hiddenBy: "Bob" }));
    expect(theirs.classList).not.toContain("gs-cast-lying");
    expect(theirs.style.left).toBe("900px");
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

// --- -----------------------------------------------------------------------------

function Win({ name, modal = false }: { name: string; modal?: boolean }) {
  const self = useRef<HTMLDivElement | null>(null);
  useHoldsFocus(self, modal);
  return (
    <div ref={self} id={name}>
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
const at = () => document.activeElement?.id;
const put = (id: string) => act(() => document.getElementById(id)!.focus());

describe("a window takes the keyboard and gives it back", () => {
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

// --- -----------------------------------------------------------------------------

describe("the other player chooses to play or draw first", () => {
  const line = (doing: string | null) => {
    const board = { ...snapshot(), turn: 0, stack: [] };
    return waitingLine(board, 1, { seat: 2, doing }, 2, false).note;
  };
  it("is not told as choosing an opening hand", () => {
    // The owner's choice: and says what is being chosen (the server's words, AskingWords.kt).
    expect(line("Choosing who goes first")).toBe("Choosing who goes first");
    expect(line("Making a choice")).toBe("Making a choice");
    expect(line("Choosing")).toBe("Choosing their opening hand");
    expect(line(null)).toBe("Choosing their opening hand");
  });
});
