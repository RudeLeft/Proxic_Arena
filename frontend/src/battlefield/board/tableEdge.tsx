// The table's carved gold edge (the owner's choice: "as long as things don't collide
// with the edges or corner graphics"). Everything on the table keeps EDGE_ROOM in from
// the sides and clear of each corner's square. The two hands come in over the top and the
// bottom, so there the edge stops, with a carved end each side of the hand.

import type { JSX } from "react";
import type { Geometry } from "./layoutTypes";
import { handFan } from "./geometry";
import { handKeep } from "./companion";
import { EDGE_CORNER, EDGE_W, HAND_ORIGIN, HAND_TILT } from "./sizes";

/** The edge's opening is never narrower than a hand of seven's. */
const LEAST_HAND = 7;
/** Where a side's edge stops for its hand of [n] cards: from, to (px across the table). */
export function handOpening(
  g: Geometry,
  side: "viewer" | "opponent",
  n: number,
  reach?: number,
): { from: number; to: number } {
  const fan = handFan(
    Math.max(LEAST_HAND, n),
    g,
    handKeep(g, side, reach),
    undefined,
    g.halves[side],
  );
  // Its end cards lean out about a point under them; then the edge's carved end, and some air.
  const lean = Math.sin((fan.mid * HAND_TILT * Math.PI) / 180) * HAND_ORIGIN.y * g.cardH;
  const half = fan.mid * fan.pitch + g.cardW / 2 + lean + 2.5 * EDGE_W * g.height;
  const mid = fan.left + fan.mid * fan.pitch + g.cardW / 2;
  return { from: mid - half, to: mid + half };
}

/** One bar of the edge, lying along the top, from x to x: its face, its carving and its two rims. */
function Rail({ from, to, w }: { from: number; to: number; w: number }): JSX.Element | null {
  if (to - from < w) return null;
  return (
    <>
      <rect x={from} y={0} width={to - from} height={w} fill="url(#edge-gold)" />
      <rect x={from} y={w * 0.24} width={to - from} height={w * 0.52} fill="url(#edge-carving)" />
      <path d={`M${from} ${w * 0.18}H${to}M${from} ${w * 0.82}H${to}`} className="bf-edge-line" />
      <path d={`M${from} ${w}H${to}`} className="bf-edge-rim" />
    </>
  );
}

/** Where a rail stops for a hand: a carved bud. Drawn for the rail on its left. */
function End({ x, w, left }: { x: number; w: number; left: boolean }): JSX.Element {
  const d = left ? 1 : -1;
  return (
    <path
      d={`M${x - d * w * 1.1} 0H${x - d * w * 0.4}Q${x + d * w * 0.5} ${w * 0.1} ${x + d * w * 1.5} ${w * 0.5}Q${x + d * w * 0.5} ${w * 0.9} ${x - d * w * 0.4} ${w}H${x - d * w * 1.1}Z`}
      fill="url(#edge-corner)"
      className="bf-edge-cut"
    />
  );
}

/**
 * A corner piece: a bracket round the corner with a ruby in it, its two arms lying on the
 * rails and no thicker than them. Drawn for the top left; [s] is its square, [w] the rail.
 */
function Corner({ s, w }: { s: number; w: number }): JSX.Element {
  const arm = s * 4;
  const t = w * 1.12;
  return (
    <g>
      <path
        d={`M0 0H${arm}Q${arm - w} ${t * 0.2} ${arm - w * 1.6} ${t}H${s * 1.05}Q${s} ${s} ${t} ${s * 1.05}V${arm - w * 1.6}Q${t * 0.2} ${arm - w} 0 ${arm}Z`}
        fill="url(#edge-corner)"
        className="bf-edge-cut"
      />
      <path
        d={`M${s * 1.15} ${w * 0.55}H${arm - w * 2.2}M${w * 0.55} ${s * 1.15}V${arm - w * 2.2}`}
        className="bf-edge-groove"
      />
      <circle cx={s * 0.42} cy={s * 0.42} r={s * 0.27} className="bf-edge-ruby" />
      <circle cx={s * 0.35} cy={s * 0.34} r={s * 0.07} className="bf-edge-shine" />
    </g>
  );
}

export function TableEdge({
  g,
  mine,
  theirs,
}: {
  g: Geometry;
  /** Where the bottom stops for your hand, and the top for the other player's. */
  mine: { from: number; to: number };
  theirs: { from: number; to: number };
}): JSX.Element {
  const w = EDGE_W * g.height;
  const c = EDGE_CORNER * g.height;
  const { w: W, h: H } = g.play;
  const row = (o: { from: number; to: number }) => (
    <>
      <Rail from={c * 0.98} to={o.from} w={w} />
      <Rail from={o.to} to={W - c * 0.98} w={w} />
      <End x={o.from} w={w} left />
      <End x={o.to} w={w} left={false} />
    </>
  );
  return (
    <svg className="bf-gold-edge" width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <defs>
        <linearGradient id="edge-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--c-gold-6)" />
          <stop offset="0.2" stopColor="var(--c-gold-44)" />
          <stop offset="0.5" stopColor="var(--c-gold-56)" />
          <stop offset="0.8" stopColor="var(--c-gold-44)" />
          <stop offset="1" stopColor="var(--c-gold-34)" />
        </linearGradient>
        <linearGradient id="edge-corner" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--c-gold-34)" />
          <stop offset="0.3" stopColor="var(--c-gold-79)" />
          <stop offset="0.6" stopColor="var(--c-gold-56)" />
          <stop offset="1" stopColor="var(--c-gold-44)" />
        </linearGradient>
        {/* The carving: a row of leaves, each lit from above. */}
        <pattern id="edge-carving" width={w * 1.6} height={w} patternUnits="userSpaceOnUse">
          <path
            d={`M0 ${w * 0.5}Q${w * 0.5} ${w * 0.16} ${w * 1.4} ${w * 0.5}Q${w * 0.5} ${w * 0.84} 0 ${w * 0.5}Z`}
            className="bf-edge-leaf"
          />
        </pattern>
      </defs>
      {row(theirs)}
      <g transform={`translate(0 ${H}) scale(1 -1)`}>{row(mine)}</g>
      <g transform="matrix(0 1 1 0 0 0)">
        <Rail from={c * 0.98} to={H - c * 0.98} w={w} />
      </g>
      <g transform={`matrix(0 1 -1 0 ${W} 0)`}>
        <Rail from={c * 0.98} to={H - c * 0.98} w={w} />
      </g>
      <Corner s={c} w={w} />
      <g transform={`translate(${W} 0) scale(-1 1)`}>
        <Corner s={c} w={w} />
      </g>
      <g transform={`translate(0 ${H}) scale(1 -1)`}>
        <Corner s={c} w={w} />
      </g>
      <g transform={`translate(${W} ${H}) scale(-1 -1)`}>
        <Corner s={c} w={w} />
      </g>
    </svg>
  );
}
