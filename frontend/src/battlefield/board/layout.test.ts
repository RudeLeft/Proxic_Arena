// Tier 1 of BATTLEFIELD_RENDERING.md §6: the layout maths, proved before
// a pixel exists. PHASE_07 §7.42's properties, across viewports × card
// counts × both seats, plus every 2026-10-20 layout decision (§7.52a) and
// spec 0040's lines.

import { describe, expect, it } from "vitest";
import {
  FAN_EXTRA,
  GROW_SHOW,
  HAND_ORIGIN,
  SIZE_STEPS,
  LAND_GAP,
  OPPONENT_HAND_ORIGIN,
  TAPPED_ORIGIN,
  TAB_W,
  tabAt,
  tabRoom,
  FIGHT_GAP,
  SHOW_MIN,
  TAPPED_TILT,
} from "./sizes";
import { regionRank, kindOf, inCombat } from "./membership";
import { tiltOverhang } from "./lines";
import { geometry } from "./geometry";
import { landAnchor } from "./landRow";
import { layout } from "./layout";
import { type Box, type LayoutCard, type LayoutInput, type Viewport } from "./layoutTypes";
import { syntheticBoard } from "../dev/fixture";
import { SCENARIO_NAMES, scenarioBoard } from "../dev/scenarios";

const VIEWPORTS: Viewport[] = [
  // AGENTS UI-006 (owner 2026-10-30): the supported screen is 1920x1080,
  // full screen and in a browser window; bigger screens work by design.
  { width: 1920, height: 1080 },
  { width: 1920, height: 947 }, // 1080p with browser chrome
  { width: 2560, height: 1440 },
  { width: 3440, height: 1440 }, // ultrawide
  { width: 3840, height: 2160 },
];
const COUNTS = [0, 1, 8, 9, 23, 31, 60];
const EPS = 1e-6;

let nextId = 1;
function card(over: Partial<LayoutCard> & { seat: number }): LayoutCard {
  return {
    id: `card:${nextId++}`,
    name: "Grizzly Bears",
    kind: "creature",
    types: "Creature — Bear",
    tapped: false,
    attacking: false,
    blocking: false,
    sick: false,
    faceDown: false,
    known: true,
    power: 2,
    toughness: 2,
    keywords: [],
    counters: [],
    attachedTo: null,
    ...over,
  };
}

/** n distinct (never-piling) permanents of one kind for a seat; every
 * `tappedEvery`-th one tapped (0 = none). */
function many(
  n: number,
  seat: number,
  kind: "creature" | "land" | "other",
  tappedEvery = 0,
): LayoutCard[] {
  return Array.from({ length: n }, (_, i) =>
    card({
      seat,
      kind,
      tapped: tappedEvery > 0 && i % tappedEvery === 0,
      name: `${kind} ${i}`,
      types: kind === "land" ? "Land" : kind === "creature" ? "Creature — Test" : "Artifact",
      power: kind === "creature" ? 2 : null,
      toughness: kind === "creature" ? 2 : null,
    }),
  );
}

function board(n: number, seat = 1): LayoutInput {
  return {
    viewerSeat: seat,
    hand: [],
    battlefield: [
      ...many(n, 1, "creature", 3),
      ...many(n, 1, "land", 2),
      ...many(n, 1, "other", 4),
      ...many(n, 2, "creature", 3),
      ...many(n, 2, "land", 2),
      ...many(n, 2, "other", 4),
    ],
  };
}

const right = (b: Box) => b.x + b.w;
/** The card's outline as drawn: a tilted card reaches past its box. */
const reach = (b: Box) =>
  b.rotation === TAPPED_TILT ? tiltOverhang(b.w, b.h) : { left: 0, right: 0 };
/** A box's place and size, not its drawing order (which counts every line of the side). */
const placeOf = (b: Box) => ({ ...b, z: 0 });
/** Each line, by id. */
const linesOf = (out: ReturnType<typeof layout>) => new Map(out.lines.map((l) => [l.id, l]));

describe("geometry", () => {
  it("keeps the contract's card, and a full-size line is one of its rows (§2 Verification)", () => {
    const g = geometry({ width: 1920, height: 1080 });
    // The contract's measured card at 1080: 97.5 x 136.5.
    expect(g.cardW).toBeCloseTo(97.5, 0);
    expect(g.cardH).toBeCloseTo(136.5, 0);
    expect(g.lineH).toBeCloseTo(0.1333 * 1080, 6);
    // The opponent's band is where the contract's three rows were, reaching
    // on (spec 0059) to LAND_GAP from their hand: 4 px at 1080.
    expect(g.halves.opponent.y).toBeCloseTo(1080 - g.handTop + 4, 6);
    expect(g.halves.opponent.y).toBeLessThan(0.0964 * 1080);
    expect(g.halves.opponent.y + g.halves.opponent.h).toBeCloseTo((0.3642 + 0.1333) * 1080, 6);
    // And the rail starts where the lines stop.
    expect(g.rail.x).toBeCloseTo(0.8529 * 1920, 1);
    expect(g.halves.viewer.w).toBeCloseTo(g.rail.x, 6);
  });

  it("mirrors the viewer's band about the middle", () => {
    for (const vp of VIEWPORTS) {
      const g = geometry(vp);
      expect(g.halves.viewer.h).toBeCloseTo(g.halves.opponent.h, 6);
      expect(g.halves.viewer.y + g.halves.viewer.h).toBeCloseTo(vp.height - g.halves.opponent.y, 6);
    }
  });

  it("stretches lines on a wide window and keeps the rail's width to the height (§7.52a L1, L2)", () => {
    const normal = geometry({ width: 2560, height: 1440 });
    const wide = geometry({ width: 3440, height: 1440 });
    expect(wide.cardW).toBeCloseTo(normal.cardW, 9);
    expect(wide.rail.w).toBeCloseTo(normal.rail.w, 9);
    expect(wide.halves.viewer.w).toBeGreaterThan(normal.halves.viewer.w * 1.3);
  });
});

describe("§7.42 properties, across viewports × counts × both seats", () => {
  for (const vp of VIEWPORTS) {
    for (const n of COUNTS) {
      for (const seat of [1, 2]) {
        it(`${vp.width}x${vp.height}, ${n} per kind, seat ${seat}`, () => {
          const input = board(n, seat);
          const out = layout(input, vp);
          const g = out.geometry;

          // Every permanent is placed, nothing twice.
          expect(out.boxes.size).toBe(input.battlefield.length);

          // Deterministic.
          const again = layout(input, vp);
          expect([...again.boxes.entries()]).toEqual([...out.boxes.entries()]);

          const lines = linesOf(out);
          for (const c of input.battlefield) {
            const b = out.boxes.get(c.id)!;
            const row = lines.get(out.rowOf.get(c.id)!)!.rect;
            // The right side of the table: own cards below the middle.
            const mine = c.seat === seat;
            expect(mine ? b.y >= vp.height / 2 : b.y + b.h <= vp.height / 2).toBe(true);
            // No card escapes its line (§7.42), nor runs into the rail.
            // Tilt included: a tapped card's drawn outline stays in its line.
            const r = reach(b);
            expect(b.x - r.left).toBeGreaterThanOrEqual(row.x - EPS);
            expect(right(b) + r.right).toBeLessThanOrEqual(row.x + row.w + EPS);
            expect(right(b) + r.right).toBeLessThanOrEqual(g.rail.x + EPS);
            expect(b.y).toBeGreaterThanOrEqual(row.y - EPS);
            expect(b.y + b.h).toBeLessThanOrEqual(row.y + row.h + EPS);
            // Never smaller than the smallest size, spec 0150's Compact 75% (SIZE_STEPS).
            expect(b.scale).toBeGreaterThanOrEqual(Math.min(...SIZE_STEPS) - EPS);
          }

          // Within a line: left to right, later on top, and never closer
          // than the minimum sliver unless reported overcrowded.
          const byRow = new Map<string, Box[]>();
          for (const s of out.slots) byRow.set(s.row, [...(byRow.get(s.row) ?? []), s.box]);
          for (const [rowId, list] of byRow) {
            const sorted = [...list].sort((a, b) => a.x - b.x);
            for (let i = 1; i < sorted.length; i++) {
              const prev = sorted[i - 1]!;
              const cur = sorted[i]!;
              expect(cur.z).toBeGreaterThan(prev.z);
              const exposed = cur.x - prev.x;
              const group = rowId.startsWith("viewer") ? "viewer" : "opponent";
              const crowded = out.overcrowded.some((k) => k.startsWith(group));
              // (Spec 0258 item 24, Decision 123: a land row's tapped group may
              // overlap itself at the row's far left, an edge of each showing.)
              const tappedLands =
                rowId.includes("land") && prev.rotation !== 0 && cur.rotation !== 0;
              const least = tappedLands ? 0.05 : 0.33;
              if (!crowded) expect(exposed).toBeGreaterThanOrEqual(least * prev.w - EPS);
              // The minimum hit region, crowded or not: something of every
              // card stays clickable.
              expect(exposed).toBeGreaterThan(0);
            }
          }
        });
      }
    }
  }
});

describe("mirror symmetry within a viewer (§7.8)", () => {
  it("a board mirrored across the seats is laid out mirrored", () => {
    for (const vp of VIEWPORTS) {
      // The same permanents for both seats, in the same order.
      const mine = many(9, 1, "creature").concat(many(5, 1, "land"), many(3, 1, "other"));
      const theirs = mine.map((c) => ({ ...c, id: `${c.id}-o`, seat: 2 }));
      const out = layout({ viewerSeat: 1, hand: [], battlefield: [...mine, ...theirs] }, vp);
      for (const c of mine) {
        const a = out.boxes.get(c.id)!;
        const b = out.boxes.get(`${c.id}-o`)!;
        expect(a.x).toBeCloseTo(b.x, 6);
        expect(a.y + a.h).toBeCloseTo(vp.height - b.y, 6);
      }
    }
  });
});

describe("continuity (§7.42 as amended: PHASE 7 AMENDMENT 2)", () => {
  /** The kind groups (side + kind) in which some card changed lines, and
   * every group of a side that changed size (spec 0040). */
  function hopped(
    input: LayoutInput,
    a: ReturnType<typeof layout>,
    b: ReturnType<typeof layout>,
  ): Set<string> {
    const groups = new Set<string>();
    for (const c of input.battlefield) {
      const side = c.seat === input.viewerSeat ? "viewer" : "opponent";
      if (a.rowOf.get(c.id) !== b.rowOf.get(c.id) || a.scales[side] !== b.scales[side]) {
        groups.add(`${c.seat}:${c.kind}`);
      }
    }
    // Spec 0093 Amendment 1: a land line that carries on right of the spot
    // re-splits when its left stretch holds one land more or fewer -- the
    // same capacity point within one line (today's code does it too, on a
    // board of lands alone). Spec 0150 lays the lands as with no others, so
    // these boards now reach it: that land group is exempt, nothing else.
    const rightOfSpot = (out: ReturnType<typeof layout>, c: LayoutCard) =>
      out.boxes.get(c.id)!.x > landAnchor(out.geometry);
    for (const c of input.battlefield) {
      if (c.kind === "land" && rightOfSpot(a, c) !== rightOfSpot(b, c))
        groups.add(`${c.seat}:${c.kind}`);
    }
    // Spec 0150: the others' overflow shares the creatures' last row, so
    // when the creatures change rows the overflow's stretch changes with them.
    for (const c of input.battlefield) {
      if (c.kind === "other" && groups.has(`${c.seat}:creature`)) groups.add(`${c.seat}:other`);
    }
    return groups;
  }

  function assertSmooth(
    input: LayoutInput,
    a: ReturnType<typeof layout>,
    b: ReturnType<typeof layout>,
    dy: number,
  ) {
    const skip = hopped(input, a, b);
    for (const c of input.battlefield) {
      // At a capacity point one card changes lines and its line-mates
      // re-centre by half a card: that group is exempt, nothing else.
      if (skip.has(`${c.seat}:${c.kind}`)) continue;
      // Spec 0256: one more of the others up a line leaves the creatures beside
      // it less room, and the tapped lands beside the rest more.
      if (skip.has(`${c.seat}:other`) && (c.kind === "creature" || c.tapped)) continue;
      const ba = a.boxes.get(c.id)!;
      const bb = b.boxes.get(c.id)!;
      expect(Math.abs(ba.x - bb.x)).toBeLessThan(6);
      expect(Math.abs(ba.y - bb.y)).toBeLessThan(dy);
    }
  }

  it("a 1px resize moves no card more than a few px, except where a card changed lines", () => {
    let hops = 0;
    for (const n of [1, 8, 9, 23, 31]) {
      for (const height of [947, 1080]) {
        for (let width = 1920; width <= 2600; width += 37) {
          const input = board(n);
          const a = layout(input, { width, height });
          const wider = layout(input, { width: width + 1, height });
          const taller = layout(input, { width, height: height + 1 });
          hops += hopped(input, a, wider).size + hopped(input, a, taller).size;
          assertSmooth(input, a, wider, 1);
          assertSmooth(input, a, taller, 2);
        }
      }
    }
    // The exemption is for a rare event, not a loophole.
    expect(hops).toBeLessThan(20);
  });
});

