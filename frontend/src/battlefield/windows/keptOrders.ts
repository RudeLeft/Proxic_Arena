// "Always This Order" (the owner's choice): for the rest of this game the same abilities at once
// go in the order chosen, without asking. Kept in the tab, so a reload keeps it.

import type { DecisionOption } from "../../match/decision";

const labels = (options: readonly DecisionOption[]) => options.map((o) => o.label ?? "");
/** The abilities at once, whichever way round they came. */
const mixOf = (words: readonly string[]) => JSON.stringify([...words].sort());

function read(game: string): Record<string, string[]> {
  try {
    return JSON.parse(window.sessionStorage.getItem(game) ?? "{}") as Record<string, string[]>;
  } catch {
    return {};
  }
}

/** Where one game's orders are kept. */
export const ordersKey = (matchId: string, gameEpoch: number) =>
  `proxic:orders:${matchId}:${gameEpoch}`;

export function keepOrder(game: string, order: readonly DecisionOption[]): void {
  const words = labels(order);
  try {
    window.sessionStorage.setItem(game, JSON.stringify({ ...read(game), [mixOf(words)]: words }));
  } catch {
    // No room or no storage: it is asked again next time.
  }
}

/** The order kept for exactly these abilities, or null. */
export function orderKept(game: string, options: readonly DecisionOption[]): string[] | null {
  return read(game)[mixOf(labels(options))] ?? null;
}
