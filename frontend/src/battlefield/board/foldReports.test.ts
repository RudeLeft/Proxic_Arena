// @vitest-environment jsdom

// Reports in a game of 3 or 4: one about the others stands 6 seconds, then waits behind the
// Reports button; one about you, your cards or your life stays until you close it.

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SnapshotReveal } from "../../match/board";
import { aboutMe, REPORT_STANDS_MS, useFoldedReports } from "./foldReports";
import { reportsOf } from "./reports";

beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] }));
afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  vi.useRealTimers();
});

const report = (key: string, said: string, seat = 2): SnapshotReveal => ({
  key,
  title: said,
  said,
  by: 2,
  source: "Shock",
  cards: [{ id: key, seat, name: "Bear" } as never],
});
const theirs = report("a", "Rook destroyed Wren's Bear.");
const mine = report("b", "Rook's Shock dealt 2 damage to you.");
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const keys = (r: SnapshotReveal | null) => (r ? reportsOf(r).map((x) => x.key) : []);
const play = (open: SnapshotReveal | null, me: number | undefined) =>
  renderHook(({ open, me }) => useFoldedReports(open, me), {
    initialProps: { open, me },
  });

describe("what a report is about", () => {
  it("you: said to you, or showing your card", () => {
    expect(aboutMe(theirs, 1)).toBe(false);
    expect(aboutMe(mine, 1)).toBe(true);
    expect(aboutMe(report("c", "Rook exiled Bear.", 1), 1)).toBe(true);
    // A card's name that only starts like the word is not you.
    expect(aboutMe(report("d", "Rook cast Young Wolf."), 1)).toBe(false);
  });
});

describe("a report about the others", () => {
  it("stands its time, folds into the button, and a click opens it and folds it again", () => {
    const { result } = play(theirs, 1);
    wait(REPORT_STANDS_MS - 100);
    expect(keys(result.current.shown)).toEqual(["a"]);
    wait(200);
    expect(result.current.shown).toBeNull();
    expect(result.current.count).toBe(1);
    act(() => result.current.toggle());
    expect(keys(result.current.shown)).toEqual(["a"]);
    act(() => result.current.toggle());
    expect(result.current.shown).toBeNull();
  });

  it("leaves the one about you standing", () => {
    const { result } = play({ ...mine, gathered: [theirs] }, 1);
    wait(REPORT_STANDS_MS * 3);
    expect(keys(result.current.shown)).toEqual(["b"]);
    expect(result.current.count).toBe(1);
  });

  it("gives a new one its own time", () => {
    const { result, rerender } = play(theirs, 1);
    wait(REPORT_STANDS_MS - 1000);
    const next = report("n", "Wren drew a card.");
    rerender({ open: { ...next, gathered: [theirs] }, me: 1 });
    wait(1100);
    expect(keys(result.current.shown)).toEqual(["n"]);
    wait(REPORT_STANDS_MS);
    expect(result.current.count).toBe(2);
  });

  it("stays while the pointer is on the column", () => {
    const rows = document.createElement("div");
    rows.className = "gs-report-rows";
    document.body.append(rows);
    const over = vi.spyOn(document, "querySelector").mockReturnValue(rows);
    const { result } = play(theirs, 1);
    wait(REPORT_STANDS_MS * 2);
    expect(keys(result.current.shown)).toEqual(["a"]);
    over.mockRestore();
    wait(1100);
    expect(result.current.shown).toBeNull();
  });
});

it("a game for 2 folds nothing", () => {
  const { result } = play(theirs, undefined);
  wait(REPORT_STANDS_MS * 5);
  expect(keys(result.current.shown)).toEqual(["a"]);
  expect(result.current.count).toBe(0);
});