describe("lines (spec 0040, replacing §7.52a L3, L4)", () => {
  const vp = { width: 1920, height: 1080 };

  it("creature before land before other", () => {
    const arbor = card({
      seat: 1,
      name: "Dryad Arbor",
      kind: "creature",
      types: "Land Creature — Forest Dryad",
    });
    const saga = card({
      seat: 1,
      name: "Urza's Saga",
      kind: "land",
      types: "Enchantment Land — Urza's Saga",
      power: null,
      toughness: null,
    });
    const citadel = card({
      seat: 1,
      name: "Darksteel Citadel",
      kind: "land",
      types: "Artifact Land",
      power: null,
      toughness: null,
    });
    const ravager = card({
      seat: 1,
      name: "Arcbound Ravager",
      kind: "creature",
      types: "Artifact Creature — Beast",
    });
    const karn = card({
      seat: 1,
      name: "Karn Liberated",
      kind: "other",
      types: "Legendary Planeswalker — Karn",
      power: null,
      toughness: null,
    });
    const hidden = card({ seat: 2, name: "Face-down", kind: "unknown", types: "", known: false });
    const out = layout(
      { viewerSeat: 1, hand: [], battlefield: [arbor, saga, citadel, ravager, karn, hidden] },
      vp,
    );
    expect(out.rowOf.get(arbor.id)).toBe("viewer:creature-1");
    expect(out.rowOf.get(ravager.id)).toBe("viewer:creature-1");
    expect(out.rowOf.get(saga.id)).toBe("viewer:land-1");
    expect(out.rowOf.get(citadel.id)).toBe("viewer:land-1");
    expect(out.rowOf.get(karn.id)).toBe("viewer:other-1");
    // An unrecognised kind falls back to the noncreature line, never vanishes (§7.10).
    expect(out.rowOf.get(hidden.id)).toBe("opponent:other-1");
  });

  it("a permanent that changes type moves lines at once (§7.11, P7-D)", () => {
    // A creature-land animates, then stops; an Equipment that was a
    // creature (reconfigure) stops being one. Same card, same id: the next
    // layout puts it in the line its new type says, and nothing else moves lines.
    const land = card({
      seat: 1,
      name: "Mutavault",
      kind: "land",
      types: "Land",
      power: null,
      toughness: null,
    });
    const rabbit = card({
      seat: 1,
      name: "Rabbit Battery",
      kind: "creature",
      types: "Artifact Creature — Equipment Rabbit",
    });
    const bear = card({ seat: 1 });
    const at = (battlefield: LayoutCard[]) =>
      layout({ viewerSeat: 1, hand: [], battlefield }, vp).rowOf;

    const before = at([land, rabbit, bear]);
    expect(before.get(land.id)).toBe("viewer:land-1");
    expect(before.get(rabbit.id)).toBe("viewer:creature-1");

    const animated = {
      ...land,
      kind: "creature",
      types: "Land Creature — All",
      power: 2,
      toughness: 2,
    };
    const attached = {
      ...rabbit,
      kind: "other",
      types: "Artifact — Equipment Rabbit",
      power: null,
      toughness: null,
    };
    const after = at([animated, attached, bear]);
    expect(after.get(land.id)).toBe("viewer:creature-1");
    expect(after.get(rabbit.id)).toBe("viewer:other-1");
    expect(after.get(bear.id)).toBe(before.get(bear.id));

    // And back, the moment it stops.
    expect(at([land, rabbit, bear]).get(land.id)).toBe("viewer:land-1");
  });

  it("F-0040-A: no line ever holds two kinds, on every named board and seeded boards up to 200", () => {
    const boards = [
      ...SCENARIO_NAMES.map((n) => scenarioBoard(n)!),
      ...[12, 40, 90, 200].map((n) => syntheticBoard(n, 30, n)),
    ];
    for (const viewport of VIEWPORTS) {
      for (const board of boards) {
        const out = layout(board, viewport);
        const byId = new Map(board.battlefield.map((c) => [c.id, c]));
        const lines = linesOf(out);
        for (const slot of out.slots) {
          const line = lines.get(slot.row)!;
          for (const id of slot.ids) expect(kindOf(byId.get(id)!)).toBe(line.kind);
        }
        // From the middle outward: creatures, then lands at the edge. Spec
        // 0150 (owner 2026-12-04): the rest stand on the land line at the edge
        // (other-1), else (other-2 on) no nearer the middle than the
        // creatures' last row -- on it only when they share it -- never
        // further out than the lands.
        for (const side of ["viewer", "opponent"] as const) {
          const mid = viewport.height / 2;
          const distance = (pick: (l: (typeof out.lines)[number]) => boolean) =>
            out.lines
              .filter((l) => l.side === side && pick(l))
              .map((l) => Math.abs(l.rect.y + l.rect.h / 2 - mid));
          const creature = distance((l) => l.kind === "creature");
          const land = distance((l) => l.kind === "land");
          const atLands = distance((l) => l.id === `${side}:other-1`);
          const middle = out.lines.filter(
            (l) => l.side === side && l.kind === "other" && l.id !== `${side}:other-1`,
          );
          if (land.length && creature.length) {
            expect(Math.min(...land)).toBeGreaterThan(Math.max(...creature));
          }
          for (const d of atLands) expect(d).toBeCloseTo(Math.max(...land), 6);
          for (const l of middle) {
            const d = Math.abs(l.rect.y + l.rect.h / 2 - mid);
            if (creature.length) {
              if (l.shared) expect(d).toBeCloseTo(Math.max(...creature), 6);
              else expect(d).toBeGreaterThan(Math.max(...creature));
            }
            if (land.length) expect(d).toBeLessThan(Math.min(...land));
          }
        }
      }
    }
  });

  it("F-0040-C: a normal midgame is full size, three lines a side", () => {
    const out = layout(scenarioBoard("mid")!, vp);
    expect(out.scales).toEqual({ viewer: 1, opponent: 1 });
    for (const side of ["viewer", "opponent"] as const) {
      expect(out.lines.filter((l) => l.side === side)).toHaveLength(3);
    }
  });

  it("F-0040-C: cards overlap down to half before anything shrinks", () => {
    // Spec 0150: 24 creatures now take the middle line (two clean rows, the
    // others at the land row's end) -- so 40, more than two rows hold.
    const creatures = many(40, 1, "creature");
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...creatures, ...many(2, 1, "land"), ...many(2, 1, "other")],
      },
      vp,
    );
    // Two full-width creature rows: they overlap, but each card shows half.
    expect(out.scales.viewer).toBe(1);
    const rows = new Set(creatures.map((c) => out.rowOf.get(c.id)));
    expect(rows).toEqual(new Set(["viewer:creature-1", "viewer:creature-2"]));
    for (const row of rows) {
      const xs = creatures
        .filter((c) => out.rowOf.get(c.id) === row)
        .map((c) => out.boxes.get(c.id)!.x)
        .sort((a, b) => a - b);
      const least = Math.min(...xs.slice(1).map((x, i) => x - xs[i]!));
      expect(least).toBeLessThan(out.geometry.cardW);
      expect(least).toBeGreaterThanOrEqual(SHOW_MIN * out.geometry.cardW - EPS);
    }
  });

  it("F-0040-C: a horde takes the line no other kind needs, before shrinking", () => {
    const out = layout(scenarioBoard("horde")!, vp);
    expect(out.scales.viewer).toBe(1);
    const mine = out.lines.filter((l) => l.side === "viewer");
    expect(mine.filter((l) => l.kind === "creature")).toHaveLength(2);
    expect(mine.filter((l) => l.kind === "other")).toHaveLength(0);
  });

  it("F-0040-C: the biggest boards shrink in steps, each card still showing half", () => {
    for (const viewport of [vp, { width: 1920, height: 947 }]) {
      const out = layout(scenarioBoard("commander")!, viewport);
      // A step, always (spec 0150: Normal or Compact, nothing between);
      // below full size at 1920x1080 (a browser window is wider for its
      // height, and fits it whole).
      expect([1, 0.75]).toContain(out.scales.viewer);
      if (viewport === vp) expect(out.scales.viewer).toBeLessThan(1);
      expect(out.overcrowded).toEqual([]);
      for (const slot of out.slots) {
        const side = slot.row.startsWith("viewer") ? "viewer" : "opponent";
        expect(slot.box.scale).toBe(out.scales[side]);
      }
    }
  });

  it("F-0040-C: four lines open at 75%", () => {
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...many(60, 1, "creature"), ...many(14, 1, "other"), ...many(14, 1, "land")],
      },
      vp,
    );
    expect(out.scales.viewer).toBeLessThanOrEqual(0.75);
    // (Four rows: since 0093 the others may share a land line -- two parts of one row.)
    expect(new Set(out.lines.filter((l) => l.side === "viewer").map((l) => l.rect.y)).size).toBe(4);
  });

  it("F-0040-C: each side is sized alone", () => {
    const mine = many(5, 1, "creature").concat(many(4, 1, "land"));
    const quiet = layout({ viewerSeat: 1, hand: [], battlefield: mine }, vp);
    const busy = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [
          ...mine,
          ...many(60, 2, "creature"),
          ...many(20, 2, "other"),
          ...many(20, 2, "land"),
        ],
      },
      vp,
    );
    expect(busy.scales.opponent).toBeLessThan(1);
    expect(busy.scales.viewer).toBe(1);
    for (const c of mine) expect(busy.boxes.get(c.id)).toEqual(quiet.boxes.get(c.id));
  });

  it("F-0040-D: a side grows back only with room to spare", () => {
    const input = (n: number): LayoutInput => ({
      viewerSeat: 1,
      hand: [],
      // Spec 0093: three lands, so the land row (4 to a line beside the
      // anchor) is not what sizes the side.
      battlefield: [...many(n, 1, "creature"), ...many(16, 1, "other"), ...many(3, 1, "land")],
    });
    // Some board is full size when seen fresh, yet stays Compact after a
    // Compact layout: growing back needs GROW_SHOW, not SHOW_MIN (spec 0150:
    // Compact is 75%, the only step).
    const held = Array.from({ length: 60 }, (_, i) => i + 20).filter((n) => {
      const fresh = layout(input(n), vp).scales.viewer;
      const after = layout({ ...input(n), previousScale: { viewer: 0.75 } }, vp).scales.viewer;
      return fresh === 1 && after === 0.75;
    });
    expect(held.length).toBeGreaterThan(0);
    expect(GROW_SHOW).toBeGreaterThan(SHOW_MIN);
    // And a side that has a size keeps it: laying out again from it changes nothing.
    for (let n = 20; n < 80; n += 3) {
      const first = layout(input(n), vp);
      const again = layout({ ...input(n), previousScale: first.scales }, vp);
      expect(again.scales).toEqual(first.scales);
    }
  });

  it("F-0093-C: one land sits just left of a 7-card hand's left edge; one creature sits in the middle of the table", () => {
    const [land] = many(1, 1, "land");
    const [bear] = many(1, 1, "creature");
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [land!, bear!] }, vp);
    const g = out.geometry;
    const l = out.boxes.get(land!.id)!;
    // Its right edge, a lean's room included, a gap short of the anchor.
    const { right: r } = tiltOverhang(g.cardW, g.cardH);
    expect(l.x + l.w + r).toBeCloseTo(landAnchor(g) - g.inset, 6);
    const b = out.boxes.get(bear!.id)!;
    expect(b.x + b.w / 2).toBeCloseTo(g.play.x + g.play.w / 2, 6);
  });
});

describe("order within a line (§7.52a L6)", () => {
  const vp = { width: 1920, height: 1080 };

  it("is arrival order, by Forge's timestamp when given", () => {
    const [a, b, c] = many(3, 1, "creature");
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [
          { ...a!, enteredAt: 30 },
          { ...b!, enteredAt: 10 },
          { ...c!, enteredAt: 20 },
        ],
      },
      vp,
    );
    const xs = [b!, c!, a!].map((x) => out.boxes.get(x.id)!.x);
    expect(xs).toEqual([...xs].sort((p, q) => p - q));
  });

  it("is the snapshot's own order otherwise, and a newcomer never reorders the rest", () => {
    const list = many(4, 1, "creature");
    const before = layout({ viewerSeat: 1, hand: [], battlefield: list.slice(0, 3) }, vp);
    const after = layout({ viewerSeat: 1, hand: [], battlefield: list }, vp);
    const order = (o: typeof before, ids: string[]) =>
      [...ids].sort((p, q) => o.boxes.get(p)!.x - o.boxes.get(q)!.x);
    const ids = list.slice(0, 3).map((c) => c.id);
    expect(order(before, ids)).toEqual(ids);
    expect(order(after, ids)).toEqual(ids);
    expect(after.boxes.get(list[3]!.id)!.x).toBeGreaterThan(after.boxes.get(list[2]!.id)!.x);
  });
});

describe("piles (§7.58, §7.52a L5, L8)", () => {
  const vp = { width: 1920, height: 1080 };
  const forest = (over: Partial<LayoutCard> = {}) =>
    card({
      seat: 1,
      name: "Forest",
      kind: "land",
      types: "Basic Land — Forest",
      power: null,
      toughness: null,
      ...over,
    });

  it("identical untapped basics are one slot from the start", () => {
    const five = Array.from({ length: 5 }, () => forest());
    const out = layout({ viewerSeat: 1, hand: [], battlefield: five }, vp);
    expect(out.slots).toHaveLength(1);
    expect(out.slots[0]!.ids).toEqual(five.map((c) => c.id));
    const boxes = five.map((c) => out.boxes.get(c.id));
    expect(new Set(boxes.map((b) => JSON.stringify(b))).size).toBe(1);
  });

  it("tapped basics form their own pile", () => {
    const lands = [
      forest(),
      forest({ tapped: true }),
      forest(),
      forest({ tapped: true }),
      forest({ tapped: true }),
    ];
    const out = layout({ viewerSeat: 1, hand: [], battlefield: lands }, vp);
    expect(out.slots.map((s) => s.ids.length).sort()).toEqual([2, 3]);
    const tapped = out.slots.find((s) => s.ids.length === 3)!;
    expect(tapped.box.rotation).toBe(TAPPED_TILT);
  });

  it("identical tokens pile; a token that differs does not", () => {
    const goblin = (over: Partial<LayoutCard> = {}) =>
      card({
        seat: 1,
        name: "Goblin Token",
        types: "Creature — Goblin",
        power: 1,
        toughness: 1,
        token: true,
        ...over,
      });
    const g1 = goblin();
    const g2 = goblin();
    const pumped = goblin({ counters: [{ name: "P1P1", count: 1 }] });
    const attacker = goblin({ attacking: true });
    const fresh = goblin({ sick: true });
    const out = layout(
      { viewerSeat: 1, hand: [], battlefield: [g1, g2, pumped, attacker, fresh] },
      vp,
    );
    expect(out.slots.find((s) => s.ids.includes(g1.id))!.ids).toEqual([g1.id, g2.id]);
    for (const loner of [pumped, attacker, fresh]) {
      expect(out.slots.find((s) => s.ids.includes(loner.id))!.ids).toEqual([loner.id]);
    }
  });

  it("spec 0036: nonbasic lands and non-tokens pile; face-down cards never do", () => {
    const canopy = () =>
      card({
        seat: 1,
        name: "Horizon Canopy",
        kind: "land",
        types: "Land",
        power: null,
        toughness: null,
      });
    const bears = () => card({ seat: 1 });
    const hidden = () =>
      card({ seat: 2, name: "Face-down", faceDown: true, known: false, token: true });
    const list = [canopy(), canopy(), bears(), bears(), hidden(), hidden()];
    const out = layout({ viewerSeat: 1, hand: [], battlefield: list }, vp);
    expect(out.slots.map((s) => s.ids.length).sort()).toEqual([1, 1, 2, 2]);
  });

  it("a pile is one slot of the overflow ladder", () => {
    const twenty = Array.from({ length: 20 }, () => forest());
    const out = layout({ viewerSeat: 1, hand: [], battlefield: twenty }, vp);
    expect(out.overcrowded).toEqual([]);
    expect(out.slots[0]!.box.scale).toBe(1);
  });
});

describe("attachments (§7.52a L7, PHASE 7 AMENDMENT 4)", () => {
  const vp = { width: 1920, height: 1080 };

  it("share the host's slot and box: they are drawn as name tags on it", () => {
    const goblin = card({ seat: 1, name: "Goblin" });
    const splitter = card({
      seat: 1,
      name: "Bonesplitter",
      kind: "other",
      types: "Artifact — Equipment",
      attachedTo: goblin.id,
      power: null,
      toughness: null,
    });
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [goblin, splitter] }, vp);
    expect(out.slots).toHaveLength(1);
    expect(out.slots[0]!.attached).toEqual([splitter.id]);
    expect(out.boxes.get(splitter.id)).toEqual(out.boxes.get(goblin.id));
  });

  // Phase 10 A-17 (owner 2026-11-06, Amendment 9): side tabs need room.
  function row(attachedToSecond: number) {
    const cards = [0, 1, 2].map((i) => card({ seat: 1, name: `Creature ${i}` }));
    const gear = Array.from({ length: attachedToSecond }, (_, i) =>
      card({
        seat: 1,
        name: `Equipment ${i}`,
        kind: "other",
        types: "Artifact — Equipment",
        attachedTo: cards[1]!.id,
        power: null,
        toughness: null,
      }),
    );
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [...cards, ...gear] }, vp);
    const x = (c: LayoutCard) => out.boxes.get(c.id)!.x;
    const s = out.boxes.get(cards[0]!.id)!.scale;
    return {
      before: x(cards[1]!) - x(cards[0]!),
      after: x(cards[2]!) - x(cards[1]!),
      tab: out.geometry.cardH * TAB_W * s,
    };
  }

  it("a host's tabs push the next card over by one tab each", () => {
    for (const n of [1, 2, 4]) {
      const { before, after, tab } = row(n);
      expect(after - before).toBeCloseTo(n * tab, 6);
    }
  });

  it("past four, the tabs fan in the room of four (plus a little): the row stops growing", () => {
    const four = row(4);
    for (const n of [5, 8, 12]) {
      const { before, after, tab } = row(n);
      expect(after - before).toBeCloseTo(4 * tab + (FAN_EXTRA / TAB_W) * tab, 6);
      expect(after - before).toBeLessThan(four.after - four.before + tab);
    }
  });

  it("in a squeezed row, a card with tabs is never overlapped: the next card starts past its tabs (spec 0085 4 A)", () => {
    for (const n of [60, 90, 140]) {
      const cards = many(n, 1, "creature", 4).map((c, i) =>
        i % 6 === 2 ? { ...c, holding: [{ id: `held:${i}` }] } : c,
      );
      const holders = cards.filter((c) => (c.holding?.length ?? 0) > 0);
      const out = layout({ viewerSeat: 1, hand: [], battlefield: cards }, vp);
      const boxes = cards.map((c) => ({ c, b: out.boxes.get(c.id)! }));
      let overlaps = 0;
      let checked = 0;
      for (const { c, b } of boxes) {
        const row = boxes
          .filter((o) => Math.abs(o.b.y - b.y) < 0.5 && o.b.x > b.x + EPS)
          .sort((p, q) => p.b.x - q.b.x);
        const next = row[0];
        if (!next) continue;
        if (next.b.x < b.x + b.w - EPS) overlaps++;
        if (!holders.includes(c) || b.rotation !== 0) continue;
        checked++;
        expect(next.b.x, `${n}: ${c.id}'s tab`).toBeGreaterThanOrEqual(
          b.x + b.w + out.geometry.cardH * tabRoom(1) * b.scale - 1e-3,
        );
      }
      expect(overlaps, `${n}: the row really is squeezed`).toBeGreaterThan(0);
      expect(checked, `${n}: holders measured`).toBeGreaterThan(0);
    }
  });

  it("each tab's place: side by side up to four, then fanned, first to last", () => {
    expect([0, 1, 2, 3].map((i) => tabAt(i, 4))).toEqual([0, TAB_W, 2 * TAB_W, 3 * TAB_W]);
    const fan = [0, 1, 2, 3, 4, 5].map((i) => tabAt(i, 6));
    expect(fan[0]).toBe(0);
    expect(fan.at(-1)! + TAB_W).toBeCloseTo(tabRoom(6), 9);
    for (let i = 1; i < fan.length; i++) expect(fan[i]!).toBeGreaterThan(fan[i - 1]!);
  });

  it("sit on the host's side of the table whoever controls them", () => {
    const angel = card({ seat: 2, name: "Serra Angel" });
    const pacifism = card({
      seat: 1,
      name: "Pacifism",
      kind: "other",
      types: "Enchantment — Aura",
      attachedTo: angel.id,
      power: null,
      toughness: null,
    });
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [angel, pacifism] }, vp);
    expect(out.rowOf.get(pacifism.id)).toBe(out.rowOf.get(angel.id));
    expect(out.rowOf.get(angel.id)!.startsWith("opponent")).toBe(true);
  });

  it("an Aura on something not on the battlefield is laid out on its own", () => {
    const curse = card({
      seat: 1,
      name: "Curse",
      kind: "other",
      types: "Enchantment — Aura Curse",
      attachedTo: "player:2",
      power: null,
      toughness: null,
    });
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [curse] }, vp);
    expect(out.slots).toHaveLength(1);
    expect(out.rowOf.get(curse.id)).toBe("viewer:other-1");
  });
});

describe("tapped cards (PHASE 7 AMENDMENT 3)", () => {
  const vp = { width: 1920, height: 1080 };

  it("the overhang is computed from the rotation: ~1% left, ~11% right at 5 degrees (spec 0040)", () => {
    expect(TAPPED_TILT).toBe(5);
    const { left, right: r } = tiltOverhang(100, 140);
    expect(left).toBeGreaterThan(0.5);
    expect(left).toBeLessThan(1.2);
    expect(r).toBeGreaterThan(10);
    expect(r).toBeLessThan(12);
  });

  it("a tapped card overlaps nothing while its line is not overflowing", () => {
    for (const viewport of VIEWPORTS) {
      for (const every of [1, 2, 3]) {
        // (Spec 0093: creatures -- a land row's tapped group closes up by design.)
        const lands = many(6, 1, "creature", every);
        const out = layout({ viewerSeat: 1, hand: [], battlefield: lands }, viewport);
        const g = out.geometry;
        expect(out.overcrowded).toEqual([]);
        for (const rowId of new Set(out.slots.map((s) => s.row))) {
          const list = out.slots
            .filter((s) => s.row === rowId)
            .map((s) => s.box)
            .sort((a, b) => a.x - b.x);
          for (let i = 1; i < list.length; i++) {
            const prev = list[i - 1]!;
            const cur = list[i]!;
            const gap = cur.x - reach(cur).left - (right(prev) + reach(prev).right);
            expect(gap).toBeGreaterThanOrEqual(g.inset - EPS);
          }
        }
      }
    }
  });

  it("tapped cards take more room: tapped neighbours stand a tilt further apart", () => {
    const upright = layout({ viewerSeat: 1, hand: [], battlefield: many(5, 1, "creature") }, vp);
    const tapped = layout({ viewerSeat: 1, hand: [], battlefield: many(5, 1, "creature", 1) }, vp);
    const step = (o: typeof upright) => {
      const xs = o.slots.map((s) => s.box.x).sort((p, q) => p - q);
      return xs[1]! - xs[0]!;
    };
    const { left, right: r } = tiltOverhang(upright.geometry.cardW, upright.geometry.cardH);
    expect(step(tapped)).toBeCloseTo(step(upright) + left + r, 6);
    expect(tapped.overcrowded).toEqual([]);
  });

  it("spec 0093: every land slot keeps a lean's room, tapped or not", () => {
    const upright = layout({ viewerSeat: 1, hand: [], battlefield: many(3, 1, "land") }, vp);
    const tapped = layout({ viewerSeat: 1, hand: [], battlefield: many(3, 1, "land", 1) }, vp);
    const steps = (o: typeof upright) => {
      const xs = o.slots.map((s) => s.box.x).sort((p, q) => p - q);
      return [xs[1]! - xs[0]!, xs[2]! - xs[1]!];
    };
    const g = upright.geometry;
    const { left, right: r } = tiltOverhang(g.cardW, g.cardH);
    for (const d of [...steps(upright), ...steps(tapped)])
      expect(d).toBeCloseTo(g.referencePitch + left + r, 6);
  });

  it("F-0093-A: tapping one land moves only that land; nothing else moves at all", () => {
    const lands = many(4, 1, "land");
    const before = layout({ viewerSeat: 1, hand: [], battlefield: lands }, vp);
    const withTap = lands.map((c, i) => (i === 1 ? { ...c, tapped: true } : c));
    const after = layout(
      { viewerSeat: 1, hand: [], battlefield: withTap, previousLands: before.lands },
      vp,
    );
    for (const c of lands) {
      if (c === lands[1]) continue;
      expect(after.boxes.get(c.id)).toEqual(before.boxes.get(c.id));
    }
    expect(after.boxes.get(lands[1]!.id)).not.toEqual(before.boxes.get(lands[1]!.id));
  });
});

