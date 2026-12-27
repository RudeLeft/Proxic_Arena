/**
 * P11-D4 (spec 0117, 2026-11-23) -- each page is sent only what changed.
 *
 * The server sends a board as a MATCH_DELTA made from the board THIS
 * connection was last sent (server `BoardDelta.kt`, `BoardStream.kt`):
 *
 *   gameEpoch, from, to   the game, the base's stateRevision, the new one
 *   set    {key: value}   top-level keys whose value changed, whole
 *   unset  [key]          top-level keys the new board no longer has
 *   lists  {key: {put, drop, order?}}  a list of objects keyed by a unique
 *          `id` (or, with no id, `seat`) patched by item: `put` each new or
 *          changed item whole, `drop` the keys of items gone, `order` every
 *          key in the new order when it is not "kept items as they were, then
 *          the new ones"
 *   kept, payments, rolls   P11-D3's history, unchanged (history.ts)
 *   whole  TEST ONLY (PROXIC_TEST_DELTA_CHECK): the full board, to compare
 *
 * `applyDelta` rebuilds the board from the base the page holds. Every item,
 * list and value the delta does not name is the SAME object as in the base,
 * which P11-C2 builds on. The history lists come from the delta as sent, and
 * `withHistory` (history.ts) finishes them, as for a MATCH_SNAPSHOT.
 *
 * The server's half (`deltaOf`, `DeltaStream`), for tools and tests, is in
 * test-boards.ts, kept in step by protocol/fixtures/delta/.
 */
import { HISTORY_KEYS } from "./history";

type Json = unknown;
export type Board = Record<string, Json>;

export const NOT_PATCHED = new Set<string>([...HISTORY_KEYS, "kept"]);

/** A delta that does not fit its base (a list it patches is missing, an order that names a missing key). */
export class DeltaError extends Error {}

function isObject(value: Json): value is Record<string, Json> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Two JSON values are equal when their JSON is, ignoring key order. */
export function sameJson(a: Json, b: Json): boolean {
  return firstDifference(a, b) === null;
}

/** The first path at which two JSON values differ ("" for the top), or null when they are equal. */
export function firstDifference(a: Json, b: Json, path = ""): string | null {
  if (a === b) return null;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return path || "/";
    if (a.length !== b.length) return `${path}/length`;
    for (let i = 0; i < a.length; i += 1) {
      const d = firstDifference(a[i], b[i], `${path}/${i}`);
      if (d !== null) return d;
    }
    return null;
  }
  if (isObject(a) && isObject(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const key of keys) {
      if (!(key in a) || !(key in b)) return `${path}/${key}`;
      const d = firstDifference(a[key], b[key], `${path}/${key}`);
      if (d !== null) return d;
    }
    return null;
  }
  return path || "/";
}

