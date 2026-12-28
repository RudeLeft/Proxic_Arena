// The land row (spec 0093): untapped lands left, tapped ones right, one line or two.

import { SHOW_MIN, SLIVER } from "./sizes";
import type { Geometry, LandRow, LayoutCard } from "./layoutTypes";
import { handFan } from "./geometry";
import { type LinePlan, tiltOverhang } from "./lines";

// --- the land row (spec 0093) --------------------------------------------------

/**
 * Spec 0093 (owner 2026-11-16, L-1): each side's land row grows LEFTWARD from
 * a fixed spot -- the left edge of a hand of this many cards at this size --
 * so it never follows the live hand: drawing or playing a card moves no land.
 */
const LAND_ANCHOR_HAND = 7;
/** Spec 0093 (C) -- the gap before the tapped group, in reference pitches (the canvas's). */
const END_GAP = 0.25;

/** Spec 0256 (item 2) -- the other permanents always leave room for this many tapped piles... */
const TAPPED_ROOM = 3;
/** ...and past it the tapped group closes up to this before anything else moves. */
export const TAPPED_SLIVER = 0.2;
/**
 * Spec 0258 item 24 (Decision 123, "the tapped lands overlap each other
 * instead") -- where the tapped group would otherwise carry on right of the
 * spot, or move an untapped land, it overlaps itself down to this edge of a
 * card at the row's far left (closeUp's `overlap`).
 */
const TAPPED_EDGE = 0.05;

/** A land stretch's steps, by whose they are: between tapped cards, into the tapped group, the rest. */
type Steps = Record<"ends" | "into" | "rest", number>;

/** Whose step place i's is. */
const partAt = (places: readonly LandPlace[], i: number): keyof Steps =>
  !places[i]!.end ? "rest" : i > 0 && places[i - 1]!.end ? "ends" : "into";

/**
 * Spec 0093 -- how much of each step is left when a land stretch must fit
 * `avail`: the tapped group closes up first, to `SLIVER` of a card, then the
 * untapped places; past that, all alike. Spec 0256 (`tight`, a row beside other
 * permanents) -- the tapped group closes up onto itself, to `tight` of a card,
 * before its first card comes over the last untapped land.
 */
function closeUp(
  avail: number,
  sums: Steps,
  w: number,
  step: number,
  tight?: number,
  overlap = false,
): Steps {
  const q: Steps = { ends: 1, into: 1, rest: 1 };
  const total = sums.ends + sums.into + sums.rest;
  let over = total - avail;
  // Each stage: the parts that close up, and the least share of a card a step of theirs then shows.
  const stages: [(keyof Steps)[], number][] = overlap
    ? // Spec 0258 item 24: the last untapped land keeps half of it showing
      // (SHOW_MIN: the side keeps its size) while the tapped group overlaps itself.
      [
        [["ends"], tight ?? SLIVER],
        [["into"], SHOW_MIN],
        [["ends"], TAPPED_EDGE],
        [["rest"], SLIVER],
      ]
    : tight === undefined
      ? [
          [["ends", "into"], SLIVER],
          [["rest"], SLIVER],
        ]
      : [
          [["ends"], tight],
          [["into"], SLIVER],
          [["rest"], SLIVER],
        ];
  for (const [stage, show] of stages) {
    if (over <= 1e-9) return q;
    // What the stage's parts take now, and the least they may take.
    const now = stage.reduce((n, part) => n + sums[part] * q[part], 0);
    const least = stage.reduce((n, part) => n + sums[part], 0) * Math.min(1, (show * w) / step);
    if (now <= least) continue;
    const take = Math.min(over, now - least);
    for (const part of stage) q[part] *= 1 - take / now;
    over -= take;
  }
  if (over <= 1e-9) return q;
  return { ends: avail / total, into: avail / total, rest: avail / total };
}

/** Spec 0093 -- where the land rows grow from (x, px): the left edge of a 7-card hand. */
export function landAnchor(g: Geometry): number {
  const least = g.play.x + g.inset + g.cardW * 1.2;
  return Math.max(least, handFan(LAND_ANCHOR_HAND, g).left);
}

/** Spec 0093 -- one place in a land row: a slot (by index), or a held place (null). */
export interface LandPlace {
  slot: number | null;
  /** In the tapped group at the row's end. */
  end: boolean;
  /** Its tab room at full size, px (Phase 10 A-17). */
  extra: number;
}

/** A land line laid out: its slots (no held places) and their plan. */
export interface LandLinePlan {
  slots: number[];
  /**
   * Each slot's drawing order in its line, by place (held places counted):
   * left of the spot 49 down to 0 going left, right of it 50 up going right
   * (Amendment 1) -- so a card further right is on top, and a land leaving
   * its place changes no other land's order.
   */
  places?: number[];
  plan: LinePlan;
}

/**
 * Spec 0093 -- one land line's places, nearest the anchor first, laid right to
 * left from `anchor`, every slot with room for a lean (C: a lean never shifts
 * its neighbours) and END_GAP before the tapped group. Past the room to `x0`
 * the tapped group closes up first (closeUp), then everything squeezes.
 * `fit` is the least share of a card the untapped places show: what sizes a
 * side, so a tapped group closing up never shrinks it.
 */
