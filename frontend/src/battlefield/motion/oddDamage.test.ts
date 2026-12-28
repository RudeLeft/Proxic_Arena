// Damage and life at their odd edges: a blow with no wait before it, a
// very large life change, damage that takes no life, and one creature
// blocking two attackers. Pure: the frames, the steps and the plan.

import { describe, expect, it } from "vitest";
import type { Box } from "../board/layoutTypes";
import { fighterFrames, planFights, type CombatWave, type Stand } from "./fights";
import { changeSteps, lifeSteps, planChanges } from "./lifeTicks";
import { regenShieldMarks, silverShieldMarks } from "./survive";

const box = (x: number, y: number): Box => ({ x, y, w: 100, h: 140, scale: 1, rotation: 0, z: 1 });

describe("a shield over a card that is hit", () => {
  // A browser refuses frames whose places go backwards, and the page falls over (Pyroclasm).
  it.each([0, 40, 75, 150, 300, 475])("its frames run forward for a blow at %i ms", (delay) => {
    for (const mark of [
      ...silverShieldMarks("k", box(0, 0), delay, "card:1"),
      ...regenShieldMarks("k", box(0, 0), delay, "card:1"),
    ]) {
      const places = mark.frames.flatMap((f) => (f.offset == null ? [] : [Number(f.offset)]));
      expect(places).toEqual([...places].sort((a, b) => a - b));
    }
  });
});

describe("a life change", () => {
  it("of a million plays in a few steps and adds up", () => {
    const steps = changeSteps(planChanges([{ player: 1, kind: "gain", amount: 1_000_003 }], 0));
    expect(steps.length).toBeLessThanOrEqual(100);
    expect(steps.reduce((n, s) => n + s.amount, 0)).toBe(1_000_003);
    expect(steps.every((s) => Number.isInteger(s.amount) && s.amount > 0)).toBe(true);
  });
  it("of 20 still steps a point at a time", () => {
    const steps = changeSteps(planChanges([{ player: 1, kind: "loss", amount: 20 }], 0));
    expect(steps.map((s) => s.amount)).toEqual(Array.from({ length: 20 }, () => -1));
  });
});

const plan = (stands: Record<string, Stand>, wave: Omit<CombatWave, "key" | "combat">) =>
  planFights({
    wave: { key: "damage:9", combat: "regular", ...wave },
    at: (id) => stands[id] ?? null,
    life: () => ({ x: 1750, y: 120 }),
    lifeR: 27,
    viewerSeat: 1,
  })!;

describe("combat damage that takes no life (Platinum Emperion)", () => {
  const hit = plan(
    { "card:1": { box: box(200, 300), item: "card:1" } },
    {
      hits: [{ source: "card:1", target: { player: 2 }, amount: 5 }],
      fights: [{ attacker: "card:1", defender: { player: 2 }, blockers: [] }],
    },
  );
  it("steps no life on the plate", () => {
    expect(lifeSteps(hit, 0, [])).toEqual([]);
  });
  it("steps only what the game says was lost", () => {
    const lost = lifeSteps(hit, 0, [{ player: 2, kind: "damage", amount: 2, combat: true }]);
    expect(lost.map((s) => s.amount)).toEqual([-2]);
  });
});

describe("one creature blocks two attackers", () => {
  const stands: Record<string, Stand> = {
    "card:1": { box: box(200, 300), item: "card:1" },
    "card:2": { box: box(420, 300), item: "card:2" },
    "card:9": { box: box(310, 600), item: "card:9" },
  };
  const two = plan(stands, {
    hits: [
      { source: "card:1", target: { object: "card:9" }, amount: 2 },
      { source: "card:2", target: { object: "card:9" }, amount: 2 },
      { source: "card:9", target: { object: "card:1" }, amount: 3 },
      { source: "card:9", target: { object: "card:2" }, amount: 3 },
    ],
    gains: [{ player: 1, amount: 6, source: "card:9" }],
    fights: ["card:1", "card:2"].map((attacker) => ({
      attacker,
      defender: { player: 1 },
      blockers: ["card:9"],
    })),
  });
  it("each attacker is seen being hit, and hits it", () => {
    expect(two.fights.map((f) => f.strikes.map((s) => `${s.target}:${s.amount}`).sort())).toEqual([
      ["card:1:3", "card:9:2"],
      ["card:2:3", "card:9:2"],
    ]);
  });
  it("its lifelink counts once", () => {
    expect(two.fights.flatMap((f) => f.gains).map((g) => g.amount)).toEqual([6]);
  });
  it("it fights in both, and leaves after the last", () => {
    expect(two.fighters.get("card:9")).toBe(1);
    const frames = fighterFrames(two, "card:9", stands["card:9"]!.box, true);
    const second = two.fights[1]!;
    const moving = frames.filter(
      (f) =>
        Number(f.offset) * two.total > second.start &&
        Number(f.offset) * two.total < second.end &&
        !String(f.transform).startsWith("translate(0px, 0px)"),
    );
    expect(moving.length).toBeGreaterThan(0);
    const places = frames.map((f) => Number(f.offset));
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
});