/** A canonical text for a JSON value (keys sorted), to key items by. */
export function canon(value: Json): string {
  if (Array.isArray(value)) return `[${value.map(canon).join(",")}]`;
  if (isObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canon(value[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

/** "id" or "seat" when both lists are keyed by it (every entry an object, each key unique), else null. */
export function keyedBy(old: readonly Json[], now: readonly Json[]): "id" | "seat" | null {
  const items = [...old, ...now];
  if (!items.every(isObject)) return null;
  const objects = items;
  let by: "id" | "seat";
  if (objects.every((x) => "id" in x)) by = "id";
  else if (!objects.some((x) => "id" in x) && objects.every((x) => "seat" in x)) by = "seat";
  else return null;
  for (const list of [old, now]) {
    const keys = list.map((x) => canon((x as Record<string, Json>)[by]));
    if (new Set(keys).size !== keys.length) return null;
  }
  return by;
}

/**
 * P11-C2 (2026-11-25) -- a list this page rebuilt, and the key of each item
 * in it, so the next delta to that list need not read every item again.
 */
interface ListKeys {
  by: "id" | "seat";
  at: ReadonlyMap<string, number>;
}
const listKeys = new WeakMap<readonly Json[], ListKeys>();

/**
 * P11-C2 -- the common patch, in time with what changed: items put in their
 * own places (none new, none dropped, the order kept) on a list rebuilt here
 * before. Returns null for anything else (the full rule below). The same
 * answer as the full rule: the same checks on `put` (objects, keyed the same
 * way, each key once), each put item at its key's place, every other item the
 * same object.
 */
function patchedInPlace(old: readonly Json[], patch: Record<string, Json>): Json[] | null {
  const held = listKeys.get(old);
  if (!held || patch["drop"] !== undefined || patch["order"] !== undefined) return null;
  const put = Array.isArray(patch["put"]) ? (patch["put"] as Json[]) : [];
  const seen = new Set<string>();
  const places: number[] = [];
  for (const x of put) {
    if (!isObject(x)) return null;
    if (held.by === "id" ? !("id" in x) : "id" in x || !("seat" in x)) return null;
    const k = canon(x[held.by]);
    const at = held.at.get(k);
    if (at === undefined || seen.has(k)) return null;
    seen.add(k);
    places.push(at);
  }
  const out = old.slice();
  put.forEach((x, i) => (out[places[i]!] = x));
  listKeys.set(out, held);
  return out;
}

function applyList(old: readonly Json[], patch: Json): Json[] {
  if (!isObject(patch)) throw new DeltaError("a list patch that is not an object");
  const quick = patchedInPlace(old, patch);
  if (quick) return quick;
  const out = applyListFully(old, patch);
  const by = keyedBy(out, []);
  if (by && out.length > 0) {
    const keys = out.map((x) => canon((x as Record<string, Json>)[by]));
    listKeys.set(out, { by, at: new Map(keys.map((k, i) => [k, i])) });
  }
  return out;
}

function applyListFully(old: readonly Json[], patch: Record<string, Json>): Json[] {
  const put = Array.isArray(patch["put"]) ? (patch["put"] as Json[]) : [];
  const by = keyedBy(old, put);
  if (by === null) throw new DeltaError("a list that is not keyed");
  const key = (x: Json) => canon((x as Record<string, Json>)[by]);
  const drop = new Set((Array.isArray(patch["drop"]) ? (patch["drop"] as Json[]) : []).map(canon));
  const putBy = new Map(put.map((x) => [key(x), x]));
  const oldKeys = new Set(old.map(key));
  const items = old
    .filter((x) => !drop.has(key(x)))
    .map((x) => putBy.get(key(x)) ?? x)
    .concat(put.filter((x) => !oldKeys.has(key(x))));
  const order = patch["order"];
  if (order === undefined) return items;
  if (!Array.isArray(order)) throw new DeltaError("an order that is not a list");
  const byKey = new Map(items.map((x) => [key(x), x]));
  const keys = order.map(canon);
  if (keys.length !== items.length || keys.some((k) => !byKey.has(k)))
    throw new DeltaError("an order that does not fit");
  return keys.map((k) => byKey.get(k)!);
}

/**
 * The board a MATCH_DELTA makes of [base] (the last whole board the page
 * took, as sent): every key but the history lists patched; those, and
 * `kept`, as the delta carries them, for `withHistory` to finish. Throws
 * `DeltaError` on a delta that does not fit (the page then asks for a full
 * board). Whatever the delta does not name is the base's own object.
 */
export function applyDelta(base: Board, delta: Board): Board {
  const out: Board = {};
  for (const [key, value] of Object.entries(base)) if (!NOT_PATCHED.has(key)) out[key] = value;
  const unset = delta["unset"];
  if (unset !== undefined) {
    if (!Array.isArray(unset)) throw new DeltaError("unset is not a list");
    for (const key of unset) delete out[String(key)];
  }
  const set = delta["set"];
  if (set !== undefined) {
    if (!isObject(set)) throw new DeltaError("set is not an object");
    Object.assign(out, set);
  }
  const lists = delta["lists"];
  if (lists !== undefined) {
    if (!isObject(lists)) throw new DeltaError("lists is not an object");
    for (const [key, patch] of Object.entries(lists)) {
      const old = base[key];
      if (!Array.isArray(old)) throw new DeltaError(`no list ${key} to patch`);
      out[key] = applyList(old, patch);
    }
  }
  for (const key of NOT_PATCHED) if (key in delta) out[key] = delta[key];
  return out;
}
