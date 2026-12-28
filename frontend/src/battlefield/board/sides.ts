// One player's half: its lines at the largest size that fits them all.

import { rightEdge } from "./companion";
import { GROW_SHOW, type Kind, SHOW_MIN, type Side, SIZE_STEPS, SLIVER } from "./sizes";
import type { Geometry, Rect, Sharing } from "./layoutTypes";
import {
  type LinePlan,
  planFrontShared,
  planLine,
  planShared,
  SHARE_GAP,
  tiltOverhang,
} from "./lines";
import { landAnchor, type LandLinePlan, type LandPlace, planLandLines } from "./landRow";

/** Split a kind's slots over n lines, in arrival order, as evenly as can be. */
function share<T>(slots: readonly T[], n: number): T[][] {
  return Array.from({ length: n }, (_, i) =>
    slots.slice(Math.round((i * slots.length) / n), Math.round(((i + 1) * slots.length) / n)),
  );
}

/**
 * Spec 0150 (owner 2026-12-04, "D+F": fill-first) -- a kind's slots over n
 * lines, in arrival order, each of the first n - 1 lines taking as many as
 * stand on it side by side (`holds`), the last the rest. So an arrival only
 * ever joins the last line: no card moves between lines for it. Null when
 * the last line would not hold its share side by side either: the even
 * split (share) is used then, as before spec 0150.
 */
function fillFirst<T>(
  slots: readonly T[],
  n: number,
  holds: (part: readonly T[]) => boolean,
): T[][] | null {
  if (n <= 1) return holds(slots) ? [[...slots]] : null;
  const out: T[][] = [];
  let from = 0;
  for (let line = 0; line < n - 1; line++) {
    // The most that hold from `from` on. A card more never shows the line
    // more, so the parts that hold are a prefix: a binary search finds it.
    let lo = from;
    let hi = slots.length;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (holds(slots.slice(from, mid))) lo = mid;
      else hi = mid - 1;
    }
    out.push(slots.slice(from, lo));
    from = lo;
  }
  const last = slots.slice(from);
  out.push(last);
  return holds(last) ? out : null;
}

/** A side's lines at one size: each line's kind, rectangle and plan. */
interface SidePlan {
  scale: number;
  /** Each line, or each kind's stretch of a shared line (spec 0059). */
  lines: {
    kind: LineKind;
    index: number;
    rect: Rect;
    slots: readonly number[];
    /** Spec 0093 -- a land line's slots' places in the row (LandLinePlan). */
    places?: readonly number[];
    plan: LinePlan;
    shared?: boolean;
  }[];
  showing: number;
  /** Every line the side needs fits inside its band at this size. */
  fits: boolean;
  /** Spec 0059 — which line the other permanents share, if any. */
  sharing: Sharing | null;
}

/**
 * Phase 10 A-11/A-12 -- "front": the line nearest the middle while there is
 * combat, holding a side's attackers (stepped forward of everything else of
 * theirs) or its blockers (standing facing them). Its id is `creature-1`;
 * the side's other creature lines follow it (spec 0164: with no line left for
 * them, `creature-2` is the front line's right end).
 */
export type LineKind = Kind | "front";
export const KIND_ORDER: readonly LineKind[] = ["front", "creature", "other", "land"];

/**
 * Spec 0040 — a side's lines at size s, for a side with no other permanents
 * (spec 0150: those are placed by planRegionSide, which lays the rest
 * through this). Every kind present gets a line; a spare line goes, one at a
 * time, to the kind whose cards overlap most; creature lines run from the
 * middle of the table outward, land lines from the player's edge inward.
 * Spec 0150: creature lines fill one at a time (fillFirst). Spec 0164: in
 * combat the lands keep the lines they have out of it, and the creatures
 * that stay home, with no line left for them, stand at the front line's
 * right end.
 */
function planSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  s: number,
  g: Geometry,
  extras: ReadonlyMap<LineKind, readonly number[]> = new Map(),
  pres: ReadonlyMap<LineKind, readonly number[]> = new Map(),
  /** Spec 0093 -- the land row's places (held ones too), nearest the anchor first. */
  lands?: readonly LandPlace[],
): SidePlan {
  const half = g.halves[side];
  const lineH = g.lineH * s;
  const pitch = g.linePitch * s;
  const total = Math.floor((half.h - lineH) / pitch + 1e-9) + 1;
  const x0 = g.play.x + g.inset;
  // Spec 0215 -- left of this side's companion, if one waits.
  const x1 = rightEdge(g, side);
  // Spec 0093: the land rows grow left from here.
  const anchor = landAnchor(g);
  const landPlaces =
    lands ?? (kinds.get("land") ?? []).map((_, i) => ({ slot: i, end: false, extra: 0 }));
  const own = KIND_ORDER.filter((k) => (kinds.get(k)?.length ?? 0) > 0);
  const count = new Map(own.map((k) => [k, 1]));
  const indices = (k: LineKind) => kinds.get(k)!.map((_, i) => i);
  const partOf = (k: LineKind, part: readonly number[]) => ({
    tapped: part.map((i) => kinds.get(k)![i]!),
    extra: part.map((i) => extras.get(k)?.[i] ?? 0),
    pre: part.map((i) => pres.get(k)?.[i] ?? 0),
  });
  const lineOf = (k: LineKind, part: readonly number[]) => {
    const p = partOf(k, part);
    return planLine(p.tapped, x0, x1, s, g, true, p.extra, p.pre);
  };
  // Spec 0150: creature lines fill one at a time while that shows every
  // creature whole; else (and the other kinds) evenly, as before.
  const partsOf = (k: LineKind, n: number) =>
    (k === "creature" && n > 1
      ? fillFirst(indices(k), n, (part) => lineOf(k, part).showing >= 1 - 1e-9)
      : null) ?? share(indices(k), n);
  // Each kind's lines on n lines, worked out once (the spare-line loop asks again).
  const planned = new Map<string, { slots: number[]; places?: number[]; plan: LinePlan }[]>();
  const plansOf = (k: LineKind, n: number) => {
    const key = `${k}:${n}`;
    if (!planned.has(key))
      planned.set(
        key,
        k === "land"
          ? planLandLines(landPlaces, n, x0, anchor, s, g, () => x1)
          : partsOf(k, n).map((part) => ({ slots: part, plan: lineOf(k, part) })),
      );
    return planned.get(key)!;
  };
  // Spec 0093: a land row asks for a line only when its untapped places
  // would squeeze -- its tapped group closes up at the row's far end first.
  const showingOf = (k: LineKind, n: number) =>
    Math.min(...plansOf(k, n).map((p) => (k === "land" ? (p.plan.fit ?? 1) : p.plan.showing)));
  // Spec 0164 (owner 2026-12-07, "B for both sides"): in combat, the lands
  // keep the lines they have out of it -- every creature on the creatures'
  // lines, as before and after the combat -- so no land moves. The creatures
  // that stay home (not attacking, not blocking) take a line of their own
  // only from what is left; with none left they stand at the right end of
  // the front line (planFrontShared).
  let landsHeld = false;
  let besideFront = false;
  if (count.has("front") && count.has("creature") && count.has("land")) {
    const peace = new Map(kinds);
    const merge = <T>(m: ReadonlyMap<LineKind, readonly T[]>, none: T) => {
      const at = (k: LineKind) => m.get(k) ?? kinds.get(k)!.map(() => none);
      return [...at("front"), ...at("creature")];
    };
    peace.delete("front");
    peace.set("creature", merge(kinds, false));
    const peaceExtras = new Map(extras);
    peaceExtras.delete("front");
    peaceExtras.set("creature", merge(extras, 0));
    const peaceLands = planSide(side, peace, s, g, peaceExtras, new Map(), lands).lines.filter(
      (l) => l.kind === "land",
    ).length;
    count.set("land", peaceLands);
    landsHeld = true;
    besideFront = own.length - 1 + peaceLands > total;
  }
  const lineCount = own.length - (besideFront ? 1 : 0);
  for (
    let spare = total - lineCount - (landsHeld ? count.get("land")! - 1 : 0);
    spare > 0;
    spare--
  ) {
    let worst: LineKind | null = null;
    let least = 1 - 1e-9;
    for (const k of own) {
      // The front line is one line: its cards face each other across the middle.
      if (k === "front") continue;
      // Spec 0164: held at the lines they have out of combat.
      if (k === "land" && landsHeld) continue;
      if (k === "creature" && besideFront) continue;
      const showing = showingOf(k, count.get(k)!);
      if (showing < least) {
        least = showing;
        worst = k;
      }
    }
    if (worst === null) break;
    count.set(worst, count.get(worst)! + 1);
  }
  const fromMiddle = (j: number) =>
    side === "opponent" ? half.y + half.h - lineH - j * pitch : half.y + j * pitch;
  const fromEdge = (j: number) =>
    side === "opponent" ? half.y + j * pitch : half.y + half.h - lineH - j * pitch;
  const lines: SidePlan["lines"] = [];
  let j = 0;
  for (const k of own) {
    if (k === "creature" && besideFront) continue;
    if (k === "front" && besideFront) {
      // Spec 0164: the creatures that stay home at the front line's right end.
      const y = fromMiddle(j++);
      const shared = planFrontShared(
        partOf("front", indices("front")),
        [partOf("creature", indices("creature"))],
        x0,
        x1,
        s,
        g,
      );
      const home = shared.right[0]!;
      lines.push(
        {
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: shared.front.x1 - x0, h: lineH },
          slots: indices("front"),
          plan: shared.front,
          shared: true,
        },
        {
          kind: "creature",
          index: 0,
          rect: { x: home.x0, y, w: home.x1 - home.x0, h: lineH },
          slots: indices("creature"),
          plan: home,
          shared: true,
        },
      );
      continue;
    }
    plansOf(k, count.get(k)!).forEach((p, index) => {
      const y = k === "land" ? fromEdge(index) : fromMiddle(j++);
      // Spec 0093 Amendment 1: a land line no others share runs the whole width.
      lines.push({ kind: k, index, rect: { x: x0, y, w: x1 - x0, h: lineH }, ...p });
    });
  }
  return {
    scale: s,
    lines,
    showing: Math.min(1, ...lines.map((l) => l.plan.fit ?? l.plan.showing)),
    // Spec 0164: held land lines count as many lines as they are.
    fits: (landsHeld ? lineCount - 1 + count.get("land")! : lineCount) <= total,
    sharing: null,
  };
}

