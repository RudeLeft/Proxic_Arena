// The bounded game loop (spec 0228, Phase 12 Decision 99).
//
// About forty game specs play a real game until the moment they test comes,
// inside a whole-game budget of 10-22 minutes. When the moment never came
// (a heading that changed, a card that stopped being offered) while the game
// itself played on, healthy, they waited the whole budget out: a CI machine
// lost 11-16 minutes, and the failure said only "expected true". watchGame
// (match-helpers.ts) already fails fast on a game that ended or stopped
// moving; match-loyalty's step bound (CI 50113861484) failed fast on one
// moment that did not follow its trigger in 90 s. This is that bound for
// every spec:
//
//   const watch = driveGame([host, guest], { budgetMs: 800_000, stepMs: 240_000, seen: () => st });
//   while (!st.done && watch.running()) {
//     await watch.check();
//     ...
//   }
//
// - running(): the old whole-game budget, unchanged (`Date.now() < deadline`).
// - check(): watchGame's check (ended, or not moved for stuckMs), and then the
//   step bound: what the spec has seen (`seen`) must change within stepMs of its last change -- its
//   trigger -- or of the loop's start. A spec with nothing to report is one
//   step: its moment must come within stepMs. It throws naming the step's
//   length, what was seen so far and the table, never later than stepMs.
//
// Each spec's stepMs is about three times the longest step measured in a real
// game on a local stack (spec 0228's runs), and at least 90 s (match-loyalty's
// bound); in a game that is not dealt (spec 0098), where the next moment may
// wait on a random draw, at least half the budget and five minutes (a first
// run with 3 min failed match-sacrifice, waiting on a second creature; another
// had a 199 s step where its first run had 90 s). PROXIC_E2E_CPU
// (ci/speed/ci-speed.mjs's slowed pages) stretches every bound by the same factor.
// The longest step a run took is written to the test's annotations ("longest
// step"), so the headroom is visible in any report. It never clicks anything:
// a passing run is unchanged.

import { setTimeout as beat } from "node:timers/promises";
import { test, type Page } from "@playwright/test";
import { watchGame } from "./match-helpers";

export type GameDriver = {
  /** True while the whole-game budget lasts (the old `Date.now() < deadline`). */
  running: () => boolean;
  /** Milliseconds since the loop started (the old `Date.now() - (deadline - budget)`). */
  elapsed: () => number;
  /** Throws when the game ended or stalled, or the spec's next moment is overdue. */
  check: () => Promise<void>;
};

export type DriveOptions = {
  /** The whole game's budget, ms (the old deadline). */
  budgetMs: number;
  /** The longest the spec's progress may stand still, ms. */
  stepMs: number;
  /** What the spec has seen so far: its progress, and the failure's account. */
  seen?: () => unknown;
  /** watchGame's: the game may end inside the loop. */
  allowEnd?: boolean;
  /** watchGame's: the table may stand still this long (default 120 s). */
  stuckMs?: number;
  /** The loop looks at the table at most this often, ms: check() waits out the rest. */
  everyMs?: number;
};

/** How much slower ci/speed/ci-speed.mjs made the pages (PROXIC_E2E_CPU), so how much longer a step may take. */
const slowdown = Math.max(1, Number(process.env.PROXIC_E2E_CPU ?? "1") || 1);
/** The spec's progress is read at most this often (a `seen` may read the page). */
const READ_EVERY_MS = 2_000;

const text = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));

export function driveGame(pages: Page[], options: DriveOptions): GameDriver {
  const seen = options.seen ?? (() => "");
  const stepMs = options.stepMs * slowdown;
  const watch = watchGame(pages, seen, {
    ...(options.allowEnd === undefined ? {} : { allowEnd: options.allowEnd }),
    ...(options.stuckMs === undefined ? {} : { stuckMs: options.stuckMs * slowdown }),
  });
  const started = Date.now();
  let last: string | undefined;
  let since = started;
  let readAt = 0;
  let longest = 0;
  let lookedAt = 0;
  const annotation = { type: "longest step", description: "" };
  test.info().annotations.push(annotation);
  const note = (ms: number) => {
    if (ms <= longest) return;
    longest = ms;
    annotation.description = `${Math.round(ms / 1000)} s of ${Math.round(stepMs / 1000)} s allowed`;
  };
  const sofar = async () => {
    const value = text(await seen());
    return value ? `; seen so far: ${value}` : "";
  };
  return {
    running: () => Date.now() < started + options.budgetMs,
    elapsed: () => Date.now() - started,
    async check() {
      const early = lookedAt + (options.everyMs ?? 0) - Date.now();
      if (early > 0) await beat(early);
      lookedAt = Date.now();
      await watch.check();
      const now = Date.now();
      if (now - readAt >= READ_EVERY_MS) {
        readAt = now;
        const value = text(await seen());
        if (value !== last) {
          if (last !== undefined) note(now - since);
          last = value;
          since = now;
        }
      }
      note(now - since);
      if (now - since > stepMs) {
        throw new Error(
          `the test's next moment did not come within ${Math.round(stepMs / 1000)} s ` +
            `(it last moved ${Math.round((since - started) / 1000)} s into the game)${await sofar()}` +
            // Spec 0276: what each page showed then (CI 50581552713's stall said only "0 s in").
            `; the table: ${watch.table()}`,
        );
      }
    },
  };
}
