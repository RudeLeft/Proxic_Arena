// The owner's choice (AGENTS UI-012): where every pointing window sits, and what it points at.
//
// ONE rule for the question, choice, number, name, choose-one, modes, dice,
// sector, sprocket, crank, dungeon, yes/no and copies windows and the action
// pop-up. A window points at the card it is about: a hand card (lifted)
// before casting, the casting card while casting, the stack card while
// resolving, a trigger's source while choosing; no card: a fixed spot in the
// middle of the table, with no notch. It goes, in order: 1 beside the card on
// empty table; 2 above or below it on empty table; 3 still next to it but over
// the very edge of another card (table.sliver), or over
// cards it isn't asking about (your lands, then the other player's lands, then
// the rest); 4 the fixed spot above the action button, with a gold ring on the
// card and a thin dashed gold line, moved to where it covers least. It never
// covers the card; nor, past their very edge, a card you can choose now, the
// stack with its badges, or a life total you can choose. The notch sits on the edge facing the card, slid along it to aim at
// the card's middle, and its tip is NOTCH_GAP from the card on every side.
//
// Pure functions: no React, no DOM. The window measures itself and calls
// placeWindow with its real size.

import { UI_BASE_HEIGHT } from "../board/uiScale";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision } from "../../match/decision";
import { cornerButtons } from "../plate/cornerButtons";
import { seenBox, stackBadgeRects, stackRight } from "../motion/stackPlaces";
import { handRestBox } from "../motion/motion";
import type { Question } from "../board/interaction";
import { TAPPED_ORIGIN } from "../board/sizes";
import { type Box, type Geometry, type Rect } from "../board/layoutTypes";

/** How far the notch's tip stands out of the window's edge: a 16 px square turned 45 degrees, centred on the edge. */
export const NOTCH_DEPTH = 8 * Math.SQRT2;
/** The notch's tip to the card, the same on every side (the owner's rule; the owner's choice). */
export const NOTCH_GAP = 8;
/** The window's edge to the card: the gap plus the notch. */
export const WINDOW_GAP = NOTCH_GAP + NOTCH_DEPTH;
/** The notch keeps this far from a window's corners (its 12 px corner and the square's half). */
export const NOTCH_END = 22;
/**
 * At 1080 high: how far a window may lie over the corner or edge of another card when nothing else
 * is free, so that it still stands by its own card.
 */
const SLIVER_AT_1080 = 14;
/** The mana circles' row under a casting card, of the card's height (.gs-cast-cost). */
const CIRCLES = 0.2;
/** How far a candidate slides along the card's edge per try. */
const SLIDE = 12;
/** A window's width, as the windows draw it. */
const WINDOW_W = 380;
/** At 1080 high: the margin windows keep from the table's edges. */
const EDGE_AT_1080 = 14;
/**
 * The action button's top, in the rail's 900-unit height (`.gs-act` in game.css; the rail is scaled
 * to the screen's height). The fixed far spot sits just above it, against the stack's column
 * (the owner's choice: "the fixed spot above the action button").
 */
export const ACT_TOP_OF_900 = 484;
/** The far spot's tries toward the table's top left corner, each way. */
const FAR_TRIES = 12;
/** The middle spot's centre, of the table's height. */
const MIDDLE_Y = 0.5;

/**
 * A card a window points at: its upright box, and the
 * lean of a leaning table card, degrees about TAPPED_ORIGIN, as drawn.
 */
export interface Card extends Rect {
  turn?: number;
}

/** A card's outline as drawn: its corners, turned by its lean. */
export function outlineOf(card: Card): Point[] {
  const corners = [
    { x: card.x, y: card.y },
    { x: card.x + card.w, y: card.y },
    { x: card.x + card.w, y: card.y + card.h },
    { x: card.x, y: card.y + card.h },
  ];
  if (!card.turn) return corners;
  const t = (card.turn * Math.PI) / 180;
  const ox = card.x + TAPPED_ORIGIN.x * card.w;
  const oy = card.y + TAPPED_ORIGIN.y * card.h;
  return corners.map(({ x, y }) => ({
    x: ox + (x - ox) * Math.cos(t) - (y - oy) * Math.sin(t),
    y: oy + (x - ox) * Math.sin(t) + (y - oy) * Math.cos(t),
  }));
}

