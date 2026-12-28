// The looks of the board's arrows and marks: the attack arrow (the fire arrow), the gold
// beam of a spell or ability with its ripple and sparks on what it targets. All motion is
// CSS or SVG animation (nothing per frame in script); with "reduce motion" each is a still
// picture.
import { pathOf, type Route } from "../motion/arcs";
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
 * The owner's choice (the fire arrow): the attack arrow, and the block arrow in
 * blue while blockers are chosen: a glow, a dark edge, the molten body (the
 * blade's colours), a light running toward the head (none with "reduce
 * motion"), a real arrowhead, and a round stud where it leaves each card.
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
 * The fire arrow drawn again at a new shape without React (the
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
 * A ring round what is targeted, rings growing outward from it and fading,
 * small sparks flying off. Drawn round `at`; nothing is drawn inside the ring,
 * so a life total is never covered.
 */
export function Ripple({
  at,
  r,
  w,
  reduced,
}: {
  at: Point;
  r: number;
  w: number;
  reduced: boolean;
}) {
  const c = GOLD;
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

/** (T4 · Beam) a shining gold beam, light flowing along it toward its end. */
export function Beam({ d, w }: { d: string; w: number }) {
  const c = GOLD;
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

/** A slow glint running down the beam every 2.2 s; never with motion turned down. */
function BeamGlint({ d, w }: { d: string; w: number }) {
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
}

/**
 * A spell or ability's pointer -- the beam, and the
 * ripple on what it targets (a card's picture, a player's life shield, a
 * card on the stack).
 */
export function TargetBeam({
  route,
  aim,
  w,
  reduced,
}: {
  route: Route;
  aim: { at: Point; r: number } | undefined;
  w: number;
  reduced: boolean;
}) {
  const d = pathOf(route);
  return (
    <g className="bf-beam">
      <Beam d={d} w={w} />
      {!reduced && <BeamGlint d={d} w={w} />}
      {aim && <Ripple at={aim.at} r={aim.r} w={w} reduced={reduced} />}
    </g>
  );
}
