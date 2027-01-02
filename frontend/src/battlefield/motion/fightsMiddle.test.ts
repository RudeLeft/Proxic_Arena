import { describe, expect, it } from "vitest";
import { FIGHTS_MAX_MS, type CombatWave } from "./fights";
import { planMiddle, standing, type MiddlePlan, type Staged } from "./fightsMiddle";

/** Two others' combat, in the middle of the table (the owner's choice). */

const play = { x: 60, y: 0, w: 1500, h: 1080 };
type Combat = { a: string; by?: string[]; player?: number; deals?: Record<string, number> };

/** Seat 2 attacks seat 3: each attacker, who blocks it, and what it deals to whom. */
function plan(
  fights: Combat[],
  same: (id: string) => string = (id) => id,
  dead: string[] = [],
  between?: { left: number; right: number },
) {
  const wave: CombatWave = {
    key: "w",
    combat: "regular",
    fights: fights.map((f) => ({
      attacker: f.a,
      defender: { player: f.player ?? 3 },
      blockers: f.by ?? [],
    })),
    hits: fights.flatMap((f) => [
      ...Object.entries(f.deals ?? { [`player:${f.player ?? 3}`]: 1 }).map(([to, amount]) => ({
        source: f.a,
        target: to.startsWith("player:") ? { player: Number(to.slice(7)) } : { object: to },
        amount,
      })),
      ...(f.by ?? []).map((b) => ({ source: b, target: { object: f.a }, amount: 2 })),
    ]),
  };
  return planMiddle({
    wave,
    play,
    height: 1080,
    between,
    item: (id) => id,
    card: (id) => ({ seat: id.startsWith("a") ? 2 : 3, same: same(id), dies: dead.includes(id) }),
  })!;
}
const cards = (p: MiddlePlan) =>
  p.stage.filter((s): s is Staged & { what: { card: string; count: number } } => "card" in s.what);
const many = (n: number, more: Partial<Combat> = {}): Combat[] =>
  Array.from({ length: n }, (_, i) => ({ a: `a${i}`, ...more }));
/** When something stands on the stage, as shares of the whole. */
const shown = (s: Staged) => {
  const on = s.frames.filter((f) => f["opacity"] === 1).map((f) => f.offset as number);
  return [Math.min(...on), Math.max(...on)] as const;
};
const apart = (a: Staged["box"], b: Staged["box"]) =>
  a.x + a.w <= b.x + 0.01 ||
  b.x + b.w <= a.x + 0.01 ||
  a.y + a.h <= b.y + 0.01 ||
  b.y + b.h <= a.y + 0.01;