describe("combat and tapped", () => {
  const vp = { width: 1920, height: 1080 };

  it("A-11: attackers step forward -- the line nearest the middle, ahead of the rest of their side; a tapped card tilts 5 degrees", () => {
    for (const viewerAttacks of [true, false]) {
      const att = viewerAttacks ? 1 : 2;
      const home = card({ seat: att });
      const attacker = card({ seat: att, attacking: true, tapped: true });
      const land = card({ seat: att, kind: "land", types: "Land", name: "Forest" });
      const other = card({ seat: 3 - att });
      const out = layout(
        { viewerSeat: 1, hand: [], battlefield: [home, attacker, land, other] },
        vp,
      );
      const mid = vp.height / 2;
      const from = (id: string) => {
        const b = out.boxes.get(id)!;
        return Math.abs(b.y + b.h / 2 - mid);
      };
      // In front of its own side's creatures and lands.
      expect(from(attacker.id)).toBeLessThan(from(home.id));
      expect(from(home.id)).toBeLessThan(from(land.id));
      const side = viewerAttacks ? "viewer" : "opponent";
      expect(out.rowOf.get(attacker.id)).toBe(`${side}:creature-1`);
      expect(out.rowOf.get(home.id)).toBe(`${side}:creature-2`);
      expect(out.boxes.get(attacker.id)!.rotation).toBe(TAPPED_TILT);
      expect(out.boxes.get(home.id)!.rotation).toBe(0);
      // Home again: with combat over, it is where it was before.
      const after = layout(
        {
          viewerSeat: 1,
          hand: [],
          battlefield: [home, { ...attacker, attacking: false }, land, other],
        },
        vp,
      );
      expect(after.rowOf.get(attacker.id)).toBe(`${side}:creature-1`);
      expect(after.boxes.get(attacker.id)!.y).toBe(after.boxes.get(home.id)!.y);
    }
  });

  it("A-11: the front line never makes a side's lines cover each other (90 permanents, seed 3, 1920x947)", () => {
    // One expect for the whole sweep: tens of thousands of expect calls made
    // this test hit vitest's 5 s timeout on CI (ROADMAP Flakes).
    const bad: string[] = [];
    const check = (input: LayoutInput, viewport: Viewport, what: string) => {
      const out = layout(input, viewport);
      for (const side of ["viewer", "opponent"] as const) {
        const rects = out.lines.filter((l) => l.side === side).map((l) => l.rect);
        for (let i = 0; i < rects.length; i++)
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
            // Spec 0059: two kinds sharing a line keep to their own ends of it.
            const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
            if (Math.min(x, y) > EPS) bad.push(`${what}: ${side} lines ${i} and ${j}`);
          }
        const band = out.geometry.halves[side];
        for (const r of rects) {
          if (r.y < band.y - EPS || r.y + r.h > band.y + band.h + EPS)
            bad.push(`${what}: ${side} line leaves its band`);
        }
      }
      // And card by card, tilt included: no card covers a card of another
      // line (or of the other kind sharing its line), and none leaves its line.
      const drawn = out.slots.map((slot) => {
        const b = slot.box;
        const r = reach(b);
        return { row: slot.row, l: b.x - r.left, r: right(b) + r.right, t: b.y, b: b.y + b.h };
      });
      const lines = linesOf(out);
      for (const d of drawn) {
        const rect = lines.get(d.row)!.rect;
        if (d.l < rect.x - EPS || d.r > rect.x + rect.w + EPS)
          bad.push(`${what}: ${d.row} leaves its line`);
      }
      for (let i = 0; i < drawn.length; i++)
        for (let j = i + 1; j < drawn.length; j++) {
          const a = drawn[i]!;
          const b = drawn[j]!;
          if (a.row === b.row) continue; // a squeezed line overlaps by design
          const x = Math.min(a.r, b.r) - Math.max(a.l, b.l);
          const y = Math.min(a.b, b.b) - Math.max(a.t, b.t);
          if (Math.min(x, y) > EPS) bad.push(`${what}: ${a.row} covers ${b.row}`);
        }
      return out;
    };
    const shared = new Map<string, number>();
    for (const viewport of VIEWPORTS) {
      for (const seed of [1, 2, 3, 4, 5]) {
        for (const n of [12, 40, 90, 200]) {
          const board = syntheticBoard(n, 30, seed);
          const attackers = board.battlefield.filter((c) => c.attacking);
          // Without combat (attackers only), and with Forge's combat and blocks.
          check(
            board,
            viewport,
            `${n} permanents, seed ${seed}, ${viewport.width}x${viewport.height}`,
          );
          const mine = board.battlefield.filter(
            (c) => c.seat === board.viewerSeat && c.kind === "creature" && !c.attacking,
          );
          const blocks = attackers.slice(0, mine.length).map((a, i) => ({
            blocker: mine[i]!.id,
            attacker: a.id,
          }));
          const blocking = new Set(blocks.map((b) => b.blocker));
          const fought = inCombat(
            board.battlefield.map((c) => (blocking.has(c.id) ? { ...c, blocking: true } : c)),
            { attackers: attackers.map((a) => ({ id: a.id, target: { player: 1 } })), blocks },
          );
          const out = check(
            { ...board, battlefield: fought },
            viewport,
            `${n} permanents, seed ${seed}, ${viewport.width}x${viewport.height}, with blocks`,
          );
          for (const side of ["viewer", "opponent"] as const) {
            const way = out.sharing[side] ?? "none";
            shared.set(way, (shared.get(way) ?? 0) + 1);
          }
        }
      }
    }
    expect(bad.slice(0, 20), `${bad.length} overlaps`).toEqual([]);
    // The sweep reached both sharings and boards that share nothing (TEST-001).
    expect(shared.get("land") ?? 0).toBeGreaterThan(0);
    expect(shared.get("none") ?? 0).toBeGreaterThan(0);
  });

  it("A-11: a side whose every creature attacks needs no extra line", () => {
    const a = card({ seat: 2, attacking: true, tapped: true });
    const b = card({ seat: 2, attacking: true, tapped: true, name: "Hill Giant" });
    const land = card({ seat: 2, kind: "land", types: "Land", name: "Mountain" });
    const calm = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [{ ...a, attacking: false }, { ...b, attacking: false }, land],
      },
      vp,
    );
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [a, b, land] }, vp);
    expect(out.lines.filter((l) => l.side === "opponent")).toHaveLength(2);
    expect(out.boxes.get(a.id)!.y).toBe(calm.boxes.get(a.id)!.y);
    expect(out.scales.opponent).toBe(calm.scales.opponent);
  });
});

// Spec 0059 item 10 (owner 2026-11-07): share a line before shrinking.
describe("sharing a line before shrinking (spec 0059)", () => {
  const vp = { width: 1920, height: 1080 };
  /** A side in combat: `att` attackers, `cre` other creatures, `oth` other permanents, `lan` lands. */
  function side(att: number, cre: number, oth: number, lan: number, seat = 1) {
    const attackers = many(att, seat, "creature").map((c) => ({
      ...c,
      name: `attacker ${c.id}`,
      attacking: true,
      tapped: true,
    }));
    return {
      attackers,
      creatures: many(cre, seat, "creature"),
      others: many(oth, seat, "other"),
      lands: many(lan, seat, "land", 2),
    };
  }
  const all = (s: ReturnType<typeof side>) => [
    ...s.attackers,
    ...s.creatures,
    ...s.others,
    ...s.lands,
  ];

  it("F-0059-B: a 7-card side in combat stays at full size (the canvas's board), on every screen", () => {
    const mine = side(2, 1, 1, 3);
    for (const viewport of VIEWPORTS) {
      for (const viewerSeat of [1, 2]) {
        const out = layout({ viewerSeat, hand: [], battlefield: all(mine) }, viewport);
        const at = viewerSeat === 1 ? "viewer" : "opponent";
        expect(out.scales[at]).toBe(1);
        expect(out.sharing[at]).toBe("land");
        // Three lines: the front, the creature behind it, lands and the other permanent.
        const ys = new Set(out.lines.filter((l) => l.side === at).map((l) => l.rect.y));
        expect(ys.size).toBe(3);
      }
    }
    // Before 0059 four kinds of line took the 75% step however few the cards.
    expect(
      layout({ viewerSeat: 1, hand: [], battlefield: all(side(2, 1, 1, 3)) }, vp).scales,
    ).toEqual({
      viewer: 1,
      opponent: 1,
    });
  });

  it("F-0059-B as amended by 0150: the lands stand as with no others, the others at the land row's right end, oldest first", () => {
    const mine = side(2, 1, 3, 4);
    const out = layout({ viewerSeat: 1, hand: [], battlefield: all(mine) }, vp);
    const g = out.geometry;
    const lines = linesOf(out);
    const land = lines.get("viewer:land-1")!;
    const other = lines.get("viewer:other-1")!;
    // The same line (ids unchanged, so the cards Glide, never jump: P10-R1).
    expect(land.rect.y).toBe(other.rect.y);
    expect(land.shared && other.shared).toBe(true);
    expect(out.sharing.viewer).toBe("land");
    for (const c of mine.others) expect(out.rowOf.get(c.id)).toBe("viewer:other-1");
    for (const c of mine.lands) expect(out.rowOf.get(c.id)).toBe("viewer:land-1");
    // Spec 0150's land guards: every land exactly where it stands with no
    // others; the lands' stretch ends SHARE_GAP before the others, which run
    // to the line's right end, oldest nearest the lands.
    const bare = layout(
      { viewerSeat: 1, hand: [], battlefield: all(mine).filter((c) => c.kind !== "other") },
      vp,
    );
    for (const c of mine.lands)
      expect(placeOf(out.boxes.get(c.id)!)).toEqual(placeOf(bare.boxes.get(c.id)!));
    const xs = mine.others.map((c) => out.boxes.get(c.id)!.x);
    expect(xs[1]!).toBeGreaterThan(xs[0]!);
    expect(xs[2]!).toBeGreaterThan(xs[1]!);
    expect(right(out.boxes.get(mine.others[2]!.id)!)).toBeCloseTo(g.play.w - g.inset, 6);
    expect(land.rect.x + land.rect.w).toBeCloseTo(other.rect.x - 0.5 * g.referencePitch, 6);
    expect(other.rect.x).toBeGreaterThan(landAnchor(g));
    // 14 others: as many as fit stay at the land row's end, the rest stand at
    // the right end of the creatures' line behind the front, every card side
    // by side and full size -- never centred under the creatures.
    const tight = side(2, 1, 14, 4);
    const unsqueezed = layout({ viewerSeat: 1, hand: [], battlefield: all(tight) }, vp);
    expect(unsqueezed.scales.viewer).toBe(1);
    const sharedRows = linesOf(unsqueezed);
    const overflow = sharedRows.get("viewer:other-2")!;
    expect(overflow.rect.y).toBe(sharedRows.get("viewer:creature-2")!.rect.y);
    expect(overflow.rect.x + overflow.rect.w).toBeCloseTo(g.play.w - g.inset, 6);
    for (const [id, line] of sharedRows) {
      if (!line.shared || line.kind === "land") continue;
      const xs = unsqueezed.slots
        .filter((sl) => sl.row === id)
        .map((sl) => sl.box.x)
        .sort((p, q) => p - q);
      for (let k = 1; k < xs.length; k++)
        expect(xs[k]! - xs[k - 1]!, id).toBeGreaterThanOrEqual(g.cardW - EPS);
    }
    // Outside combat too: three others, at the land row's end (spec 0150; they
    // had a middle line of their own before).
    const calm = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: all(mine).map((c) => ({ ...c, attacking: false })),
      },
      vp,
    );
    expect(calm.sharing.viewer).toBe("land");
    expect(calm.rowOf.get(mine.others[0]!.id)).toBe("viewer:other-1");
    expect(linesOf(calm).get("viewer:other-1")!.rect.y).toBe(
      linesOf(calm).get("viewer:land-1")!.rect.y,
    );
  });

  it("F-0059-B as amended by 0150: the order -- the land row's end, then the middle line's right end beside the creatures, then a size step", () => {
    // Few others: all at the land row's end.
    const few = layout({ viewerSeat: 1, hand: [], battlefield: all(side(2, 2, 3, 6)) }, vp);
    expect(few.sharing.viewer).toBe("land");
    expect(few.lines.filter((l) => l.side === "viewer" && l.kind === "other")).toHaveLength(1);
    // More others than the land row's end holds side by side: the rest stand
    // at the right end of the creatures' line behind the front, full size.
    const crowded = side(2, 2, 12, 4);
    const out = layout({ viewerSeat: 1, hand: [], battlefield: all(crowded) }, vp);
    expect(out.scales.viewer).toBe(1);
    const lines = linesOf(out);
    expect(lines.get("viewer:other-2")!.rect.y).toBe(lines.get("viewer:creature-2")!.rect.y);
    expect(lines.get("viewer:other-2")!.shared && lines.get("viewer:creature-2")!.shared).toBe(
      true,
    );
    // Creatures from the left, the others from the right, a gap between.
    const creatureLine = lines.get("viewer:creature-2")!;
    expect(creatureLine.rect.x + creatureLine.rect.w).toBeLessThan(
      lines.get("viewer:other-2")!.rect.x,
    );
    for (const c of crowded.creatures) expect(out.rowOf.get(c.id)).toBe("viewer:creature-2");
    for (const c of crowded.attackers) expect(out.rowOf.get(c.id)).toBe("viewer:creature-1");
    // The front line is never shared.
    expect(lines.get("viewer:creature-1")!.shared).toBeUndefined();
    // And when no shared line has room, the side steps down a size.
    // (Spec 0093: 8 lands, not 26 -- 26 different lands now crowd the row beside the anchor.)
    // (Spec 0150: 20 creatures now fill their row and the others take the
    // land row's end, so it takes 40 to run out of room.)
    const busy = layout({ viewerSeat: 1, hand: [], battlefield: all(side(2, 40, 14, 8)) }, vp);
    expect(busy.scales.viewer).toBeLessThan(1);
    // Every card in every case still shows at least half of itself -- but
    // (spec 0093) a land row's tapped group, which closes up to a sliver
    // first, so the untapped places stay put.
    for (const o of [out, busy]) {
      for (const row of new Set(o.slots.map((s) => s.row))) {
        const list = o.slots.filter((s) => s.row === row).map((s) => s.box);
        const sorted = [...list].sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i++) {
          const least = sorted[i - 1]!.rotation === 0 || !row.includes("land") ? SHOW_MIN : 0.33;
          if (least < SHOW_MIN && o.overcrowded.length > 0) continue;
          expect(sorted[i]!.x - sorted[i - 1]!.x, row).toBeGreaterThanOrEqual(
            least * list[0]!.w - EPS,
          );
        }
      }
    }
  });

  it("F-0059-B: on the canvas's slider mix a side in combat stays full size to about 30 cards", () => {
    // The canvas's mix: a quarter fighting, a fifth other creatures, 15%
    // other permanents, the rest lands. (Spec 0150: the others stand at the
    // land row's end, the rest at the middle line's right end.)
    for (let n = 4; n <= 28; n++) {
      const a = Math.round(n * 0.25);
      const c = Math.round(n * 0.2);
      const o = Math.round(n * 0.15);
      const out = layout(
        { viewerSeat: 1, hand: [], battlefield: all(side(a, c, o, n - a - c - o)) },
        vp,
      );
      expect(out.scales.viewer, `${n} cards`).toBe(1);
      if (o > 0) expect(out.sharing.viewer, `${n} cards`).not.toBeNull();
    }
  });
});

