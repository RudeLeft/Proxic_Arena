// Tests and tools only; the page never loads it. The server's half of
// sending a board (what it trims and what it sends as a delta), and a page's
// own rebuild for a browser test that reads boards off the socket.

import { NOT_PATCHED, applyDelta, canon, keyedBy, sameJson, type Board } from "../match/delta";
import { HISTORY_KEYS, withHistory, type HeldHistory } from "../match/history";

type Json = unknown;
type Patch = { put?: Json[]; drop?: Json[]; order?: Json[] };

/**
 * The server's rule (`BoardHistory.kt` `trim`), for tools and tests that
 * play boards into a page as the server now sends them (the jumps check's
 * JUMPS_HISTORY_ONCE): [state] trimmed to what a page holding [held] lacks,
 * and what that page holds once it takes it. The page never calls it.
 */
export function trimHistory(
  held: HeldHistory | undefined,
  state: Record<string, unknown>,
): { sent: Record<string, unknown>; held: HeldHistory } {
  const sent: Record<string, unknown> = { ...state };
  const kept: Record<string, number> = {};
  const holds: Record<string, readonly unknown[]> = {};
  for (const key of HISTORY_KEYS) {
    const now = Array.isArray(state[key]) ? (state[key] as unknown[]) : [];
    holds[key] = now;
    const had = held?.[key] ?? [];
    let m = Math.min(had.length, now.length);
    while (m > 0 && JSON.stringify(had.slice(had.length - m)) !== JSON.stringify(now.slice(0, m)))
      m -= 1;
    if (m === 0) continue;
    kept[key] = m;
    const rest = now.slice(m);
    if (rest.length > 0) sent[key] = rest;
    else delete sent[key];
  }
  if (Object.keys(kept).length > 0) sent["kept"] = kept;
  return { sent, held: holds };
}

function patchOf(old: readonly Json[], now: readonly Json[], by: "id" | "seat"): Patch {
  const key = (x: Json) => canon((x as Record<string, Json>)[by]);
  const had = new Map(old.map((x) => [key(x), x]));
  const nowKeys = now.map(key);
  const nowSet = new Set(nowKeys);
  const put = now.filter((x) => {
    const before = had.get(key(x));
    return before === undefined || !sameJson(before, x);
  });
  const drop = old.filter((x) => !nowSet.has(key(x))).map((x) => (x as Record<string, Json>)[by]);
  const kept = old.map(key).filter((k) => nowSet.has(k));
  const added = nowKeys.filter((k) => !had.has(k));
  const out: Patch = {};
  if (put.length > 0) out.put = put;
  if (drop.length > 0) out.drop = drop;
  const fallback = [...kept, ...added];
  if (fallback.length !== nowKeys.length || fallback.some((k, i) => k !== nowKeys[i]))
    out.order = now.map((x) => (x as Record<string, Json>)[by]);
  return out;
}

/**
 * The server's diff (`BoardDelta.diff`), for tools and tests: how [base]
 * becomes [board], for every key but the history lists.
 */
export function deltaOf(base: Board, board: Board): Board {
  const set: Board = {};
  const lists: Record<string, Patch> = {};
  for (const [key, value] of Object.entries(board)) {
    if (NOT_PATCHED.has(key)) continue;
    const old = base[key];
    if (key in base && sameJson(old, value)) continue;
    const by = Array.isArray(old) && Array.isArray(value) ? keyedBy(old, value) : null;
    if (!(key in base) || by === null) set[key] = value;
    else lists[key] = patchOf(old as Json[], value as Json[], by);
  }
  const unset = Object.keys(base).filter((k) => !NOT_PATCHED.has(k) && !(k in board));
  const out: Board = {};
  if (Object.keys(set).length > 0) out["set"] = set;
  if (unset.length > 0) out["unset"] = unset;
  if (Object.keys(lists).length > 0) out["lists"] = lists;
  return out;
}

/** What each envelope adds to its body (the server's BoardStream.DELTA_ENVELOPE / SNAPSHOT_ENVELOPE). */
const DELTA_ENVELOPE = 92;
const SNAPSHOT_ENVELOPE = 105;

/**
 * The server's BoardStream, for tools and tests that play boards into a page
 * as the server sends them (the jumps check's JUMPS_DELTAS): a whole board
 * first and at every new game or turn, deltas between, the history lists
 * trimmed throughout. The page never uses it.
 */
