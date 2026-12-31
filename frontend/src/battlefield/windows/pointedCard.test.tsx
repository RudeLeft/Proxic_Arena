// @vitest-environment jsdom

// A battlefield card pointed at for half a second is shown in full beside it, and goes with the
// pointer or a press; a card that slides under a still mouse in the hand stays small.

import { act, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Snapshot } from "../../match/board";
import { enteredByMoving, reallyMoved } from "../board/stillPointer";
import { leftOf } from "../sigils/ControlNote";
import { POINT_MS, PointedCard, pointedPlace } from "./PointedCard";

const layer = { w: 1920, h: 1080 };

describe("where the full card stands", () => {
  const over = (a: { x: number; w: number }, b: { x: number; w: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w;
  it("beside the card on every part of the table, never on it, wholly on the screen", () => {
    for (let x = 0; x <= 1540; x += 70)
      for (const y of [100, 400, 850]) {
        const card = { x, y, w: 98, h: 137 };
        const at = pointedPlace(card, layer, [])!;
        expect(over(at, card), `card at ${x}`).toBe(false);
        expect(at.x).toBeGreaterThanOrEqual(0);
        expect(at.x + at.w).toBeLessThanOrEqual(layer.w);
        expect(at.y).toBeGreaterThanOrEqual(0);
        expect(at.y + at.h).toBeLessThanOrEqual(layer.h);
      }
  });
  it("on the other side when a window or the stack is there", () => {
    const card = { x: 900, y: 400, w: 98, h: 137 };
    const right = pointedPlace(card, layer, [])!;
    expect(right.x).toBeGreaterThan(card.x);
    expect(pointedPlace(card, layer, [right])!.x).toBeLessThan(card.x);
  });
});

const goose = {
  seat: 1,
  players: [],
  battlefield: [{ id: "card:4", seat: 2, name: "Gilded Goose", types: "Creature", known: true }],
  hand: [],
  otherHands: [],
  graveyard: [],
  exile: [],
  stack: [],
  looking: [],
  command: [],
} as unknown as Snapshot;

describe("pointing", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("shows it after half a second, and not once the pointer has left or pressed", () => {
    const { container } = render(
      <div>
        <button className="bf-card" data-object-id="card:4" />
        <p />
        <PointedCard board={goose} artUrl={(a) => a} />
      </div>,
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 1920, 1080),
    );
    const card = container.querySelector(".bf-card")!;
    const shown = () => container.querySelector("[data-pointed]");
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    fireEvent.pointerOver(card);
    wait(POINT_MS - 1);
    expect(shown()).toBeNull();
    fireEvent.pointerOver(container.querySelector("p")!);
    wait(POINT_MS);
    expect(shown()).toBeNull();
    fireEvent.pointerOver(card);
    fireEvent.pointerDown(card);
    wait(POINT_MS);
    expect(shown()).toBeNull();
  });
});

describe("when a fight, a window or a spell starts", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("goes, and comes back when the mouse moves", () => {
    const table = (over: string) => (
      <div>
        <button className="bf-card" data-object-id="card:4" />
        <PointedCard board={goose} artUrl={(a) => a} over={over} />
      </div>
    );
    const { container, rerender } = render(table(""));
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.className === "bf-card"
        ? new DOMRect(900, 400, 98, 137)
        : new DOMRect(0, 0, 1920, 1080);
    });
    const card = container.querySelector(".bf-card")!;
    const shown = () => container.querySelector("[data-pointed]");
    const wait = () => act(() => void vi.advanceTimersByTime(POINT_MS));
    const move = (movementX: number) => {
      const event = new MouseEvent("pointermove", { bubbles: true });
      Object.defineProperty(event, "movementX", { value: movementX });
      Object.defineProperty(event, "movementY", { value: 0 });
      fireEvent(card, event);
      wait();
    };
    fireEvent.pointerOver(card);
    wait();
    expect(shown()).not.toBeNull();
    rerender(table("fight"));
    expect(shown()).toBeNull();
    move(0);
    expect(shown()).toBeNull();
    move(3);
    expect(shown()).not.toBeNull();
  });
});

describe("a card sliding under a still mouse", () => {
  it("was not pointed at until the mouse moves", () => {
    fireEvent(window, new MouseEvent("pointermove", { clientX: 700, clientY: 1000 }));
    expect(enteredByMoving({ clientX: 700, clientY: 1000 })).toBe(false);
    expect(enteredByMoving({ clientX: 703, clientY: 1000 })).toBe(true);
    fireEvent(window, new MouseEvent("pointermove", { clientX: 700, clientY: 1000 }));
    expect(reallyMoved()).toBe(false);
    fireEvent(window, new MouseEvent("pointermove", { clientX: 701, clientY: 1000 }));
    expect(reallyMoved()).toBe(true);
  });
});

describe("a note beside the act button", () => {
  it("stands left of the card being cast and of the stack, one after the other", () => {
    const note = { x: 1400, y: 580, w: 230, h: 60 };
    const stack = { x: 1340, y: 340, w: 290, h: 400 };
    const casting = { x: 1000, y: 300, w: 300, h: 480 };
    expect(leftOf(note, [], 10)).toEqual(note);
    expect(leftOf(note, [casting, stack], 10).x + note.w).toBeLessThanOrEqual(casting.x);
    expect(leftOf(note, [{ ...stack, y: 0, h: 100 }], 10)).toEqual(note);
  });
});
