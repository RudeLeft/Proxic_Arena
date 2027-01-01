// The owner's choice ("Pair 1", "Build it"): the
// sigil tile: a cut-corner tile with a silver metal frame whose rim light is
// its group's colour (`--rim`, set by the `bf-rim-*` class: ice, orange, the
// lose violet, bone; blue for blocking; grey for tapped -- never gold, never
// theirs), a dark slate face, and a raised ivory emblem with no ring
// (sigilEmblems.tsx). Lifted from the canvas's `sigil()`:
//
//   - "card" (on a card, about 23 px at 1920x1080; the canvas's "simple"):
//     metal, face, rim light, the emblem 80% of the tile. No texture and no
//     filters: the glow is a soft wide stroke and the emblem is raised by a
//     dark copy under it, not a blur (a board carries thirty of these).
//   - "full" (the close-up's "Sigils on this card" and a sigil's note): the
//     bevel, the hatched and scratched face, the rim light and its inner
//     line, the emblem 70% of the face, raised by the canvas's emboss filter.
//
// The gradients, the hatch, the face's clip and the two filters are written
// once per document (`ensureSigilDefs`); a tile drawn before them falls back to
// flat list colours (battlefield.css `.bf-tile`).

import { memo, type ReactNode } from "react";
import { metalDefsMarkup } from "../look/metals";
import { COLOUR } from "../look/colours";
import { sameProps } from "../board/sameProps";
import { combatDefsMarkup, COMBAT_EMBLEMS } from "./combatEmblems";
import { protectionMana, sigilBody, type Holds, type SigilId } from "./sigils";

/** The tile's box, in its own units (the canvas's 120). */
export const TILE = 120;

/** A cut-corner square inset [i] in the 120 box; the corner cut is 26 at inset 1 (the canvas's `oct`). */
export function oct(i: number, cut0 = 26): string {
  const c = cut0 - (i - 1) * (Math.SQRT2 - 1);
  const a = i;
  const b = TILE - i;
  const f = (n: number) => +n.toFixed(2);
  return `M${f(a + c)} ${f(a)}H${f(b - c)}L${f(b)} ${f(a + c)}V${f(b - c)}L${f(b - c)} ${f(b)}H${f(a + c)}L${f(a)} ${f(b - c)}V${f(a + c)}Z`;
}

const O1 = oct(1);
const O17 = oct(1.7);
const O19 = oct(1.9);
const O9 = oct(9);
const O12 = oct(12);

/** Where the emblem's 24-unit box stands in the tile: its corner and scale (the canvas's). */
export const EMBLEM = {
  /** On a card: 96 of 120, 80% of the sigil. */
  card: { at: 12, scale: 4, stroke: 2.3 },
  /**
   * Full: an 86.4 box on the face's 96, so the drawn emblem (a hexagon 20 of
   * its 24 units, a shield 15) stands about 70% of the face, as the canvas.
   */
  full: { at: 16.8, scale: 3.6, stroke: 1.6 },
} as const;

type TileMode = keyof typeof EMBLEM;

export const SIGIL_DEFS_ID = "bf-sigil-defs";

