// Spec 0069 -- the looks of the board's arrows and marks: the attack arrow
// (spec 0254's fire arrow, which replaced the molten blade, A2), the gold beam of a spell or ability with its ripple and sparks
// on what it targets (T4 + L3). (The shield-and-steel block mark, B4, gave
// way to the blue tether, spec 0188.) All motion is CSS or SVG animation (nothing per frame in
// script); with "reduce motion" each is a still picture.
import { pathOf, routeAt, type Route } from "../motion/effects";
import { firePath, type FireShape } from "./fireArrow";
import type { Point } from "../motion/motion";
import { COLOUR } from "../look/colours";

const f1 = (n: number) => n.toFixed(1);

/** Gold: a spell's beam and its ripple (LINE_THEME.target). */
const GOLD = {
  aura: COLOUR.gold74,
  body: COLOUR.gold81b,
  flow: COLOUR.gold98,
  ring: COLOUR.gold91b,
} as const;

/**
 * Spec 0100, item 7 (combat Q2 A, reworked) -- the other player's beams:
 * dark red since spec 0192 (Decision 64; magenta from spec 0171, Decision 25; blue-violet
 * #8f9cff before that, which could pass for the block blue): beam `theirs`, flow `theirsCore`, corners `theirs` (Sight).
 */
export const THEIRS_BEAM = {
  aura: COLOUR.theirs,
  body: COLOUR.theirs,
  flow: COLOUR.theirsCore,
  ring: COLOUR.theirsRing,
} as const;

/** Spec 0100, item 3 -- an evoked spell's grey beam to its caster's graveyard (canvas #8d9a92 / #d5dcd8). */
const GREY = {
  aura: COLOUR.grey62,
  body: COLOUR.grey72,
  flow: COLOUR.moss86,
  ring: COLOUR.moss86,
} as const;

/** A beam's colours: yours, the other player's, or an evoked spell's grey. */
type BeamTone = "mine" | "theirs" | "grey";
const TONES = { mine: GOLD, theirs: THEIRS_BEAM, grey: GREY } as const;

/**
 * Spec 0254, items 1-3 (Decision 120, Canvas 51 look A "Fire arrow") -- the
 * attack arrow, and the block arrow in blue while blockers are chosen: a
 * glow, a dark edge, the molten body (the blade's colours, spec 0069), a
 * light running toward the head (none with "reduce motion"), a real
 * arrowhead, and a round stud where it leaves each card.
 */
const FIRE = {
  attack: {
    body: [COLOUR.red48, COLOUR.orange63, COLOUR.gold79b, COLOUR.gold96],
    glow: COLOUR.attackGlow,
    ink: COLOUR.attackInk,
    head: COLOUR.gold86c,
    stud: COLOUR.attack,
    light: COLOUR.gold96,
  },
  block: {
    body: [COLOUR.blockTag, COLOUR.block, COLOUR.blue77, COLOUR.blue96],
    glow: COLOUR.block,
    ink: COLOUR.blue12,
    head: COLOUR.blue96,
    stud: COLOUR.block,
    light: COLOUR.blue96,
  },
} as const;
export type FireTone = keyof typeof FIRE;

export function FireArrow({
  shape,
  uid,
  tone,
  reduced,
}: {
  shape: FireShape;
  uid: string;
  tone: FireTone;
  reduced: boolean;
}) {
  const c = FIRE[tone];
  const { d, runs } = firePath(shape);
  const { w } = shape;
  return (
    <g className={`bf-fire bf-fire-${tone}`}>
      <defs>
        <linearGradient
          id={`${uid}-f`}
          className="bf-fire-colour"
          gradientUnits="userSpaceOnUse"
          x1={shape.from.x}
          y1={shape.from.y}
          x2={shape.tip.x}
          y2={shape.tip.y}
        >
          {c.body.map((colour, i) => (
            <stop key={i} offset={i / (c.body.length - 1)} stopColor={colour} />
          ))}
        </linearGradient>
      </defs>
      <path
        className="bf-fire-glow"
        d={d}
        stroke={c.glow}
        strokeWidth={w * 2.4}
        filter="url(#bf-glow)"
      />
      <path className="bf-fire-edge" d={d} stroke={c.ink} strokeWidth={w * 1.4} />
      <path className="bf-fire-body" d={d} stroke={`url(#${uid}-f)`} strokeWidth={w} />
      {!reduced && (
        <path
          className="bf-fire-run"
          d={d}
          stroke={c.light}
          strokeWidth={w * 0.36}
          pathLength={runs}
          strokeDasharray="0.43 0.57"
        />
      )}
      <path
        className="bf-fire-head"
        d={shape.head}
        style={{ fill: c.head }}
        stroke={c.ink}
        strokeWidth={w * 0.25}
      />
      {shape.studs.map((s, i) => (
        <g key={i} className="bf-fire-stud" transform={`translate(${f1(s.x)} ${f1(s.y)})`}>
          <circle r={w} style={{ fill: c.stud }} stroke={c.ink} strokeWidth={w * 0.25} />
          <circle r={w * 0.4} style={{ fill: c.light }} />
        </g>
      ))}
    </g>
  );
}

