// The owner's choice: where the card being cast waits: the stack's next slot,
// at the casting size, for every question of the cast and either seat.
//
// castingStackBox at 1920x1080, 1920x947, 2560x1440 and 3840x2160
// with 0, 1, 3 and 9 entries already on the stack: inside the play area,
// never over the rail (where the act panel and the turn rail are), its
// centre on the stack column's side of the table, never over the middle of
// the table (where the two creature lines meet), at the stack's next slot.
// TEST-007: each size really changes the box. TEST-008: each count moves it.

import { describe, expect, it } from "vitest";
import {
  lieDown,
  seenBox,
  STACK_READ_SCALE,
  STACK_SCALE,
  stackBadgeRects,
  stackMarkAt,
  stackSpotBoxes,
} from "../motion/stackPlaces";
import { geometry } from "../board/geometry";
import { type Box } from "../board/layoutTypes";
import { BALL_LAG_MS, BALL_MS, POP_MS } from "./manaBalls";
import { MOVE_MS, paced } from "../motion/motion";
import {
  ASIDE_MS,
  BESIDE_GAP,
  STACK_MARK_W,
  actingMs,
  asideOffset,
  castCoverBox,
  castingStackBox,
  castOutline,
  castPlace,
  nextRun,
} from "./stepAside";

const SIZES = [
  [1920, 1080],
  [1920, 947],
  [2560, 1440],
  [3840, 2160],
] as const;
const COUNTS = [0, 1, 3, 9] as const;
const key = (b: Box) => `${b.x.toFixed(2)},${b.y.toFixed(2)},${b.w.toFixed(2)},${b.h.toFixed(2)}`;

describe("the casting card waits at the stack's next slot", () => {
  for (const [width, height] of SIZES) {
    const g = geometry({ width, height });
    for (const count of COUNTS) {
      it(`${width}x${height}, ${count} on the stack: inside the play area, beside the stack, off the middle`, () => {
        const box = castingStackBox(g, count);
        // The casting size: 2.5 table cards, at most half the screen.
        expect(box.h).toBeCloseTo(Math.min(g.cardH * 2.5, height * 0.5), 6);
        expect(box.w / box.h).toBeCloseTo(g.cardW / g.cardH, 6);
        // Inside the play area: never right of it (the rail holds the act
        // panel and the turn rail), never off the screen, under the turn
        // track, its cost pips (66 px) above the hand.
        expect(box.x).toBeGreaterThanOrEqual(g.play.x);
        expect(box.x + box.w).toBeLessThanOrEqual(g.play.x + g.play.w);
        expect(box.x + box.w).toBeLessThanOrEqual(g.rail.x);
        expect(box.x + box.w).toBeLessThanOrEqual(width);
        expect(box.y).toBeGreaterThanOrEqual(height * 0.1 - 0.001);
        expect(box.y + box.h + 66).toBeLessThanOrEqual(g.handTop);
        // At the stack's next slot: its right edge, and its middle when it fits.
        // Over a stack, its right edge waits left of the stack's caster pictures
        // and order numbers, by the one gap.
        const slot = stackSpotBoxes(g, count + 1, STACK_SCALE)[0]!;
        if (count === 0) expect(box.x + box.w).toBeCloseTo(slot.x + slot.w, 6);
        else {
          const spots = stackSpotBoxes(g, count, STACK_SCALE);
          const badges = Math.min(...stackBadgeRects(spots, g.cardH).map((r) => r.x0));
          expect(box.x + box.w).toBeLessThanOrEqual(badges - BESIDE_GAP + 1e-6);
          expect(box.x + box.w).toBeGreaterThan(badges - BESIDE_GAP - STACK_MARK_W * g.cardH - 1);
        }
        const fits = slot.y + slot.h / 2 - box.h / 2 >= height * 0.1;
        if (fits && box.y + box.h + 66 < g.handTop - g.inset - 0.5) {
          expect(box.y + box.h / 2).toBeCloseTo(slot.y + slot.h / 2, 6);
        }
        // On the stack column's side, and never over the middle of the
        // table (the creature lines' meeting point).
        const middle = {
          x: g.play.x + g.play.w / 2,
          y: (g.halves.opponent.y + g.halves.opponent.h + g.halves.viewer.y) / 2,
        };
        expect(box.x + box.w / 2).toBeGreaterThan(middle.x);
        expect(box.x).toBeGreaterThan(middle.x);
        // Its cover (card and pips) also stays off the middle.
        const cover = castCoverBox(box);
        expect(cover.x).toBeGreaterThan(middle.x);
      });
    }
  }

  it("each size really changes the box (TEST-007), each count moves it (TEST-008)", () => {
    const bySize = new Set(
      SIZES.map(([width, height]) => key(castingStackBox(geometry({ width, height }), 0))),
    );
    expect(bySize.size).toBe(SIZES.length);
    for (const [width, height] of SIZES) {
      const g = geometry({ width, height });
      const ys = COUNTS.map((n) => castingStackBox(g, n).y);
      // A taller stack centres lower: the next slot (the lowest, front) moves down.
      for (let i = 1; i < ys.length; i++) expect(ys[i]!).toBeGreaterThan(ys[i - 1]!);
      // Over a stack it stands left of the badges; its place across never
      // changes with how many are on it, only its height.
      expect(new Set(COUNTS.slice(1).map((n) => castingStackBox(g, n).x.toFixed(3))).size).toBe(1);
      expect(castingStackBox(g, 1).x).toBeLessThan(castingStackBox(g, 0).x);
    }
  });

  it("a stack too tall to show whole still keeps it inside the play area", () => {
    for (const [width, height] of SIZES) {
      const g = geometry({ width, height });
      const box = castingStackBox(g, 60);
      expect(box.y + box.h + 66).toBeLessThanOrEqual(g.handTop);
      expect(box.y).toBeGreaterThanOrEqual(height * 0.1 - 0.001);
    }
  });
});

