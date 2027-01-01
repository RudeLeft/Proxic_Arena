// The shape of the attack (and block) blade: from each card's edge that
// faces where it goes, the
// lines of several cards meeting above (or below) them and going on as one, to
// ONE arrowhead.
//
// Smooth by construction (owner: "I dont want odd arches i want it to be
// smooth and curved"): every piece is one quadratic curve, which bends one
// way only (no S, no wobble), and each feed ends at the meeting point along
// the trunk's own first direction, so the joins have no corner. Pure
// geometry: what may attack or block is the game's.

import type { Box } from "../board/layoutTypes";
import type { Point } from "../motion/motion";
import { pathOf, pointOn, ringEdge, type Port, type Route } from "../motion/arcs";
import { band, DRAWN_H, cut, quad, spotOn } from "./bands";

/** A card an arrow leaves or ends on: where it is drawn, and the point it turns about. */
export interface ArrowCard {
  box: Box;
  origin: { x: number; y: number };
}

/** What an arrow ends on: the pointer, a player's life shield, or a card (a hair off its edge). */
export type ArrowEnd =
  { point: Point } | { ring: Point; r: number } | { card: ArrowCard; gap: number };

export interface BladeShape {
  /** One line from each card to where they meet; none for one card. */
  feeds: Route[];
  /** From where they meet (one card: its edge) to the back of the head. */
  trunk: Route;
  /** Where it leaves each card. */
  starts: Point[];
  /** The head's point. */
  tip: Point;
  /** Its size over the canvas's: the card's, less for an arrow with little way to go. */
  k: number;
}

const unit = (p: Point): Point => {
  const l = Math.max(1e-9, Math.hypot(p.x, p.y));
  return { x: p.x / l, y: p.y / l };
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A point in the card's own upright frame (its tilt undone), and back. */
function frame(card: ArrowCard) {
  const { box, origin } = card;
  const pivot = { x: box.x + origin.x * box.w, y: box.y + origin.y * box.h };
  const t = (box.rotation * Math.PI) / 180;
  const turn = (p: Point, a: number): Point => ({
    x: pivot.x + (p.x - pivot.x) * Math.cos(a) - (p.y - pivot.y) * Math.sin(a),
    y: pivot.y + (p.x - pivot.x) * Math.sin(a) + (p.y - pivot.y) * Math.cos(a),
  });
  const spin = (v: Point): Point => ({
    x: v.x * Math.cos(t) - v.y * Math.sin(t),
    y: v.x * Math.sin(t) + v.y * Math.cos(t),
  });
  return {
    local: (p: Point) => turn(p, -t),
    world: (p: Point) => turn(p, t),
    spin,
    centre: { x: box.x + box.w / 2, y: box.y + box.h / 2 },
  };
}

/** Where a ray from the card's middle toward `to` leaves its edge, and that edge's way out. */
function rayEdge(card: ArrowCard, to: Point, grow = 0): Port {
  const f = frame(card);
  const l = f.local(to);
  const c = f.centre;
  const dx = l.x - c.x;
  const dy = l.y - c.y;
  const hw = card.box.w / 2 + grow;
  const hh = card.box.h / 2 + grow;
  const side = Math.abs(dx) * hh >= Math.abs(dy) * hw;
  const k = side ? hw / Math.max(1e-9, Math.abs(dx)) : hh / Math.max(1e-9, Math.abs(dy));
  const out = side ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) || -1 };
  return { at: f.world({ x: c.x + dx * k, y: c.y + dy * k }), out: f.spin(out) };
}

/**
 * Where a line leaves its card: the edge that faces
 * where it goes -- the top or bottom edge, a little toward it, when that is
 * above or below; the side edge only when it is level -- so it never
 * crosses its own card.
 */
function leaveEdge(card: ArrowCard, to: Point): Port {
  const f = frame(card);
  const l = f.local(to);
  const c = f.centre;
  const { w, h } = card.box;
  if (Math.abs(l.y - c.y) < h * 0.6) return rayEdge(card, to);
  const up = l.y < c.y;
  const at = {
    x: c.x + clamp((l.x - c.x) * 0.12, -w * 0.28, w * 0.28),
    y: up ? c.y - h / 2 : c.y + h / 2,
  };
  return { at: f.world(at), out: f.spin({ x: 0, y: up ? -1 : 1 }) };
}

/** Inside the card as drawn. */
export function insideCard(card: ArrowCard, p: Point): boolean {
  const f = frame(card);
  const l = f.local(p);
  const { x, y, w, h } = card.box;
  return l.x > x && l.x < x + w && l.y > y && l.y < y + h;
}

/** Where the arrow ends, coming from `from`. */
function endOf(end: ArrowEnd, from: Point): Point {
  if ("point" in end) return end.point;
  if ("ring" in end) return ringEdge(end.ring, from, end.r);
  return rayEdge(end.card, from, end.gap).at;
}

/**
 * The blade from `cards` to `end`, sized by the card height. None when
 * it would have nowhere to go (the pointer on the cards themselves).
 */