// Spec 0059 item 11 (owner 2026-11-07, Option 1): lands nearer the hand.
describe("the land line (spec 0059)", () => {
  /** A box's four corners as drawn, rotated about its origin. */
  const outline = (b: Box, origin: { x: number; y: number }): [number, number][] => {
    const t = (b.rotation * Math.PI) / 180;
    const px = b.x + origin.x * b.w;
    const py = b.y + origin.y * b.h;
    return [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x + b.w, b.y + b.h],
      [b.x, b.y + b.h],
    ].map(([x, y]) => [
      px + (x! - px) * Math.cos(t) - (y! - py) * Math.sin(t),
      py + (x! - px) * Math.sin(t) + (y! - py) * Math.cos(t),
    ]);
  };
  /** Two convex outlines overlap (separating axes). */
  const overlaps = (a: [number, number][], b: [number, number][]) => {
    for (const poly of [a, b]) {
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i]!;
        const [x2, y2] = poly[(i + 1) % poly.length]!;
        const [nx, ny] = [y1 - y2, x2 - x1];
        const pa = a.map(([x, y]) => x * nx + y * ny);
        const pb = b.map(([x, y]) => x * nx + y * ny);
        if (Math.max(...pa) <= Math.min(...pb) + EPS || Math.max(...pb) <= Math.min(...pa) + EPS)
          return false;
      }
    }
    return true;
  };

  it("F-0059-C: sits 4 px above the hand's resting top at 1920x1080, scaled with the screen, mirrored", () => {
    for (const vp of VIEWPORTS) {
      const out = layout(
        { viewerSeat: 1, hand: [], battlefield: [...many(5, 1, "land"), ...many(5, 2, "land")] },
        vp,
      );
      const g = out.geometry;
      const lines = linesOf(out);
      const mine = lines.get("viewer:land-1")!.rect;
      const theirs = lines.get("opponent:land-1")!.rect;
      expect(g.handTop - (mine.y + mine.h)).toBeCloseTo(LAND_GAP * vp.height, 6);
      expect(theirs.y - (vp.height - g.handTop)).toBeCloseTo(LAND_GAP * vp.height, 6);
      if (vp.height === 1080) {
        expect(g.handTop - (mine.y + mine.h)).toBeCloseTo(4, 6);
        // A land's own edge: about 8 px (18 before 0059).
        const land = out.boxes.get(out.slots.find((s) => s.row === "viewer:land-1")!.ids[0]!)!;
        expect(g.handTop - (land.y + land.h)).toBeGreaterThan(7);
        expect(g.handTop - (land.y + land.h)).toBeLessThan(8.5);
      }
    }
  });

  it("F-0059-C: no land, tapped or not, touches either hand fan, at any hand size or screen", () => {
    for (const vp of VIEWPORTS) {
      for (const n of [1, 2, 7, 8, 15]) {
        const hand = Array.from({ length: n }, (_, i) => ({ id: `card:h${i}` }));
        const theirs = Array.from({ length: n }, (_, i) => ({ id: `hidden-hand:2:${i}` }));
        for (const tappedEvery of [1, 2]) {
          const battlefield = [
            ...many(30, 1, "land", tappedEvery),
            ...many(30, 2, "land", tappedEvery),
          ];
          const out = layout({ viewerSeat: 1, hand, opponentHand: theirs, battlefield }, vp);
          const fan = [
            ...hand.map((h) => outline(out.boxes.get(h.id)!, HAND_ORIGIN)),
            ...theirs.map((h) => outline(out.boxes.get(h.id)!, OPPONENT_HAND_ORIGIN)),
          ];
          for (const slot of out.slots) {
            const land = outline(slot.box, TAPPED_ORIGIN);
            for (const card of fan)
              expect(overlaps(land, card), `${vp.width}x${vp.height}`).toBe(false);
          }
        }
      }
    }
  });

  it("F-0059-C: only the land line moved -- the lines from the middle are where they were", () => {
    const vp = { width: 1920, height: 1080 };
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        // Spec 0150: creatures enough for two rows (the others stand at the
        // land row's end, so the middle line is the creatures' second row).
        battlefield: [...many(20, 1, "creature"), ...many(3, 1, "other"), ...many(3, 1, "land")],
      },
      vp,
    );
    const lines = linesOf(out);
    // The contract's rows: the creature line at the middle, the next a pitch on.
    expect(lines.get("viewer:creature-1")!.rect.y).toBeCloseTo((1 - (0.3642 + 0.1333)) * 1080, 6);
    expect(lines.get("viewer:creature-2")!.rect.y).toBeCloseTo(
      (1 - (0.3642 + 0.1333) + (0.2302 - 0.0964)) * 1080,
      6,
    );
    expect(lines.get("viewer:other-1")!.rect.y).toBe(lines.get("viewer:land-1")!.rect.y);
    // The land line about 10 px lower than the contract's third row.
    const was = (1 - 0.0964 - 0.1333) * 1080;
    expect(lines.get("viewer:land-1")!.rect.y - was).toBeGreaterThan(9);
    expect(lines.get("viewer:land-1")!.rect.y - was).toBeLessThan(11);
  });
});

describe("the hand", () => {
  it("fans symmetrically, centred in the play area, above the battlefield", () => {
    for (const vp of VIEWPORTS) {
      for (const n of [1, 7, 15]) {
        const hand = Array.from({ length: n }, (_, i) => ({ id: `card:h${i}` }));
        const out = layout({ viewerSeat: 1, hand, battlefield: many(3, 1, "creature") }, vp);
        const g = out.geometry;
        const boxes = hand.map((h) => out.boxes.get(h.id)!);
        const first = boxes[0]!;
        const last = boxes[n - 1]!;
        expect((first.x + right(last)) / 2).toBeCloseTo(g.play.x + g.play.w / 2, 6);
        expect(first.rotation).toBeCloseTo(-last.rotation, 9);
        expect(first.y).toBeCloseTo(last.y, 9);
        expect(right(last)).toBeLessThanOrEqual(g.rail.x + EPS);
        for (const b of boxes) expect(b.z).toBeGreaterThan(900);
      }
    }
  });

  it("the opponent's mirrors yours from the top edge, above their lines (spec 0031)", () => {
    for (const vp of VIEWPORTS) {
      // More than ten: yours closes up to keep clear of the corner buttons (spec 0256).
      for (const n of [1, 7, 10]) {
        const hand = Array.from({ length: n }, (_, i) => ({ id: `card:h${i}` }));
        const theirs = Array.from({ length: n }, (_, i) => ({ id: `hidden-hand:2:${i}` }));
        const out = layout({ viewerSeat: 1, hand, opponentHand: theirs, battlefield: [] }, vp);
        const g = out.geometry;
        const backRow = g.halves.opponent.y;
        theirs.forEach((card, i) => {
          const b = out.boxes.get(card.id)!;
          const mine = out.boxes.get(hand[i]!.id)!;
          // The same fan, flipped top to bottom.
          expect(b.x).toBeCloseTo(mine.x, 9);
          expect(b.rotation).toBeCloseTo(-mine.rotation, 9);
          expect(b.y + b.h).toBeCloseTo(g.height - mine.y, 9);
          // Partly off the top edge, and clear of the opponent's cards.
          expect(b.y).toBeLessThan(0);
          expect(b.y + b.h).toBeLessThan(backRow);
          expect(right(b)).toBeLessThanOrEqual(g.rail.x + EPS);
        });
      }
    }
  });
});

describe("stacking", () => {
  it("every hand card is above every battlefield card, however full the board", () => {
    const board = syntheticBoard(200, 30, 3);
    for (const vp of VIEWPORTS) {
      const out = layout(board, vp);
      const field = board.battlefield.map((c) => out.boxes.get(c.id)!.z);
      const hand = board.hand.map((c) => out.boxes.get(c.id)!.z);
      // The lines (5000) and effects (6000) sit between the two.
      expect(Math.max(...field)).toBeLessThan(5000);
      expect(Math.min(...hand)).toBeGreaterThan(6000);
    }
  });
});

// Spec 0036 — identical cards stack, up to 15; any difference splits them.
describe("stacking identical cards (spec 0036)", () => {
  const vp = { width: 1920, height: 1080 };
  const bear = (over: Partial<LayoutCard> = {}) => card({ seat: 1, ...over });
  const pileSizes = (list: LayoutCard[]) =>
    layout({ viewerSeat: 1, hand: [], battlefield: list }, vp)
      .slots.map((s) => s.ids.length)
      .sort((a, b) => a - b);

  it("F-0036-A: identical non-token creatures, nonbasic lands, artifacts and enchantments stack", () => {
    const sol = () =>
      card({
        seat: 1,
        name: "Sol Ring",
        kind: "other",
        types: "Artifact",
        power: null,
        toughness: null,
      });
    const anthem = () =>
      card({
        seat: 1,
        name: "Glorious Anthem",
        kind: "other",
        types: "Enchantment",
        power: null,
        toughness: null,
      });
    expect(pileSizes([bear(), bear(), bear(), bear()])).toEqual([4]);
    expect(pileSizes([sol(), sol(), anthem(), anthem()])).toEqual([2, 2]);
  });

  it("F-0036-B: each fact splits a stack", () => {
    const splits: Partial<LayoutCard>[] = [
      { tapped: true },
      { sick: true },
      { power: 4, toughness: 4 },
      { keywords: ["Flying"] },
      { damage: 1 },
      { token: true },
      { types: "Artifact Creature — Bear" },
      { ringBearer: true },
      { counters: [{ name: "P1P1", count: 1 }] },
      // Spec 0101: a 'prevent the next N damage' shield keeps a card apart.
      { preventNext: 3 },
    ];
    for (const over of splits) {
      expect(pileSizes([bear(), bear(), bear(over)]), JSON.stringify(over)).toEqual([1, 2]);
    }
    // The owner's example: 4 with flying and 4 with deathtouch are two stacks of 4.
    const flying = Array.from({ length: 4 }, () => bear({ keywords: ["Flying"] }));
    const deathtouch = Array.from({ length: 4 }, () => bear({ keywords: ["Deathtouch"] }));
    expect(pileSizes([...flying, ...deathtouch])).toEqual([4, 4]);
    // Attacking, and at whom.
    expect(
      pileSizes([
        bear({ attacking: true, tapped: true, attackPile: "player:2" }),
        bear({ attacking: true, tapped: true, attackPile: "player:2" }),
        bear({ attacking: true, tapped: true, attackPile: "card:99" }),
      ]),
    ).toEqual([1, 2]);
  });

  it("F-0036-C: the same counters stack; a different count splits", () => {
    const two = () => bear({ counters: [{ name: "P1P1", count: 2 }] });
    expect(pileSizes([two(), two()])).toEqual([2]);
    expect(pileSizes([two(), two(), bear({ counters: [{ name: "P1P1", count: 1 }] })])).toEqual([
      1, 2,
    ]);
  });

  it("F-0036-D: different artwork stacks; a token copy and the real card do not", () => {
    // Artwork is not part of a layout card at all: nothing to compare.
    expect(
      pileSizes([bear({ token: false }), bear({ token: false }), bear({ token: true })]),
    ).toEqual([1, 2]);
  });

  it("F-0036-E: at most 15 to a stack, oldest first", () => {
    const goblins = Array.from({ length: 40 }, () =>
      card({ seat: 1, name: "Goblin Token", token: true, power: 1, toughness: 1 }),
    );
    expect(pileSizes(goblins)).toEqual([10, 15, 15]);
    const out = layout({ viewerSeat: 1, hand: [], battlefield: goblins }, vp);
    expect(out.slots[0]!.ids).toEqual(goblins.slice(0, 15).map((g) => g.id));
  });

  it("F-0036-F: attached, attached-to, blocking and face-down cards stand alone", () => {
    const host = bear();
    const aura = card({
      seat: 1,
      name: "Rancor",
      kind: "other",
      types: "Enchantment — Aura",
      attachedTo: host.id,
      power: null,
      toughness: null,
    });
    const lone = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [
          host,
          bear(),
          bear(),
          aura,
          bear({ blocking: true }),
          bear({ faceDown: true, known: false }),
        ],
      },
      vp,
    );
    const sizes = lone.slots.map((s) => s.ids.length).sort((a, b) => a - b);
    expect(sizes).toEqual([1, 1, 1, 2]);
  });
});

/** No two drawn cards on the table overlap (their upright boxes, less a pixel). */
function overlaps(out: ReturnType<typeof layout>): string[] {
  const table = out.slots;
  const found: string[] = [];
  for (let i = 0; i < table.length; i++) {
    for (let j = i + 1; j < table.length; j++) {
      const a = table[i]!.box;
      const b = table[j]!.box;
      const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (x > 1 && y > 1) found.push(`${table[i]!.ids[0]} / ${table[j]!.ids[0]}`);
    }
  }
  return found;
}

// Phase 10 A-12 (Amendment 15, replacing spec 0037's riding): a blocker
// stands facing the attacker it blocks; identical pairs still stack.
describe("big combats (spec 0037, Phase 10 A-12)", () => {
  const vp = { width: 1738, height: 1000 };
  const goblin = (seat: number, over: Partial<LayoutCard> = {}) =>
    card({
      seat,
      name: "Goblin Token",
      types: "Creature — Goblin",
      token: true,
      power: 2,
      toughness: 2,
      ...over,
    });

  it("A-12: two blockers stand side by side facing their attacker, across the middle, covering nothing", () => {
    const attacker = goblin(2, { attacking: true, tapped: true });
    const b1 = goblin(1, { blocking: true, blocks: attacker.id, power: 5, toughness: 5 });
    const b2 = card({ seat: 1, name: "Wall of Wood", blocking: true, blocks: attacker.id });
    const rest = [
      goblin(1),
      goblin(2),
      card({ seat: 1, kind: "land", types: "Land", name: "Forest" }),
    ];
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [attacker, b1, b2, ...rest] }, vp);
    const host = out.boxes.get(attacker.id)!;
    const facing = out.slots.filter((s) => s.faces === attacker.id);
    expect(facing).toHaveLength(2);
    const [l, r] = facing.map((s) => s.box).sort((p, q) => p.x - q.x);
    // Side by side, centred under it, in the viewer's front line, just
    // across the middle -- facing it, never on it; spec 0188: while blocks
    // are set, FIGHT_GAP apart (28 px at 1920x1080).
    expect(l!.y).toBe(r!.y);
    expect(r!.x).toBeGreaterThan(l!.x + l!.w);
    expect((l!.x + r!.x + r!.w) / 2).toBeCloseTo(host.x + host.w / 2, 6);
    expect(l!.y).toBeGreaterThan(host.y + host.h);
    expect(l!.y - (host.y + host.h)).toBeCloseTo(FIGHT_GAP * vp.height, 6);
    expect(out.rowOf.get(b1.id)).toBe("viewer:creature-1");
    expect(out.rowOf.get(rest[0]!.id)).toBe("viewer:creature-2");
    expect(overlaps(out)).toEqual([]);
    // A blocker of your attacker stands above it, on their side.
    const mine = goblin(1, { attacking: true, tapped: true });
    const theirs = goblin(2, { blocking: true, blocks: mine.id });
    const up = layout({ viewerSeat: 1, hand: [], battlefield: [mine, theirs] }, vp);
    const m = up.boxes.get(mine.id)!;
    const t = up.boxes.get(theirs.id)!;
    expect(t.y + t.h).toBeLessThan(m.y);
    expect(t.x + t.w / 2).toBeCloseTo(m.x + m.w / 2, 6);
  });

  it("F-0188-C: while blocks are set the fight's gap opens to 28 px (at least 26), lands, noncreatures and the hand stay, and after combat it is back", () => {
    const full = { width: 1920, height: 1080 };
    const attacker = goblin(2, { attacking: true, tapped: true });
    const b1 = goblin(1, { blocking: true, blocks: attacker.id });
    const b2 = goblin(1, { blocking: true, blocks: attacker.id });
    const rest = [
      goblin(1),
      goblin(2),
      card({ seat: 1, kind: "land", types: "Land", name: "Forest" }),
      card({ seat: 2, kind: "land", types: "Land", name: "Mountain" }),
      card({ seat: 1, kind: "other", types: "Artifact", name: "Sol Ring" }),
      card({ seat: 2, kind: "other", types: "Enchantment", name: "Pacifism" }),
    ];
    const hand = [card({ seat: 1, name: "Shock", kind: "other", types: "Instant" })];
    const calmCards = [attacker, b1, b2].map((c): LayoutCard => {
      const copy = { ...c, attacking: false, tapped: false, blocking: false };
      delete copy.blocks;
      return copy;
    });
    const calm = layout({ viewerSeat: 1, hand, battlefield: [...calmCards, ...rest] }, full);
    const fight = layout({ viewerSeat: 1, hand, battlefield: [attacker, b1, b2, ...rest] }, full);
    const done = layout({ viewerSeat: 1, hand, battlefield: [...calmCards, ...rest] }, full);
    const gapOf = (out: ReturnType<typeof layout>) => {
      const a = out.boxes.get(attacker.id)!;
      return Math.min(...[b1, b2].map((b) => out.boxes.get(b.id)!.y)) - (a.y + a.h);
    };
    expect(gapOf(fight)).toBeGreaterThanOrEqual(26);
    expect(gapOf(fight)).toBeCloseTo(28, 6);
    // Out of combat the creatures are where they always were (they glide back).
    for (const c of [attacker, b1, b2, ...rest])
      expect(done.boxes.get(c.id), c.name).toEqual(calm.boxes.get(c.id));
    expect(gapOf(calm)).toBeLessThan(14);
    // Lands, noncreatures and the hand never move for it.
    const at = (b: Box | undefined) => [b!.x, b!.y, b!.rotation];
    for (const c of [...rest.filter((c) => c.kind !== "creature"), ...hand])
      expect(at(fight.boxes.get(c.id)), c.name).toEqual(at(calm.boxes.get(c.id)));
    expect(overlaps(fight)).toEqual([]);
  });

  it("A-12: a blocker on each of several attackers, and three on one -- each faces its own, nothing covered", () => {
    for (const viewport of VIEWPORTS) {
      const attackers = ["Hill Giant", "Grizzly Bears", "Serra Angel", "Craw Wurm"].map((name) =>
        card({ seat: 2, name, attacking: true, tapped: true }),
      );
      const blockers = [
        card({ seat: 1, name: "Llanowar Elves", blocking: true, blocks: attackers[0]!.id }),
        card({ seat: 1, name: "Wall of Wood", blocking: true, blocks: attackers[1]!.id }),
        ...["Elvish Mystic", "Fyndhorn Elves", "Wood Elves"].map((name) =>
          card({ seat: 1, name, blocking: true, blocks: attackers[2]!.id }),
        ),
      ];
      const home = Array.from({ length: 6 }, (_, i) => card({ seat: 1, name: `Home ${i}` }));
      const out = layout(
        { viewerSeat: 1, hand: [], battlefield: [...attackers, ...blockers, ...home] },
        viewport,
      );
      expect(overlaps(out)).toEqual([]);
      for (const b of blockers) {
        const slot = out.slots.find((s) => s.ids.includes(b.id))!;
        expect(slot.faces).toBe(b.blocks);
        // Under its own attacker more than any other.
        const box = slot.box;
        const centre = box.x + box.w / 2;
        const nearest = [...attackers].sort((p, q) => {
          const pb = out.boxes.get(p.id)!;
          const qb = out.boxes.get(q.id)!;
          return Math.abs(pb.x + pb.w / 2 - centre) - Math.abs(qb.x + qb.w / 2 - centre);
        })[0]!;
        if (b.blocks !== attackers[2]!.id) expect(nearest.id).toBe(b.blocks);
      }
      // The three facing the Angel stand in a row, centred on it.
      const three = out.slots.filter((s) => s.faces === attackers[2]!.id).map((s) => s.box);
      const angel = out.boxes.get(attackers[2]!.id)!;
      const left = Math.min(...three.map((b) => b.x));
      const rightEdge = Math.max(...three.map((b) => b.x + b.w));
      expect((left + rightEdge) / 2).toBeCloseTo(angel.x + angel.w / 2, 4);
    }
  });

  it("A-12: a blocker of two attackers faces the first; the rest of its side steps back", () => {
    const a1 = card({ seat: 2, name: "Hill Giant", attacking: true, tapped: true });
    const a2 = card({ seat: 2, name: "Grizzly Bears", attacking: true, tapped: true });
    const wall = card({ seat: 1, name: "Two-Headed Wall", blocking: true, blocks: a1.id });
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [a1, a2, wall] }, vp);
    expect(out.slots.find((s) => s.ids.includes(wall.id))!.faces).toBe(a1.id);
    expect(overlaps(out)).toEqual([]);
  });

  it("F-0037-C: identical pairs stack, at most 15; a different blocker splits", () => {
    const list: LayoutCard[] = [];
    for (let i = 0; i < 20; i++) {
      const a = goblin(2, { attacking: true, tapped: true });
      list.push(a, goblin(1, { blocking: true, blocks: a.id, power: 5, toughness: 5 }));
    }
    const odd = goblin(2, { attacking: true, tapped: true });
    list.push(odd, card({ seat: 1, name: "Goblin Chieftain", blocking: true, blocks: odd.id }));
    const out = layout({ viewerSeat: 1, hand: [], battlefield: list }, vp);
    const hosts = out.slots.filter((s) => !s.faces && s.ids.length > 0);
    expect(hosts.map((s) => s.ids.length).sort((a, b) => a - b)).toEqual([1, 5, 15]);
    const facing = out.slots.filter((s) => s.faces);
    expect(facing.map((s) => s.ids.length).sort((a, b) => a - b)).toEqual([1, 5, 15]);
    // Each pile of blockers faces the pile of the attackers they block.
    for (const slot of facing) {
      const host = out.slots.find((s) => s.ids[0] === slot.faces)!;
      expect(host.ids).toHaveLength(slot.ids.length);
    }
    expect(overlaps(out)).toEqual([]);
  });

  it("F-0037-A: the owner's Goblin swarm, after 30 blocks, draws at most 16 cards a side", () => {
    const list: LayoutCard[] = [];
    const attackers = Array.from({ length: 85 }, () =>
      goblin(2, { attacking: true, tapped: true }),
    );
    const named = [
      "Krenko, Mob Boss",
      "Mogg Fanatic",
      "Goblin Instigator",
      "Goblin Ringleader",
      "Goblin Trashmaster",
      "Gempalm Incinerator",
    ].map((name) => card({ seat: 2, name, attacking: true, tapped: true, attackPile: "player:1" }));
    const defenders = Array.from({ length: 40 }, () => goblin(1, { power: 5, toughness: 5 }));
    attackers.forEach((a, i) => {
      if (i < 30) Object.assign(defenders[i]!, { blocking: true, blocks: a.id });
      else a.attackPile = "player:1";
    });
    list.push(...attackers, ...named, ...defenders);
    for (const name of [
      "Goblin Rabblemaster",
      "Goblin Warchief",
      "Goblin Chieftain",
      "Mogg Flunkies",
    ]) {
      list.push(card({ seat: 1, name, power: 6, toughness: 6 }));
    }
    const out = layout({ viewerSeat: 1, hand: [], battlefield: list }, vp);
    const drawn = (seat: number) =>
      out.slots.filter((s) => list.find((c) => c.id === s.ids[0])!.seat === seat).length;
    expect(drawn(2)).toBeLessThanOrEqual(16);
    expect(drawn(1)).toBeLessThanOrEqual(16);
    expect(out.overcrowded).toEqual([]);
  });
});

