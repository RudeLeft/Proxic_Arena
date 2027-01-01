// The owner's choice: an attacking creature wears a steel sword with orange
// enamel in its blade, a blocking one a steel shield with blue enamel. They
// have no tile, so neither looks like an ability's sigil. Their gradients are
// written with the tiles' (SigilTile's ensureSigilDefs); before them, flat
// list colours.

import type { ReactNode } from "react";
import { COLOUR as C } from "../look/colours";

const stops = (list: readonly (readonly [number, string])[]) =>
  list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");

/** The two emblems' gradients, beside the tiles' own. */
export function combatDefsMarkup(): string {
  return [
    `<linearGradient id="bf-ce-rim" x2="1" y2="1">${stops([
      [0, C.white],
      [0.3, C.steel],
      [0.55, C.steelMid],
      [0.78, C.steelLow],
      [1, C.steel],
    ])}</linearGradient>`,
    `<linearGradient id="bf-ce-lit" x2="1">${stops([
      [0, C.steel],
      [1, C.white],
    ])}</linearGradient>`,
    `<linearGradient id="bf-ce-dim" x2="1">${stops([
      [0, C.steelMid],
      [1, C.steelLow],
    ])}</linearGradient>`,
    `<linearGradient id="bf-ce-orange" x2="0" y2="1">${stops([
      [0, C.enamelOrangeHi],
      [1, C.enamelOrange],
    ])}</linearGradient>`,
    `<radialGradient id="bf-ce-blue" cx=".35" cy=".25" r=".95">${stops([
      [0, C.enamelBlueHi],
      [0.5, C.enamelBlue],
      [1, C.enamelBlueLow],
    ])}</radialGradient>`,
  ].join("");
}

const RIM = `url(#bf-ce-rim) ${C.steel}`;

const BLADE = "M0 -66L15 -46V16H-15V-46Z";
const GUARD = "M-31 12Q-16 21 0 21T31 12L31 26Q16 34 0 34T-31 26Z";
const GRIP = "M-6 32H6V52H-6Z";

/** Upright round its middle, 60 wide and 130 tall, turned by its holder. */
const SWORD = (
  <g transform="translate(56 64) rotate(45) scale(1.17)">
    <g fill={C.sigilFaceLow} stroke={C.sigilFaceLow} strokeWidth="9" strokeLinejoin="round">
      <path d={BLADE} />
      <path d={GUARD} />
      <path d={GRIP} />
      <circle cy="56" r="8" />
    </g>
    <path d="M0 -66L-15 -46V18H0Z" fill={`url(#bf-ce-lit) ${C.steel}`} />
    <path d="M0 -66L15 -46V18H0Z" fill={`url(#bf-ce-dim) ${C.steelMid}`} />
    <path d="M0 -49L6.5 -40V18H-6.5V-40Z" fill={C.enamelOrangeLow} />
    <path d="M0 -46L5 -38V18H-5V-38Z" fill={`url(#bf-ce-orange) ${C.enamelOrange}`} />
    <path d={GRIP} fill={C.enamelOrangeLow} />
    <path d="M-6 38H6M-6 44H6M-6 50H6" stroke={C.enamelOrange} strokeWidth="2" />
    <path d={GUARD} fill={RIM} />
    <circle cy="24" r="6" fill={C.enamelOrange} stroke={C.enamelOrangeLow} strokeWidth="2" />
    <circle cy="56" r="8" fill={RIM} />
    <circle cx="-2" cy="53" r="2.4" fill={C.white} />
  </g>
);

const SHIELD =
  "M0 -52C14 -44 29 -41 43 -41V-4C43 24 24 43 0 55C-24 43 -43 24 -43 -4V-41C-29 -41 -14 -44 0 -52Z";

const SHIELD_EMBLEM = (
  <g transform="translate(60 60) scale(1.06)">
    <path
      d={SHIELD}
      fill={C.sigilFaceLow}
      stroke={C.sigilFaceLow}
      strokeWidth="9"
      strokeLinejoin="round"
    />
    <path d={SHIELD} fill={RIM} />
    <path d={SHIELD} transform="scale(.8)" fill={C.sigilFaceLow} />
    <g transform="scale(.76)">
      <path d={SHIELD} fill={`url(#bf-ce-blue) ${C.enamelBlue}`} />
      <path
        d="M0 -52C14 -44 29 -41 43 -41V-4C43 24 24 43 0 55Z"
        fill={C.enamelBlueLow}
        fillOpacity=".45"
      />
      <path d="M0 -52V55M-43 -8H43" stroke={C.steel} strokeWidth="8" />
    </g>
    <circle cy="-6" r="11" fill={RIM} stroke={C.sigilFaceLow} strokeWidth="2" />
    <circle cx="-3" cy="-9" r="3" fill={C.white} />
  </g>
);

/** The two, on the sigils' own 24 box. */
export const COMBAT_EMBLEMS: Record<"attacking" | "blocking", ReactNode> = {
  attacking: <g transform="scale(.2)">{SWORD}</g>,
  blocking: <g transform="scale(.2)">{SHIELD_EMBLEM}</g>,
};
