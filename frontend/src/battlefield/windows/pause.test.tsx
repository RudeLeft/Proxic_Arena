// @vitest-environment jsdom

// The pause's clock draws the screen again only when it shows something new:
// a second on the act button, the look's first moment, the away window's.

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PAUSE_SETTLE_MS, usePauseLook } from "./pause";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});
afterEach(() => vi.useRealTimers());

const pass = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

function paused(over: { back?: boolean; awayAt?: number } = {}) {
  const seat = { key: 1, since: 0, awayAt: 600_000, back: false, ...over };
  let draws = 0;
  const hook = renderHook(
    ({ at }) => {
      draws += 1;
      return usePauseLook({ 2: at }, null, 1, () => "Bob");
    },
    { initialProps: { at: seat } },
  );
  return { hook, seat, draws: () => draws };
}

it("draws once a second while somebody is dropped, and the clock is right each time", () => {
  const { hook, draws } = paused();
  pass(PAUSE_SETTLE_MS);
  expect(hook.result.current.shown).toBe(true);
  pass(3_000 - PAUSE_SETTLE_MS);
  const before = draws();
  for (let second = 4; second <= 13; second++) {
    pass(1_000);
    expect(Math.floor(hook.result.current.now / 1000)).toBe(second);
  }
  // React may look once more at a state that did not change; never four times a second.
  expect(draws() - before).toBeLessThanOrEqual(20);
});

it("reaches the away time on the moment, between two seconds too", () => {
  const { hook } = paused({ awayAt: 10_500 });
  pass(10_250);
  expect(hook.result.current.now).toBeLessThan(10_500);
  pass(250);
  expect(hook.result.current.now).toBeGreaterThanOrEqual(10_500);
});

it("rests while they catch up, and counts again if they drop again", () => {
  const { hook, seat, draws } = paused();
  pass(5_000);
  hook.rerender({ at: { ...seat, back: true } });
  pass(1_000);
  const before = draws();
  pass(10_000);
  expect(draws() - before).toBeLessThanOrEqual(1);
  hook.rerender({ at: { ...seat, key: 2, since: 16_000, back: false } });
  pass(3_000);
  expect(hook.result.current.now).toBe(19_000);
});
