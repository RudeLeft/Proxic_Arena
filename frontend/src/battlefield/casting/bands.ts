// The shapes the arrows are cut from: a band along a curve, as wide at each
// place as its maker says, and the pieces placed at a curve's end. Pure geometry.

import type { Point } from "../motion/motion";
import { pathOf, type Route } from "../motion/arcs";

/** The canvas's card, in px: its widths are given on it. */
export const DRAWN_H = 193;

/** One quadratic curve as the cubic piece routes are made of. */
export function quad(a: Point, q: Point, b: Point): Route {
  return [
    {
      start: a,
      c1: { x: a.x + ((q.x - a.x) * 2) / 3, y: a.y + ((q.y - a.y) * 2) / 3 },
      c2: { x: b.x + ((q.x - b.x) * 2) / 3, y: b.y + ((q.y - b.y) * 2) / 3 },
      end: b,
    },
  ];
}

interface Spot extends Point {
  /** The way the curve goes there, one long. */
  dx: number;
  dy: number;
}

/** Where a route is, and which way it goes, [t] of the way through its pieces. */
export function spotOn(route: Route, t: number): Spot {
  const at = Math.min(route.length - 1, Math.floor(t * route.length));
  const c = route[at]!;
  const v = t * route.length - at;
  const u = 1 - v;
  const mix = (k: "x" | "y") =>
    u * u * u * c.start[k] +
    3 * u * u * v * c.c1[k] +
    3 * u * v * v * c.c2[k] +
    v * v * v * c.end[k];
  const slope = (k: "x" | "y") =>
    u * u * (c.c1[k] - c.start[k]) + 2 * u * v * (c.c2[k] - c.c1[k]) + v * v * (c.end[k] - c.c2[k]);
  const dx = slope("x");
  const dy = slope("y");
  const l = Math.max(1e-6, Math.hypot(dx, dy));
  return { x: mix("x"), y: mix("y"), dx: dx / l, dy: dy / l };
}

const pt = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * The band between [lo] and [hi] px to the side of a route (right of its way
 * is more), up to [end] of it. Always drawn the same way round, so bands that
 * overlap fill as one.
 */
export function band(
  route: Route,
  lo: (t: number) => number,
  hi: (t: number) => number,
  end = 1,
): string {
  const there: string[] = [];
  const back: string[] = [];
  const steps = 20;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = spotOn(route, t * end);
    there.push(pt(p.x - p.dy * hi(t), p.y + p.dx * hi(t)));
    back.unshift(pt(p.x - p.dy * lo(t), p.y + p.dx * lo(t)));
  }
  return `M${[...there, ...back].join("L")}Z`;
}

/** Corners given round (0, 0), pointing right: put at a spot, turned its way and sized. */
export function cut(at: Spot, k: number, corners: readonly (readonly [number, number])[]): string {
  return `M${corners
    .map(([x, y]) => pt(at.x + (x * at.dx - y * at.dy) * k, at.y + (x * at.dy + y * at.dx) * k))
    .join("L")}Z`;
}

/** The ribbon's head, its point 26 from its back. */
const RIBBON_HEAD = [
  [26, 0],
  [-4, 13],
  [3, 0],
  [-4, -13],
] as const;

export interface RibbonShape {
  edge: string;
  gold: string;
  head: string;
  /** Its middle line, for the glint. */
  line: string;
}

/** The ribbon along a route, its point on the route's end, sized by the card height. */
export function ribbon(route: Route, cardH: number): RibbonShape {
  const k = cardH / DRAWN_H;
  const last = route[route.length - 1]!.end;
  const first = route[0]!.start;
  const far = Math.max(1, Math.hypot(last.x - first.x, last.y - first.y));
  const stop = Math.max(0.5, 1 - (26 * k) / far);
  const neck = spotOn(route, stop);
  const long = Math.max(1e-6, Math.hypot(last.x - neck.x, last.y - neck.y));
  const aim = { ...neck, dx: (last.x - neck.x) / long, dy: (last.y - neck.y) / long };
  const both = (w: (t: number) => number) =>
    band(
      route,
      (t) => -w(t) * k,
      (t) => w(t) * k,
      stop,
    );
  return {
    edge: both((t) => 2.5 + t * 3.5),
    gold: both((t) => 1 + t * 2.6),
    head: cut(aim, long / 26, RIBBON_HEAD),
    line: pathOf(route),
  };
}
