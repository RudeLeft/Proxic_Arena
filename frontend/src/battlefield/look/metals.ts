// The metals the lines, the target corners and the number banner are drawn in. Written once
// a page with the sigil tiles' gradients (SigilTile's ensureSigilDefs); before them, flat
// list colours.

import { COLOUR as C } from "./colours";

/** A gradient's stops: where, and which colour. */
export const stops = (list: readonly (readonly [number, string])[]) =>
  list.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");

export function metalDefsMarkup(): string {
  return [
    `<linearGradient id="bf-metal-gold" x2="1" y2="1">${stops([
      [0, C.gold96],
      [0.45, C.gold81b],
      [1, C.gold60],
    ])}</linearGradient>`,
    `<linearGradient id="bf-metal-red" x2="1" y2="1">${stops([
      [0, C.red80],
      [0.45, C.red45],
      [1, C.theirs],
    ])}</linearGradient>`,
    `<linearGradient id="bf-metal-damage" x2="1" y2="1">${stops([
      [0, C.orange91],
      [0.45, C.orange66],
      [1, C.enamelOrange],
    ])}</linearGradient>`,
    `<radialGradient id="bf-metal-gleam"><stop stop-color="${C.white}" stop-opacity=".8"/><stop offset="1" stop-color="${C.white}" stop-opacity="0"/></radialGradient>`,
  ].join("");
}