// Spec 0093 (owner 2026-11-16, canvas sections 2 C and 4 L-1): lands that
// stay put when tapped, in a row growing left from a 7-card hand's edge.
describe("lands that stay put (spec 0093)", () => {
  const land = (name: string, over: Partial<LayoutCard> = {}) =>
    card({
      seat: 1,
      name,
      kind: "land",
      types: name === "Dismal Backwater" ? "Land" : `Basic Land — ${name}`,
      power: null,
      toughness: null,
      ...over,
    });
  /** The spec's row: Swamp, Island, Swamp, Backwater, Plains, Swamp, Island. */
  const spec = () =>
    ["Swamp", "Island", "Swamp", "Dismal Backwater", "Plains", "Swamp", "Island"].map((n, i) =>
      land(n, { enteredAt: i + 1 }),
    );
  /** Lay out one board after another, each from the one before's land row. */
  function play(boards: LayoutCard[][], vp: Viewport, over: Partial<LayoutInput> = {}) {
    let lands: LayoutInput["previousLands"];
    return boards.map((battlefield) => {
      const out = layout(
        { viewerSeat: 1, hand: [], battlefield, previousLands: lands, ...over },
        vp,
      );
      lands = out.lands;
      return out;
    });
  }
  const tap = (list: LayoutCard[], ids: ReadonlySet<string>) =>
    list.map((c) => (ids.has(c.id) ? { ...c, tapped: true } : c));
  const slotOf = (out: ReturnType<typeof layout>, id: string) =>
    out.slots.find((s) => s.ids.includes(id))!;

  it("F-0093-A: tap each Swamp in turn -- each click finds an untapped Swamp where the last was, and no untapped pile moves at all", () => {
    for (const vp of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ]) {
      const row = spec();
      const swamps = row.filter((c) => c.name === "Swamp");
      const boards = [row];
      const tapped = new Set<string>();
      for (const s of swamps) {
        tapped.add(s.id);
        boards.push(tap(row, tapped));
      }
      const outs = play(boards, vp);
      const pointer = slotOf(outs[0]!, swamps[0]!.id).box;
      for (let k = 1; k < outs.length; k++) {
        // Every card still untapped is exactly where it was (0 px).
        for (const c of boards[k]!.filter((x) => !x.tapped))
          expect(outs[k]!.boxes.get(c.id), `${c.name} after tap ${k}`).toEqual(
            outs[k - 1]!.boxes.get(c.id),
          );
        // The next click at the same spot finds an untapped Swamp there.
        if (k < swamps.length) {
          const there = outs[k]!.slots.find(
            (sl) => sl.box.x === pointer.x && sl.box.y === pointer.y,
          )!;
          expect(there.ids).toContain(swamps[k]!.id);
        }
      }
      // All three tapped Swamps are one pile, left of every untapped land.
      const last = outs[outs.length - 1]!;
      const pile = slotOf(last, swamps[0]!.id);
      expect([...pile.ids].sort()).toEqual(swamps.map((s) => s.id).sort());
      expect(pile.box.rotation).toBe(TAPPED_TILT);
      for (const c of row.filter((x) => x.name !== "Swamp"))
        if (last.rowOf.get(c.id) === pile.row)
          expect(pile.box.x).toBeLessThan(last.boxes.get(c.id)!.x);
    }
  });

  it("F-0093-A: without the row's memory the untapped lands would close up (the jump this spec removes)", () => {
    const vp = { width: 1920, height: 1080 };
    const row = spec();
    const tapped = tap(row, new Set([row[0]!.id, row[2]!.id, row[5]!.id]));
    const fresh = layout({ viewerSeat: 1, hand: [], battlefield: row }, vp);
    const kept = play([row, tapped], vp)[1]!;
    const forgot = layout({ viewerSeat: 1, hand: [], battlefield: tapped }, vp);
    const island = row[1]!.id;
    expect(kept.boxes.get(island)).toEqual(fresh.boxes.get(island));
    expect(Math.abs(forgot.boxes.get(island)!.x - fresh.boxes.get(island)!.x)).toBeGreaterThan(50);
  });

  it("F-0093-B: the tapped group sits at the row's far left; at that side's untap step the row re-packs once, in arrival order", () => {
    const vp = { width: 1920, height: 1080 };
    const row = spec();
    const tappedIds = new Set([row[0]!.id, row[3]!.id]); // a Swamp and the Backwater
    const [, mid] = play([row, tap(row, tappedIds)], vp, { landTurns: { viewer: 3 } });
    // Each tapped card is further left than every untapped land on its line.
    for (const id of tappedIds)
      for (const c of row.filter((x) => !tappedIds.has(x.id)))
        if (mid!.rowOf.get(c.id) === mid!.rowOf.get(id))
          expect(mid!.boxes.get(id)!.x).toBeLessThan(mid!.boxes.get(c.id)!.x);
    // The Backwater's place is held: the Plains has not moved over.
    const fresh = layout({ viewerSeat: 1, hand: [], battlefield: row }, vp);
    const plains = row[4]!.id;
    expect(mid!.boxes.get(plains)).toEqual(fresh.boxes.get(plains));
    // In the same turn, untapped again (an untap effect): still held.
    const untapped = row.map((c) => ({ ...c }));
    const sameTurn = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: untapped,
        previousLands: mid!.lands,
        landTurns: { viewer: 3 },
      },
      vp,
    );
    expect(sameTurn.boxes.get(plains)).toEqual(fresh.boxes.get(plains));
    // At the side's untap step (its next turn): one re-pack, every land back
    // in arrival order, no held place left.
    const next = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: untapped,
        previousLands: mid!.lands,
        landTurns: { viewer: 5 },
      },
      vp,
    );
    expect([...next.boxes.entries()]).toEqual([...fresh.boxes.entries()]);
    // Once: laid out again in that turn, nothing moves.
    const again = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: untapped,
        previousLands: next.lands,
        landTurns: { viewer: 5 },
      },
      vp,
    );
    expect([...again.boxes.entries()]).toEqual([...next.boxes.entries()]);
    // The other side's turn (no turn given for this side) keeps the row.
    const theirTurn = layout(
      { viewerSeat: 1, hand: [], battlefield: tap(row, tappedIds), previousLands: mid!.lands },
      vp,
    );
    expect([...theirTurn.boxes.entries()]).toEqual([...mid!.boxes.entries()]);
    // A land gone (destroyed) leaves its place held until the tidy-up, which
    // closes it: the Plains slides over then, and only then.
    const without = untapped.filter((c) => c.id !== row[3]!.id);
    const held = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: without,
        previousLands: mid!.lands,
        landTurns: { viewer: 3 },
      },
      vp,
    );
    expect(held.boxes.get(plains)).toEqual(fresh.boxes.get(plains));
    const tidied = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: without,
        previousLands: held.lands,
        landTurns: { viewer: 5 },
      },
      vp,
    );
    expect(tidied.boxes.get(plains)!.x).toBeGreaterThan(fresh.boxes.get(plains)!.x);
    expect([...tidied.boxes.entries()]).toEqual([
      ...layout({ viewerSeat: 1, hand: [], battlefield: without }, vp).boxes.entries(),
    ]);
  });

  it("F-0093-C: the row grows left from a 7-card hand's left edge -- x 542 at 1080, 723 at 1440 -- and the opponent's mirrors it", () => {
    for (const [vp, x] of [
      [{ width: 1920, height: 1080 }, 542],
      [{ width: 2560, height: 1440 }, 723],
    ] as const) {
      const g = geometry(vp);
      expect(landAnchor(g)).toBeCloseTo(g.play.x + g.play.w / 2 - 2.84 * g.cardW, 6);
      expect(Math.abs(landAnchor(g) - x)).toBeLessThan(1);
      const mine = [land("Swamp"), land("Island"), land("Plains")];
      const theirs = mine.map((c) => ({ ...c, id: `${c.id}:2`, seat: 2 }));
      const out = layout({ viewerSeat: 1, hand: [], battlefield: [...mine, ...theirs] }, vp);
      const xs = mine.map((c) => out.boxes.get(c.id)!.x);
      // Land 1 rightmost, just left of the anchor; each later one further left.
      const { right: r } = tiltOverhang(g.cardW, g.cardH);
      expect(xs[0]! + g.cardW + r).toBeCloseTo(landAnchor(g) - g.inset, 6);
      expect(xs[1]!).toBeLessThan(xs[0]!);
      expect(xs[2]!).toBeLessThan(xs[1]!);
      // Mirrored: the same x, their side.
      theirs.forEach((c, i) => {
        const b = out.boxes.get(c.id)!;
        expect(b.x).toBeCloseTo(xs[i]!, 9);
        expect(b.y).toBeLessThan(vp.height / 2);
      });
    }
  });

  it("F-0093-C: drawing or playing a card moves no land (the anchor never follows the hand)", () => {
    const vp = { width: 1920, height: 1080 };
    const lands = [land("Swamp"), land("Island")];
    const hands = [0, 1, 3, 7, 9, 15].map((n) =>
      Array.from({ length: n }, (_, i) => ({ id: `card:h${i}` })),
    );
    const outs = hands.map((hand) =>
      layout({ viewerSeat: 1, hand, opponentHand: hand, battlefield: lands }, vp),
    );
    // Where it is drawn (its z is its line's order, not a place).
    const at = (b: Box | undefined) => b && { x: b.x, y: b.y, w: b.w, rotation: b.rotation };
    for (const out of outs)
      for (const c of lands) expect(at(out.boxes.get(c.id))).toEqual(at(outs[0]!.boxes.get(c.id)));
    // A creature or another permanent played moves no land either.
    const more = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...lands, ...many(3, 1, "creature"), ...many(2, 1, "other")],
      },
      vp,
    );
    for (const c of lands) expect(at(more.boxes.get(c.id))).toEqual(at(outs[0]!.boxes.get(c.id)));
  });

  it("capacity (Amendment 1): a new land never moves a land already there -- 4 left of the spot, then on right of it, then the next line", () => {
    for (const vp of VIEWPORTS) {
      const all = Array.from({ length: 30 }, (_, i) => land(`Land ${i}`, { enteredAt: i + 1 }));
      const outs = play(
        all.map((_, i) => all.slice(0, i + 1)),
        vp,
      );
      for (let k = 1; k < outs.length; k++)
        for (const c of all.slice(0, k))
          expect(outs[k]!.boxes.get(c.id), `${vp.width}x${vp.height} land ${k + 1}`).toEqual(
            outs[k - 1]!.boxes.get(c.id),
          );
    }
    const vp = { width: 1920, height: 1080 };
    const at = (n: number) =>
      layout(
        {
          viewerSeat: 1,
          hand: [],
          battlefield: Array.from({ length: n }, (_, i) => land(`L${i}`)),
        },
        vp,
      );
    const five = at(5);
    const g = five.geometry;
    const { left: L } = tiltOverhang(g.cardW, g.cardH);
    // One line: the fifth stands just right of the spot, the first four left of it.
    expect(new Set(five.slots.map((sl) => sl.row))).toEqual(new Set(["viewer:land-1"]));
    const xs = five.slots.map((sl) => sl.box.x);
    expect(xs[4]!).toBeCloseTo(landAnchor(g) + g.inset + L, 6);
    for (const x of xs.slice(0, 4)) expect(x + g.cardW).toBeLessThan(landAnchor(g));
    // Each later one further right, a full step on.
    const ten = at(10).slots.map((sl) => sl.box.x);
    for (let k = 5; k < 10; k++) expect(ten[k]! - ten[k - 1]!).toBeGreaterThan(g.cardW);
    // 13 to the line at this size; the 14th wraps to the next line.
    expect(new Set(at(13).slots.map((sl) => sl.row)).size).toBe(1);
    expect(new Set(at(14).slots.map((sl) => sl.row)).size).toBe(2);
  });

  it("capacity (Amendment 1): with no line to spare, tapping a full row moves no untapped place -- the tapped group closes up at the row's far left (spec 0258 item 24); full size, the untapped lands as with no others", () => {
    const vp = { width: 1920, height: 1080 };
    // Creatures take the two lines from the middle (spec 0150: the others
    // stand at the land row's end, or the middle line's, never the lands').
    const rest = [...many(20, 1, "creature"), ...many(6, 1, "other")];
    const lands = ["Swamp", "Island", "Watery Grave", "Drowned Catacomb"].map((n) => land(n));
    const boards = [lands];
    const tapped = new Set<string>();
    for (const c of lands) {
      tapped.add(c.id);
      boards.push(tap(lands, tapped));
    }
    const outs = play(
      boards.map((b) => [...rest, ...b]),
      vp,
    );
    const anchor = landAnchor(outs[0]!.geometry);
    // Spec 0150's land guards: the untapped lands stand as with no others at
    // all (spec 0256: the tapped ones close up beside the others instead).
    const bare = play(boards, vp);
    for (let k = 1; k < outs.length; k++) {
      expect(outs[k]!.scales.viewer).toBe(1);
      for (const c of boards[k]!.filter((x) => !x.tapped))
        expect(placeOf(outs[k]!.boxes.get(c.id)!)).toEqual(placeOf(bare[k]!.boxes.get(c.id)!));
      expect(
        new Set(outs[k]!.slots.filter((sl) => sl.row.includes("land")).map((sl) => sl.row)).size,
      ).toBe(1);
      for (const c of boards[k]!.filter((x) => !x.tapped))
        expect(outs[k]!.boxes.get(c.id)).toEqual(outs[0]!.boxes.get(c.id));
    }
    // Spec 0258 item 24 (Decision 123): every tapped one stays left of the
    // spot, overlapping the others (was: three tapped carried on right of it).
    for (let k = 1; k < outs.length; k++)
      for (const c of boards[k]!.filter((x) => x.tapped))
        expect(outs[k]!.boxes.get(c.id)!.x, `${k} tapped`).toBeLessThan(anchor);
  });

  it("capacity (Amendment 1) as amended by 0150: when the others share the land line, the lands stand as with no others and end a gap before them", () => {
    const vp = { width: 1920, height: 1080 };
    // Attackers make a fourth kind of line: the others share the land line.
    const attackers = many(2, 1, "creature").map((c) => ({
      ...c,
      name: `attacker ${c.id}`,
      attacking: true,
      tapped: true,
    }));
    const lands = Array.from({ length: 3 }, (_, i) => land(`Land ${i}`));
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...attackers, ...many(1, 1, "creature"), ...many(2, 1, "other"), ...lands],
      },
      vp,
    );
    expect(out.sharing.viewer).toBe("land");
    const anchor = landAnchor(out.geometry);
    for (const c of lands) expect(out.boxes.get(c.id)!.x + out.geometry.cardW).toBeLessThan(anchor);
    const bare = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...attackers, ...many(1, 1, "creature"), ...lands],
      },
      vp,
    );
    for (const c of lands)
      expect(placeOf(out.boxes.get(c.id)!)).toEqual(placeOf(bare.boxes.get(c.id)!));
    const line = out.lines.find((l) => l.id === "viewer:land-1" && l.kind === "land")!;
    const others = out.lines.find((l) => l.id === "viewer:other-1")!;
    expect(line.rect.x + line.rect.w).toBeCloseTo(
      others.rect.x - 0.5 * out.geometry.referencePitch,
      6,
    );
  });

  it("F-0093-D: picking a land to pay (0070) moves only that land, to the row's far left; taking it back returns it to its place", () => {
    const vp = { width: 1920, height: 1080 };
    const row = spec();
    const swamp = row[0]!;
    const picked = row.map((c) => (c.id === swamp.id ? { ...c, paying: "lean" as const } : c));
    const [start, pick, back, again] = play([row, picked, row, picked], vp);
    for (const c of row) {
      if (c.id === swamp.id) continue;
      expect(pick!.boxes.get(c.id)).toEqual(start!.boxes.get(c.id));
      expect(back!.boxes.get(c.id)).toEqual(start!.boxes.get(c.id));
      expect(again!.boxes.get(c.id)).toEqual(start!.boxes.get(c.id));
    }
    // It stands apart, leaning, further left than every other land on its line.
    const b = pick!.boxes.get(swamp.id)!;
    expect(slotOf(pick!, swamp.id).ids).toEqual([swamp.id]);
    expect(b.rotation).toBe(TAPPED_TILT);
    for (const c of row)
      if (c.id !== swamp.id && pick!.rowOf.get(c.id) === pick!.rowOf.get(swamp.id))
        expect(b.x).toBeLessThan(pick!.boxes.get(c.id)!.x);
    // Taken back, it is in its pile again; picked again, at the same spot.
    expect(back!.boxes.get(swamp.id)).toEqual(start!.boxes.get(swamp.id));
    expect(again!.boxes.get(swamp.id)).toEqual(b);
    // Two picked, the first taken back: the second stays where it stood, and
    // the first, picked again, goes back to the place it left in the group.
    const island = row[1]!;
    const both = row.map((c) =>
      c.id === swamp.id || c.id === island.id ? { ...c, paying: "lean" as const } : c,
    );
    const onlyIsland = row.map((c) => (c.id === island.id ? { ...c, paying: "lean" as const } : c));
    const [, two, one, twoAgain] = play([row, both, onlyIsland, both], vp);
    expect(one!.boxes.get(island.id)).toEqual(two!.boxes.get(island.id));
    expect(twoAgain!.boxes.get(swamp.id)).toEqual(two!.boxes.get(swamp.id));
    // Paid: tapped where they were picked -- the tapped piles take the places
    // the picks held, nothing glides further on.
    const paid = row.map((c) =>
      c.id === swamp.id || c.id === island.id ? { ...c, tapped: true } : c,
    );
    const [, picks, done] = play([row, both, paid], vp);
    for (const c of [swamp, island])
      expect(done!.boxes.get(c.id)!.x).toBeCloseTo(picks!.boxes.get(c.id)!.x, 6);
  });

  it("a held spot (spec 0079) takes its land's place when that place is empty", () => {
    const vp = { width: 1920, height: 1080 };
    const row = [land("Swamp"), land("Dismal Backwater"), land("Plains")];
    const gone = row[1]!;
    const held = { ...gone, id: `held:${gone.id}`, held: true };
    const [before, after] = play([row, [row[0]!, row[2]!, held]], vp);
    expect(after!.boxes.get(held.id)).toEqual(before!.boxes.get(gone.id));
    expect(after!.boxes.get(row[2]!.id)).toEqual(before!.boxes.get(row[2]!.id));
  });

  it("laying out again from its own row changes nothing (the memory is a fixed point)", () => {
    for (const n of [1, 9, 23, 60]) {
      const input = board(n);
      const first = layout(input, VIEWPORTS[0]!);
      const again = layout({ ...input, previousLands: first.lands }, VIEWPORTS[0]!);
      expect([...again.boxes.entries()]).toEqual([...first.boxes.entries()]);
      expect(again.lands).toEqual(first.lands);
    }
  });
});

