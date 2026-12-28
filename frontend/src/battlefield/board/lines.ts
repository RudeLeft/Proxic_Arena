// One line of cards: how it closes up when it is full (the overflow ladder, spec 0040).

import { TAPPED_ORIGIN, TAPPED_TILT } from "./sizes";
import type { Geometry } from "./layoutTypes";

// --- the overflow ladder (spec 0040) -----------------------------------------

/**
 * How far a tilted card reaches past its upright box, left and right,
 * for a card of size w x h tilted TAPPED_TILT degrees about
 * TAPPED_ORIGIN. Computed from the rotation, not estimated: at 5 degrees
 * it is a few percent of a card each way.
 */
export function tiltOverhang(w: number, h: number): { left: number; right: number } {
  const t = (TAPPED_TILT * Math.PI) / 180;
  const px = TAPPED_ORIGIN.x * w;
  const py = TAPPED_ORIGIN.y * h;
  const xs = [
    [0, 0],
    [w, 0],
    [0, h],
    [w, h],
  ].map(([x, y]) => px + (x! - px) * Math.cos(t) - (y! - py) * Math.sin(t));
  return { left: Math.max(0, -Math.min(...xs)), right: Math.max(0, Math.max(...xs) - w) };
}

/** One line's cards placed: each upright box's left edge, and the least
 * share of any card's width left showing (1 when nothing overlaps). */
export interface LinePlan {
  xs: number[];
  showing: number;
  /** How wide the line's cards are drawn, tilt included, from the first's left. */
  used: number;
  /**
   * Spec 0093 -- the share that sizes the side, when not `showing`: a land
   * row's untapped places (its tapped group may close up further).
   */
  fit?: number;
  /**
   * Spec 0256 (item 2) -- the least share its untapped places show, the first
   * tapped one's step among them: how far the tapped group closes up is left out.
   */
  open?: number;
}

/**
 * Lay one line's slots from x0 to x1 at scale s: one reference pitch apart
 * plus the tilt room a tapped card needs (PHASE 7 AMENDMENT 3: while a line
 * has room, a tapped card overlaps nothing); past the line's width every
 * gap squeezes by one factor, so cards overlap evenly -- except the step
 * after a card with tabs, which keeps that card and its tabs whole (spec
 * 0085 4 A), the others squeezing further. Creature and front lines are
 * centred on the table (`centred`); the rest stand right-aligned (spec
 * 0150); lands are laid by planLandLine (spec 0093).
 */
export function planLine(
  tapped: readonly boolean[],
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
  centred: boolean,
  /** Phase 10 A-17: each slot's tab room at full size, in pixels. */
  extra: readonly number[] = [],
  /** Phase 10 A-12: room before each slot (half its blockers' row), at full size. */
  pre: readonly number[] = [],
): LinePlan {
  const n = tapped.length;
  if (n === 0) return { xs: [], showing: 1, used: 0 };
  const w = g.cardW * s;
  const { left: L, right: R } = tiltOverhang(w, g.cardH * s);
  const at: number[] = [];
  const reach: number[] = [];
  let offset = (pre[0] ?? 0) * s;
  for (let i = 0; i < n; i++) {
    if (i > 0)
      offset +=
        g.referencePitch * s +
        (extra[i - 1] ?? 0) * s +
        (pre[i] ?? 0) * s +
        (tapped[i - 1] ? R : 0) +
        (tapped[i] ? L : 0);
    at.push(offset);
    reach.push(w + (extra[i] ?? 0) * s + (tapped[i] ? R : 0));
  }
  const lead = tapped[0] ? L : 0;
  const avail = x1 - x0;
  // Spec 0085 (4 A) and A-17 -- a card with tabs is never overlapped by
  // the card after it, squeezed or not: that step keeps the whole card and
  // its tabs (its floor); the other steps squeeze further to make room.
  const floor = at.map((a, i) => {
    if (i === 0 || !((extra[i - 1] ?? 0) > 0)) return 0;
    const whole =
      w +
      (extra[i - 1] ?? 0) * s +
      (pre[i] ?? 0) * s +
      (tapped[i - 1] ? R : 0) +
      (tapped[i] ? L : 0);
    return Math.min(whole, a - at[i - 1]!);
  });
  const placed = (sq: number) => {
    const xs = [at[0]! * sq];
    for (let i = 1; i < n; i++)
      xs.push(xs[i - 1]! + Math.max((at[i]! - at[i - 1]!) * sq, floor[i]!));
    return xs;
  };
  const reachOf = (xs: readonly number[]) => lead + Math.max(...xs.map((a, i) => a + reach[i]!));
  // The largest squeeze <= 1 at which no card's drawn edge leaves the line.
  let squeeze = 1;
  if (floor.some((f) => f > 0)) {
    if (reachOf(placed(1)) > avail) {
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2;
        if (reachOf(placed(mid)) <= avail) lo = mid;
        else hi = mid;
      }
      squeeze = lo;
    }
  } else {
    at.forEach((a, i) => {
      if (a > 0) squeeze = Math.min(squeeze, (avail - lead - reach[i]!) / a);
    });
    squeeze = Math.max(0, squeeze);
  }
  const offsets = placed(squeeze);
  const used = reachOf(offsets);
  const left = (centred ? x0 + Math.max(0, (avail - used) / 2) : x0) + lead;
  let showing = 1;
  for (let i = 1; i < n; i++) showing = Math.min(showing, (offsets[i]! - offsets[i - 1]!) / w);
  return { xs: offsets.map((a) => left + a), showing: Math.min(1, showing), used };
}

