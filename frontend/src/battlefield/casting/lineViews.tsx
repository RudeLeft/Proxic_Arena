// The lines on the table as they are drawn: arrows, attacks and the tethers of blocks.

import type { Geometry } from "../board/layoutTypes";
import type { Line } from "../motion/ghosts";
import { reducedMotion } from "../motion/reducedMotion";
import { LINE_THEME, pathOf, routeAt, type Route } from "../motion/arcs";
import { BladeArrow, Ribbon } from "./Arrows";
import { DRAWN_H, ribbon, spotOn } from "./bands";
import { COMBAT_EMBLEMS } from "../sigils/combatEmblems";
import { COLOUR } from "../look/colours";

/** A chain's links along a route, a link every 4 widths: flat and edge on by turns. */
function linksOn(route: Route, w: number): { x: number; y: number; turn: number }[] {
  const { start, end } = route[0]!;
  const far = Math.hypot(end.x - start.x, end.y - start.y);
  // The first link hangs clear of its card's name, whole.
  const from = Math.min(0.5, (w * 3) / Math.max(1, far));
  const n = Math.max(2, Math.round((far * (1 - from)) / (w * LINK_STEP)));
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = spotOn(route, from + (i / n) * (1 - from));
    return { x: p.x, y: p.y, turn: (Math.atan2(p.dy, p.dx) * 180) / Math.PI };
  });
}
/** Between 2 links' middles, in widths of a link's metal. */
const LINK_STEP = 3.2;

/** One link, drawn at the metal's width 1. */
function ChainLink({ flat }: { flat: boolean }) {
  if (!flat)
    return (
      <>
        <path d="M-2 0H2" stroke={COLOUR.blue12} strokeWidth="2" />
        <path d="M-2 0H2" stroke={COLOUR.steel} strokeWidth="1.1" />
      </>
    );
  const ring = { x: -2.2, y: -1.35, width: 4.4, height: 2.7, rx: 1.35 };
  return (
    <>
      <rect {...ring} stroke={COLOUR.blue12} strokeWidth="1.75" />
      <rect {...ring} stroke={COLOUR.slate92} strokeWidth="0.9" />
      <path d="M-1.2 1.35H1.2" stroke={COLOUR.block} strokeWidth="0.5" />
    </>
  );
}

/** One chain for each blocker of each fight, and the shield where they meet. */
export function tethersOf({
  lined,
  bounds,
  g,
  edgeYAt,
  drawn,
}: {
  lined: Map<string, string[]>;
  bounds: (id: string) => { x0: number; x1: number };
  g: Geometry;
  edgeYAt: (id: string, x: number) => number;
  drawn: (id: string) => string;
}) {
  return [...lined].map(([attacker, blockers]) => {
    const a = bounds(attacker);
    const r = Math.max(5, g.cardW * 0.105); // 10 px on a 96 px card: it nearly fills the gap
    const halo = r + Math.max(1, g.cardW * 0.021); // the dark ring round it
    const w = Math.max(1.5, g.cardW * 0.031); // 3 px
    // Each blocker's foot: the middle of its edge facing the attacker.
    const feet = blockers
      .map((id) => {
        const d = bounds(id);
        const x = (d.x0 + d.x1) / 2;
        return { id, x, y: edgeYAt(id, x), ...d };
      })
      .sort((u, v) => u.x - v.x);
    const mean = feet.reduce((n, f) => n + f.x, 0) / feet.length;
    const cx = Math.min(Math.max(mean, a.x0 + halo), a.x1 - halo);
    const ay = edgeYAt(attacker, cx);
    // Towards the attacker: +1 when it stands below its blockers.
    const s = Math.sign(ay - feet[0]!.y) || 1;
    // The lower cards (their names face the gap): the attacker below, or
    // the blockers below it. The shield's ring stays above all of them.
    const lower = s > 0 ? [{ id: attacker, ...a }] : feet;
    const upper = s > 0 ? feet : [{ id: attacker, ...a }];
    const edge = (cards: typeof lower, pick: (u: number, v: number) => number, none: number) => {
      let y = NaN;
      for (const c of cards)
        for (const x of [cx - halo, cx, cx + halo])
          if (x >= c.x0 && x <= c.x1)
            y = Number.isNaN(y) ? edgeYAt(c.id, x) : pick(y, edgeYAt(c.id, x));
      return Number.isNaN(y) ? none : y;
    };
    const floor = edge(lower, Math.min, s > 0 ? ay : Math.min(...feet.map((f) => f.y)));
    const ceiling = edge(upper, Math.max, s > 0 ? Math.max(...feet.map((f) => f.y)) : ay);
    // The owner's choice: centred in the gap, which opens while
    // blocks are set (layout's FIGHT_GAP), one pixel clear of both cards (a
    // tapped card leans, and its edge with it); where the gap is too narrow,
    // clear of the lower card's name first.
    const cy = Math.min(Math.max((floor + ceiling) / 2, ceiling + halo + 1), floor - halo - 1);
    const lines = feet.map((f) => {
      // From the blocker's edge (its round cap just touching it) to the shield.
      const y0 = f.y + s * (w / 2);
      const k = Math.max(4, Math.abs(cy - y0) * 0.6);
      const route: Route = [
        {
          start: { x: f.x, y: y0 },
          c1: { x: f.x, y: y0 + s * k },
          c2: { x: cx, y: cy - s * k },
          end: { x: cx, y: cy },
        },
      ];
      return { id: f.id, d: pathOf(route), links: linksOn(route, w) };
    });
    const fight = `${attacker}:${feet.map((f) => drawn(f.id)).join("+")}`;
    return {
      // The key carries where it is drawn: a table that moves under a
      // fight fades the old tether out and the new one in (nothing jumps).
      key: `${fight}@${Math.round(cx)},${Math.round(cy)}`,
      fight,
      attacker,
      blockers: feet.map((f) => f.id),
      lines,
      cx,
      cy,
      r,
      halo,
      w,
    };
  });
}