// Spec 0150 (owner 2026-12-04, "D+F", "Tokens by the lands", "Normal +
// Compact 75%"): noncreatures at the land row's right end, the rest at the
// middle line's right end; creature rows fill first; two sizes.
describe("placement regions (spec 0150)", () => {
  const vp = { width: 1920, height: 1080 };
  const noncreature = (seat: number, name: string, types: string, over: Partial<LayoutCard> = {}) =>
    card({ seat, name, kind: "other", types, power: null, toughness: null, ...over });
  const treasure = (seat = 1) =>
    noncreature(seat, "Treasure", "Token Artifact — Treasure", { token: true });
  const rowsOf = (out: ReturnType<typeof layout>, cards: readonly LayoutCard[]) =>
    new Set(cards.map((c) => out.rowOf.get(c.id)));
  /** Lay out boards one after another, each with the one before's memory, as Board passes it. */
  function play(boards: LayoutCard[][], viewport: Viewport = vp) {
    let before: ReturnType<typeof layout> | undefined;
    return boards.map((battlefield) => {
      const out = layout(
        {
          viewerSeat: 1,
          hand: [],
          battlefield,
          ...(before
            ? {
                previousScale: before.scales,
                previousLands: before.lands,
                previousOverflow: before.overflow,
                previousLayout: before,
              }
            : {}),
        },
        viewport,
      );
      before = out;
      return out;
    });
  }

  it("regionRank: tokens, then other noncreatures, then planeswalkers and battles", () => {
    expect(regionRank(treasure())).toBe(0);
    expect(regionRank(noncreature(1, "Clue", "Token Artifact — Clue", { token: true }))).toBe(0);
    expect(regionRank(noncreature(1, "Mind Stone", "Artifact"))).toBe(1);
    expect(regionRank(noncreature(1, "Curse", "Enchantment — Aura Curse"))).toBe(1);
    expect(regionRank(noncreature(1, "?", "", { faceDown: true, known: false }))).toBe(1);
    expect(regionRank(noncreature(1, "Jace", "Legendary Planeswalker — Jace"))).toBe(2);
    expect(regionRank(noncreature(1, "Siege", "Battle — Siege"))).toBe(2);
    // A planeswalker token is a planeswalker; a creature type after the dash is not.
    expect(
      regionRank(noncreature(1, "Walker", "Token Legendary Planeswalker — Bob", { token: true })),
    ).toBe(2);
    expect(regionRank(noncreature(1, "Odd", "Artifact — Battle Planeswalker"))).toBe(1);
  });

  it("the Treasure case: one Treasure costs the creatures nothing -- their second row opens at 17, full size, at 1920x1080", () => {
    for (const withTreasure of [false, true]) {
      const lands = many(6, 1, "land");
      const t = treasure();
      const at = (n: number) =>
        layout(
          {
            viewerSeat: 1,
            hand: [],
            battlefield: [...many(n, 1, "creature"), ...lands, ...(withTreasure ? [t] : [])],
            // A layout before with nothing on a middle line: a newcomer is not "moving back".
            previousOverflow: { viewer: [] },
          },
          vp,
        );
      const sixteen = at(16);
      const seventeen = at(17);
      expect(
        sixteen.lines.filter((l) => l.side === "viewer" && l.kind === "creature"),
      ).toHaveLength(1);
      expect(
        seventeen.lines.filter((l) => l.side === "viewer" && l.kind === "creature"),
      ).toHaveLength(2);
      expect(seventeen.scales.viewer).toBe(1);
      if (withTreasure) {
        // The Treasure stands at the land row's right end.
        expect(seventeen.rowOf.get(t.id)).toBe("viewer:other-1");
        expect(seventeen.boxes.get(t.id)!.y).toBe(seventeen.boxes.get(lands[0]!.id)!.y);
        const g = seventeen.geometry;
        expect(right(seventeen.boxes.get(t.id)!)).toBeCloseTo(g.play.w - g.inset, 6);
      }
    }
  });

  it("order: tokens nearest the lands, then other noncreatures, planeswalkers and battles last -- oldest first; the overflow is the last of them", () => {
    // Arrival order (enteredAt) is not the snapshot's order: the layout uses arrival.
    const walker = noncreature(1, "Jace", "Legendary Planeswalker — Jace", { enteredAt: 1 });
    const battle = noncreature(1, "Siege", "Battle — Siege", { enteredAt: 2 });
    const stone = noncreature(1, "Mind Stone", "Artifact", { enteredAt: 3 });
    const aura = noncreature(1, "Glorious Anthem", "Enchantment", { enteredAt: 4 });
    const food = noncreature(1, "Food", "Token Artifact — Food", { token: true, enteredAt: 6 });
    const clue = noncreature(1, "Clue", "Token Artifact — Clue", { token: true, enteredAt: 5 });
    const lands = many(3, 1, "land").map((c, i) => ({ ...c, enteredAt: 10 + i }));
    const cards = [food, aura, walker, clue, battle, stone];
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [...cards, ...lands] }, vp);
    expect(rowsOf(out, cards)).toEqual(new Set(["viewer:other-1"]));
    const xs = [clue, food, stone, aura, walker, battle].map((c) => out.boxes.get(c.id)!.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    // Crowded (lands enough to leave room for only a few): the planeswalker
    // and the battle are the ones on the middle line, nearest the creatures.
    // (Spec 0256: nine, not eleven -- room for tapped lands is kept beside them.)
    const crowdedLands = many(9, 1, "land").map((c, i) => ({ ...c, enteredAt: 10 + i }));
    const crowded = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...cards, ...crowdedLands, ...many(8, 1, "creature")],
      },
      vp,
    );
    expect(crowded.overflow.viewer.length).toBeGreaterThan(0);
    expect(crowded.overflow.viewer).toContain(battle.id);
    expect(crowded.overflow.viewer).toContain(walker.id);
    expect(crowded.overflow.viewer).not.toContain(clue.id);
    for (const c of [clue, food]) expect(crowded.rowOf.get(c.id)).toBe("viewer:other-1");
  });

  it("the overflow stands right-aligned at the middle line's right end, a gap from the creatures -- never centred under them", () => {
    const creatures = many(20, 1, "creature");
    // (Spec 0256: 14, not 16 -- room for tapped lands is kept beside the lands.)
    const others = many(14, 1, "other");
    const out = layout(
      { viewerSeat: 1, hand: [], battlefield: [...creatures, ...others, ...many(8, 1, "land")] },
      vp,
    );
    const g = out.geometry;
    expect(out.scales.viewer).toBe(1);
    const lines = linesOf(out);
    const overflow = lines.get("viewer:other-2")!;
    const host = lines.get("viewer:creature-2")!;
    // It shares the creatures' second row: creatures from the left, the
    // overflow ending at the line's right end, SHARE_GAP between.
    expect(overflow.rect.y).toBe(host.rect.y);
    expect(overflow.rect.x + overflow.rect.w).toBeCloseTo(g.play.w - g.inset, 6);
    expect(overflow.rect.x - (host.rect.x + host.rect.w)).toBeGreaterThanOrEqual(
      0.5 * g.referencePitch - EPS,
    );
    const onIt = out.slots.filter((s) => s.row === "viewer:other-2").map((s) => s.box);
    const mine = out.slots.filter((s) => s.row === "viewer:creature-2").map((s) => s.box);
    expect(onIt.length).toBeGreaterThan(0);
    // Side by side, and every one right of every creature on the line.
    const xs = onIt.map((b) => b.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++)
      expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(g.cardW - EPS);
    expect(Math.min(...xs)).toBeGreaterThan(Math.max(...mine.map(right)));
    expect(Math.max(...onIt.map(right))).toBeCloseTo(g.play.w - g.inset, 6);
    // With one creature row, the overflow alone on the middle line: right-aligned still.
    const few = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...many(6, 1, "creature"), ...others, ...many(8, 1, "land")],
      },
      vp,
    );
    const alone = linesOf(few).get("viewer:other-2")!;
    expect(alone.shared).toBeUndefined();
    expect(alone.rect.y).toBeCloseTo(host.rect.y, 6);
    const boxes = few.slots.filter((s) => s.row === "viewer:other-2").map((s) => s.box);
    expect(boxes.length).toBeGreaterThan(1);
    expect(Math.max(...boxes.map(right))).toBeCloseTo(g.play.w - g.inset, 6);
  });

  it("fill-first: a creature row holds every creature it can side by side before the next opens; an arrival moves no creature between rows", () => {
    const lands = many(6, 1, "land");
    const creatures = many(26, 1, "creature");
    const outs = Array.from({ length: 10 }, (_, k) =>
      layout(
        { viewerSeat: 1, hand: [], battlefield: [...creatures.slice(0, 17 + k), ...lands] },
        vp,
      ),
    );
    const first = (o: ReturnType<typeof layout>) =>
      creatures.filter((c) => o.rowOf.get(c.id) === "viewer:creature-1").length;
    // The first row full (16 side by side at 1920x1080), the rest behind:
    // never the even split (9 + 8 for 17).
    expect(first(outs[0]!)).toBe(16);
    for (let k = 1; k < outs.length; k++) {
      expect(first(outs[k]!)).toBe(16);
      for (const c of creatures.slice(0, 16 + k))
        expect(outs[k]!.rowOf.get(c.id)).toBe(outs[k - 1]!.rowOf.get(c.id));
      // And the first row's cards do not move at all.
      for (const c of creatures.slice(0, 16))
        expect(outs[k]!.boxes.get(c.id)!.x).toBe(outs[k - 1]!.boxes.get(c.id)!.x);
    }
  });

  it("two sizes: Normal and Compact 75%, nothing between, on every board up to 200", () => {
    expect([...SIZE_STEPS]).toEqual([1, 0.75]);
    const seen = new Set<number>();
    for (const viewport of VIEWPORTS) {
      for (const n of [10, 40, 80, 120, 200]) {
        const out = layout(syntheticBoard(n, 30, n), viewport);
        for (const side of ["viewer", "opponent"] as const) seen.add(out.scales[side]);
        for (const slot of out.slots) expect([1, 0.75]).toContain(slot.box.scale);
      }
    }
    // The sweep reached both (TEST-001).
    expect(seen).toEqual(new Set([1, 0.75]));
  });

  it("hysteresis: one card coming and going at the Normal/Compact boundary never flips the size", () => {
    const base = [...many(60, 1, "creature"), ...many(8, 1, "land"), ...many(6, 1, "other")];
    const extra = many(40, 1, "creature");
    // Grow until the side goes Compact.
    let n = 0;
    while (
      layout({ viewerSeat: 1, hand: [], battlefield: [...base, ...extra.slice(0, n)] }, vp).scales
        .viewer === 1
    )
      n++;
    expect(n).toBeLessThan(extra.length);
    const full = [...base, ...extra.slice(0, n)];
    const less = full.slice(0, -1);
    expect(layout({ viewerSeat: 1, hand: [], battlefield: less }, vp).scales.viewer).toBe(1);
    // Toggle that card 20 times, each layout from the one before.
    const boards = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? full : less));
    const outs = play(boards);
    for (const o of outs) expect(o.scales.viewer).toBe(0.75);
  });

  it("stickiness: a noncreature pushed onto the middle line goes back only with a card's room to spare", () => {
    const creatures = many(6, 1, "creature");
    const others = many(8, 1, "other");
    const lands = many(14, 1, "land");
    const at = (l: number) => [...creatures, ...others, ...lands.slice(0, l)];
    // The land counts at which one more land pushes a noncreature off the land row.
    const cold = (l: number) => layout({ viewerSeat: 1, hand: [], battlefield: at(l) }, vp);
    let l = 1;
    while (
      l < lands.length - 2 &&
      cold(l + 1).overflow.viewer.length <= cold(l).overflow.viewer.length
    )
      l++;
    const before = cold(l).overflow.viewer.length;
    expect(cold(l + 1).overflow.viewer.length).toBeGreaterThan(before);
    // A land arrives: noncreatures go to the middle line. It leaves again
    // (and, here, its place is not held -- no previousLands): a fresh layout
    // would put them all back; with the memory, the last one stays where it
    // is, as one card's room to spare is not there for it.
    const from = (l: number, out: ReturnType<typeof layout>) =>
      layout(
        {
          viewerSeat: 1,
          hand: [],
          battlefield: at(l),
          previousOverflow: out.overflow,
          previousScale: out.scales,
        },
        vp,
      );
    const pushed = from(l + 1, cold(l));
    const moved = pushed.overflow.viewer.filter((id) => !cold(l).overflow.viewer.includes(id));
    expect(moved.length).toBeGreaterThan(0);
    const left = from(l, pushed);
    const stayed = moved.filter((id) => left.overflow.viewer.includes(id));
    expect(stayed.length).toBeGreaterThan(0);
    for (const id of stayed) expect(cold(l).overflow.viewer).not.toContain(id);
    // A fixed point: laying out again from its own memory changes nothing.
    const again = from(l, left);
    expect(again.overflow).toEqual(left.overflow);
    expect([...again.boxes.entries()]).toEqual([...left.boxes.entries()]);
    // With room to spare (lands enough fewer), it goes back.
    let back = l;
    let out = left;
    while (back > 0 && out.overflow.viewer.includes(stayed[0]!)) out = from(--back, out);
    expect(out.overflow.viewer).not.toContain(stayed[0]);
    expect(back).toBeLessThan(l);
  });

  it("land guards: the noncreatures never move an untapped land or change its line -- each stands as with no noncreatures", () => {
    let boards = 0;
    for (const viewport of VIEWPORTS) {
      for (const input of [
        ...SCENARIO_NAMES.map((n) => scenarioBoard(n)!),
        ...[12, 30, 50, 90, 200].map((n) => syntheticBoard(n, 30, n)),
        ...COUNTS.map((n) => board(n)),
      ]) {
        const out = layout(input, viewport);
        const bare = layout(
          {
            ...input,
            battlefield: input.battlefield.filter(
              (c) => kindOf(c) !== "other" || c.attachedTo !== null,
            ),
          },
          viewport,
        );
        for (const side of ["viewer", "opponent"] as const) {
          // (A side the others take Compact is laid at another size: nothing to compare.)
          if (out.scales[side] !== bare.scales[side]) continue;
          boards++;
          for (const c of input.battlefield) {
            // (Spec 0256: a tapped land closes up beside the others; the rest never move.)
            if (kindOf(c) !== "land" || c.attachedTo !== null || c.tapped) continue;
            if ((c.seat === input.viewerSeat) !== (side === "viewer")) continue;
            expect(out.rowOf.get(c.id)).toBe(bare.rowOf.get(c.id));
            const at = out.boxes.get(c.id)!;
            const alone = bare.boxes.get(c.id)!;
            expect(at.x).toBeCloseTo(alone.x, 6);
            expect({ ...placeOf(at), x: 0 }).toEqual({ ...placeOf(alone), x: 0 });
          }
        }
      }
    }
    expect(boards).toBeGreaterThan(100);
  });

  it("with no noncreatures the board is as before spec 0150, but for fill-first rows (measured on the pre-0150 layout)", () => {
    // From the pre-0150 layout() (origin/main 6124e966), at 1920x1080: the
    // size, the lines' tops and every land's place.
    const before = [
      {
        c: 10,
        l: 6,
        t: 0,
        rows: 1,
        ys: [542.7, 842.07],
        lands: [128.51, 429.97, 66.51, 317.2, 4.51, 204.43],
      },
      {
        c: 24,
        l: 6,
        t: 3,
        rows: 2,
        ys: [542.7, 687.2, 842.07],
        lands: [128.51, 429.97, 66.51, 317.2, 4.51, 204.43],
      },
      {
        c: 30,
        l: 14,
        t: 2,
        rows: 2,
        ys: [542.7, 687.2, 842.07],
        lands: [
          899.73, 429.97, 1004.04, 317.2, 1108.35, 204.43, 1212.66, 91.65, 1316.97, 546.47, 1421.28,
          659.24, 1525.59, 772.01,
        ],
      },
      {
        c: 40,
        l: 9,
        t: 4,
        rows: 2,
        ys: [542.7, 687.2, 842.07],
        lands: [571.78, 429.97, 684.55, 317.2, 797.32, 204.43, 910.1, 91.65, 1022.87],
      },
    ];
    for (const b of before) {
      const lands = many(b.l, 1, "land", 2);
      const creatures = many(b.c, 1, "creature", b.t);
      const out = layout({ viewerSeat: 1, hand: [], battlefield: [...creatures, ...lands] }, vp);
      expect(out.scales.viewer).toBe(1);
      expect(out.overflow.viewer).toEqual([]);
      expect(out.sharing.viewer).toBeNull();
      const mine = out.lines.filter((l) => l.side === "viewer");
      expect(mine.map((l) => +l.rect.y.toFixed(2))).toEqual(b.ys);
      expect(rowsOf(out, creatures).size).toBe(b.rows);
      lands.forEach((c, i) => {
        expect(out.boxes.get(c.id)!.x).toBeCloseTo(b.lands[i]!, 1);
        expect(out.boxes.get(c.id)!.y).toBeCloseTo(845.82, 1);
      });
    }
  });

  it("the opponent's side: the same region at the same x, at its own (top) edge", () => {
    for (const viewport of [vp, { width: 3440, height: 1440 }]) {
      const mine = [...many(10, 1, "creature"), ...many(6, 1, "land"), ...many(4, 1, "other")];
      const theirs = [...many(10, 2, "creature"), ...many(6, 2, "land"), ...many(4, 2, "other")];
      const out = layout({ viewerSeat: 1, hand: [], battlefield: [...mine, ...theirs] }, viewport);
      const a = mine.filter((c) => c.kind === "other").map((c) => out.boxes.get(c.id)!);
      const b = theirs.filter((c) => c.kind === "other").map((c) => out.boxes.get(c.id)!);
      expect(
        rowsOf(
          out,
          theirs.filter((c) => c.kind === "other"),
        ),
      ).toEqual(new Set(["opponent:other-1"]));
      a.forEach((box, i) => {
        expect(b[i]!.x).toBeCloseTo(box.x, 6);
        // Mirrored about the middle: on the opponent's land line at the top.
        expect(b[i]!.y + b[i]!.h).toBeCloseTo(viewport.height - box.y, 6);
      });
      expect(b[0]!.y).toBe(out.boxes.get(theirs.find((c) => c.kind === "land")!.id)!.y);
    }
  });

  it("combat: when creatures step forward no noncreature changes line -- unless the lands do", () => {
    let calmBoards = 0;
    for (const n of [12, 20, 30]) {
      const input = board(n);
      const calm = layout(input, vp);
      const attackers = input.battlefield
        .filter((c) => c.seat === 1 && c.kind === "creature" && !c.tapped)
        .slice(0, 3)
        .map((c) => c.id);
      const fight = layout(
        {
          ...input,
          battlefield: input.battlefield.map((c) =>
            attackers.includes(c.id) ? { ...c, attacking: true, attackPile: "player:2" } : c,
          ),
          previousScale: calm.scales,
          previousLands: calm.lands,
          previousOverflow: calm.overflow,
        },
        vp,
      );
      for (const seat of [1, 2]) {
        // Spec 0040's spare line: at Compact with the lands on two lines,
        // the front line takes the lands' second one, and the overflow (at
        // the line next to the lands) moves in with them -- the lands decide.
        const landsMoved = input.battlefield.some(
          (c) =>
            c.seat === seat && c.kind === "land" && fight.rowOf.get(c.id) !== calm.rowOf.get(c.id),
        );
        if (landsMoved) continue;
        calmBoards++;
        for (const c of input.battlefield) {
          if (c.kind !== "other" || c.seat !== seat) continue;
          expect(fight.rowOf.get(c.id), `${n} ${c.id}`).toBe(calm.rowOf.get(c.id));
          expect(fight.boxes.get(c.id)!.y, `${n} ${c.id}`).toBe(calm.boxes.get(c.id)!.y);
        }
      }
    }
    expect(calmBoards).toBeGreaterThanOrEqual(5);
  });

  it("a card whose type or controller changes is placed again by the same rules on its next board", () => {
    const lands = many(4, 1, "land");
    const relic = noncreature(1, "Mishra's Factory", "Artifact");
    const out = layout({ viewerSeat: 1, hand: [], battlefield: [...lands, relic] }, vp);
    expect(out.rowOf.get(relic.id)).toBe("viewer:other-1");
    // Animated: the worker says creature, so it stands with the creatures.
    const animated = { ...relic, kind: "creature", types: "Artifact Creature — Assembly-Worker" };
    const live = layout({ viewerSeat: 1, hand: [], battlefield: [...lands, animated] }, vp);
    expect(live.rowOf.get(relic.id)).toBe("viewer:creature-1");
    // Stolen: it joins the other side's region.
    const stolen = layout(
      { viewerSeat: 1, hand: [], battlefield: [...lands, { ...relic, seat: 2 }] },
      vp,
    );
    expect(stolen.rowOf.get(relic.id)).toBe("opponent:other-1");
    // Now a planeswalker (a type change): after the token, not before it.
    const clue = noncreature(1, "Clue", "Token Artifact — Clue", { token: true });
    const changed = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...lands, { ...relic, types: "Legendary Planeswalker — Karn" }, clue],
      },
      vp,
    );
    expect(changed.boxes.get(relic.id)!.x).toBeGreaterThan(changed.boxes.get(clue.id)!.x);
    const plain = layout({ viewerSeat: 1, hand: [], battlefield: [...lands, relic, clue] }, vp);
    expect(plain.boxes.get(relic.id)!.x).toBeGreaterThan(plain.boxes.get(clue.id)!.x);
    const first = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield: [...lands, clue, noncreature(1, "Jace", "Planeswalker — Jace"), relic],
      },
      vp,
    );
    const xs = first.slots.filter((s) => s.row === "viewer:other-1").map((s) => s.ids[0]);
    expect(xs[0]).toBe(clue.id);
    expect(xs[xs.length - 1]).not.toBe(relic.id);
  });
});