function planLeft(
  places: readonly LandPlace[],
  x0: number,
  anchor: number,
  s: number,
  g: Geometry,
  tight?: number,
  overlap = false,
): LandLinePlan & { full: boolean } {
  const n = places.length;
  const slots = places.flatMap((p) => (p.slot === null ? [] : [p.slot]));
  if (n === 0) return { slots, plan: { xs: [], showing: 1, used: 0, fit: 1, open: 1 }, full: true };
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const step = g.referencePitch * s + L + R;
  // Each place's step from the one before it (to its right).
  const steps = places.map((p, i) =>
    i === 0
      ? 0
      : step + p.extra * s + (p.end && !places[i - 1]!.end ? END_GAP * g.referencePitch * s : 0),
  );
  const first = anchor - g.inset - R - places[0]!.extra * s - w;
  const avail = Math.max(0, first - L - x0);
  const sums = { ends: 0, into: 0, rest: 0 };
  steps.forEach((d, i) => (sums[partAt(places, i)] += d));
  const q = closeUp(avail, sums, w, step, tight, overlap);
  // A tapped group overlapping itself (spec 0258 item 24) is as it should be.
  const least = (part: keyof Steps) => (part === "ends" && overlap ? TAPPED_EDGE : SLIVER);
  const at: number[] = [];
  let x = first;
  let showing = 1;
  let fit = 1;
  let open = 1;
  places.forEach((_, i) => {
    if (i > 0) {
      const part = partAt(places, i);
      const d = steps[i]! * q[part];
      x -= d;
      showing = Math.min(showing, d / w);
      if (part === "rest" || d / w < least(part) - 1e-9) fit = Math.min(fit, d / w);
      if (part !== "ends") open = Math.min(open, d / w);
    }
    at.push(x);
  });
  const xs = places.flatMap((p, i) => (p.slot === null ? [] : [at[i]!]));
  const order = places.flatMap((p, i) => (p.slot === null ? [] : [Math.max(0, 49 - i)]));
  // Places squeezed at all have moved, though they may not overlap yet: say
  // so, and the row asks for a line (planSide) before any place moves.
  if (q.rest < 1) fit = Math.min(fit, 1 - 1e-6);
  if (q.rest < 1 || q.into < 1) open = Math.min(open, 1 - 1e-6);
  const used = anchor - g.inset - (at[n - 1]! - L);
  return {
    slots,
    places: order,
    plan: { xs, showing: Math.min(1, showing), used, fit: Math.min(1, fit), open },
    full: q.ends === 1 && q.into === 1 && q.rest === 1,
  };
}

/**
 * Spec 0093 Amendment 1 (owner 2026-11-16, "let it continue right"): a land
 * line no other permanents share keeps going RIGHT past the spot, over the
 * hand's side of the table, before the row wraps. Its places fill the
 * stretch left of the spot first, side by side (planLeft, nothing closed
 * up); the rest go just right of the spot and then rightwards, each a full
 * step (lean room kept), the tapped group after its gap -- so a newcomer
 * never moves a land before it. Past `x1` the right stretch closes its
 * tapped group up, then squeezes, as the left one does. `x1` null: the line
 * is shared and no land fits right of the spot (the others are there), the
 * left stretch only.
 */
function planLandLine(
  places: readonly LandPlace[],
  x0: number,
  anchor: number,
  x1: number | null,
  s: number,
  g: Geometry,
  tight?: number,
  overlap = false,
): LandLinePlan {
  const whole = planLeft(places, x0, anchor, s, g, tight);
  if ((whole.plan.fit ?? 1) >= 1 - 1e-9) return whole;
  // Spec 0258 item 24 (Decision 123) -- a land row drawn beside other
  // permanents keeps its tapped group at the far left, overlapping itself,
  // while that keeps every untapped land where it is and half of the last
  // one showing (so the side keeps its size).
  if (overlap) {
    const kept = planLeft(places, x0, anchor, s, g, tight, true);
    if ((kept.plan.fit ?? 1) >= 1 - 1e-9 && (kept.plan.open ?? 1) >= SHOW_MIN - 1e-9) return kept;
  }
  if (x1 === null) return whole;
  // The left stretch: as many as stand there side by side.
  let k = 1;
  while (k < places.length && planLeft(places.slice(0, k + 1), x0, anchor, s, g).full) k++;
  const left = planLeft(places.slice(0, k), x0, anchor, s, g);
  const right = places.slice(k);
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const step = g.referencePitch * s + L + R;
  const gapBefore = (i: number) =>
    places[i]!.end && !places[i - 1]!.end ? END_GAP * g.referencePitch * s : 0;
  // Each right place's step from the one before it (to its left): that one's tabs.
  const steps = right.map((_, j) =>
    j === 0 ? 0 : step + right[j - 1]!.extra * s + gapBefore(k + j),
  );
  const start = anchor + g.inset + L + gapBefore(k);
  const reach = w + right[right.length - 1]!.extra * s + R;
  const avail = Math.max(0, x1 - reach - start);
  const partOf = (j: number) => (j === 0 ? "rest" : partAt(places, k + j));
  const sums = { ends: 0, into: 0, rest: 0 };
  steps.forEach((d, j) => (sums[partOf(j)] += d));
  const q = closeUp(avail, sums, w, step, tight);
  let x = start;
  let showing = left.plan.showing;
  let fit = left.plan.fit ?? 1;
  let open = left.plan.open ?? 1;
  const at: number[] = [];
  right.forEach((_, j) => {
    if (j > 0) {
      const d = steps[j]! * q[partOf(j)];
      x += d;
      showing = Math.min(showing, d / w);
      if (partOf(j) === "rest" || d / w < SLIVER - 1e-9) fit = Math.min(fit, d / w);
      if (partOf(j) !== "ends") open = Math.min(open, d / w);
    }
    at.push(x);
  });
  if (q.rest < 1) fit = Math.min(fit, 1 - 1e-6);
  if (q.rest < 1 || q.into < 1) open = Math.min(open, 1 - 1e-6);
  return {
    slots: [...left.slots, ...right.flatMap((p) => (p.slot === null ? [] : [p.slot]))],
    places: [
      ...(left.places ?? []),
      ...right.flatMap((p, j) => (p.slot === null ? [] : [Math.min(99, 50 + j)])),
    ],
    plan: {
      xs: [...left.plan.xs, ...right.flatMap((p, j) => (p.slot === null ? [] : [at[j]!]))],
      showing: Math.min(1, showing),
      used: left.plan.used + (x + reach - anchor),
      fit: Math.min(1, fit),
      open,
    },
  };
}

