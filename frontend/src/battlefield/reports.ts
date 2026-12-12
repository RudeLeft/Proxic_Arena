// Spec 0088 (owner 2026-11-13, canvas "deep2-triggers-reports-1113") --
// reports that stay and gather.
//
//   Q2 A: a report window is no longer cleared at the turn line; it stays
//   until the player closes it, or a newer report gathers it.
//   Q3 C: a new report arriving while one is open folds the older ones into
//   one-line rows at the top of the same window (medallion, WHO · CARD, the
//   sentence); the newest shows in full; a click on a row opens it; closing
//   the window clears the gathered set.
//
// Pure: which reports are still open, and how the window lays them out. The
// worker keeps every report since the window was last closed, per reader
// (ReportBook), and sends the newest with the older ones `gathered`.

import type { SnapshotReveal } from "../match";

/**
 * The reports the player has not closed (stamps above [closedUpTo]; spec
 * 0191: CLOSE is the only close, no report closes alone): the newest, carrying the
 * older open ones as `gathered`, oldest first, and how many older still are
 * open as `earlier` (the column's "N earlier · in the play log"); null when
 * none is open.
 */
export function openReports(
  action: SnapshotReveal | null,
  closedUpTo: number,
): SnapshotReveal | null {
  if (!action) return null;
  const alone = (r: SnapshotReveal): SnapshotReveal => {
    const one = { ...r };
    delete one.gathered;
    return one;
  };
  const all = [...(action.gathered ?? []), action]
    .map(alone)
    // A report with no stamp (an older worker) is closed by its key alone.
    .filter((r) => !r.stamp || r.stamp > closedUpTo)
    .sort((a, b) => (a.stamp ?? 0) - (b.stamp ?? 0));
  const newest = all[all.length - 1];
  if (!newest) return null;
  // Spec 0172 (Decision 30): at most three in the column, the newest and
  // ROWS before it; a fourth pushes the oldest out to the play log.
  const open = all.slice(0, -1);
  const older = open.slice(-ROWS);
  const earlier = (action.earlier ?? 0) + (open.length - older.length);
  const out: SnapshotReveal = { ...newest };
  delete out.earlier;
  if (older.length > 0) out.gathered = older;
  if (earlier > 0) out.earlier = earlier;
  return out;
}

/** Every report a window holds, oldest first: the gathered ones, then the newest. */
export function reportsOf(window_: SnapshotReveal): SnapshotReveal[] {
  return [...(window_.gathered ?? []), window_];
}

/**
 * Which report the window shows in full: the one the player clicked open,
 * while it is still there; else the newest. The others are its rows, oldest
 * first.
 */
export function layoutOf(
  window_: SnapshotReveal,
  opened: string | null,
): { full: SnapshotReveal; rows: SnapshotReveal[] } {
  const all = reportsOf(window_);
  const full = all.find((r) => r.key === opened) ?? window_;
  return { full, rows: all.filter((r) => r !== full) };
}

/** A window of gathered reports is at least this wide at 1080 (the canvas's 600). */
export const GATHERED_W = 600;
/**
 * Spec 0172 (Phase 12 Standard 3, Decision 30) -- at most this many older
 * reports, folded under the newest: three in the column at most; older
 * ones are counted in the "earlier" link (the play log has them). Was spec
 * 0088 Amendment 1's three rows.
 */
export const ROWS = 2;
/**
 * The report column's width at 1920 x 1080: spec 0191 (Phase 12 Decision 63,
 * Canvas 19 B) 440, so most sentences fit on one or two lines at the 16 px
 * reading size; was spec 0172's 340 (canvas 9 v3, Q1).
 */
export const COLUMN_W = 440;
/** A row's height at 1920 x 1080, in the canvas's pixels (58 at its 1.2 rail scale). */
export const ROW_H = 48;
/** A report folding into its row, and the newest coming in (the canvas's 0.3 s). */
export const FOLD_MS = 300; // not paced: a wait (spec 0106)

/**
 * Spec 0172 (Phase 12 Standard 3, Decision 30; proposal 3c row 17) -- a
 * report's sentence without the WHO line's player and card in front: the
 * column's line reads "RUDELEFT · OPT", so "RudeLeft scried 1: on top."
 * reads "Scried 1: on top.", "RudeLeft's Shock did nothing: ..." reads
 * "Shock did nothing: ...", "Your copy of Shock ..." "The copy of Shock
 * ...". [who] is the player as the reader names them ("You" for their own),
 * [card] the report's card. Any other subject stays ("Bob discarded ..."
 * under "YOU · DURESS"). The game's words are the worker's, unchanged: the
 * play log keeps them whole.
 */
export function saidWithoutWho(
  said: string | null | undefined,
  who: string | null | undefined,
  card: string | null | undefined,
): string {
  const text = said ?? "";
  if (!text || !who) return text;
  const whose = who === "You" ? "Your " : `${who}'s `;
  if (card) {
    if (text.startsWith(`${whose}copy of ${card} `)) return `The ${text.slice(whose.length)}`;
    if (text.startsWith(`${whose}${card} `)) return text.slice(whose.length);
  }
  if (text.startsWith(`${who} `)) {
    const rest = text.slice(who.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return text;
}