// Combat boards laid one after another (specs 0163, 0164).
/** Each card's drawn left and right edge, a tapped card's lean included. */
const span = (b: Box) => [b.x - reach(b).left, b.x + b.w + reach(b).right] as const;
const rowsOf = (out: ReturnType<typeof layout>, cards: readonly LayoutCard[]) =>
  new Set(cards.map((c) => out.rowOf.get(c.id)));
/** Lay out boards one after another, each with the one before's memory, as Board passes it. */
function play(boards: LayoutCard[][], viewport: Viewport) {
  let before: ReturnType<typeof layout> | undefined;
  return boards.map((battlefield) => {
    const out = layout(
      {
        viewerSeat: 1,
        hand: [],
        battlefield,
        ...(before
          ? {
              previousScale: before.scales,
              previousLands: before.lands,
              previousOverflow: before.overflow,
              previousLayout: before,
            }
          : {}),
      },
      viewport,
    );
    before = out;
    return out;
  });
}
/** No card of one kind's slots covers a card of the other's, leans included. */
function crossings(
  out: ReturnType<typeof layout>,
  a: readonly LayoutCard[],
  b: readonly LayoutCard[],
): string[] {
  const found: string[] = [];
  for (const p of a)
    for (const q of b) {
      const x = out.boxes.get(p.id)!;
      const y = out.boxes.get(q.id)!;
      const [pl, pr] = span(x);
      const [ql, qr] = span(y);
      const across = Math.min(pr, qr) - Math.max(pl, ql);
      const down = Math.min(x.y + x.h, y.y + y.h) - Math.max(x.y, y.y);
      if (across > 0.5 && down > 0.5) found.push(`${p.name} / ${q.name}`);
    }
  return found;
}
const attack = (cards: readonly LayoutCard[], who: readonly LayoutCard[]) =>
  cards.map((c) =>
    who.some((a) => a.id === c.id)
      ? { ...c, attacking: true, tapped: true, attackPile: "player:2" }
      : c,
  );
const after = (cards: readonly LayoutCard[], who: readonly LayoutCard[]) =>
  cards.map((c) => (who.some((a) => a.id === c.id) ? { ...c, tapped: true } : c));

