// Waiting for the real thing (spec 0280 stage 3; docs/build-and-test/TESTING.md T2). A test never guesses
// how long something takes: it says what it waits for, and looks again until that is so.

import { setTimeout as beat } from "node:timers/promises";
import type { Page } from "@playwright/test";

/**
 * Looks every [everyMs] until [ok] says yes: true then, false once [ms] have passed (the caller says
 * what that means). [ok] may also act (answer a question, pay a cost) before it says "not yet". It
 * always looks once more after the time is up, so a slow last look is never a miss.
 */
export async function until(
  ok: () => boolean | Promise<boolean>,
  ms: number,
  everyMs = 100,
): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    const last = Date.now() >= end;
    if (await ok()) return true;
    if (last) return false;
    await beat(everyMs);
  }
}

/**
 * Until nothing on the page has moved for [rest] ms on end (at most [timeout] ms, then false). What
 * never ends is not motion: a breathing glow, or the act button's countdown ring, which runs for the
 * whole priority clock.
 */
export function motionOver(page: Page, timeout = 8_000, rest = 400): Promise<boolean> {
  let since: number | null = null;
  const moving = () =>
    page
      .evaluate(() =>
        document
          .getAnimations()
          .some(
            (a) =>
              a.playState === "running" &&
              (a as CSSAnimation).animationName !== "gs-coin-drain" &&
              a.effect?.getTiming().iterations !== Infinity,
          ),
      )
      .catch(() => true);
  return until(
    async () => {
      if (await moving()) {
        since = null;
        return false;
      }
      since ??= Date.now();
      return Date.now() - since >= rest;
    },
    timeout,
    50,
  );
}