/** The shortest distance from a point to an outline's edges. */
function distanceTo(p: Point, outline: readonly Point[]): number {
  let best = Infinity;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(p.x - a.x - u * dx, p.y - a.y - u * dy));
  });
  return best;
}

/**
 * How far past the card's upright edge a notch's tip
 * stands, at `along` on `side`, for NOTCH_GAP to the card's outline as drawn
 * (0 for an upright card: the edge is the outline).
 */
function leanRoom(card: Card, side: WindowSide, along: number): number {
  if (!card.turn) return 0;
  const outline = outlineOf(card);
  const across = side === "left" || side === "right";
  const sign = side === "right" || side === "below" ? 1 : -1;
  const edge =
    side === "left"
      ? card.x
      : side === "right"
        ? card.x + card.w
        : side === "above"
          ? card.y
          : card.y + card.h;
  const tip = (out: number): Point =>
    across ? { x: edge + sign * out, y: along } : { x: along, y: edge + sign * out };
  // Out from the card the distance only grows: halve [no room, the outline's reach + the gap].
  const reach = Math.max(...outline.map((q) => sign * ((across ? q.x : q.y) - edge)));
  let lo = Math.min(0, reach);
  let hi = Math.max(0, reach) + NOTCH_GAP;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (distanceTo(tip(mid), outline) < NOTCH_GAP) lo = mid;
    else hi = mid;
  }
  return Math.max(0, hi - NOTCH_GAP);
}

/** Where a window sits, relative to its card. "far": step 4; "middle": no card. */
export type WindowSide = "left" | "right" | "above" | "below";
type PlacedSide = WindowSide | "far" | "middle";

/** What a window is about, and what it must leave clear. */
export interface PointAsk {
  /** The card as drawn now; null: no card (the middle spot). */
  card: Card | null;
  /** A card in the hand (lifted): above it first. */
  inHand?: boolean;
  /** Never covered (the card itself is added): choosable cards, the stack, choosable life totals. */
  keep: readonly Rect[];
  /** Step 3's order: covered only when needed, cheapest first. */
  yourLands: readonly Rect[];
  theirLands: readonly Rect[];
  rest: readonly Rect[];
}