/** The defs' markup: every colour a list colour (colours.ts), none gold, none theirs. */
export function sigilDefsMarkup(): string {
  const C = COLOUR;
  const stops = (list: readonly [number, string][]) =>
    list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
  return [
    // The ivory ink, on the emblem's own 24-unit box.
    `<linearGradient id="bf-sg-iv" gradientUnits="userSpaceOnUse" x1="0" y1="2" x2="0" y2="22">${stops(
      [
        [0, C.white],
        [0.45, C.sigilInk],
        [1, C.sigilIvoryLow],
      ],
    )}</linearGradient>`,
    // The silver metal and its bevel.
    `<linearGradient id="bf-sg-metal" x1="0" y1="0" x2="1" y2="1">${stops([
      [0, C.sigilInk],
      [0.22, C.sigilMetal],
      [0.5, C.sigilMetalMid],
      [0.78, C.sigilMetalLow],
      [1, C.sigilMetalEdge],
    ])}</linearGradient>`,
    `<linearGradient id="bf-sg-bevel" x1="0" y1="0" x2="1" y2="1">${stops([
      [0, C.sigil],
      [0.55, C.sigilBevel],
      [1, C.sigilMetal],
    ])}</linearGradient>`,
    // The dark slate face.
    `<radialGradient id="bf-sg-face" cx=".4" cy=".35" r=".75">${stops([
      [0, C.sigilFaceHi],
      [0.55, C.sigilFace],
      [1, C.sigilFaceLow],
    ])}</radialGradient>`,
    // The full tile's texture: a faint hatch, inside the face.
    `<pattern id="bf-sg-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)"><path d="M0 0v5" stroke="${C.white}" stroke-opacity=".045" stroke-width="1"/></pattern>`,
    `<clipPath id="bf-sg-faceclip"><path d="${O12}"/></clipPath>`,
    // The full tile's glow, and its raised emblem: a drop shadow, a light
    // top-left edge, a darker bottom-right edge (on the 24-unit box).
    `<filter id="bf-sg-glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>`,
    `<filter id="bf-sg-emb" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">` +
      `<feGaussianBlur in="SourceAlpha" stdDeviation=".45" result="b"/><feOffset in="b" dx=".35" dy=".6" result="o"/>` +
      `<feFlood flood-color="${C.black}" flood-opacity=".85"/><feComposite in2="o" operator="in" result="sh"/>` +
      `<feOffset in="SourceAlpha" dx=".3" dy=".3" result="s1"/><feComposite in="SourceAlpha" in2="s1" operator="out" result="tl"/>` +
      `<feFlood flood-color="${C.white}" flood-opacity=".85"/><feComposite in2="tl" operator="in" result="hi"/>` +
      `<feOffset in="SourceAlpha" dx="-.32" dy="-.32" result="s2"/><feComposite in="SourceAlpha" in2="s2" operator="out" result="br"/>` +
      `<feFlood flood-color="${C.sigilEmbossLow}" flood-opacity=".75"/><feComposite in2="br" operator="in" result="lo"/>` +
      `<feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/><feMergeNode in="lo"/><feMergeNode in="hi"/></feMerge></filter>`,
    combatDefsMarkup(),
  ].join("");
}

/** Writes the tiles' defs once per document (a hidden, sizeless svg at the body's end). */
export function ensureSigilDefs(
  doc: Document | null = typeof document === "undefined" ? null : document,
): void {
  if (!doc?.body || doc.getElementById(SIGIL_DEFS_ID)) return;
  const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.id = SIGIL_DEFS_ID;
  svg.setAttribute("width", "0");
  svg.setAttribute("height", "0");
  svg.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
  svg.innerHTML = `<defs>${sigilDefsMarkup()}${metalDefsMarkup()}</defs>`;
  doc.body.append(svg);
}

/** A fixed, seeded set of faint scratches on the full tile's face (the canvas's, per sigil). */
function scratches(id: string): { d: string; o: number; w: number }[] {
  let h = 2166136261;
  for (const ch of id) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const r = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 10000) / 10000;
  };
  const out: { d: string; o: number; w: number }[] = [];
  for (let i = 0; i < 6; i++) {
    const x = 18 + r() * 84;
    const y = 18 + r() * 84;
    const L = 8 + r() * 30;
    const a = ((-40 + r() * 16) * Math.PI) / 180;
    const o = +(0.06 + r() * 0.09).toFixed(2);
    const w = +(0.4 + r() * 0.5).toFixed(2);
    out.push({
      d: `M${x.toFixed(1)} ${y.toFixed(1)}l${(L * Math.cos(a)).toFixed(1)} ${(L * Math.sin(a)).toFixed(1)}`,
      o,
      w,
    });
  }
  return out;
}