/**
 * The fire arrow drawn again at a new shape without React (spec 0254: the
 * arrow that follows the pointer, as AimPointer's beam does): the same
 * attributes FireArrow writes. The stud count stays the one it was drawn with.
 */
export function paintFire(g: Element, shape: FireShape) {
  const { d, runs } = firePath(shape);
  for (const path of g.querySelectorAll(
    ".bf-fire-glow, .bf-fire-edge, .bf-fire-body, .bf-fire-run",
  ))
    path.setAttribute("d", d);
  g.querySelector(".bf-fire-run")?.setAttribute("pathLength", String(runs));
  g.querySelector(".bf-fire-head")?.setAttribute("d", shape.head);
  const colour = g.querySelector(".bf-fire-colour");
  colour?.setAttribute("x1", String(shape.from.x));
  colour?.setAttribute("y1", String(shape.from.y));
  colour?.setAttribute("x2", String(shape.tip.x));
  colour?.setAttribute("y2", String(shape.tip.y));
  g.querySelectorAll(".bf-fire-stud").forEach((stud, i) => {
    const s = shape.studs[i];
    if (s) stud.setAttribute("transform", `translate(${f1(s.x)} ${f1(s.y)})`);
  });
}

/**
 * Spec 0069 (L3 · Ripple and sparks): a ring round what is targeted, rings
 * growing outward from it and fading, small sparks flying off. Drawn round
 * `at`; nothing is drawn inside the ring, so a life total is never covered.
 */
export function Ripple({
  at,
  r,
  w,
  reduced,
  tone = "mine",
}: {
  at: Point;
  r: number;
  w: number;
  reduced: boolean;
  tone?: BeamTone;
}) {
  const c = TONES[tone];
  return (
    <g
      className="bf-ripple"
      data-ripple={`${f1(at.x)},${f1(at.y)}`}
      data-r={f1(r)}
      transform={`translate(${f1(at.x)} ${f1(at.y)})`}
    >
      <circle r={r} fill="none" stroke={c.body} strokeWidth={w * 0.5} opacity={0.8} />
      {!reduced &&
        [0, 0.4, 0.8].map((d) => (
          <circle
            key={d}
            r={r}
            fill="none"
            stroke={c.ring}
            strokeWidth={w * 0.55}
            className="bf-ripple-ring"
            style={{ animationDelay: `${d}s` }}
          />
        ))}
      {!reduced &&
        [0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <g key={i} transform={`rotate(${i * 45 + 20})`}>
            <circle
              cy={-r}
              r={w * 0.35}
              fill={COLOUR.gold96c}
              className="bf-ripple-spark"
              style={{
                animationDelay: `${(i % 4) * 0.3}s`,
                ["--fly" as string]: `${-r * 0.7}px`,
              }}
            />
          </g>
        ))}
    </g>
  );
}

/** Spec 0069 (T4 · Beam): a shining gold beam, light flowing along it toward its end. */
export function Beam({ d, w, tone = "mine" }: { d: string; w: number; tone?: BeamTone }) {
  const c = TONES[tone];
  return (
    <>
      <path
        d={d}
        stroke={c.aura}
        strokeWidth={w * 2.6}
        className="bf-beam-aura"
        filter="url(#bf-glow)"
      />
      <path d={d} stroke={c.body} strokeWidth={w * 0.7} className="bf-beam-body" />
      <path d={d} stroke={c.flow} strokeWidth={w * 0.32} pathLength={1} className="bf-beam-flow" />
    </>
  );
}