/** Where windows may go: the table, and its two fixed spots. */
export interface Table {
  /** The play area less its margins (never the rail). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Step 4: the window's right edge and bottom, above the action button and left of the stack. */
  farRight: number;
  farBottom: number;
  /** No card: the window's centre. */
  middleX: number;
  middleY: number;
  /** How far a window may lie over another card's edge (SLIVER_AT_1080). */
  sliver: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Placed extends Rect {
  side: PlacedSide;
  /** 1 beside, 2 above/below, 3 over cards not asked about, 4 the far spot; 0 no card. */
  step: 0 | 1 | 2 | 3 | 4;
  /** The notch's centre along its edge: from the window's top (left/right) or left (above/below). Null: no notch. */
  notch: number | null;
  /** The notch's tip. */
  tip: Point | null;
  /** Step 4: the dashed line, from the window to the card. */
  line: { from: Point; to: Point } | null;
}

/** A window's width on this table. */
export function windowWidth(geometry: Geometry): number {
  return Math.min(WINDOW_W, geometry.play.w * 0.34);
}

/** Where windows may go on this table. */
export function tableFor(geometry: Geometry): Table {
  const k = geometry.height / UI_BASE_HEIGHT;
  const edge = Math.max(geometry.edge, EDGE_AT_1080 * k);
  const x = geometry.play.x + edge;
  const y = geometry.play.y + edge;
  const right = geometry.play.x + geometry.play.w - edge;
  const bottom = geometry.play.y + geometry.play.h - edge;
  // The stack's column: the far spot and the middle stay left of it.
  const stackLeft =
    stackRight(geometry) + geometry.edge - geometry.inset * 2 - geometry.cardW * 1.5;
  return {
    x,
    y,
    w: right - x,
    h: bottom - y,
    farRight: stackLeft - edge,
    farBottom: geometry.play.y + (geometry.height * ACT_TOP_OF_900) / 900 - edge,
    middleX: (x + stackLeft) / 2,
    middleY: geometry.play.y + geometry.play.h * MIDDLE_Y,
    sliver: SLIVER_AT_1080 * k,
  };
}

/** A card's box, smaller by [by] on every side. */
const inset = (b: Rect, by: number): Rect =>
  by === 0 ? b : { x: b.x + by, y: b.y + by, w: b.w - 2 * by, h: b.h - 2 * by };

/** How much of [b] lies under [a]. */
function shared(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function overlapping(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

function inside(box: Rect, table: Table): boolean {
  const e = 0.5;
  return (
    box.x >= table.x - e &&
    box.y >= table.y - e &&
    box.x + box.w <= table.x + table.w + e &&
    box.y + box.h <= table.y + table.h + e
  );
}

/** Where a line from inside `box` toward `toward` leaves its edge. */
function edgeToward(box: Rect, toward: Point): Point {
  const c = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
  const dx = toward.x - c.x;
  const dy = toward.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const t = Math.min(
    dx === 0 ? Infinity : box.w / 2 / Math.abs(dx),
    dy === 0 ? Infinity : box.h / 2 / Math.abs(dy),
  );
  return { x: c.x + dx * t, y: c.y + dy * t };
}

/** The notch's tip for a window on `side` of its card, the notch `notch` along its edge. */
export function tipOf(box: Rect, side: WindowSide, notch: number): Point {
  switch (side) {
    case "left":
      return { x: box.x + box.w + NOTCH_DEPTH, y: box.y + notch };
    case "right":
      return { x: box.x - NOTCH_DEPTH, y: box.y + notch };
    case "above":
      return { x: box.x + notch, y: box.y + box.h + NOTCH_DEPTH };
    case "below":
      return { x: box.x + notch, y: box.y - NOTCH_DEPTH };
  }
}

/**
 * The gap between a notch's tip and the card, measured: what the equal-gap
 * test reads on every side. NaN when the tip does not face the card.
 */
export function tipGap(tip: Point, side: WindowSide, card: Rect): number {
  const facesAcross = tip.y >= card.y && tip.y <= card.y + card.h;
  const facesAlong = tip.x >= card.x && tip.x <= card.x + card.w;
  switch (side) {
    case "left":
      return facesAcross ? card.x - tip.x : NaN;
    case "right":
      return facesAcross ? tip.x - (card.x + card.w) : NaN;
    case "above":
      return facesAlong ? card.y - tip.y : NaN;
    case "below":
      return facesAlong ? tip.y - (card.y + card.h) : NaN;
  }
}

/**
 * Every spot on `side` of the card: at WINDOW_GAP from it, slid along its
 * edge -- centred on the card first, then further each way -- as long as the
 * notch stays clear of the window's corners and faces the card.
 */
function spots(
  card: Card,
  side: WindowSide,
  size: { w: number; h: number },
  table: Table,
): { box: Rect; notch: number }[] {
  const across = side === "left" || side === "right";
  const len = across ? size.h : size.w;
  const start = across ? card.y : card.x;
  const span = across ? card.h : card.w;
  const centre = start + span / 2;
  // The notch faces the card: inside its edge by a little, never past it.
  const inner = Math.min(12, span / 4);
  const lo = start + inner;
  const hi = start + span - inner;
  const fixed =
    side === "left"
      ? card.x - WINDOW_GAP - size.w
      : side === "right"
        ? card.x + card.w + WINDOW_GAP
        : side === "above"
          ? card.y - WINDOW_GAP - size.h
          : card.y + card.h + WINDOW_GAP;
  // The window's start along the edge: centred, kept on the table.
  const min = across ? table.y : table.x;
  const max = (across ? table.y + table.h : table.x + table.w) - len;
  if (max < min) return [];
  const ideal = Math.min(Math.max(centre - len / 2, min), max);
  const out: { box: Rect; notch: number }[] = [];
  const seen = new Set<number>();
  const most = Math.ceil(len / SLIDE) + 1;
  for (let k = 0; k <= most; k++) {
    for (const s of k === 0 ? [0] : [-k, k]) {
      const at = Math.round(Math.min(Math.max(ideal + s * SLIDE, min), max) * 10) / 10;
      if (seen.has(at)) continue;
      seen.add(at);
      const aim = Math.min(Math.max(centre, lo), hi);
      const notch = Math.min(Math.max(aim - at, NOTCH_END), len - NOTCH_END);
      if (at + notch < lo - 0.5 || at + notch > hi + 0.5) continue;
      // A leaning card: out by as much as its outline reaches past the edge here.
      const lean = leanRoom(card, side, at + notch);
      const away = side === "right" || side === "below" ? fixed + lean : fixed - lean;
      const box = across
        ? { x: away, y: at, w: size.w, h: size.h }
        : { x: at, y: away, w: size.w, h: size.h };
      if (!inside(box, table)) continue;
      out.push({ box, notch });
    }
  }
  return out;
}

/**
 * The owner's choice: where a window of `size` sits for `ask`, and
 * where its notch points. The one placement for every pointing window.
 */
export function placeWindow(ask: PointAsk, size: { w: number; h: number }, table: Table): Placed {
  const card = ask.card;
  const keep = card ? [card, ...ask.keep] : ask.keep;
  const clear = (box: Rect, under: readonly (readonly Rect[])[], over = 0) => {
    const free = (b: Rect) => !overlapping(box, inset(b, over));
    return (
      (!card || !overlapping(box, card)) &&
      keep.every(free) &&
      under.every((list) => list.every(free))
    );
  };
  // What may NOT be under the window, per step: 1-2 nothing; 3a only your
  // lands; 3b only lands; 3c anything not kept.
  const none = [ask.yourLands, ask.theirLands, ask.rest];
  const sliver = table.sliver;
  const tiers: { step: 1 | 2 | 3; not: readonly (readonly Rect[])[]; over?: number }[] = [
    { step: 1, not: none },
    { step: 2, not: none },
    // By a hair: 4 creatures beside a spell that answers another leave a strip 7 px too narrow.
    { step: 3, not: none, over: sliver },
    { step: 3, not: [ask.theirLands, ask.rest] },
    { step: 3, not: [ask.rest] },
    { step: 3, not: [] },
    { step: 3, not: [], over: sliver },
  ];
  if (!card) return middle(size, table, keep, none);
  // Beside: the side with more room first. Above/below: likewise.
  const roomLeft = card.x - table.x;
  const roomRight = table.x + table.w - (card.x + card.w);
  const roomAbove = card.y - table.y;
  const roomBelow = table.y + table.h - (card.y + card.h);
  const besides: WindowSide[] = roomRight > roomLeft ? ["right", "left"] : ["left", "right"];
  const ups: WindowSide[] = roomBelow > roomAbove ? ["below", "above"] : ["above", "below"];
  for (const tier of tiers) {
    // A card in the hand (lifted): above it is "beside" it (the canvas: "the
    // window sits above the card"); its sides come next.
    const first = ask.inHand ? (["above"] as WindowSide[]) : besides;
    const second = ask.inHand ? besides : ups;
    const sides = tier.step === 1 ? first : tier.step === 2 ? second : [...first, ...second];
    for (const side of sides) {
      for (const spot of spots(card, side, size, table)) {
        if (!clear(spot.box, tier.not, tier.over)) continue;
        return {
          ...spot.box,
          side,
          step: tier.step,
          notch: spot.notch,
          tip: tipOf(spot.box, side, spot.notch),
          line: null,
        };
      }
    }
  }
  return far(card, size, table, keep);
}

/** Whether a window standing at [was] lies over more of what is kept clear than at [fresh]. */
export function coversMore(was: Rect, fresh: Rect, keep: readonly Rect[]): boolean {
  const over = (box: Rect) => keep.reduce((sum, k) => sum + shared(box, k), 0);
  return over(was) > over(fresh) + 0.5;
}

/** Step 4: above the action button, left of the stack; the ring and the dashed line. */
function far(
  card: Rect,
  size: { w: number; h: number },
  table: Table,
  keep: readonly Rect[],
): Placed {
  const right = Math.min(table.farRight, table.x + table.w);
  const base = {
    x: Math.max(table.x, right - size.w),
    y: Math.max(table.y, Math.min(table.farBottom, table.y + table.h) - size.h),
    w: size.w,
    h: size.h,
  };
  // Never over its own card. Else where it covers least of what is kept, nearest the spot.
  let box: Rect = base;
  let least = Infinity;
  for (let up = 0; up <= FAR_TRIES; up++) {
    for (let left = 0; left <= FAR_TRIES; left++) {
      const at = {
        ...base,
        x: table.x + ((base.x - table.x) * (FAR_TRIES - left)) / FAR_TRIES,
        y: table.y + ((base.y - table.y) * (FAR_TRIES - up)) / FAR_TRIES,
      };
      const covers = keep.reduce((sum, k) => sum + shared(at, k), 0);
      const cost = (overlapping(at, card) ? 1e12 : 0) + covers * 1e3 + left + up;
      if (cost < least) [box, least] = [at, cost];
    }
  }
  const centre = { x: card.x + card.w / 2, y: card.y + card.h / 2 };
  const from = edgeToward(box, centre);
  const to = edgeToward(card, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
  return { ...box, side: "far", step: 4, notch: null, tip: null, line: { from, to } };
}

/** No card: the middle of the table, moved off anything kept, then off cards. */
function middle(
  size: { w: number; h: number },
  table: Table,
  keep: readonly Rect[],
  none: readonly (readonly Rect[])[],
): Placed {
  const clampX = (x: number) => Math.min(Math.max(x, table.x), table.x + table.w - size.w);
  const clampY = (y: number) => Math.min(Math.max(y, table.y), table.y + table.h - size.h);
  const base = { x: clampX(table.middleX - size.w / 2), y: clampY(table.middleY - size.h / 2) };
  const tries: Rect[] = [];
  for (let r = 0; r <= 6; r++) {
    for (const [dx, dy] of r === 0
      ? [[0, 0]]
      : [
          [0, -r],
          [0, r],
          [-r, 0],
          [r, 0],
          [-r, -r],
          [r, -r],
          [-r, r],
          [r, r],
        ]) {
      tries.push({
        x: clampX(base.x + dx! * size.w * 0.25),
        y: clampY(base.y + dy! * size.h * 0.25),
        w: size.w,
        h: size.h,
      });
    }
  }
  const kept = (box: Rect) => !keep.some((k) => overlapping(box, k));
  const box =
    tries.find((b) => kept(b) && none.every((list) => !list.some((c) => overlapping(b, c)))) ??
    tries.find(kept) ??
    tries[0]!;
  return { ...box, side: "middle", step: 0, notch: null, tip: null, line: null };
}

// --- the request: what the window is about, from the question and the board ---

/** Where a thing is drawn now (the board's own "where is it"). */
export type At = (objectId: string) => Box | null;

/** What a window is about, as the page finds it. */
export interface Subject {
  /** The object id ("card:N", "stack:N"), or "casting" for the casting card. */
  id: string;
  box: Box;
  /** A card in the asking player's hand (it rises out of the hand). */
  inHand: boolean;
}

/** Triggers at once that are all one card's (Hero of Bladehold attacks): that card asks. */
function sharedSource(decision: Decision): string | null {
  if (decision.kind !== "orderSimultaneousAbilities") return null;
  const first = decision.options[0]?.objectId ?? null;
  return decision.options.every((o) => o.objectId === first) ? first : null;
}

/**
 * The owner's choice: what a question is about, in order: the stack
 * entry it belongs to while that resolves (the worker's `resolving`); the
 * card the worker names (`about.card`) in your hand or on the battlefield --
 * a trigger's source included; the casting card; else none.
 */
export function subjectOf(
  decision: Decision,
  board: Snapshot,
  at: At | null,
  casting: Box | null,
  castingFromHand: string | null = null,
): Subject | null {
  const resolving = decision.resolving ?? null;
  if (resolving && at) {
    const box = at(resolving);
    if (box) return { id: resolving, box, inHand: false };
  }
  const id = decision.about?.card ?? sharedSource(decision);
  // The hand card floating as the casting card
  // (a modal spell's mode, an optional cost): the window points at that card.
  if (id && casting && id === castingFromHand)
    return { id: "casting", box: casting, inHand: false };
  if (id && at) {
    const inHand = board.hand.some((c) => c.id === id);
    if (inHand || board.battlefield.some((c) => c.id === id)) {
      const box = at(id);
      if (box) return { id, box, inHand };
    }
  }
  return casting ? { id: "casting", box: casting, inHand: false } : null;
}

/**
 * The hand card a question is about, which rises out of the
 * hand while its window is open (what subjectOf finds first in the hand).
 */
export function handSubjectId(
  decision: Decision | null,
  board: Snapshot | null,
  castingFromHand: string | null = null,
): string | null {
  if (!decision || !board || decision.resolving) return null;
  const id = decision.about?.card ?? null;
  // Not the card already up as the casting card.
  if (id !== null && id === castingFromHand) return null;
  return id && board.hand.some((c) => c.id === id) ? id : null;
}

/** The stack's cards and badges: never under a window. */
export function stackKeep(spots: readonly Box[], geometry: Geometry): Rect[] {
  const front = spots[0];
  if (!front) return [];
  const out: Rect[] = spots.map(seenBox).map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }));
  for (const r of stackBadgeRects(spots, geometry.cardH)) {
    out.push({ x: r.x0, y: r.y0, w: r.x1 - r.x0, h: r.y1 - r.y0 });
  }
  return out;
}

const isLand = (card: SnapshotCard) => card.kind === "land";

/**
 * The request for a question's window: the subject, what it
 * must leave clear (the corner buttons, the subject, your hand, every object the question lets you click,
 * the stack with its badges, the casting card when it is not
 * the subject) and the step-3 lists.
 */
export function windowAsk({
  subject,
  question,
  board,
  geometry,
  at,
  casting,
  extra = [],
  choosable = true,
  clear = [],
}: {
  subject: Subject | null;
  question: Question | null;
  board: Snapshot;
  geometry: Geometry;
  at: At | null;
  /** The casting card, kept clear when it is not the subject. */
  casting: Box | null;
  /** More cards for step 3's "rest" (the other player's hand). */
  extra?: readonly Box[];
  /** Whether the question's clickable objects are kept clear (not for the action pop-up, which holds the choice). */
  choosable?: boolean;
  /** More cards kept clear by id: the damage window's whole fight. */
  clear?: readonly string[];
}): PointAsk {
  const where = (id: string): Rect | null => {
    const b = at?.(id) ?? null;
    return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
  };
  const not = subject?.id;
  const keep: Rect[] = [cornerButtons(geometry)];
  if (choosable && question) {
    for (const id of question.onBoard.keys()) {
      if (id === not) continue;
      const b = where(id);
      if (b) keep.push(b);
    }
  }
  for (const id of clear) {
    const b = id === not ? null : where(id);
    if (b) keep.push(b);
  }
  const spots = board.stack.map((s) => at?.(s.id) ?? null).filter((b): b is Box => b !== null);
  keep.push(...stackKeep(spots, geometry));
  if (casting && not !== "casting") keep.push(casting);
  const yourLands: Rect[] = [];
  const theirLands: Rect[] = [];
  const rest: Rect[] = [];
  for (const card of board.battlefield) {
    if (card.id === not) continue;
    const b = where(card.id);
    if (!b) continue;
    if (isLand(card)) (card.seat === board.seat ? yourLands : theirLands).push(b);
    else rest.push(b);
  }
  for (const card of board.hand) {
    if (card.id === not) continue;
    const b = at?.(card.id) ?? null;
    if (!b) continue;
    // Where it rests: a window never moves because a hand card is pointed at.
    const { x, y, w, h } = handRestBox(b, geometry);
    keep.push({ x, y, w, h });
  }
  rest.push(...extra);
  // The spell's own mana circles, under it.
  if (casting && not === "casting") {
    const under = { x: casting.x, y: casting.y + casting.h, w: casting.w, h: casting.h * CIRCLES };
    rest.push(under);
  }
  return {
    card: subject
      ? {
          x: subject.box.x,
          y: subject.box.y,
          w: subject.box.w,
          h: subject.box.h,
          // A leaning table card: its outline as drawn.
          ...(subject.box.rotation && !subject.inHand && subject.id !== "casting"
            ? { turn: subject.box.rotation }
            : {}),
        }
      : null,
    inHand: subject?.inHand ?? false,
    keep,
    yourLands,
    theirLands,
    rest,
  };
}