/**
 * One sigil tile. [id] (with [colours], [letter] and [holds]) names the emblem;
 * [bare]: none (a prepared spell's picture, laid over the face by its sigil).
 * (fix 4) drawn again only when what it shows changed (`SigilTile`, below).
 */
function SigilTileView({
  mode,
  id,
  colours,
  letter,
  holds,
  bare,
  body: own,
}: {
  mode: TileMode;
  id: SigilId;
  colours?: readonly string[] | undefined;
  letter?: string | undefined;
  /** What a protection or hexproof sigil names, when not a colour. */
  holds?: Holds | undefined;
  /** No emblem (a prepared spell's picture or a count stands there instead). */
  bare?: boolean | undefined;
  /** An emblem of its own in place of [id]'s (prevent damage's shield under its count). */
  body?: ReactNode;
}) {
  ensureSigilDefs();
  if (id in COMBAT_EMBLEMS)
    return (
      <svg className="bf-tile" data-tile="combat" viewBox="0 0 24 24">
        {sigilBody(id)}
      </svg>
    );
  const e = EMBLEM[mode];
  // Full: protection's mana symbol stands over the embossed shield, outside the
  // emboss, so its colour is the symbol's own (the emboss would darken it).
  // Hexproof's over its hexagon, the same way.
  const manaApart =
    mode === "full" &&
    own === undefined &&
    (id === "protection" || id === "hexproof") &&
    letter === undefined &&
    (colours?.length ?? 0) > 0;
  const body = bare ? null : (own ?? sigilBody(id, colours, letter, manaApart, holds));
  const mana =
    manaApart && !bare ? protectionMana(colours ?? [], id === "hexproof" ? 12 : undefined) : null;
  const emblem =
    body === null ? null : (
      <g
        className="bf-gl bf-emblem"
        transform={`translate(${e.at} ${e.at}) scale(${e.scale})`}
        strokeWidth={e.stroke}
        filter={mode === "full" ? "url(#bf-sg-emb)" : undefined}
      >
        {mode === "card" && (
          <g className="bf-gl-shade" transform="translate(.35 .6)">
            {body}
          </g>
        )}
        {body}
      </g>
    );
  const manaOver =
    mana === null ? null : (
      <g
        className="bf-gl bf-emblem-mana"
        transform={`translate(${e.at} ${e.at}) scale(${e.scale})`}
        strokeWidth={e.stroke}
      >
        {mana}
      </g>
    );
  if (mode === "card")
    return (
      <svg className="bf-tile" data-tile="card" viewBox="0 0 120 120">
        <path className="bf-tile-glow" d={O1} />
        <path className="bf-tile-metal" d={O1} />
        <path className="bf-tile-face" d={O9} />
        <path className="bf-tile-rim" d={O19} />
        {emblem}
      </svg>
    );
  return (
    <svg className="bf-tile" data-tile="full" viewBox="0 0 120 120">
      <path className="bf-tile-glow bf-tile-glow-full" d={O1} />
      <path className="bf-tile-metal" d={O1} />
      <path className="bf-tile-bevel" d={O9} />
      <path className="bf-tile-face" d={O12} />
      <g className="bf-tile-texture" clipPath="url(#bf-sg-faceclip)">
        <rect width="120" height="120" fill="url(#bf-sg-hatch)" />
        {scratches(id).map((s) => (
          <path key={s.d} d={s.d} strokeOpacity={s.o} strokeWidth={s.w} />
        ))}
      </g>
      <path className="bf-tile-face-edge" d={O12} />
      <path className="bf-tile-rim bf-tile-rim-full" d={O17} />
      <path className="bf-tile-rim-inner" d={O9} />
      {emblem}
      {manaOver}
    </svg>
  );
}
export const SigilTile = memo(SigilTileView, sameProps);
