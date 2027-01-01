// The page's arrivals fit the worker's allowances.
//
// The worker holds an unanswered stack object ARRIVE + REST ms
// (forge-worker StackRests: ARRIVE_SPELL_MS, ARRIVE_ABILITY_MS), so each
// seat's ring runs at least REST_MS after its card lands. That holds only
// while the page's slowest arrival fits the allowance: the other player's
// spell (flip, face-up hold, flight) and a trigger's rise. The table's pace
// scales those; this test runs against it.

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LANDED_FADE_MS, RISE_MS, SPELL_WAIT_MS, STACK_IN_MS } from "../motion/boardTimes";
import { BALL_MS } from "./manaBalls";
import { PACE, paced } from "../motion/motion";
import { FIGHTS_FADE_MS, FIGHTS_FASTEST, FIGHTS_MAX_MS, rawLength } from "../motion/fights";
import { FLIP_MS, FLY_MS, HOLD_MS, DECIDE_MS } from "./castingTimes";
import { THEIR_SPELL_HOLD_MS } from "../GameScreen";

/** The worker's own constants, read from its source: one number, two languages. */
function worker(name: string, file = "StackRests"): number {
  const source = readFileSync(
    resolve(
      process.cwd(),
      "../forge-worker/src/main/java/net/barnflix/proxic/worker/game/run/" + `${file}.java`,
    ),
    "utf8",
  );
  const m = new RegExp(`static final long ${name} = (\\d+);`).exec(source);
  if (!m) throw new Error(`${file}.${name} not found`);
  return Number(m[1]);
}

describe("the game waits as long as the attacks take", () => {
  it("the worker's times are the page's", () => {
    expect(worker("BLOCKED_MS", "FightShow")).toBe(rawLength(true, true));
    expect(worker("CARRIED_MS", "FightShow")).toBe(rawLength(true, true, true));
    expect(worker("UNBLOCKED_MS", "FightShow")).toBe(rawLength(false, true));
    expect(worker("FIGHTS_MAX_MS", "FightShow")).toBe(FIGHTS_MAX_MS);
    expect(worker("FASTEST_PERCENT", "FightShow")).toBe(FIGHTS_FASTEST * 100);
    expect(worker("LEAD_MS", "FightShow")).toBeGreaterThan(FIGHTS_FADE_MS);
  });
});

describe("the page's arrivals fit the worker's allowances", () => {
  it("the worker's numbers are the owner's", () => {
    expect(worker("REST_MS")).toBe(2500);
    expect(worker("REST_NEXT_MS")).toBe(800);
    expect(worker("ARRIVE_SPELL_MS")).toBe(3400);
    expect(worker("ARRIVE_ABILITY_MS")).toBe(700);
  });

  // The owner's choice: the caster's mana balls land before the
  // other player's card turns over, and the stack card fades in after the
  // flight -- both are in the arrival (measured 2495-2553 ms in the real game).
  const theirArrival = BALL_MS + FLIP_MS + HOLD_MS + FLY_MS + LANDED_FADE_MS;

  it("the other player's spell reaches the stack within ARRIVE_SPELL_MS", () => {
    // The movements in it are paced (1.25x); the face-up hold is a wait.
    expect(PACE).toBe(1.25);
    expect(theirArrival).toBe(paced(620) + paced(420) + 650 + paced(560) + paced(176));
    expect(theirArrival).toBeLessThanOrEqual(worker("ARRIVE_SPELL_MS"));
    // The owner's choice, to wait a little longer: a slow CI runner's card
    // arrived at 3150.7 ms against the paper 2870, so the allowance keeps 530
    // ms spare over the paper arrival (was 230).
    expect(theirArrival).toBe(2870);
    expect(worker("ARRIVE_SPELL_MS") - theirArrival).toBe(530);
    // ...and even were the hold paced too (the worst case 0105 first sized 3100 for).
    expect(theirArrival - HOLD_MS + paced(HOLD_MS)).toBeLessThanOrEqual(worker("ARRIVE_SPELL_MS"));
    // A hidden card: it waits DECIDE_MS, then flies.
    expect(DECIDE_MS + FLY_MS).toBeLessThanOrEqual(worker("ARRIVE_SPELL_MS"));
  });

  it("a trigger or ability reaches the stack within ARRIVE_ABILITY_MS", () => {
    expect(RISE_MS).toBeLessThanOrEqual(worker("ARRIVE_ABILITY_MS"));
    expect(STACK_IN_MS).toBeLessThanOrEqual(worker("ARRIVE_ABILITY_MS"));
  });

  it("the other player's hold covers the flight it holds for", () => {
    expect(THEIR_SPELL_HOLD_MS).toBeGreaterThanOrEqual(FLIP_MS + HOLD_MS + FLY_MS);
  });

  it("the cascade trigger's safety wait outlasts the longest rest", () => {
    expect(SPELL_WAIT_MS).toBeGreaterThan(worker("ARRIVE_SPELL_MS") + worker("REST_MS"));
    // ...with room for a slow board (6500 over 5900).
    expect(SPELL_WAIT_MS - worker("ARRIVE_SPELL_MS") - worker("REST_MS")).toBeGreaterThanOrEqual(
      500,
    );
  });
});
