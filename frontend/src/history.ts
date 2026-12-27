/**
 * P11-D3 (2026-11-22) -- history sent once.
 *
 * A board's history lists (`payments` and `rolls`: "the last N" as the
 * worker keeps them; `notices` too until 2026-12-07, always empty since
 * spec 0124 and an ordinary field now) are no longer sent whole on every board. The
 * server remembers, per connection, the lists this page holds and sends
 * only the entries the page lacks, with `kept` saying how many of its own
 * the page keeps: `{ "payments": 23 }` = "keep the last 23 of your
 * payments, then add this board's" (server `BoardHistory.kt`).
 *
 * `withHistory` rebuilds the whole board before anything reads it, so every
 * part of the page sees the board the worker made, exactly as before. A
 * board without `kept` (a connection's first board, an older server, a test
 * or the jumps check feeding whole boards) carries its lists whole.
 */

/** The lists sent once, by the snapshot key (the server's `HISTORY_KEYS`). */
export const HISTORY_KEYS = ["payments", "rolls"] as const;

/** The raw lists the page holds, as the last board it took had them. */
export type HeldHistory = Readonly<Record<string, readonly unknown[]>>;

/**
 * The whole board for [raw], a MATCH_SNAPSHOT's `state`, given what the
 * page holds; and what it holds once it takes that board. Not a board
 * (not an object): returned as it is, the history unchanged.
 */
export function withHistory(
  held: HeldHistory | undefined,
  raw: unknown,
): { state: unknown; history: HeldHistory } {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return { state: raw, history: held ?? {} };
  }
  const sent = raw as Record<string, unknown>;
  const kept = sent["kept"];
  const keep = typeof kept === "object" && kept !== null ? (kept as Record<string, unknown>) : null;
  const state: Record<string, unknown> = { ...sent };
  delete state["kept"];
  const history: Record<string, readonly unknown[]> = {};
  for (const key of HISTORY_KEYS) {
    const m = keep ? keep[key] : undefined;
    const add = Array.isArray(sent[key]) ? (sent[key] as unknown[]) : [];
    if (typeof m === "number" && m > 0) {
      const had = held?.[key] ?? [];
      state[key] = [...had.slice(Math.max(0, had.length - m)), ...add];
    }
    history[key] = Array.isArray(state[key]) ? (state[key] as unknown[]) : [];
  }
  return { state, history };
}