describe("two others' combat in the middle", () => {
  it("a blocked attacker meets its blockers, at the middle of the table, big enough to read", () => {
    const p = plan([{ a: "a1", by: ["b1", "b2"], deals: { b1: 1, b2: 1 } }], undefined, ["b1"]);
    const [attacker, one, two] = cards(p);
    expect([attacker, one, two].map((c) => c!.what.card)).toEqual(["a1", "b1", "b2"]);
    for (const c of [attacker, one, two]) expect(c!.box.w).toBe(230);
    expect((attacker!.box.x + two!.box.x + two!.box.w) / 2).toBeCloseTo(play.x + play.w / 2);
    expect(attacker!.box.x + attacker!.box.w).toBeLessThan(one!.box.x);
    // Each says whose it is and what it does.
    expect(p.stage.flatMap((s) => ("tag" in s.what ? [s.what] : []))).toEqual([
      { tag: 2, says: "Attacks" },
      { tag: 3, says: "Blocks" },
    ]);
    // Every blow has its number on the card it lands on.
    expect(p.fights[0]!.strikes.map((s) => [s.target, s.amount])).toEqual([
      ["a1", 4],
      ["b1", 1],
      ["b2", 1],
    ]);
  });

  it("more than 3 blockers overlap in the room of 3, each name showing", () => {
    const by = ["b1", "b2", "b3", "b4", "b5"];
    const stood = cards(plan([{ a: "a1", by, deals: { b1: 1 } }])).slice(1);
    expect(stood).toHaveLength(5);
    const width = stood[4]!.box.x + stood[4]!.box.w - stood[0]!.box.x;
    expect(width).toBeCloseTo(3 * 230 + 2 * 14);
  });

  it("everything not blocked hits once, together, with 1 total beside the face", () => {
    const p = plan([
      { a: "a1", by: ["b1"], deals: { b1: 3 } },
      ...many(9, { deals: { "player:3": 2 } }).map((f) => ({ ...f, a: `${f.a}x` })),
    ]);
    expect(p.fights).toHaveLength(2);
    expect(p.fights[1]!.strikes).toHaveLength(1);
    const blow = p.fights[1]!.strikes[0]!;
    expect(blow).toMatchObject({ target: "player:3", amount: 18 });
    const face = p.stage.find((s) => "face" in s.what)!;
    expect(face.what).toEqual({ face: 3 });
    expect(blow.numberAt!.x).toBeGreaterThan(face.box.x + face.box.w);
  });

  it("what tramples over its blockers hits with the rest", () => {
    const p = plan([{ a: "a1", by: ["b1"], deals: { b1: 1, "player:3": 4 } }, { a: "a2" }]);
    expect(p.fights.map((f) => f.strikes.map((s) => [s.target, s.amount]))).toEqual([
      [
        ["a1", 2],
        ["b1", 1],
      ],
      [["player:3", 5]],
    ]);
  });

  it("equal tokens stand as 1 card with how many they are", () => {
    const p = plan(many(9), () => "pest");
    expect(cards(p).map((c) => c.what.count)).toEqual([9]);
    expect(p.fights[0]!.strikes[0]!.amount).toBe(9);
  });

  it("each player attacked has a step of their own", () => {
    const p = plan([
      { a: "a1", player: 3 },
      { a: "a2", player: 4 },
    ]);
    expect(p.fights.map((f) => f.strikes[0]!.target)).toEqual(["player:3", "player:4"]);
    expect(p.fights[0]!.end).toBeLessThanOrEqual(p.fights[1]!.start);
  });

  it.each([1, 3, 5, 6, 12, 30])(
    "%i blocked attackers: never over 8 seconds, never touching",
    (n) => {
      const p = plan([
        ...many(n).map((f, i) => ({ ...f, by: [`b${i}`], deals: { [`b${i}`]: 1 } })),
        { a: "ax" },
      ]);
      expect(p.total).toBeLessThanOrEqual(FIGHTS_MAX_MS * 1.05);
      p.stage.forEach((a, i) =>
        p.stage.slice(i + 1).forEach((b) => {
          const [x, y] = [shown(a), shown(b)];
          if (x[0] >= y[1] || y[0] >= x[1]) return;
          expect(apart(a.box, b.box), `${a.key} and ${b.key}`).toBe(true);
        }),
      );
      for (const s of p.stage) {
        expect(s.box.x).toBeGreaterThanOrEqual(play.x);
        expect(s.box.x + s.box.w).toBeLessThanOrEqual(play.x + play.w);
        expect(s.box.y).toBeGreaterThan(100);
        expect(s.box.y + s.box.h).toBeLessThan(900);
      }
    },
  );

  it("the dead fall on the table together, as its light comes back", () => {
    const p = plan([{ a: "a1", by: ["b1"], deals: { b1: 3 } }, { a: "a2" }], undefined, ["b1"]);
    for (const f of p.fights) expect(f.shatterAt).toBeGreaterThan(p.fights[1]!.impact);
    for (const id of ["a1", "b1", "a2"]) expect(p.fighters.has(id)).toBe(true);
  });

  it("nothing dealt, or no combat: nothing stands in the middle", () => {
    const base = { play, height: 1080, item: (id: string) => id, card: () => null };
    expect(planMiddle({ ...base, wave: { key: "w", hits: [] } })).toBeNull();
    expect(
      planMiddle({ ...base, wave: { key: "w", hits: [], combat: "regular", fights: [] } }),
    ).toBeNull();
  });

  it("a crowd stands in rows, as big as it fits", () => {
    const area = { x: 0, y: 0, w: 820, h: 550 };
    const big = standing(2, area, 230);
    const crowd = standing(40, area, 230);
    expect(big[0]!.w).toBe(230);
    expect(crowd).toHaveLength(40);
    for (const b of crowd) {
      expect(b.x).toBeGreaterThanOrEqual(-0.01);
      expect(b.x + b.w).toBeLessThanOrEqual(820.01);
      expect(b.y + b.h).toBeLessThanOrEqual(550.01);
    }
  });

  it("with something on the stack, everything stands at its left, the numbers too", () => {
    const left = { left: 232, right: 957 };
    const all: Combat[] = [
      { a: "ax", by: ["b1", "b2", "b3"], deals: { b1: 1, "player:3": 2 } },
      ...many(5, { deals: { "player:3": 1 } }),
    ];
    const p = plan(all, undefined, [], left);
    for (const s of p.stage) {
      expect(s.box.x).toBeGreaterThanOrEqual(left.left);
      expect(s.box.x + s.box.w).toBeLessThanOrEqual(left.right);
    }
    const number = p.fights.at(-1)!.strikes[0]!.numberAt!;
    expect(number.x + 50).toBeLessThanOrEqual(left.right);
    for (const c of cards(p)) expect(c.box.w).toBeGreaterThanOrEqual(120);
  });
});