export class DeltaStream {
  private held: HeldHistory = {};
  private revision: number | null = null;
  private base: Board | null = null;

  step(state: Board): { type: "MATCH_SNAPSHOT" | "MATCH_DELTA"; body: Board } {
    const rev = typeof state["stateRevision"] === "number" ? state["stateRevision"] : null;
    if (rev !== null && this.revision !== null && rev < this.revision)
      return { type: "MATCH_SNAPSHOT", body: state };
    if (rev !== null) this.revision = rev;
    const had = this.base;
    const checkpoint =
      had !== null &&
      (!sameJson(had["gameEpoch"], state["gameEpoch"]) || !sameJson(had["turn"], state["turn"]));
    if (checkpoint) this.held = {};
    const { sent, held } = trimHistory(this.held, state);
    this.held = held;
    this.base = state;
    if (had === null || checkpoint) return { type: "MATCH_SNAPSHOT", body: sent };
    const delta: Board = {};
    if ("gameEpoch" in state) delta["gameEpoch"] = state["gameEpoch"];
    if ("stateRevision" in had) delta["from"] = had["stateRevision"];
    if ("stateRevision" in state) delta["to"] = state["stateRevision"];
    Object.assign(delta, deltaOf(had, state));
    for (const key of [...HISTORY_KEYS, "kept"]) if (key in sent) delta[key] = sent[key];
    if (
      JSON.stringify(delta).length + DELTA_ENVELOPE >=
      JSON.stringify(sent).length + SNAPSHOT_ENVELOPE
    )
      return { type: "MATCH_SNAPSHOT", body: sent };
    return { type: "MATCH_DELTA", body: delta };
  }
}

/**
 * For browser tests that read or re-send boards off the match socket: the
 * page's own rebuild, kept per socket (the history lists, and the base of the next delta).
 * `take` gives a MATCH_SNAPSHOT or MATCH_DELTA frame's text back as a WHOLE
 * MATCH_SNAPSHOT (as the worker made it), so a test that clones the last
 * board and sends it again sends a whole board, never one trimmed against a
 * list it then doubles or a delta built on a board the page no longer has.
 * The page takes a full board at any time. Other frames come back unchanged.
 */
export class WholeBoards {
  private held: HeldHistory | undefined;
  private base: Board | null = null;
  private revision = -Infinity;
  /** The last whole board this socket's page took (not one older than its own), or null. */
  last: Record<string, unknown> | null = null;
  /** How many boards came trimmed (with `kept`), by list: snapshots and deltas. */
  readonly trimmed: Record<string, number> = {};
  /** How many boards came as deltas, and how many of those did not fit what this copy holds. */
  deltas = 0;
  misfits = 0;

  take(frame: string): string {
    const message = JSON.parse(frame) as Record<string, unknown>;
    const type = message["type"];
    if (type !== "MATCH_SNAPSHOT" && type !== "MATCH_DELTA") return frame;
    let raw: Record<string, unknown> | null;
    if (type === "MATCH_DELTA") {
      this.deltas += 1;
      const base = this.base;
      if (
        !base ||
        base["gameEpoch"] !== message["gameEpoch"] ||
        base["stateRevision"] !== message["from"]
      ) {
        this.misfits += 1;
        return frame;
      }
      try {
        raw = applyDelta(base, message);
      } catch {
        this.misfits += 1;
        return frame;
      }
    } else {
      raw = message["state"] as Record<string, unknown> | null;
    }
    const kept = raw?.["kept"];
    for (const key of Object.keys(typeof kept === "object" && kept !== null ? kept : {}))
      this.trimmed[key] = (this.trimmed[key] ?? 0) + 1;
    const { state, history } = withHistory(this.held, raw);
    const rev = (state as { stateRevision?: unknown } | null)?.stateRevision;
    // The page keeps the boards it takes: not one older than its own.
    if (typeof rev === "number" && rev >= this.revision) {
      this.revision = rev;
      this.held = history;
      this.last = state as Record<string, unknown>;
      this.base = state as Board;
    }
    const envelope: Record<string, unknown> = {};
    for (const key of ["protocolVersion", "messageId"])
      if (key in message) envelope[key] = message[key];
    return JSON.stringify({ ...envelope, type: "MATCH_SNAPSHOT", state });
  }
}