// --- the noncreature region (spec 0150) -----------------------------------------

/**
 * Spec 0150 (owner 2026-12-04, "D+F") -- a side's lines at size s when it has
 * other (noncreature) permanents. `fill` is their slots in regionRank order.
 *
 * 1. The lands are laid exactly as with no other permanents (planSide without
 *    them): the same lines, the same places, the same tapped group.
 * 2. The others, in `fill` order, take the land row's right end, as many as
 *    stand there side by side while every land keeps its line and its place
 *    (the land guards: so no land closes up further or changes line for
 *    them). The lands' first line then ends SHARE_GAP before them.
 * 3. Stickiness: a noncreature that stood on a middle line last time
 *    (`wasOverflow`) moves back to the land row only while one more card
 *    would still fit there.
 * 4. The rest (the overflow) stand right-aligned on the middle lines the
 *    creatures leave free, the outermost first; when the creatures need that
 *    line too, they share it: creatures from the left, the overflow at the
 *    right end, SHARE_GAP between, both squeezing alike (planShared) only
 *    when it is full -- never centred under the creatures. Spec 0163: a side
 *    in combat with no middle line keeps the overflow at the front line's
 *    right end, the same way (no land moves for it); spec 0164: so do the
 *    creatures that stay home, SHARE_GAP left of the overflow
 *    (planFrontShared).
 * 5. Creatures take as few rows as show every creature whole, each filled
 *    before the next opens (fillFirst; the even split when filling would
 *    overlap), else every middle line there is.
 *
 * Null when the side's kinds need more lines than its band holds at this size.
 */
function planRegionSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  s: number,
  g: Geometry,
  extras: ReadonlyMap<LineKind, readonly number[]>,
  pres: ReadonlyMap<LineKind, readonly number[]>,
  lands: readonly LandPlace[] | undefined,
  fill: readonly number[],
  wasOverflow: ReadonlySet<number> | undefined,
  /** Spec 0256 -- how many tapped piles the others leave room for (LandRow.room)... */
  tappedRoom: number,
  /** ...and how little a tapped card may show (closeUp). */
  tight: number,
): SidePlan | null {
  const half = g.halves[side];
  const lineH = g.lineH * s;
  const pitch = g.linePitch * s;
  const total = Math.floor((half.h - lineH) / pitch + 1e-9) + 1;
  const x0 = g.play.x + g.inset;
  // Spec 0215 -- left of this side's companion, if one waits.
  const x1 = rightEdge(g, side);
  const anchor = landAnchor(g);
  const w = g.cardW * s;
  const tilt = tiltOverhang(w, g.cardH * s);
  const gap = SHARE_GAP * g.referencePitch * s;
  const landPlaces =
    lands ?? (kinds.get("land") ?? []).map((_, i) => ({ slot: i, end: false, extra: 0 }));
  const partOf = (k: LineKind, part: readonly number[]) => ({
    tapped: part.map((i) => kinds.get(k)![i]!),
    extra: part.map((i) => extras.get(k)?.[i] ?? 0),
    pre: part.map((i) => pres.get(k)?.[i] ?? 0),
  });
  type Part = ReturnType<typeof partOf>;
  /** How wide a part stands side by side, tilt included. */
  const wide = (p: Part) => planLine(p.tapped, 0, 1e9, s, g, false, p.extra, p.pre).used;
  /** How wide fill's first k stand (each worked out once). */
  const prefixWide = new Map<number, number>();
  const fillWide = (k: number) => {
    if (!prefixWide.has(k)) prefixWide.set(k, wide(partOf("other", fill.slice(0, k))));
    return prefixWide.get(k)!;
  };

  // 1. The lands as they would stand with no other permanents at all.
  const noOther = new Map(kinds);
  noOther.delete("other");
  const alone = planSide(side, noOther, s, g, extras, pres, lands);
  if (!alone.fits) return null;
  const aloneLands = alone.lines.filter((l) => l.kind === "land");
  const landCount = Math.max(1, aloneLands.length);
  const rowsOf = (places: readonly LandPlace[], first: number | null, drawn = false) => {
    const x1Of = (i: number) => (i === 0 ? first : x1);
    return planLandLines(places, landCount, x0, anchor, s, g, x1Of, tight, drawn);
  };
  /** The lands as drawn: a tapped group closed up tight takes the emptied places next to it. */
  const landRows = (first: number | null) => {
    for (let places = landPlaces; ;) {
      const rows = rowsOf(places, first, true);
      const last = places.filter((p) => !p.end).pop();
      const shown = Math.min(...rows.map((row) => row.plan.showing));
      if (!last || last.slot !== null || shown >= SLIVER - 1e-9) return rows;
      places = places.filter((p) => p !== last);
    }
  };
  // Spec 0256 (item 2) -- the land guards ask of the untapped places alone, with
  // `tappedRoom` tapped piles beside them whatever is tapped now: so a land that
  // taps changes nothing about where the others may stand.
  const guard = [
    ...landPlaces.filter((p) => !p.end),
    ...Array.from({ length: tappedRoom }, () => ({ slot: null, end: true, extra: 0 })),
  ];
  const free = rowsOf(guard, x1);
  /** Every untapped land on the same line, at the same place, as with no others. */
  const landsKept = (rows: readonly LandLinePlan[]) =>
    rows.every((row, i) => {
      const was = free[i]!;
      return (
        row.plan.fit! >= was.plan.fit! - 1e-9 &&
        row.plan.open! >= was.plan.open! - 1e-9 &&
        row.slots.length === was.slots.length &&
        row.slots.every((slot, n) => slot === was.slots[n]) &&
        row.plan.xs.every((x, n) => Math.abs(x - was.plan.xs[n]!) < 1e-6)
      );
    });

  // 2. The land row's end holding fill's first k (and, with `spare`, room for
  // one more untapped card) -- or null when any land would move for it.
  type Region = { start: number; first: number | null; rows: LandLinePlan[] };
  const tried = new Map<string, Region | null>();
  const regionFor = (k: number, spare = false): Region | null => {
    const key = `${k}:${spare}`;
    if (!tried.has(key)) tried.set(key, tryRegion(k, spare));
    return tried.get(key)!;
  };
  const tryRegion = (k: number, spare: boolean): Region | null => {
    if (k === 0 && !spare) return { start: x1, first: x1, rows: landRows(x1) };
    const p = partOf("other", fill.slice(0, k));
    if (spare) {
      p.tapped.push(false);
      p.extra.push(0);
      p.pre.push(0);
    }
    const start = x1 - (spare ? wide(p) : fillWide(k));
    if (start < anchor + g.inset) return null;
    // The lands' first line ends a gap before the others; with no room for a
    // land right of the anchor, it keeps left of it (spec 0093).
    const room = start - gap - (anchor + g.inset);
    const first = room >= tilt.left + w + tilt.right ? start - gap : null;
    return landsKept(rowsOf(guard, first)) ? { start, first, rows: landRows(first) } : null;
  };
  // A cheap bound first (cost only, the same answer): every land the first
  // line has right of the spot must end, a lean's room on, before the
  // others' gap -- a land past it could only keep its place by squeezing.
  const line0 = free[0];
  const landEdge = Math.max(
    anchor + g.inset - gap,
    ...(line0?.plan.xs ?? []).map((x, n) =>
      x > anchor
        ? x + w + (extras.get("land")?.[line0!.slots[n]!] ?? 0) * s + tilt.right
        : -Infinity,
    ),
  );
  const startOf = (k: number) => x1 - fillWide(k);
  let bound = 0;
  for (let top = fill.length; bound < top;) {
    const mid = Math.ceil((bound + top) / 2);
    if (startOf(mid) - gap >= landEdge - 1e-6) bound = mid;
    else top = mid - 1;
  }
  // The most that fit (fewer always fit too, so a binary search finds it;
  // the bound, the usual answer, is tried first).
  let lo = regionFor(bound) ? bound : 0;
  let hi = bound;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (regionFor(mid)) lo = mid;
    else hi = mid - 1;
  }
  // 3. Stickiness: back from a middle line only with a card's room to spare.
  let k = lo;
  while (
    k > 0 &&
    wasOverflow &&
    fill.slice(0, k).some((i) => wasOverflow.has(i)) &&
    !regionFor(k, true)
  )
    k--;
  let region = regionFor(k)!;
  let rest = fill.slice(k);

  const front = (kinds.get("front")?.length ?? 0) > 0;
  const creatures = (kinds.get("creature") ?? []).map((_, i) => i);
  // The lines between the front line and the lands (`alone` fitting gives
  // the creatures at least one; never fewer on a band of three lines or more).
  const middle = total - landCount - (front ? 1 : 0);
  // Spec 0164 (owner 2026-12-07, "B for both sides"): in combat with no middle
  // line (the lands keep the lines they have out of it, planSide), the
  // creatures that stay home stand at the right end of the front line.
  const homeBeside = front && creatures.length > 0 && middle < 1;
  if (creatures.length > 0 && middle < 1 && !front) return null;
  let squeezed = false;
  // Spec 0163 (owner 2026-12-07, option B "Nothing moves"): a side in combat
  // at Normal, its lands on two lines, no creatures behind the front line,
  // has no middle line. Its overflow keeps the right end of the front line --
  // the same line, the same places as on the creatures' line before the
  // combat -- and no land moves (the land guards hold in combat too).
  const besideFront = rest.length > 0 && middle < 1 && front;
  if (rest.length > 0 && middle < 1 && !front) {
    // No middle line and no front line (a side of lands on every line): every
    // other squeezes into the land row's end, as the lands would let them
    // (spec 0059's land sharing).
    k = fill.length;
    rest = [];
    squeezed = true;
    const start = Math.max(anchor + g.inset, x1 - wide(partOf("other", fill)));
    const room = start - gap - (anchor + g.inset);
    const first = room >= tilt.left + w + tilt.right ? start - gap : null;
    region = { start, first, rows: landRows(first) };
  }
  const restWide = rest.length > 0 ? wide(partOf("other", rest)) : 0;
  const fromMiddle = (j: number) =>
    side === "opponent" ? half.y + half.h - lineH - j * pitch : half.y + j * pitch;
  const fromEdge = (j: number) =>
    side === "opponent" ? half.y + j * pitch : half.y + half.h - lineH - j * pitch;
  const creatureLine = (part: readonly number[], a: number, b: number) => {
    const p = partOf("creature", part);
    return planLine(p.tapped, a, b, s, g, true, p.extra, p.pre);
  };
  const holdsWhole = (part: readonly number[]) => creatureLine(part, x0, x1).showing >= 1 - 1e-9;
  const otherLine = (part: readonly number[], a: number, b: number) => {
    const p = partOf("other", part);
    return planLine(p.tapped, a, b, s, g, false, p.extra, p.pre);
  };

  // 4 and 5. The lines with the creatures on c rows.
  type Built = { lines: SidePlan["lines"]; creatureShow: number; sharesCreatures: boolean };
  const build = (c: number, filled: boolean): Built => {
    const lines: SidePlan["lines"] = [];
    let creatureShow = 1;
    let j = 0;
    if (front) {
      const idx = (kinds.get("front") ?? []).map((_, i) => i);
      const p = partOf("front", idx);
      const plan = planLine(p.tapped, x0, x1, s, g, true, p.extra, p.pre);
      const y = fromMiddle(j);
      if (besideFront || homeBeside) {
        // Spec 0163: the overflow at the front line's right end, as it stood
        // at the right end of the creatures' line before the combat; spec
        // 0164: the creatures that stay home SHARE_GAP left of it. The
        // attackers stand as they would with the line to themselves while
        // they keep SHARE_GAP clear of them; else centred in their stretch;
        // else all squeeze alike. A defender's blockers face their attackers
        // within the front line's stretch (faceBlockers).
        const shared = planFrontShared(
          p,
          [
            ...(homeBeside ? [partOf("creature", creatures)] : []),
            ...(besideFront ? [partOf("other", rest)] : []),
          ],
          x0,
          x1,
          s,
          g,
        );
        lines.push({
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: shared.front.x1 - x0, h: lineH },
          slots: idx,
          plan: shared.front,
          shared: true,
        });
        if (homeBeside) {
          const home = shared.right[0]!;
          lines.push({
            kind: "creature",
            index: 0,
            rect: { x: home.x0, y, w: home.x1 - home.x0, h: lineH },
            slots: creatures,
            plan: home,
            shared: true,
          });
          creatureShow = Math.min(creatureShow, home.showing);
        }
        if (besideFront) {
          const others = shared.right[shared.right.length - 1]!;
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: others.x0, y, w: others.x1 - others.x0, h: lineH },
            slots: rest,
            plan: others,
            shared: true,
          });
        }
      } else {
        lines.push({
          kind: "front",
          index: 0,
          rect: { x: x0, y, w: x1 - x0, h: lineH },
          slots: idx,
          plan,
        });
      }
      j++;
    }
    // The overflow's line: the outermost middle one.
    const overflowLine = (front ? 1 : 0) + middle - 1;
    const shareLast = rest.length > 0 && c > 0 && j + c - 1 === overflowLine;
    const ow = restWide;
    const rows = homeBeside
      ? []
      : c <= 1
        ? [creatures]
        : filled
          ? (fillFirst(creatures, c, holdsWhole) ?? share(creatures, c))
          : share(creatures, c);
    rows.forEach((part, index) => {
      const y = fromMiddle(j + index);
      if (shareLast && index === rows.length - 1) {
        const cw = wide(partOf("creature", part));
        if (cw + gap + ow <= x1 - x0 + 1e-9) {
          // Room for both side by side: creatures centred in their stretch.
          const end = x1 - ow - gap;
          const plan = creatureLine(part, x0, end);
          lines.push({
            kind: "creature",
            index,
            rect: { x: x0, y, w: end - x0, h: lineH },
            slots: part,
            plan,
            shared: true,
          });
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: x1 - ow, y, w: ow, h: lineH },
            slots: rest,
            plan: otherLine(rest, x1 - ow, x1),
            shared: true,
          });
          creatureShow = Math.min(creatureShow, plan.showing);
        } else {
          const both = planShared(partOf("creature", part), partOf("other", rest), x0, x1, s, g);
          lines.push({
            kind: "creature",
            index,
            rect: { x: both.host.x0, y, w: both.host.x1 - both.host.x0, h: lineH },
            slots: part,
            plan: both.host,
            shared: true,
          });
          lines.push({
            kind: "other",
            index: 1,
            rect: { x: both.others.x0, y, w: both.others.x1 - both.others.x0, h: lineH },
            slots: rest,
            plan: both.others,
            shared: true,
          });
          creatureShow = Math.min(creatureShow, both.host.showing, both.others.showing);
        }
      } else {
        const plan = creatureLine(part, x0, x1);
        lines.push({
          kind: "creature",
          index,
          rect: { x: x0, y, w: x1 - x0, h: lineH },
          slots: part,
          plan,
        });
        creatureShow = Math.min(creatureShow, plan.showing);
      }
    });
    if (rest.length > 0 && !shareLast && !besideFront) {
      // The overflow on the middle lines the creatures leave, right-aligned:
      // the outermost first, each side by side before the next inward opens.
      const free: number[] = [];
      for (let L = overflowLine; L >= j + c; L--) free.push(L);
      let from = 0;
      free.forEach((L, t) => {
        let to = rest.length;
        if (t < free.length - 1) {
          to = from;
          while (
            to < rest.length &&
            wide(partOf("other", rest.slice(from, to + 1))) <= x1 - x0 + 1e-9
          )
            to++;
        }
        const part = rest.slice(from, to);
        from = to;
        if (part.length === 0) return;
        const start = Math.max(x0, x1 - wide(partOf("other", part)));
        lines.push({
          kind: "other",
          index: 1 + t,
          rect: { x: start, y: fromMiddle(L), w: x1 - start, h: lineH },
          slots: part,
          plan: otherLine(part, start, x1),
        });
      });
    }
    region.rows.forEach((row, index) => {
      const withOthers = index === 0 && k > 0;
      const right = withOthers ? (region.first ?? anchor) : x1;
      lines.push({
        kind: "land",
        index,
        rect: { x: x0, y: fromEdge(index), w: right - x0, h: lineH },
        ...row,
        ...(withOthers ? { shared: true } : {}),
      });
    });
    if (k > 0) {
      // The land row's end: fill's first k, from the lands outward to the rail.
      const part = fill.slice(0, k);
      const start = squeezed ? region.start : x1 - fillWide(k);
      lines.push({
        kind: "other",
        index: 0,
        rect: { x: start, y: fromEdge(0), w: x1 - start, h: lineH },
        slots: part,
        plan: otherLine(part, start, x1),
        shared: true,
      });
    }
    return { lines, creatureShow, sharesCreatures: shareLast || besideFront };
  };
  // Creature rows: as few as show every creature whole, else every middle line.
  let chosen: Built | null = null;
  const most = creatures.length > 0 ? middle : 0;
  for (let c = creatures.length > 0 ? 1 : 0; c <= most; c++) {
    // (Cost only: rows that would not hold them whole on whole lines will
    // not with the overflow beside them either; only the last is ever kept.)
    if (c > 0 && c < most && !fillFirst(creatures, c, holdsWhole)) continue;
    chosen = build(c, true);
    if (c > 1 && chosen.creatureShow < 1 - 1e-9) chosen = build(c, false);
    if (chosen.creatureShow >= 1 - 1e-9) break;
  }
  chosen ??= build(0, false);
  return {
    scale: s,
    lines: chosen.lines,
    showing: Math.min(1, ...chosen.lines.map((l) => l.plan.open ?? l.plan.showing)),
    fits: true,
    sharing: k > 0 ? "land" : chosen.sharesCreatures ? "creature" : null,
  };
}