/**
 * Spec 0100, item 7 (combat Q2 A, reworked) -- whose beam it is, by itself:
 * yours, a slow glint running down it every 2.2 s; theirs, a few soft motes
 * drifting along it. Drawn only while the beam is up, never with motion
 * turned down; the grey (evoked) beam has neither.
 */
function BeamLife({ d, w, tone }: { d: string; w: number; tone: BeamTone }) {
  if (tone === "grey") return null;
  if (tone === "mine")
    return (
      <g className="bf-beam-glint" data-glint="true">
        <circle
          r={w * 1.1}
          fill={COLOUR.gold96b}
          className="bf-beam-glint-dot"
          filter="url(#bf-glow)"
        >
          <animateMotion
            dur="2.2s"
            repeatCount="indefinite"
            path={d}
            keyPoints="0;1"
            keyTimes="0;1"
            calcMode="spline"
            keySplines="0.45 0 0.55 1"
          />
        </circle>
      </g>
    );
  return (
    <g className="bf-beam-motes" data-motes="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <circle
          key={i}
          r={w * 0.55}
          fill={COLOUR.theirsCore}
          stroke={COLOUR.theirs}
          strokeWidth={w * 0.25}
          className="bf-beam-mote"
          style={{ animationDelay: `${-i * 0.72}s` }}
        >
          <animateMotion dur="3.6s" begin={`${-i * 0.72}s`} repeatCount="indefinite" path={d} />
        </circle>
      ))}
    </g>
  );
}

/** Spec 0100, item 4 -- a share of divided damage: a gold number standing at the beam's ripple end. */
function Share({ at, w, n }: { at: Point; w: number; n: number }) {
  const r = w * 3.4;
  return (
    <g className="bf-beam-share" data-share={n} transform={`translate(${f1(at.x)} ${f1(at.y)})`}>
      <circle r={r} fill={COLOUR.gold77} stroke={COLOUR.slate7} strokeWidth={w * 0.6} />
      <circle r={r * 0.82} fill={COLOUR.gold86} opacity={0.55} />
      <text
        dy="0.36em"
        textAnchor="middle"
        fontSize={r * 1.25}
        fontWeight={800}
        fill={COLOUR.gold6}
      >
        {n}
      </text>
    </g>
  );
}

/** A route moved sideways by `by`: the second strand of a kicked spell's doubled beam. */
function beside(route: Route, by: number): Route {
  const a = route[0]!.start;
  const b = route[route.length - 1]!.end;
  const len = Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
  const nx = (-(b.y - a.y) / len) * by;
  const ny = ((b.x - a.x) / len) * by;
  const move = (p: Point) => ({ x: p.x + nx, y: p.y + ny });
  return route.map((c) => ({
    start: move(c.start),
    c1: move(c.c1),
    c2: move(c.c2),
    end: move(c.end),
  }));
}

/**
 * Spec 0069, items 2-4: a spell or ability's pointer -- the beam, and the
 * ripple on what it targets (a card's picture, a player's life shield, a
 * card on the stack).
 */
export function TargetBeam({
  route,
  aim,
  w,
  reduced,
  tone = "mine",
  doubled = false,
  share,
}: {
  route: Route;
  aim: { at: Point; r: number } | undefined;
  w: number;
  reduced: boolean;
  /** Spec 0100, item 7 -- yours gold, the other player's blue-violet; item 3 -- an evoked spell's grey. */
  tone?: BeamTone;
  /** Spec 0100, item 3 -- kicked: two strands side by side. */
  doubled?: boolean;
  /** Spec 0100, item 4 -- its share of divided damage, standing at its ripple end. */
  share?: number | undefined;
}) {
  const d = pathOf(route);
  return (
    <g
      className={`bf-beam bf-beam-${tone}`}
      data-tone={tone}
      data-doubled={doubled ? "true" : undefined}
    >
      <Beam d={d} w={w} tone={tone} />
      {doubled && (
        <g className="bf-beam-strand" data-strand="2">
          <Beam d={pathOf(beside(route, w * 2.6))} w={w} tone={tone} />
        </g>
      )}
      {!reduced && <BeamLife d={d} w={w} tone={tone} />}
      {aim && <Ripple at={aim.at} r={aim.r} w={w} reduced={reduced} tone={tone} />}
      {share !== undefined && <Share at={routeAt(route, 0.88)} w={w} n={share} />}
    </g>
  );
}
