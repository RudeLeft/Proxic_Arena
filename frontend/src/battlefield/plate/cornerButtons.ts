// The corner buttons (the gear, Report, List
// choices, Chat & Log), in one row at the bottom left. The hand closes up to
// keep clear of them (companion.ts handKeep) and no question's window stands on
// them (pointing.ts windowAsk). game.css draws the same numbers
// (`.gs-dock-row`, `.gs-list-room`, `.gs-btn-corner`), at 1080 high; change
// one, change both (e2e/match-next-label.spec.ts measures them on the page).

import { uiScaleFor } from "../board/uiScale";
import type { Geometry, Rect } from "../board/layoutTypes";

/** The row's right end, with a two-digit count on Chat & Log, and its top, up from the bottom edge. */
const RIGHT = 416;
/** In a game of 3 or 4, "Reports (12)" after it (foldReports.ts). */
const REPORTS = 120;
const TOP = 66;

/**
 * Where the corner buttons stand, from the screen's corner.
 * Below 1080 tall they keep 1080's size (uiScale.ts: the screen's words and
 * buttons never shrink), so the room kept for them does not either.
 */
export function cornerButtons(g: Geometry): Rect {
  const k = uiScaleFor(g.height);
  return {
    x: g.play.x,
    y: g.height - TOP * k,
    w: (RIGHT + (g.around ? REPORTS : 0)) * k,
    h: TOP * k,
  };
}
