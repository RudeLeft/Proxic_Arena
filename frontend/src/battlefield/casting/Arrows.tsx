// The looks of the board's arrows (the owner's choices): the attack's steel blade,
// and the gold ribbon of a target, a creature changing sides and a question far from
// its card. All motion is CSS or SVG animation (nothing per frame in script); with
// "reduce motion" each is a still picture.
import type { ReactNode } from "react";
import type { Route } from "../motion/arcs";
import type { Point } from "../motion/motion";
import { bladeParts, type BladeShape } from "./blade";
import { band, quad, ribbon, type RibbonShape } from "./bands";
import { COLOUR } from "../look/colours";
import { ensureSigilDefs } from "../sigils/SigilTile";

const GOLD = `url(#bf-metal-gold) ${COLOUR.gold81b}`;

/** The blade's enamel and its dark edge: orange attacks, blue while blockers are chosen. */
const BLADE = {
  attack: { enamel: COLOUR.orange66, ink: COLOUR.attackInk },
  block: { enamel: COLOUR.block, ink: COLOUR.blue12 },
} as const;
export type BladeTone = keyof typeof BLADE;

/** A light that runs along a path; hidden by CSS while nothing moves. */
function Glint({ path, dur, children }: { path: string; dur: string; children: ReactNode }) {
  return (
    <g className="bf-glint">
      {children}
      <animateMotion dur={dur} repeatCount="indefinite" rotate="auto" path={path} />
    </g>
  );
}

/**
 * The owner's choice: a curved steel blade, lit on one side, with enamel down its middle
 * and a sword's point, wider toward what it goes at; a gleam runs down it (none with
 * "reduce motion").
 */
export function BladeArrow({
  shape,
  uid,
  tone,
  reduced,
}: {
  shape: BladeShape;
  uid: string;
  tone: BladeTone;
  reduced: boolean;
}) {
  ensureSigilDefs();
  const c = BLADE[tone];
  const p = bladeParts(shape);
  const k = shape.k;
  return (
    <g className={`bf-blade bf-blade-${tone}`} data-cards={shape.starts.length}>
      <path className="bf-blade-shade" d={p.body} fill={COLOUR.black} filter="url(#bf-glow)" />
      <g fill={c.ink} stroke={c.ink} strokeWidth={5 * k} strokeLinejoin="round">
        <path className="bf-blade-body" d={p.body} />
        <path className="bf-blade-head" d={p.head} />
      </g>
      <path className="bf-blade-lit" d={p.lit} fill={COLOUR.slate96} />
      <path className="bf-blade-dim" d={p.dim} fill={COLOUR.slate63} />
      <path className="bf-blade-enamel" d={p.enamel} fill={c.enamel} />
      {!reduced && (
        <>
          <clipPath id={`${uid}-c`}>
            <path className="bf-blade-body" d={p.body} />
          </clipPath>
          <g clipPath={`url(#${uid}-c)`}>
            <Glint path={p.line} dur="1.7s">
              <ellipse rx={38 * k} ry={18 * k} fill={`url(#bf-metal-gleam) ${COLOUR.slate96}`} />
            </Glint>
          </g>
        </>
      )}
    </g>
  );
}

const write = (g: Element, drawn: Record<string, string>, line: string) => {
  for (const [name, d] of Object.entries(drawn))
    for (const path of g.querySelectorAll(`.${name}`)) path.setAttribute("d", d);
  g.querySelector("animateMotion")?.setAttribute("path", line);
};

/** The blade drawn again at a new shape without React (the one that follows the pointer). */
export function paintBlade(g: Element, shape: BladeShape) {
  const p = bladeParts(shape);
  write(
    g,
    {
      "bf-blade-shade": p.body,
      "bf-blade-body": p.body,
      "bf-blade-head": p.head,
      "bf-blade-lit": p.lit,
      "bf-blade-dim": p.dim,
      "bf-blade-enamel": p.enamel,
    },
    p.line,
  );
}

/** The owner's choice: a tapered gold ribbon with a fine point, a glint running along it. */
export function Ribbon({
  shape,
  k,
  reduced,
}: {
  shape: RibbonShape;
  /** The card's size over the canvas's. */
  k: number;
  reduced: boolean;
}) {
  ensureSigilDefs();
  return (
    <g className="bf-ribbon">
      <path className="bf-ribbon-edge bf-ribbon-glow" d={shape.edge} filter="url(#bf-glow)" />
      <path className="bf-ribbon-edge" d={shape.edge} fill={COLOUR.gold6} />
      <path className="bf-ribbon-gold" d={shape.gold} fill={GOLD} />
      {!reduced && (
        <Glint path={shape.line} dur="1.6s">
          <ellipse rx={26 * k} ry={3 * k} fill={COLOUR.gold98} />
        </Glint>
      )}
      <path
        className="bf-ribbon-head"
        d={shape.head}
        fill={GOLD}
        stroke={COLOUR.gold6}
        strokeWidth={3 * k}
        strokeLinejoin="round"
        paintOrder="stroke"
      />
    </g>
  );
}

/** The ribbon that follows the pointer, drawn again without React. */
export function paintRibbon(g: Element, route: Route, cardH: number) {
  const shape = ribbon(route, cardH);
  write(
    g,
    {
      "bf-ribbon-edge": shape.edge,
      "bf-ribbon-gold": shape.gold,
      "bf-ribbon-head": shape.head,
    },
    shape.line,
  );
}

/** The ribbon from a window to the card that asks, when there is no room beside it. */
export function TieRibbon({ from, to, reduced }: { from: Point; to: Point; reduced: boolean }) {
  ensureSigilDefs();
  const route = quad(from, { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, to);
  const wide = (w: number) =>
    band(
      route,
      () => -w,
      () => w,
    );
  return (
    <g className="bf-tie">
      <path d={wide(3.4)} fill={COLOUR.gold6} />
      <path d={wide(2)} fill={GOLD} />
      {!reduced && (
        <Glint path={`M${from.x} ${from.y}L${to.x} ${to.y}`} dur="1.8s">
          <ellipse rx={18} ry={2} fill={COLOUR.gold98} />
        </Glint>
      )}
      {[from, to].map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={p.y}
          r={6.5}
          fill={GOLD}
          stroke={COLOUR.gold6}
          strokeWidth={2}
        />
      ))}
    </g>
  );
}
