// Spec 0256 items 3 and 15 -- the corner buttons (the gear, Report, List
// choices, Chat & Log), in one row at the bottom left. The hand closes up to
// keep clear of them (companion.ts handKeep) and no question's window stands on
// them (pointing.ts windowAsk). game.css draws the same numbers
// (`.gs-dock-row`, `.gs-list-room`, `.gs-btn-corner`), at 1080 high; change
// one, change both (e2e/match-next-label.spec.ts measures them on the page).

import type { Geometry, Rect } from "./layout";

/** The row's right end, with a two-digit count on Chat & Log, and its top, up from the bottom edge. */
const RIGHT = 408;
const TOP = 60;

/** Where the corner buttons stand, from the screen's corner. */
export function cornerButtons(g: Geometry): Rect {
  const k = g.height / 1080;
  return { x: g.play.x, y: g.height - TOP * k, w: RIGHT * k, h: TOP * k };
}
