// The numbers on the pile tiles count as the cards reach them.

import type { TileChange } from "./graves";
import { tickTile } from "./drawn";
import { inCommandBox } from "./motion";
import { reducedMotion } from "./reducedMotion";
import type { TableUpdate } from "./tableUpdate";

/** Every pile's number ticks. */
export function playTicks(update: TableUpdate, { ticks }: { ticks: Map<string, TileChange[]> }) {
  const { ref, tileRuns } = update;

  for (const [tile, changes] of ticks) {
    // A commander's place in its box stays empty until the card lands in it.
    if (inCommandBox(tile)) {
      if (reducedMotion()) continue;
      const lands = Math.max(...changes.map((c) => c.at));
      ref.current
        ?.querySelector(`[data-box-spot="${tile}"]`)
        ?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: lands });
      continue;
    }
    const n = ref.current?.querySelector<HTMLElement>(
      `[data-zone-tile="${tile}"] .gs-zone-n:not(.gs-zone-was)`,
    );
    if (!n || !changes.some((c) => c.at > 0)) continue;
    // The last board's changes to this tile
    // not yet reached (a card still flying to it) come first, at their
    // remaining times on the animation clock; only when the numbers agree
    // (the last run's number plus this board's changes is the number now).
    const was = tileRuns.current.get(tile);
    const shown = Number(n.textContent);
    const mine = changes.reduce((sum, c) => sum + c.by, 0);
    const elapsed = Number(was?.run.currentTime ?? 0);
    const carried =
      was && was.run.playState === "running" && was.end + mine === shown
        ? was.changes.filter((c) => c.at > elapsed).map((c) => ({ at: c.at - elapsed, by: c.by }))
        : [];
    const all = [...carried, ...changes];
    was?.run.cancel();
    const run = tickTile(n, all);
    if (run) tileRuns.current.set(tile, { run, changes: all, end: shown });
    else tileRuns.current.delete(tile);
  }
  // A board that changes a tile still
  // ticking without timing the change (the player's draw while Thought
  // Scour's second card is still on top): the change shows at once, as
  // it does on a tile at rest, and the numbers the last run still owes
  // follow at their remaining times -- never the new number in the slot
  // of one still owed (68, 67, 65: 66 never shown).
  for (const [tile, was] of tileRuns.current) {
    if (ticks.get(tile)?.some((c) => c.at > 0)) continue;
    if (was.run.playState !== "running") continue;
    const n = ref.current?.querySelector<HTMLElement>(
      `[data-zone-tile="${tile}"] .gs-zone-n:not(.gs-zone-was)`,
    );
    if (!n) continue;
    const shown = Number(n.textContent);
    if (!Number.isFinite(shown) || shown === was.end) continue;
    const elapsed = Number(was.run.currentTime ?? 0);
    const owed = was.changes
      .filter((c) => c.at > elapsed)
      .map((c) => ({ at: c.at - elapsed, by: c.by }));
    if (owed.length === 0) continue;
    const all = [{ at: 0, by: shown - was.end }, ...owed];
    was.run.cancel();
    const run = tickTile(n, all);
    if (run) tileRuns.current.set(tile, { run, changes: all, end: shown });
    else tileRuns.current.delete(tile);
  }
}
