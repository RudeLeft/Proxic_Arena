// The lines on the table as they are drawn: arrows, attacks and the tethers of blocks.

import type { Geometry } from "../board/layoutTypes";
import type { Line } from "../motion/ghosts";
import { reducedMotion } from "../motion/reducedMotion";
import { LINE_THEME, pathOf, routeAt } from "../motion/arcs";
import { FireArrow, TargetBeam } from "./Arrows";
import { COLOUR } from "../look/colours";

/** One blue tether for each fight. */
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
    const r = Math.max(5, g.cardW * 0.094); // Canvas 14: 9 px on a 96 px card
    const halo = r + Math.max(1, g.cardW * 0.021); // the dark ring round it
    const w = Math.max(1.5, g.cardW * 0.031); // Canvas 14: 3 px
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
    // Spec 0188 (owner 2026-12-11): centred in the gap, which opens while
    // blocks are set (layout's FIGHT_GAP), one pixel clear of both cards (a
    // tapped card leans, and its edge with it); where the gap is too narrow,
    // clear of the lower card's name first.
    const cy = Math.min(Math.max((floor + ceiling) / 2, ceiling + halo + 1), floor - halo - 1);
    const lines = feet.map((f) => {
      // From the blocker's edge (its round cap just touching it) to the shield.
      const y0 = f.y + s * (w / 2);
      const k = Math.max(4, Math.abs(cy - y0) * 0.6);
      return {
        id: f.id,
        d:
          `M${f.x.toFixed(1)} ${y0.toFixed(1)}` +
          `C${f.x.toFixed(1)} ${(y0 + s * k).toFixed(1)} ` +
          `${cx.toFixed(1)} ${(cy - s * k).toFixed(1)} ` +
          `${cx.toFixed(1)} ${cy.toFixed(1)}`,
      };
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

/** Spec 0069 -- an id for a line's own gradient. */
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
  sizes: { burst: number; number: number; line: number };
  g: Geometry;
}) {
  return lines.map((line) => {
    const still = reducedMotion();
    const route = line.route;
    // Spec 0254: an attack's ends are its first stud and its head's point.
    const first = line.fire?.studs[0] ?? route[0]!.start;
    const tip = line.fire?.tip ?? route[route.length - 1]!.end;
    const theme = LINE_THEME[line.kind];
    const w = sizes.line;
    const d = pathOf(route);
    // Spec 0063: a pile's one arrow says how many it stands for.
    const chip =
      line.fire && line.fire.studs.length === 1 && line.count > 1 ? routeAt(route, 0.5) : null;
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
        {line.fire ? (
          // Spec 0254 (Decision 120, Canvas 51 look A): the fire arrow.
          <FireArrow shape={line.fire} uid={lookId(line.key)} tone="attack" reduced={still} />
        ) : line.kind === "target" ? (
          // Spec 0069, items 2-4 (T4 · Beam, L3 · Ripple and sparks):
          // the beam stops at the card's top edge, never over its name.
          // Since spec 0190 only a card of copies on its way (spec 0082).
          <TargetBeam route={route} aim={line.aim} w={w} reduced={still} />
        ) : (
          // Spec 0069 -- the short bar of a blocker not facing its
          // attacker: faint and dotted, no end. (Spec 0066's thread
          // back to an ability's source went in spec 0189.)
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
        {/* Spec 0063: a pile's one arrow says how many it stands for. */}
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

/** Each fight's tether, drawn. */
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
    lines: { id: string; d: string }[];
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
    const q = t.r * 0.62;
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
              key={`glow:${l.id}`}
              className="bf-block-tether-glow"
              d={l.d}
              stroke={COLOUR.block}
              strokeWidth={t.w * 2.2}
              filter="url(#bf-glow)"
            />
          ))}
          {t.lines.map((l) => (
            <path
              key={l.id}
              className="bf-block-tether-line"
              data-blocker={l.id}
              d={l.d}
              stroke={COLOUR.block}
              strokeWidth={t.w}
            />
          ))}
          <g className="bf-block-tether-shield" data-cx={t.cx.toFixed(1)} data-cy={t.cy.toFixed(1)}>
            <circle cx={t.cx} cy={t.cy} r={t.halo} fill={COLOUR.blue12} />
            <circle
              className="bf-block-tether-rim"
              cx={t.cx}
              cy={t.cy}
              r={t.r}
              fill={COLOUR.blue20}
              stroke={COLOUR.block}
              strokeWidth={Math.max(1, t.w * 0.67)}
            />
            <path
              d={
                `M${t.cx.toFixed(1)} ${(t.cy - q).toFixed(1)}` +
                `l${(q * 0.83).toFixed(1)} ${(q * 0.33).toFixed(1)}` +
                `v${(q * 0.58).toFixed(1)}` +
                `c0 ${(q * 0.58).toFixed(1)} ${(-q * 0.42).toFixed(1)} ${(q * 0.92).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(q * 1.08).toFixed(1)}` +
                `c${(-q * 0.42).toFixed(1)} ${(-q * 0.17).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(-q * 0.5).toFixed(1)} ${(-q * 0.83).toFixed(1)} ${(-q * 1.08).toFixed(1)}` +
                `v${(-q * 0.58).toFixed(1)}z`
              }
              fill={COLOUR.blockInk}
            />
          </g>
        </g>
      </g>
    );
  });
}