/**
 * Spec 0040 as amended by spec 0150 — a side's size: Normal (100%) when every
 * card shows at least SHOW_MIN of itself, GROW_SHOW to come back from
 * Compact (75%); at Compact, whatever it takes, overcrowded below the sliver.
 * A side with other permanents is laid by planRegionSide, else by planSide.
 */
export function sizeSide(
  side: Side,
  kinds: ReadonlyMap<LineKind, readonly boolean[]>,
  g: Geometry,
  previous: number | undefined,
  extras: ReadonlyMap<LineKind, readonly number[]>,
  pres: ReadonlyMap<LineKind, readonly number[]>,
  lands: readonly LandPlace[],
  fill: readonly number[],
  wasOverflow: ReadonlySet<number> | undefined,
  tappedRoom: number,
  tight: number,
): SidePlan & { overcrowded: boolean } {
  let floor: SidePlan | null = null;
  // Spec 0256: a size that shows enough only with no more room than the lands
  // tapped now take comes before a smaller one.
  const rooms = fill.length > 0 ? [tappedRoom, lands.filter((p) => p.end).length] : [0];
  const tries = SIZE_STEPS.flatMap((s) => rooms.map((room) => ({ s, room })));
  for (const { s, room } of tries) {
    const needed = previous !== undefined && s > previous + 1e-9 ? GROW_SHOW : SHOW_MIN;
    const plan =
      fill.length > 0
        ? planRegionSide(side, kinds, s, g, extras, pres, lands, fill, wasOverflow, room, tight)
        : planSide(side, kinds, s, g, extras, pres, lands);
    // Phase 10 A-11/A-12: a size whose band holds fewer lines than the side
    // needs is never taken (its lines would cover each other).
    if (!plan || !plan.fits) continue;
    floor = plan;
    if (plan.showing >= needed - 1e-9) return { ...plan, overcrowded: false };
  }
  return { ...floor!, overcrowded: floor!.showing < SLIVER - 1e-9 };
}