/**
 * Spec 0093 -- a side's land row over n lines: each line from the anchor
 * leftward, the first ones filled as far as they hold side by side, the last
 * taking the rest (closing up, then squeezed, when it must). So a newcomer
 * at the row's end never moves a land before it.
 */
export function planLandLines(
  places: readonly LandPlace[],
  lines: number,
  x0: number,
  anchor: number,
  s: number,
  g: Geometry,
  /** Amendment 1 -- each line's right end (null: shared, no land right of the spot). */
  x1Of: (line: number) => number | null = () => null,
  /** Spec 0256 -- beside other permanents: how little a tapped card may show (closeUp). */
  tight?: number,
  /** Spec 0258 item 24 -- the row as drawn: its tapped group may overlap itself (planLandLine). */
  overlap = false,
): LandLinePlan[] {
  const out: LandLinePlan[] = [];
  let from = 0;
  for (let j = 0; j < lines; j++) {
    let to = places.length;
    if (j < lines - 1) {
      to = Math.min(places.length, from + 1);
      const holds = (k: number) =>
        (planLandLine(places.slice(from, k), x0, anchor, x1Of(j), s, g).plan.fit ?? 1) >= 1 - 1e-9;
      while (to < places.length && holds(to + 1)) to++;
    }
    const line: LandLinePlan = planLandLine(
      places.slice(from, to),
      x0,
      anchor,
      x1Of(j),
      s,
      g,
      tight,
      overlap,
    );
    out.push(line);
    from = to;
  }
  return out;
}

/**
 * Spec 0093 -- the land row this time: the places remembered (held when a
 * pile has emptied), then any new untapped pile's, in arrival order; the
 * tapped group remembered, a newcomer filling a held place in it first, else
 * joining at the far end, with held places at its very end let go.
 */
export function landRow(
  slots: readonly (readonly LayoutCard[])[],
  keys: readonly string[],
  extras: readonly number[],
  before: LandRow | undefined,
  turn: number | undefined,
): { places: LandPlace[]; row: LandRow } {
  const placeNow = new Map<string, number>();
  const endNow = new Map<string, number>();
  keys.forEach((key, i) => (key.startsWith("e:") ? endNow : placeNow).set(key, i));
  const places = [...(before?.places ?? [])];
  for (const key of placeNow.keys()) if (!places.includes(key)) places.push(key);
  const ends = [...(before?.ends ?? [])];
  const open = ends.flatMap((key, i) => (endNow.has(key) ? [] : [i]));
  for (const key of endNow.keys()) {
    if (ends.includes(key)) continue;
    const hole = open.shift();
    if (hole === undefined) ends.push(key);
    else ends[hole] = key;
  }
  while (ends.length > 0 && !endNow.has(ends[ends.length - 1]!)) ends.pop();
  const at: Record<string, string> = {};
  slots.forEach((members, i) => members.forEach((card) => (at[card.id] = keys[i]!)));
  const place = (slot: number | undefined, end: boolean): LandPlace => ({
    slot: slot ?? null,
    end,
    extra: slot === undefined ? 0 : extras[slot]!,
  });
  return {
    places: [
      ...places.map((key) => place(placeNow.get(key), false)),
      ...ends.map((key) => place(endNow.get(key), true)),
    ],
    row: {
      turn,
      places,
      ends,
      at,
      // (A land that comes makes room for one more tapped pile; tapping never does.)
      room: Math.max(before?.room ?? ends.length, Math.min(TAPPED_ROOM, places.length)),
    },
  };
}