describe("a card printed lying down, turned to be read", () => {
  const g = geometry({ width: 1920, height: 1080 });
  const one = { count: 1, many: 0 };

  it("keeps its place's right edge and middle, as wide as it was tall", () => {
    const place = castPlace(g, { count: 0, many: 0, lies: false });
    const seen = castOutline(place, { lying: true });
    expect([seen.w, seen.h]).toEqual([place.h, place.w]);
    expect(seen.x + seen.w).toBeCloseTo(place.x + place.w, 6);
    expect(seen.y + seen.h / 2).toBeCloseTo(place.y + place.h / 2, 6);
    expect(castOutline(place, {})).toEqual(place);
  });

  it("an answer waits clear of it", () => {
    const front = seenBox(lieDown(stackSpotBoxes(g, 1, STACK_READ_SCALE)[0]!));
    const answer = castPlace(g, { ...one, lies: true });
    expect(answer.x + answer.w).toBeLessThan(front.x);
    expect(answer.x).toBeLessThan(castPlace(g, { ...one, lies: false }).x);
  });
});

describe("the step aside at the new place", () => {
  const g = geometry({ width: 1920, height: 1080 });
  const card = castingStackBox(g, 0);

  it("the cover follows the card it is given", () => {
    const cover = castCoverBox(card);
    expect(cover.x).toBeLessThan(card.x);
    expect(cover.x + cover.w).toBeGreaterThan(card.x + card.w);
    expect(cover.y).toBe(card.y);
    expect(cover.h).toBeGreaterThan(card.h);
  });

  it("never steps off the play area into the rail, and steps for a card under it", () => {
    const under: Box = {
      x: card.x + 10,
      y: card.y + card.h - 40,
      w: g.cardW,
      h: g.cardH,
      scale: 1,
      rotation: 0,
      z: 0,
    };
    const away = asideOffset(g, card, [{ id: "card:1", box: under, kind: "tapped" }])!;
    expect(away).not.toBeNull();
    expect(card.x + card.w + away.dx).toBeLessThanOrEqual(g.play.x + g.play.w);
    // Still a little sideways: the card it uncovers is left of
    // its middle, so "away" is right -- no room there, so it goes left.
    expect(away.dx).toBeCloseTo(-card.w * 0.2, 6);
    expect(card.y + away.dy).toBeGreaterThanOrEqual(0);
    // Up, clear of it (your card is below its middle).
    expect(card.y + card.h + 66 + away.dy).toBeLessThanOrEqual(under.y);
    // A card in the middle of the table is not under it: no step.
    const middle: Box = { ...under, x: g.play.w / 2 - g.cardW / 2 };
    expect(asideOffset(g, card, [{ id: "card:2", box: middle, kind: "tapped" }])).toBeNull();
  });
});

describe("at the table's pace the casting card holds until the last ball has landed and popped", () => {
  it("actingMs counts the balls at the table's pace, as manaBalls flies them", () => {
    // The balls set off once the card is aside (ASIDE_MS), BALL_LAG_MS apart,
    // each BALL_MS in flight and POP_MS popping -- all paced (1.25x the canvas).
    expect([BALL_LAG_MS, BALL_MS, POP_MS]).toEqual([paced(70), paced(620), paced(260)]);
    for (const balls of [1, 3, 10, 25]) {
      const lastPopped = ASIDE_MS + BALL_LAG_MS * (balls - 1) + BALL_MS + POP_MS;
      expect(actingMs(0, balls), `${balls} balls`).toBeGreaterThanOrEqual(lastPopped);
      expect(actingMs(0, balls), `${balls} balls`).toBe(Math.max(lastPopped, ASIDE_MS + MOVE_MS));
      // The run it sets holds the card aside at least that long.
      const run = nextRun(null, "k", "card:1", { dx: 0, dy: -40 }, actingMs(0, balls), 0, false);
      expect(run.holdUntil, `${balls} balls`).toBeGreaterThanOrEqual(lastPopped);
    }
  });
});

describe("a stack longer than fits", () => {
  for (const [width, height] of SIZES)
    it(`${width}x${height}: the card waits left of the "N more" mark; with no mark, where it was`, () => {
      const g = geometry({ width, height });
      const fits = stackSpotBoxes(g, 60, STACK_READ_SCALE);
      const fit = fits.length;
      const full = castingStackBox(g, fit, STACK_READ_SCALE);
      expect(castingStackBox(g, 3, STACK_READ_SCALE).x).toBeCloseTo(full.x, 6);
      const card = castingStackBox(g, fit + 20, STACK_READ_SCALE);
      const mark = stackMarkAt(fits[1]!, g, (40 * height) / 1080, 0);
      // "20 more" is at most 5.5 letters of its size wide (real one: match-game-choices).
      expect(card.x + card.w).toBeLessThan(mark.right - 5.5 * 0.15 * g.cardH);
      expect(card.x).toBeLessThan(full.x);
      expect(card.x).toBeGreaterThan(g.play.x);
      // A "×12" beside the mark pushes the mark left, and the card with it.
      const clear = castingStackBox(g, fit + 20, STACK_READ_SCALE, 2);
      const pushed = stackMarkAt(fits[1]!, g, (40 * height) / 1080, 2);
      expect(clear.x + clear.w).toBeLessThan(pushed.right - 5.5 * 0.15 * g.cardH);
      expect(clear.x).toBeGreaterThan(g.play.x);
    });
});