export function bladeArrow(
  cards: readonly ArrowCard[],
  end: ArrowEnd,
  cardH: number,
): BladeShape | null {
  if (cards.length === 0) return null;
  const H = cardH;
  const centres = cards.map((c) => pointOn(c.box, c.origin, 0.5, 0.5));
  const from = {
    x: centres.reduce((n, c) => n + c.x, 0) / centres.length,
    y: centres.reduce((n, c) => n + c.y, 0) / centres.length,
  };
  const aim = endOf(end, from);
  if (cards.some((c) => insideCard(c, aim))) return null;
  // The pointer near the chosen cards themselves: nowhere to go yet. (Onto a
  // card or a shield it is drawn however close: an attacker just above its blocker.)
  if ("point" in end && Math.hypot(aim.x - from.x, aim.y - from.y) < H * 0.7) return null;
  const many = cards.length > 1;
  const up = aim.y < from.y;
  const vertical = { x: 0, y: up ? -1 : 1 };
  let ports: Port[];
  let j: Point;
  let t: Point;
  if (many) {
    // Each from the edge facing straight up (down), a little toward the
    // end; they meet above (below) the highest (lowest) of them.
    ports = cards.map((c, i) => leaveEdge(c, { x: aim.x, y: centres[i]!.y + vertical.y * H * 4 }));
    const edge = up ? Math.min(...ports.map((p) => p.at.y)) : Math.max(...ports.map((p) => p.at.y));
    j = {
      x: from.x + clamp((aim.x - from.x) * 0.2, -H * 0.55, H * 0.55),
      y: edge + vertical.y * H * 0.49,
    };
    // Out of the meeting point mostly up (down), leaning more toward an end
    // that is nearly level with the cards, so the trunk never hooks round.
    const toward = unit({ x: aim.x - j.x, y: aim.y - j.y });
    const lean = 0.35 + 0.9 * clamp(1 - Math.abs(aim.y - from.y) / (3 * H), 0, 1);
    t = unit({ x: vertical.x + toward.x * lean, y: vertical.y + toward.y * lean });
  } else {
    ports = [leaveEdge(cards[0]!, aim)];
    j = ports[0]!.at;
    const toward = unit({ x: aim.x - j.x, y: aim.y - j.y });
    // The nearer its end, the straighter: no hook between 2 cards side by side.
    const near = 1 - clamp(Math.hypot(aim.x - j.x, aim.y - j.y) / (H * 1.5), 0, 1);
    const lean = 0.35 + near * 3;
    t = unit({ x: ports[0]!.out.x + toward.x * lean, y: ports[0]!.out.y + toward.y * lean });
  }
  // The trunk: out of the meeting point along `t`, bending once onto the end.
  const dist = Math.hypot(aim.x - j.x, aim.y - j.y);
  const along = (aim.x - j.x) * t.x + (aim.y - j.y) * t.y;
  const least = Math.min(H * 0.3, dist * 0.45);
  const reach = clamp(along * 0.55, least, Math.max(least, dist * 0.7));
  const q = { x: j.x + t.x * reach, y: j.y + t.y * reach };
  const tip = endOf(end, q);
  const u = unit({ x: tip.x - q.x, y: tip.y - q.y });
  const hl = Math.min(H * 0.3, Math.hypot(tip.x - j.x, tip.y - j.y) * 0.35);
  // The head's point is 50 of its 58 ahead of the trunk's end.
  const k = hl / (DRAWN_H * 0.3);
  const back = { x: tip.x - u.x * 50 * k, y: tip.y - u.y * 50 * k };
  // Each feed: one bend into the trunk's first direction, through a point
  // on that line halfway back toward its card.
  const feeds = many
    ? ports.map((p) => {
        const m = Math.max(H * 0.2, ((j.x - p.at.x) * t.x + (j.y - p.at.y) * t.y) * 0.5);
        return quad(p.at, { x: j.x - t.x * m, y: j.y - t.y * m }, j);
      })
    : [];
  return {
    feeds,
    trunk: quad(j, q, back),
    starts: ports.map((p) => p.at),
    tip,
    k,
  };
}

/** The head round the trunk's end: on the canvas's card its point is 50 ahead, 20 to a side. */
const OUTLINE = [
  [50, 0],
  [8, -20],
  [-6, -12],
  [-6, 12],
  [8, 20],
] as const;
const LIT = [
  [-6, 0],
  [50, 0],
  [8, -20],
  [-6, -12],
] as const;
const DIM = [
  [-6, 12],
  [8, 20],
  [50, 0],
  [-6, 0],
] as const;
const ENAMEL = [
  [-6, 5],
  [7, 9],
  [33, 0],
  [7, -9],
  [-6, -5],
] as const;

/**
 * The blade's pieces, each one path: thin where it leaves a card, wider toward its head.
 * One side is lit, one is not, the enamel runs down the middle.
 */
export function bladeParts(shape: BladeShape) {
  const { k, feeds, trunk } = shape;
  const pieces = [
    ...feeds.map((route) => ({ route, half: (t: number) => (0.6 + t * 4.4) * k })),
    {
      route: trunk,
      half: (t: number) => (feeds.length > 0 ? 5 + t * 7 : 2 + t * 10) * k,
    },
  ];
  const all = (lo: number, hi: number) =>
    pieces
      .map((p) =>
        band(
          p.route,
          (t) => p.half(t) * lo,
          (t) => p.half(t) * hi,
        ),
      )
      .join("");
  const at = spotOn(trunk, 1);
  return {
    body: all(-1, 1) + cut(at, k, [...OUTLINE].reverse()),
    head: cut(at, k, OUTLINE),
    lit: all(-1, 0) + cut(at, k, LIT),
    dim: all(0, 1) + cut(at, k, DIM),
    enamel: all(-0.42, 0.42) + cut(at, k, ENAMEL),
    line: pathOf([...(feeds[0] ?? []), ...trunk]),
  };
}