// Spec 0163 (owner 2026-12-07, option B "Nothing moves"): a side in combat at
// Normal size whose lands take two lines and whose every creature is on the
// front line has no middle line. Its noncreatures keep the right end of the
// front line, where they stood before the combat, and no land moves.
describe("lands never move in combat (spec 0163)", () => {
  it("the attacking side keeps Normal; every land and every noncreature stays put before, during and after; the noncreatures at the front line's right end, covering nothing", () => {
    let cases = 0;
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
      { width: 1920, height: 947 },
    ]) {
      for (const others of [1, 3, 6]) {
        const lands = many(26, 1, "land", 3);
        const attackers = many(3, 1, "creature");
        const stuff = many(others, 1, "other");
        const theirs = [...many(2, 2, "creature"), ...many(4, 2, "land")];
        const calmBoard = [...attackers, ...lands, ...stuff, ...theirs];
        const [calm, fight, done] = play(
          [calmBoard, attack(calmBoard, attackers), after(calmBoard, attackers)],
          viewport,
        );
        const label = `${viewport.width}x${viewport.height}, ${others} other`;
        // The case itself (EVID-003): before the attack the noncreatures stand
        // on the middle line (no land row end is free, spec 0093 Amendment 1);
        // during it the front line and two land lines take all three lines.
        expect(calm!.scales.viewer, label).toBe(1);
        expect(new Set(calm!.overflow.viewer), label).toEqual(new Set(stuff.map((c) => c.id)));
        expect(rowsOf(fight!, attackers), label).toEqual(new Set(["viewer:creature-1"]));
        expect(rowsOf(fight!, lands), label).toEqual(new Set(["viewer:land-1", "viewer:land-2"]));
        // Normal size, before, during and after.
        expect(fight!.scales.viewer, label).toBe(1);
        expect(done!.scales.viewer, label).toBe(1);
        // No land moves: the same line, the same place, all three times.
        for (const c of lands) {
          for (const out of [fight!, done!]) {
            expect(out.rowOf.get(c.id), `${label} ${c.name}`).toBe(calm!.rowOf.get(c.id));
            expect(placeOf(out.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
              placeOf(calm!.boxes.get(c.id)!),
            );
          }
        }
        // The noncreatures stay where they stood before combat...
        for (const c of stuff) {
          for (const out of [fight!, done!]) {
            expect(out.rowOf.get(c.id), `${label} ${c.name}`).toBe(calm!.rowOf.get(c.id));
            expect(placeOf(out.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
              placeOf(calm!.boxes.get(c.id)!),
            );
          }
        }
        // ... which is the front line's right end: the attackers' line, to the rail.
        const g = fight!.geometry;
        const front = fight!.boxes.get(attackers[0]!.id)!;
        const ends = stuff.map((c) => fight!.boxes.get(c.id)!);
        for (const b of ends) expect(b.y, label).toBeCloseTo(front.y, 6);
        expect(Math.max(...ends.map((b) => span(b)[1])), label).toBeCloseTo(
          g.play.x + g.play.w - g.inset,
          6,
        );
        // Nothing covers anything: noncreatures, attackers, lands, the other side.
        expect(crossings(fight!, stuff, attackers), label).toEqual([]);
        expect(crossings(fight!, [...stuff, ...attackers], lands), label).toEqual([]);
        expect(crossings(fight!, [...stuff, ...attackers, ...lands], theirs), label).toEqual([]);
        // (Only the tapped lands' group closes up, as before the combat: spec 0093.)
        expect(overlaps(fight!), label).toEqual(overlaps(calm!));
        cases++;
      }
    }
    expect(cases).toBe(9);
  });

  it("the defending side: blockers stand facing their attackers, the noncreatures keep the front line's right end, no land moves", () => {
    for (const [viewport, count] of [
      [{ width: 1920, height: 1080 }, 3],
      [{ width: 2560, height: 1440 }, 3],
      [{ width: 1920, height: 1080 }, 12],
    ] as const) {
      // The viewer attacks with 3 (or 12: the last two blocked, facing which
      // the blockers would stand where the noncreatures are); the opponent
      // (26 lands, every third tapped) blocks with both its creatures, so its
      // front line is its blockers and no creature stands behind them.
      const attackers = many(count, 1, "creature");
      const blocks = count === 3 ? attackers.slice(0, 2) : attackers.slice(-2);
      const mine = many(4, 1, "land");
      const lands = many(26, 2, "land", 3);
      const blockers = many(2, 2, "creature");
      const stuff = many(3, 2, "other");
      const calmBoard = [...attackers, ...mine, ...lands, ...blockers, ...stuff];
      const declared = attack(calmBoard, attackers);
      const blocked = declared.map((c) => {
        const n = blockers.findIndex((b) => b.id === c.id);
        if (n >= 0) return { ...c, blocking: true, blocks: blocks[n]!.id };
        // A blocked attacker no longer piles with what it attacks (inCombat).
        const copy = { ...c };
        if (attackers.some((a) => a.id === c.id)) delete copy.attackPile;
        return copy;
      });
      const [calm, , fight, done] = play(
        [calmBoard, declared, blocked, after(calmBoard, attackers)],
        viewport,
      );
      const label = `${viewport.width}x${viewport.height}, ${count} attackers`;
      expect(rowsOf(fight!, blockers), label).toEqual(new Set(["opponent:creature-1"]));
      expect(rowsOf(fight!, lands), label).toEqual(new Set(["opponent:land-1", "opponent:land-2"]));
      expect(fight!.scales.opponent, label).toBe(1);
      for (const c of [...lands, ...stuff]) {
        for (const out of [fight!, done!]) {
          expect(out.rowOf.get(c.id), `${label} ${c.name}`).toBe(calm!.rowOf.get(c.id));
          expect(placeOf(out.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
            placeOf(calm!.boxes.get(c.id)!),
          );
        }
      }
      // Each blocker faces its attacker (with 3 attackers there is room to).
      if (count === 3)
        blockers.forEach((b, n) => {
          const bx = fight!.boxes.get(b.id)!;
          const ax = fight!.boxes.get(blocks[n]!.id)!;
          expect(bx.x + bx.w / 2, `${label} ${b.name}`).toBeCloseTo(ax.x + ax.w / 2, 6);
        });
      expect(crossings(fight!, stuff, blockers), label).toEqual([]);
      expect(crossings(fight!, [...stuff, ...blockers], lands), label).toEqual([]);
      expect(overlaps(fight!), label).toEqual([]);
    }
  });

  it("a crowded front line shares with the noncreatures, and still nothing covers anything", () => {
    const vp = { width: 1920, height: 1080 };
    for (const n of [8, 11, 14, 18]) {
      const lands = many(26, 1, "land", 3);
      const attackers = many(n, 1, "creature");
      const stuff = many(6, 1, "other");
      const calmBoard = [...attackers, ...lands, ...stuff, ...many(4, 2, "land")];
      const [calm, fight] = play([calmBoard, attack(calmBoard, attackers)], vp);
      const label = `${n} attackers at ${fight!.scales.viewer}`;
      expect(crossings(fight!, stuff, attackers), label).toEqual([]);
      expect(crossings(fight!, [...stuff, ...attackers], lands), label).toEqual([]);
      // At the size the board had before, no land moves.
      if (fight!.scales.viewer === calm!.scales.viewer)
        for (const c of lands)
          expect(placeOf(fight!.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
            placeOf(calm!.boxes.get(c.id)!),
          );
    }
  });
});

// Spec 0164 (owner 2026-12-07, "B for both sides"): a side in combat at Normal
// size whose lands take two lines and some of whose creatures stay home (not
// attacking, not blocking) would need a fourth line for them. They stand at
// the RIGHT END OF THE FRONT LINE instead, SHARE_GAP left of the noncreatures
// spec 0163 keeps there; the lands never move, on either side.
describe("creatures that stay home step aside (spec 0164)", () => {
  /** The play area's right end, where a line ends. */
  const railEnd = (out: ReturnType<typeof layout>) =>
    out.geometry.play.x + out.geometry.play.w - out.geometry.inset;
  /** SHARE_GAP at Normal size. */
  const gapOf = (out: ReturnType<typeof layout>) => 0.5 * out.geometry.referencePitch;
  /** Where the stay-home group must end: SHARE_GAP left of the front line's noncreatures, else at the rail. */
  function homeEnd(out: ReturnType<typeof layout>, stuff: readonly LayoutCard[], y: number) {
    // Spec 0188: while blocks are set the creatures step out from the middle
    // (at most half FIGHT_GAP) and the noncreatures beside them stay.
    const step = (FIGHT_GAP * out.geometry.height) / 2 + 1e-6;
    const beside = stuff.map((c) => out.boxes.get(c.id)!).filter((b) => Math.abs(b.y - y) <= step);
    return beside.length > 0
      ? Math.min(...beside.map((b) => span(b)[0])) - gapOf(out)
      : railEnd(out);
  }

  it("the attacking side keeps Normal; no land or noncreature moves before, during or after; the stay-home creatures at the front line's right end, left of the noncreatures, covering nothing", () => {
    let cases = 0;
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
      { width: 1920, height: 947 },
    ]) {
      for (const others of [0, 1, 3, 6]) {
        for (const home of [1, 2]) {
          const lands = many(26, 1, "land", 3);
          const attackers = many(3, 1, "creature");
          const stay = many(home, 1, "creature");
          const stuff = many(others, 1, "other");
          const theirs = [...many(2, 2, "creature"), ...many(4, 2, "land")];
          const calmBoard = [...attackers, ...stay, ...lands, ...stuff, ...theirs];
          const [calm, fight, done] = play(
            [calmBoard, attack(calmBoard, attackers), after(calmBoard, attackers)],
            viewport,
          );
          const label = `${viewport.width}x${viewport.height}, ${others} other, ${home} home`;
          // The case itself (EVID-003): before the attack every creature is on
          // one line and the lands on two -- all three lines of a Normal side.
          expect(calm!.scales.viewer, label).toBe(1);
          expect(rowsOf(calm!, [...attackers, ...stay]), label).toEqual(
            new Set(["viewer:creature-1"]),
          );
          expect(rowsOf(calm!, lands), label).toEqual(new Set(["viewer:land-1", "viewer:land-2"]));
          // Normal size, before, during and after; the attackers step forward.
          expect(fight!.scales.viewer, label).toBe(1);
          expect(done!.scales.viewer, label).toBe(1);
          expect(rowsOf(fight!, attackers), label).toEqual(new Set(["viewer:creature-1"]));
          // No land and no noncreature moves: the same line, the same place, all three times.
          for (const c of [...lands, ...stuff]) {
            for (const out of [fight!, done!]) {
              expect(out.rowOf.get(c.id), `${label} ${c.name}`).toBe(calm!.rowOf.get(c.id));
              expect(placeOf(out.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
                placeOf(calm!.boxes.get(c.id)!),
              );
            }
          }
          // The stay-home creatures: on the front line, right of every
          // attacker, ending SHARE_GAP left of the noncreatures there (or at
          // the rail), on a line of their own id (a glide sideways).
          const front = fight!.boxes.get(attackers[0]!.id)!;
          const homes = stay.map((c) => fight!.boxes.get(c.id)!);
          for (const b of homes) expect(b.y, label).toBeCloseTo(front.y, 6);
          expect(rowsOf(fight!, stay), label).toEqual(new Set(["viewer:creature-2"]));
          const lastAttacker = Math.max(...attackers.map((c) => span(fight!.boxes.get(c.id)!)[1]));
          expect(Math.min(...homes.map((b) => span(b)[0])), label).toBeGreaterThan(lastAttacker);
          expect(Math.max(...homes.map((b) => span(b)[1])), label).toBeCloseTo(
            homeEnd(fight!, stuff, front.y),
            6,
          );
          // Nothing covers anything: creatures, noncreatures, lands, the other side.
          expect(crossings(fight!, stay, [...attackers, ...stuff]), label).toEqual([]);
          expect(crossings(fight!, stuff, attackers), label).toEqual([]);
          expect(crossings(fight!, [...stay, ...stuff, ...attackers], lands), label).toEqual([]);
          expect(
            crossings(fight!, [...stay, ...stuff, ...attackers, ...lands], theirs),
            label,
          ).toEqual([]);
          // (Only the tapped lands' group closes up, as before the combat: spec 0093.)
          expect(overlaps(fight!), label).toEqual(overlaps(calm!));
          cases++;
        }
      }
    }
    expect(cases).toBe(24);
  });

  it("the defending side: blockers face their attackers, the creatures that do not block stand at the front line's right end, no land moves", () => {
    let cases = 0;
    for (const [viewport, count, others] of [
      [{ width: 1920, height: 1080 }, 2, 3],
      [{ width: 1920, height: 1080 }, 2, 0],
      [{ width: 2560, height: 1440 }, 2, 3],
      [{ width: 1920, height: 947 }, 2, 3],
      [{ width: 1920, height: 1080 }, 12, 3],
      [{ width: 1920, height: 1080 }, 12, 0],
    ] as const) {
      // The viewer attacks with 2 (or 12: the rightmost blocked, facing which
      // the blocker would stand where the stay-home creatures are); the
      // opponent (26 lands, every third tapped) blocks with one of its four
      // creatures, so three stay home.
      const attackers = many(count, 1, "creature");
      const blocks = count === 2 ? attackers[0]! : attackers[count - 1]!;
      const mine = many(4, 1, "land");
      const lands = many(26, 2, "land", 3);
      const blocker = many(1, 2, "creature")[0]!;
      const stay = many(3, 2, "creature");
      const stuff = many(others, 2, "other");
      const calmBoard = [...attackers, ...mine, ...lands, blocker, ...stay, ...stuff];
      const declared = attack(calmBoard, attackers);
      const blocked = declared.map((c) => {
        if (c.id === blocker.id) return { ...c, blocking: true, blocks: blocks.id };
        // A blocked attacker no longer piles with what it attacks (inCombat).
        const copy = { ...c };
        if (c.id === blocks.id) delete copy.attackPile;
        return copy;
      });
      const [calm, , fight, done] = play(
        [calmBoard, declared, blocked, after(calmBoard, attackers)],
        viewport,
      );
      const label = `${viewport.width}x${viewport.height}, ${count} attackers, ${others} other`;
      expect(calm!.scales.opponent, label).toBe(1);
      expect(rowsOf(calm!, lands), label).toEqual(new Set(["opponent:land-1", "opponent:land-2"]));
      expect(rowsOf(fight!, [blocker]), label).toEqual(new Set(["opponent:creature-1"]));
      expect(rowsOf(fight!, stay), label).toEqual(new Set(["opponent:creature-2"]));
      expect(fight!.scales.opponent, label).toBe(1);
      for (const c of [...lands, ...stuff]) {
        for (const out of [fight!, done!]) {
          expect(out.rowOf.get(c.id), `${label} ${c.name}`).toBe(calm!.rowOf.get(c.id));
          expect(placeOf(out.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
            placeOf(calm!.boxes.get(c.id)!),
          );
        }
      }
      const bx = fight!.boxes.get(blocker.id)!;
      const homes = stay.map((c) => fight!.boxes.get(c.id)!);
      for (const b of homes) expect(b.y, label).toBeCloseTo(bx.y, 6);
      expect(Math.max(...homes.map((b) => span(b)[1])), label).toBeCloseTo(
        homeEnd(fight!, stuff, bx.y),
        6,
      );
      // The blocker faces its attacker when there is room to (2 attackers).
      if (count === 2) {
        const ax = fight!.boxes.get(blocks.id)!;
        expect(bx.x + bx.w / 2, label).toBeCloseTo(ax.x + ax.w / 2, 6);
      }
      expect(crossings(fight!, [blocker], [...stay, ...stuff]), label).toEqual([]);
      expect(crossings(fight!, stay, stuff), label).toEqual([]);
      expect(crossings(fight!, [blocker, ...stay, ...stuff], lands), label).toEqual([]);
      expect(crossings(fight!, [blocker, ...stay, ...stuff, ...lands], attackers), label).toEqual(
        [],
      );
      // (Only the tapped lands' group closes up, as before the combat: spec 0093.)
      expect(overlaps(fight!), label).toEqual(overlaps(calm!));
      cases++;
    }
    expect(cases).toBe(6);
  });

  it("a crowded front line: attackers, stay-home creatures and noncreatures squeeze alike and nothing covers anything", () => {
    const vp = { width: 1920, height: 1080 };
    for (const n of [8, 11, 14, 18]) {
      const lands = many(26, 1, "land", 3);
      const attackers = many(n, 1, "creature");
      const stay = many(2, 1, "creature");
      const stuff = many(6, 1, "other");
      const calmBoard = [...attackers, ...stay, ...lands, ...stuff, ...many(4, 2, "land")];
      const [calm, fight] = play([calmBoard, attack(calmBoard, attackers)], vp);
      const label = `${n} attackers at ${fight!.scales.viewer}`;
      expect(crossings(fight!, stay, [...attackers, ...stuff]), label).toEqual([]);
      expect(crossings(fight!, stuff, attackers), label).toEqual([]);
      expect(crossings(fight!, [...stay, ...stuff, ...attackers], lands), label).toEqual([]);
      // At the size the board had before, no land moves.
      if (fight!.scales.viewer === calm!.scales.viewer)
        for (const c of lands)
          expect(placeOf(fight!.boxes.get(c.id)!), `${label} ${c.name}`).toEqual(
            placeOf(calm!.boxes.get(c.id)!),
          );
    }
  });
});

// Spec 0256 (Decision 123, Canvas 54) -- a full board holds still.
describe("the battlefield holds still (spec 0256)", () => {
  const VPS: Viewport[] = [
    { width: 1920, height: 1080 },
    { width: 1920, height: 947 },
    { width: 2560, height: 1440 },
  ];
  /** Lay out one board after another in turn 3, each from the one before, as the Board does. */
  function play(
    boards: LayoutCard[][],
    vp: Viewport,
    over: (i: number) => Partial<LayoutInput> = () => ({}),
  ) {
    let before: ReturnType<typeof layout> | null = null;
    return boards.map((battlefield, i) => {
      before = layout(
        {
          viewerSeat: 1,
          hand: [],
          battlefield,
          landTurns: { viewer: 3 },
          ...(before
            ? {
                previousLands: before.lands,
                previousScale: before.scales,
                previousOverflow: before.overflow,
                previousOrder: before.order,
              }
            : {}),
          ...over(i),
        },
        vp,
      );
      return before;
    });
  }
  const left = (out: ReturnType<typeof layout>, id: string) => out.boxes.get(id)!.x;

  it("F-0256-2: tapping lands on a full row moves the tapped lands and nothing else; the untap step lays it as it was", () => {
    for (const vp of VPS)
      for (const kinds of [2, 4, 6])
        for (const others of [3, 7, 12, 15]) {
          const lands = Array.from({ length: kinds * 2 }, (_, i) =>
            card({
              seat: 1,
              name: `Land ${i % kinds}`,
              kind: "land",
              types: "Basic Land",
              power: null,
              toughness: null,
            }),
          );
          const rest = [...many(8, 1, "creature"), ...many(others, 1, "other")];
          // One of each pair taps, then the other one of each.
          const boards = [
            [...rest, ...lands],
            ...lands.map((_, n) => [
              ...rest,
              ...lands.map((c, i) => (i <= n ? { ...c, tapped: true } : c)),
            ]),
          ];
          const outs = play([...boards, boards[0]!], vp, (i) =>
            i === boards.length ? { landTurns: { viewer: 5 } } : {},
          );
          outs.slice(1, -1).forEach((out, k) => {
            const where = `${vp.width}x${vp.height}, ${kinds} kinds, ${others} others, ${k + 1} tapped`;
            const now = boards[k + 1]!;
            for (const c of now.filter((x) => !x.tapped))
              expect(placeOf(out.boxes.get(c.id)!), `${where}: ${c.name}`).toEqual(
                placeOf(outs[0]!.boxes.get(c.id)!),
              );
            // Every pile shows its marks, clear of what stands beside it --
            // but the tapped group may overlap itself to stay at the row's far
            // left (spec 0258 item 24, Decision 123: an edge of each shows).
            const landRow = out.slots.filter((s) => s.row === "viewer:land-1").map((s) => s.box);
            const end = out.slots.filter((s) => s.row === "viewer:other-1").map((s) => s.box.x);
            const sorted = [...landRow].sort((a, b) => a.x - b.x);
            sorted.slice(1).forEach((b, i) => {
              const both = b.rotation !== 0 && sorted[i]!.rotation !== 0;
              expect(b.x - sorted[i]!.x, where).toBeGreaterThanOrEqual(
                (both ? 0.05 : 0.2) * landRow[0]!.w - EPS,
              );
            });
            expect(Math.max(...landRow.map((b) => b.x + b.w)), where).toBeLessThan(
              Math.min(Infinity, ...end),
            );
          });
          const last = outs[outs.length - 1]!;
          for (const c of boards[0]!)
            expect(placeOf(last.boxes.get(c.id)!)).toEqual(placeOf(outs[0]!.boxes.get(c.id)!));
        }
  });

  it("F-0256-2: lands that all come after the tidy-up still tap without moving the others", () => {
    const land = (name: string) =>
      card({ seat: 1, name, kind: "land", types: "Basic Land", power: null, toughness: null });
    const names = ["Island", "Forest", "Mountain", "Plains", "Swamp"];
    const lands = [...names, ...names, "Island", "Forest", "Mountain", "Wastes"].map(land);
    const rest = [...many(7, 1, "creature"), ...many(9, 1, "other")];
    for (const vp of VPS) {
      // The row is laid with no land at all; then they come, then four tap.
      const taps = [1, 2, 3, 4].map((n) => [
        ...rest,
        ...lands.map((c, i) => (i < n ? { ...c, tapped: true } : c)),
      ]);
      const outs = play([rest, [...rest, ...lands], ...taps], vp);
      for (const out of outs.slice(2))
        for (const c of rest)
          expect(placeOf(out.boxes.get(c.id)!), `${vp.width}x${vp.height}: ${c.name}`).toEqual(
            placeOf(outs[1]!.boxes.get(c.id)!),
          );
    }
  });

  it("F-0256-7: a card that taps or leaves steps out beside its pile, which stays before the Bears", () => {
    const vp = VPS[0]!;
    const elf = () => card({ seat: 1, name: "Llanowar Elves", power: 1, toughness: 1 });
    for (const kind of ["creature", "other"] as const) {
      const [a, b, c] = [elf(), elf(), elf()].map((x) => ({ ...x, kind }));
      const bears = card({ seat: 1, kind });
      // The oldest Elves came before the Bears, the other two after.
      const start = [a!, bears, b!, c!];
      const tap = (ids: LayoutCard[]) =>
        start.map((x) => (ids.includes(x) ? { ...x, tapped: true } : x));
      const [whole, one, two, home, dead] = play(
        [start, tap([a!]), tap([a!, b!]), start, start.slice(1)],
        vp,
      );
      const order = (out: ReturnType<typeof layout>, ...ids: string[]) =>
        [...ids].sort((p, q) => left(out, p) - left(out, q));
      expect(left(whole!, a!.id)).toBeLessThan(left(whole!, bears.id));
      expect(order(one!, bears.id, a!.id, b!.id)).toEqual([b!.id, a!.id, bears.id]);
      expect(left(one!, c!.id)).toBe(left(one!, b!.id));
      // A second one taps: the last stays, the tapped pair beside it.
      expect(order(two!, bears.id, a!.id, c!.id)).toEqual([c!.id, a!.id, bears.id]);
      expect(left(two!, a!.id)).toBe(left(two!, b!.id));
      // All untapped: one pile again, in its place.
      expect(placeOf(home!.boxes.get(c!.id)!)).toEqual(placeOf(whole!.boxes.get(c!.id)!));
      // The oldest leaves: the rest stay where the pile stood.
      expect(placeOf(dead!.boxes.get(c!.id)!)).toEqual(placeOf(whole!.boxes.get(c!.id)!));
      expect(placeOf(dead!.boxes.get(bears.id)!)).toEqual(placeOf(whole!.boxes.get(bears.id)!));
    }
  });

  it("F-0256-7: a pile keeps its place through one of its creatures' attack", () => {
    const [a, b] = [card({ seat: 1, name: "Soldier" }), card({ seat: 1, name: "Soldier" })];
    const wall = card({ seat: 1, name: "Wall" });
    const at = [a, wall, b];
    const [, away, back] = play(
      [
        at,
        [{ ...a, attacking: true, tapped: true, attackPile: "player:2" }, wall, b],
        [{ ...a, tapped: true }, wall, b],
      ],
      VPS[0]!,
    );
    expect(left(away!, b.id)).toBeLessThan(left(away!, wall.id));
    expect(left(back!, b.id)).toBeLessThan(left(back!, a.id));
    expect(left(back!, a.id)).toBeLessThan(left(back!, wall.id));
  });

  it("F-0256-11: two blockers of one attacker keep their places when one of them is pumped", () => {
    const attacker = card({ seat: 1, attacking: true, tapped: true });
    const first = card({ seat: 2, name: "Wall", power: 3, blocking: true, blocks: attacker.id });
    const second = card({ seat: 2, name: "Elf", power: 5, blocking: true, blocks: attacker.id });
    const pumped = { ...second, name: "Elf", power: 1 };
    const outs = play(
      [
        [attacker, first, second],
        [attacker, first, pumped],
        [attacker, { ...first, damage: 2 }, pumped],
        [attacker, { ...first, name: "Zombie" }, pumped],
      ],
      VPS[0]!,
    );
    for (const out of outs) {
      expect(left(out, first.id)).toBeLessThan(left(out, second.id));
      expect(left(out, first.id)).toBe(left(outs[0]!, first.id));
    }
  });

  it("F-0256-11: twins blocked by twins still pile, each blocker with its twin", () => {
    const [one, two] = [0, 1].map(() => card({ seat: 1, attacking: true, tapped: true }));
    const by = (name: string, host: LayoutCard) =>
      card({ seat: 2, name, blocking: true, blocks: host.id });
    const blocks = [by("Wall", one!), by("Elf", one!), by("Elf", two!), by("Wall", two!)];
    const [out] = play([[one!, two!, ...blocks]], VPS[0]!);
    expect(left(out!, one!.id)).toBe(left(out!, two!.id));
    expect(left(out!, blocks[0]!.id)).toBe(left(out!, blocks[3]!.id));
    expect(left(out!, blocks[1]!.id)).toBe(left(out!, blocks[2]!.id));
    expect(left(out!, blocks[0]!.id)).toBeLessThan(left(out!, blocks[1]!.id));
  });

  it("F-0256-13: a copy, or a prepared creature, stands apart from the plain one; copies of one card pile", () => {
    const bear = () => card({ seat: 1 });
    const plain = [bear(), bear()];
    const copies = [0, 1].map(() => ({ ...bear(), copy: true, copyOf: "Grizzly Bears" }));
    const ready = { ...bear(), prepared: { id: "p", name: "Bear Cub" } };
    const [out] = play([[...plain, ...copies, ready]], VPS[0]!);
    expect(out!.slots.map((s) => s.ids)).toEqual([
      plain.map((c) => c.id),
      copies.map((c) => c.id),
      [ready.id],
    ]);
  });
});