/** An id for a line's own gradient. */
function lookId(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (Math.imul(h, 31) + key.charCodeAt(i)) | 0;
  return `bf-g${(h >>> 0).toString(36)}`;
}

/** Each line, drawn. */
export function lineViews({
  lines,
  sizes,
  g,
}: {
  lines: Line[];
  sizes: { number: number; line: number };
  g: Geometry;
}) {
  return lines.map((line) => {
    const still = reducedMotion();
    const route = line.route;
    // An attack's ends are where it leaves its first card and its head's point.
    const first = line.blade?.starts[0] ?? route[0]!.start;
    const tip = line.blade?.tip ?? route[route.length - 1]!.end;
    const theme = LINE_THEME[line.kind];
    const w = sizes.line;
    const d = pathOf(route);
    // A pile's one arrow says how many it stands for.
    const chip =
      line.blade && line.blade.starts.length === 1 && line.count > 1 ? routeAt(route, 0.5) : null;
    return (
      <g
        key={line.key}
        className={`bf-line bf-line-${line.kind}`}
        data-key={line.key}
        data-line={line.kind}
        data-from={line.from}
        data-to={line.to}
        data-count={line.count > 1 ? line.count : undefined}
        data-start={`${first.x.toFixed(1)},${first.y.toFixed(1)}`}
        data-end={`${tip.x.toFixed(1)},${tip.y.toFixed(1)}`}
      >
        {line.blade ? (
          <BladeArrow shape={line.blade} uid={lookId(line.key)} tone="attack" reduced={still} />
        ) : line.kind === "target" ? (
          // The ribbon stops at the card's top edge, never over its name. Only a
          // card of copies on its way.
          <Ribbon shape={ribbon(route, g.cardH)} k={g.cardH / DRAWN_H} reduced={still} />
        ) : (
          // The short bar of a blocker not facing its
          // attacker: faint and dotted, no end. (An ability has no thread back
          // to its source.)
          <g className="bf-line-thread">
            <path
              d={d}
              stroke={theme.aura}
              strokeWidth={w * 1.4}
              className="bf-line-thread-aura"
              filter="url(#bf-glow)"
            />
            <path
              d={d}
              stroke={theme.body}
              strokeWidth={w * 0.6}
              strokeDasharray={`${w * 0.8} ${w * 1.7}`}
            />
          </g>
        )}
        {/* A pile's one arrow says how many it stands for. */}
        {chip && (
          <g className="bf-line-chip" data-chip={line.count}>
            <circle
              cx={chip.x}
              cy={chip.y}
              r={g.cardH * 0.085}
              fill={COLOUR.red49c}
              stroke={theme.core}
              strokeWidth={w * 0.35}
            />
            <text
              x={chip.x}
              y={chip.y}
              dy="0.35em"
              textAnchor="middle"
              fontSize={g.cardH * 0.085}
              fontWeight={700}
              fill={COLOUR.white}
            >
              ×{line.count}
            </text>
          </g>
        )}
      </g>
    );
  });
}

/** The owner's choice: each fight's steel chains, and the blocking shield where they meet. */
export function tetherViews({
  blockTethers,
  aimed,
  drawn,
}: {
  blockTethers: {
    key: string;
    fight: string;
    attacker: string;
    blockers: string[];
    lines: { id: string; d: string; links: ReturnType<typeof linksOn> }[];
    cx: number;
    cy: number;
    r: number;
    halo: number;
    w: number;
  }[];
  aimed: string | null;
  drawn: (id: string) => string;
}) {
  return blockTethers.map((t) => {
    const hot =
      aimed !== null &&
      (aimed === drawn(t.attacker) || t.blockers.some((id) => drawn(id) === aimed));
    const dim = aimed !== null && !hot;
    return (
      <g
        key={`block-tether:${t.key}`}
        className={`bf-block-tether${hot ? " bf-block-tether-hot" : ""}${dim ? " bf-block-tether-dim" : ""}`}
        data-key={`block-tether:${t.key}`}
        data-block-tether={t.fight}
        data-attacker={t.attacker}
        data-blockers={t.blockers.join(" ")}
      >
        <g className="bf-block-tether-in">
          {t.lines.map((l) => (
            <path
              key={l.id}
              className="bf-block-tether-line"
              data-blocker={l.id}
              d={l.d}
              stroke={COLOUR.block}
              strokeWidth={t.w * 2.2}
              filter="url(#bf-glow)"
            />
          ))}
          {t.lines.flatMap((l) =>
            l.links.map((at, i) => (
              <g
                key={`${l.id}:${i}`}
                className="bf-block-tether-link"
                transform={`translate(${at.x.toFixed(1)} ${at.y.toFixed(1)}) rotate(${at.turn.toFixed(1)}) scale(${t.w.toFixed(2)})`}
              >
                <ChainLink flat={i % 2 === 0} />
              </g>
            )),
          )}
          <g
            className="bf-block-tether-shield"
            data-cx={t.cx.toFixed(1)}
            data-cy={t.cy.toFixed(1)}
            data-r={t.halo.toFixed(1)}
          >
            {/* The sigils' 24 box, as large as the room between the 2 cards lets it be. */}
            <g
              transform={`translate(${(t.cx - t.halo).toFixed(1)} ${(t.cy - t.halo).toFixed(1)}) scale(${(t.halo / 12).toFixed(3)})`}
            >
              {COMBAT_EMBLEMS.blocking}
            </g>
          </g>
        </g>
      </g>
    );
  });
}