/**
 * Spec 0059 item 10 -- the gap between the two kinds sharing a line, in
 * reference pitches at the line's size (the canvas's half a card's step).
 */
export const SHARE_GAP = 0.5;
/**
 * Spec 0059 item 10 -- two kinds sharing one line: the line's own kind from
 * its left end, the other permanents from its right end, with SHARE_GAP
 * between (spec 0150: the creatures' last row and the noncreatures' overflow,
 * planRegionSide). Each kind keeps to its
 * own stretch of the line; when the two would meet, both squeeze, each by
 * about the same share, so no card of one ever lies on a card of the other.
 */
export function planShared(
  host: { tapped: readonly boolean[]; extra: readonly number[]; pre: readonly number[] },
  others: { tapped: readonly boolean[]; extra: readonly number[]; pre: readonly number[] },
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
): { host: LinePlan & { x0: number; x1: number }; others: LinePlan & { x0: number; x1: number } } {
  const gap = SHARE_GAP * g.referencePitch * s;
  const plan = (part: typeof host, a: number, b: number) =>
    planLine(part.tapped, a, b, s, g, false, part.extra, part.pre);
  // Each kind as wide as it would like (nothing squeezed), and as narrow as
  // it can be (all squeezed onto its first card).
  const wide = (part: typeof host) => plan(part, x0, x0 + 1e9).used;
  const narrow = (part: typeof host) => plan(part, x0, x0).used;
  const [hw, ow] = [wide(host), wide(others)];
  const [hn, on] = [narrow(host), narrow(others)];
  const avail = x1 - x0 - gap;
  let hostW = hw;
  let otherW = ow;
  if (hw + ow > avail) {
    const spare = hw - hn + (ow - on);
    const q = spare > 0 ? Math.max(0, Math.min(1, (avail - hn - on) / spare)) : 0;
    hostW = hn + q * (hw - hn);
    otherW = on + q * (ow - on);
  }
  const hostEnd = x0 + hostW;
  const otherStart = x1 - otherW;
  return {
    host: { ...plan(host, x0, hostEnd), x0, x1: hostEnd },
    others: { ...plan(others, otherStart, x1), x0: otherStart, x1 },
  };
}

/** A run of slots to lay on a line: each one's tapped state, tab room and room before it. */
interface LinePart {
  tapped: readonly boolean[];
  extra: readonly number[];
  pre: readonly number[];
}

/**
 * Specs 0163 and 0164 (owner 2026-12-07) -- a front line shared with what
 * stands at its right end in combat, so no land moves for it: `right`'s parts
 * from left to right (spec 0164's creatures that stay home, then spec 0163's
 * noncreatures), the last ending at the line's right end, SHARE_GAP between
 * each two; the front's cards stand as they would with the line to
 * themselves while they keep SHARE_GAP clear of them, else centred in their
 * stretch. When all of it does not fit side by side, every part squeezes by
 * about the same share, as planShared squeezes two (so no card of one ever
 * lies on a card of another). A defender's blockers then face their attackers
 * within `front.x1` (faceBlockers).
 */
export function planFrontShared(
  front: LinePart,
  right: readonly LinePart[],
  x0: number,
  x1: number,
  s: number,
  g: Geometry,
): {
  front: LinePlan & { x1: number };
  right: (LinePlan & { x0: number; x1: number })[];
} {
  const gap = SHARE_GAP * g.referencePitch * s;
  const plan = (part: LinePart, a: number, b: number, centred: boolean) =>
    planLine(part.tapped, a, b, s, g, centred, part.extra, part.pre);
  const parts = [front, ...right];
  const wides = parts.map((part) => plan(part, x0, x0 + 1e9, false).used);
  const avail = x1 - x0 - gap * right.length;
  let widths = wides;
  const crowded = wides.reduce((t, w) => t + w, 0) > avail + 1e-9;
  if (crowded) {
    const narrows = parts.map((part) => plan(part, x0, x0, false).used);
    const spare = wides.reduce((t, w, i) => t + w - narrows[i]!, 0);
    const least = narrows.reduce((t, n) => t + n, 0);
    const q = spare > 0 ? Math.max(0, Math.min(1, (avail - least) / spare)) : 0;
    widths = wides.map((w, i) => narrows[i]! + q * (w - narrows[i]!));
  }
  // From the rail inward: each part, SHARE_GAP before the next.
  const placed: (LinePlan & { x0: number; x1: number })[] = [];
  let end = x1;
  for (let i = right.length - 1; i >= 0; i--) {
    const start = end - widths[i + 1]!;
    placed.unshift({ ...plan(right[i]!, start, end, false), x0: start, x1: end });
    end = start - gap;
  }
  if (crowded) return { front: { ...plan(front, x0, end, false), x1: end }, right: placed };
  const whole = plan(front, x0, x1, true);
  const reachEnd = x0 + Math.max(0, (x1 - x0 - whole.used) / 2) + whole.used;
  const frontPlan =
    whole.showing >= 1 - 1e-9 && reachEnd <= end + 1e-9 ? whole : plan(front, x0, end, true);
  return { front: { ...frontPlan, x1: end }, right: placed };
}
