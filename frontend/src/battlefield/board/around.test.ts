// Who sits where in a game of 3 or 4, and when the table turns.
// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SnapshotPlayer } from "../../match/board";
import { acrossPlayer, aroundOf, placeOf } from "./around";
import { TABLE_TURN_MS, useAcross } from "./useAcross";

const table = (seat: number, seats: number[], out: number[] = []) => ({
  seat,
  players: seats.map(
    (n) => ({ seat: n, name: `P${n}`, out: out.includes(n) }) as unknown as SnapshotPlayer,
  ),
});

describe("who sits where", () => {
  it("a game for 2 has nobody at the sides", () => {
    const board = table(2, [1, 2]);
    expect(aroundOf(board, null)).toBeUndefined();
    expect(placeOf(1, 2, undefined)).toBe("opponent");
    expect(acrossPlayer(board)?.seat).toBe(1);
  });

  it("with 4 the next to play sits at your left, and the order holds as the table turns", () => {
    const board = table(2, [1, 2, 3, 4]);
    expect(aroundOf(board, null)).toEqual({ across: 4, left: 3, right: 1, plates: [3, 4, 1] });
    expect(aroundOf(board, 3)).toMatchObject({ across: 3, left: 1, right: 4 });
    expect(aroundOf(board, 1)).toMatchObject({ across: 1, left: 4, right: 3 });
  });

  it("with 3 the one at the side is on their own side", () => {
    const board = table(1, [1, 2, 3]);
    expect(aroundOf(board, 2)).toEqual({ across: 2, right: 3, plates: [2, 3] });
    expect(aroundOf(board, 3)).toEqual({ across: 3, left: 2, plates: [2, 3] });
  });

  it("a player who is out leaves the table, and keeps their plate", () => {
    const board = table(1, [1, 2, 3, 4], [3]);
    expect(aroundOf(board, 3)).toEqual({ across: 2, right: 4, plates: [2, 3, 4] });
    const last = aroundOf(table(1, [1, 2, 3, 4], [3, 4]), 4)!;
    expect([last.across, last.left, last.right]).toEqual([2, undefined, undefined]);
  });
});

describe("the table turns", () => {
  const turn = (n: number, activeSeat: number) => ({ gameEpoch: 0, turn: n, activeSeat, seat: 1 });
  const play = () =>
    renderHook(
      ({ board, choosing }: { board: ReturnType<typeof turn>; choosing: boolean }) =>
        useAcross(board, choosing),
      { initialProps: { board: turn(1, 2), choosing: false } },
    );

  it("and a question that comes with it waits until the cards lie still", () => {
    vi.useFakeTimers();
    const { result, rerender } = play();
    expect(result.current.settling).toBe(false);
    rerender({ board: turn(2, 3), choosing: false });
    expect(result.current.settling).toBe(true);
    // The question is there now: the wait still ends.
    rerender({ board: turn(2, 3), choosing: true });
    act(() => void vi.advanceTimersByTime(TABLE_TURN_MS));
    expect(result.current.settling).toBe(false);
    vi.useRealTimers();
  });

  it("to whoever's turn begins, and on your own turn not at all", () => {
    const { result, rerender } = play();
    expect(result.current.across).toBe(2);
    rerender({ board: turn(2, 3), choosing: false });
    expect(result.current.across).toBe(3);
    rerender({ board: turn(4, 1), choosing: false });
    expect(result.current.across).toBe(3);
  });

  it("a click stays until the next turn begins", () => {
    const { result, rerender } = play();
    act(() => result.current.turnTo(4));
    rerender({ board: turn(1, 2), choosing: false });
    expect(result.current.across).toBe(4);
    rerender({ board: turn(2, 3), choosing: false });
    expect(result.current.across).toBe(3);
  });

  it("never by itself while you choose: once you have chosen", () => {
    const { result, rerender } = play();
    rerender({ board: turn(2, 3), choosing: true });
    expect(result.current.across).toBe(2);
    rerender({ board: turn(2, 3), choosing: false });
    expect(result.current.across).toBe(3);
  });
});
