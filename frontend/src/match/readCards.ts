// Reads the cards of a server message: each row's named fields, kept to their
// shape, and nothing when a row is not a card.

import { asText, asTexts } from "../base/read";
import { asStates } from "../cards/cardStates";
import type {
  CounterOrigin,
  SnapshotCard,
  PileUse,
  GivenBy,
  PtParts,
  PtPump,
  MergedCard,
  SnapshotCounter,
} from "./board";
import { asNumber, asHash } from "./readValues";

function asOrigins(value: unknown): CounterOrigin[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const origins: CounterOrigin[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const counter = asText(row["counter"]);
    const from = asText(row["from"]);
    if (!counter || !from) continue;
    origins.push({ counter, added: asNumber(row["added"]) ?? 1, from });
  }
  return origins.length ? origins : undefined;
}

export function asCards(value: unknown): SnapshotCard[] {
  if (!Array.isArray(value)) return [];
  const cards: SnapshotCard[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const card = asCard(entry as Record<string, unknown>);
    if (card) cards.push(card);
  }
  return cards;
}

/**
 * Each card row the page has read once, as it read it.
 * A MATCH_DELTA's rebuild keeps every card nothing happened to as the base's
 * own row object (`delta.ts` `applyDelta`), and a row is never changed after
 * it arrives, so the card read from it last time is the card it is now: the
 * same object, from the socket onward (fromSnapshot's `tableCards` and
 * `keepCards` then see it at a glance). A whole board brings new
 * rows, which are read afresh.
 */
const readRows = new WeakMap<object, SnapshotCard | null>();

/**
 * The table, the hands, the graveyards and exile (the lists that grow with
 * the table), each card kept by its row (above). The small lists (`casting`,
 * the library's top, the reports' cards) are read afresh every board, as
 * before: hooks on the page key on the casting card's object (GameScreen's
 * `lastCasting`).
 */
export function keptCards(value: unknown): SnapshotCard[] {
  if (!Array.isArray(value)) return [];
  const cards: SnapshotCard[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    let card = readRows.get(entry);
    if (card === undefined) {
      card = asCard(entry as Record<string, unknown>);
      readRows.set(entry, card);
    }
    if (card) cards.push(card);
  }
  return cards;
}

/** One card row as the page reads it, or null when it is not one (no id or seat). */
function asCard(row: Record<string, unknown>): SnapshotCard | null {
  const id = asText(row["id"]);
  const seat = asNumber(row["seat"]);
  if (!id || seat === null) return null;
  return {
    id,
    seat,
    owner: asNumber(row["owner"]) ?? undefined,
    name: asText(row["name"]) ?? "Face-down",
    ...(row["known"] === true && asText(row["printedName"])
      ? { printedName: asText(row["printedName"])! }
      : {}),
    ...(row["known"] === true && row["rebalanced"] === true ? { rebalanced: true as const } : {}),
    tapped: row["tapped"] === true,
    faceDown: row["faceDown"] === true,
    // Only an explicit true counts. Anything else is treated
    // as "not identified", which errs toward showing less.
    known: row["known"] === true,
    kind: asText(row["kind"]) ?? "unknown",
    types: asText(row["types"]) ?? "",
    manaCost: asText(row["manaCost"]),
    ...(row["known"] === true && asText(row["rulesText"])
      ? { rulesText: asText(row["rulesText"])! }
      : {}),
    ...(row["known"] === true && row["flipped"] === true ? { flipped: true } : {}),
    ...(row["known"] === true && row["lying"] === true ? { lying: true } : {}),
    power: asNumber(row["power"]),
    toughness: asNumber(row["toughness"]),
    damage: asNumber(row["damage"]) ?? 0,
    sick: row["sick"] === true,
    attacking: row["attacking"] === true,
    blocking: row["blocking"] === true,
    counters: asCounters(row["counters"]),
    keywords: asTexts(row["keywords"]),
    attachedTo: asText(row["attachedTo"]),
    attachedToPlayer: asNumber(row["attachedToPlayer"]),
    ringBearer: row["ringBearer"] === true,
    pairedWith: asText(row["pairedWith"]) ?? undefined,
    sector: asText(row["sector"]),
    sprocket: typeof row["sprocket"] === "number" ? row["sprocket"] : null,
    // A content hash or nothing.
    //
    // Validated to the same shape the server validates, so a
    // value that is not one cannot become part of a request
    // URL. This parser copies named fields rather than
    // spreading the row, which is the right discipline and is
    // also why artwork did not appear the first time: the
    // server was sending `art` and this dropped it.
    art: asHash(row["art"]),
    crop: asHash(row["crop"]),
    enteredAt: asNumber(row["enteredAt"]),
    token: row["token"] === true,
    counterFrom: asOrigins(row["counterFrom"]),
    makes: Array.isArray(row["makes"])
      ? (row["makes"] as unknown[]).filter(
          (s): s is string => typeof s === "string" && /^[WUBRGC]$/.test(s),
        )
      : undefined,
    to: asText(row["to"]),
    basePower: asNumber(row["basePower"]) ?? undefined,
    baseToughness: asNumber(row["baseToughness"]) ?? undefined,
    idle: asText(row["idle"]) ?? undefined,
    ...(typeof row["colors"] === "string" ? { colors: row["colors"] } : {}),
    dies: asDies(row["dies"]),
    exiledBy: asText(row["exiledBy"]) ?? undefined,
    playable: row["playable"] === true ? true : undefined,
    uses: asUses(row["uses"]),
    foretold: row["foretold"] === true ? true : undefined,
    plotted: row["plotted"] === true ? true : undefined,
    costNow: asText(row["costNow"]) ?? undefined,
    costWhy: asText(row["costWhy"]) ?? undefined,
    merged: asMerged(row["merged"]),
    seen: row["seen"] === true ? true : undefined,
    copy: row["copy"] === true ? true : undefined,
    copyOf: asText(row["copyOf"]) ?? undefined,
    prepared: asText(row["prepared"]) ?? undefined,
    toSaid: asText(row["toSaid"]) ?? undefined,
    table: /^card:\d+$/.test(asText(row["table"]) ?? "") ? asText(row["table"])! : undefined,
    phasedOut: row["phasedOut"] === true ? true : undefined,
    shields: (asNumber(row["shields"]) ?? 0) > 0 ? asNumber(row["shields"])! : undefined,
    indestructible: row["indestructible"] === true ? true : undefined,
    preventNext:
      (asNumber(row["preventNext"]) ?? 0) > 0 ? asNumber(row["preventNext"])! : undefined,
    // Gained keywords, given "can't be blocked", lost abilities, held cards.
    gained: Array.isArray(row["gained"]) ? asTexts(row["gained"]) : undefined,
    unblockable: row["unblockable"] === true ? true : undefined,
    hasty: row["hasty"] === true ? true : undefined,
    givenBy: asGivenBy(row["givenBy"]),
    pt: asPtParts(row["pt"]),
    backArt: asHash(row["backArt"]) ?? undefined,
    states: asStates(row["states"]),
    lostAbilities: row["lostAbilities"] === true ? true : undefined,
    holds: Array.isArray(row["holds"])
      ? asTexts(row["holds"]).filter((id) => /^card:\d+$/.test(id))
      : undefined,
    // A Room: its faces, and its doors still locked.
    faces: Array.isArray(row["faces"]) ? asTexts(row["faces"]) : undefined,
    locked: Array.isArray(row["locked"]) ? asTexts(row["locked"]) : undefined,
  };
}

/** A pile card's uses: a seat and a known kind each, or nothing. */
function asUses(value: unknown): PileUse[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: PileUse[] = [];
  for (const one of value as unknown[]) {
    if (!one || typeof one !== "object") continue;
    const row = one as Record<string, unknown>;
    const seat = asNumber(row["seat"]);
    const how = row["how"];
    if (seat === null || (how !== "cast" && how !== "ability" && how !== "suspended")) continue;
    out.push({ seat, how });
  }
  return out.length > 0 ? out : undefined;
}

/** `givenBy`: each entry with a card id; anything else left out. */
export function asGivenBy(value: unknown): GivenBy[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.flatMap((entry): GivenBy[] => {
    if (typeof entry !== "object" || entry === null) return [];
    const r = entry as Record<string, unknown>;
    const id = asText(r["id"]);
    if (!id || !/^card:\d+$/.test(id)) return [];
    const one: GivenBy = { id };
    const name = asText(r["name"]);
    if (name) one.name = name;
    if (r["attached"] === true) one.attached = true;
    if (Array.isArray(r["keywords"])) {
      const kw = asTexts(r["keywords"]);
      if (kw.length) one.keywords = kw;
    }
    const p = asNumber(r["power"]);
    const t = asNumber(r["toughness"]);
    if (p) one.power = p;
    if (t) one.toughness = t;
    return [one];
  });
  return out.length ? out : undefined;
}

/** The damage a creature dies at by its power, or nothing. */
function asDies(value: unknown): { at: number; left?: number } | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const row = value as Record<string, unknown>;
  const at = asNumber(row["at"]);
  const left = asNumber(row["left"]);
  return at === null ? undefined : { at, ...(left === null ? {} : { left }) };
}

/** A [power, toughness] pair of numbers, or nothing. */
function asPair(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const [p, t] = value as unknown[];
  return typeof p === "number" && typeof t === "number" ? [p, t] : undefined;
}

/** `pt`: the parts as sent, anything misshapen left out. */
export function asPtParts(value: unknown): PtParts | undefined {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return undefined;
  const r = value as Record<string, unknown>;
  const out: PtParts = {};
  const counters = asPair(r["counters"]);
  if (counters) out.counters = counters;
  const own = asPair(r["own"]);
  if (own) out.own = own;
  if (typeof r["set"] === "object" && r["set"] !== null) {
    const s = r["set"] as Record<string, unknown>;
    const set: NonNullable<PtParts["set"]> = {};
    const p = asNumber(s["power"]);
    const t = asNumber(s["toughness"]);
    if (p !== null) set.power = p;
    if (t !== null) set.toughness = t;
    if (s["own"] === true) set.own = true;
    const from = asText(s["from"]);
    if (from) set.from = from;
    if (p !== null || t !== null) out.set = set;
  }
  if (r["switched"] === true) out.switched = true;
  if (Array.isArray(r["pumps"])) {
    const pumps = r["pumps"].flatMap((entry): PtPump[] => {
      if (typeof entry !== "object" || entry === null) return [];
      const e = entry as Record<string, unknown>;
      const one: PtPump = {};
      const p = asNumber(e["power"]);
      const t = asNumber(e["toughness"]);
      if (p) one.power = p;
      if (t) one.toughness = t;
      if (Array.isArray(e["keywords"])) {
        const kw = asTexts(e["keywords"]);
        if (kw.length) one.keywords = kw;
      }
      const from = asText(e["from"]);
      const until = asText(e["until"]);
      if (from) one.from = from;
      if (until) one.until = until;
      return one.power || one.toughness || one.keywords ? [one] : [];
    });
    if (pumps.length) out.pumps = pumps;
  }
  return Object.keys(out).length ? out : undefined;
}

/** A mutated creature's cards; undefined for anything else. */
function asMerged(value: unknown): MergedCard[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const parts = value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const r = entry as Record<string, unknown>;
    const id = asText(r["id"]);
    const name = asText(r["name"]);
    return id && name ? [{ id, name, art: asHash(r["art"]) }] : [];
  });
  return parts.length > 1 ? parts : undefined;
}

export function asCounters(value: unknown): SnapshotCounter[] {
  if (!Array.isArray(value)) return [];
  const counters: SnapshotCounter[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const name = asText(row["name"]);
    const count = asNumber(row["count"]);
    if (!name || count === null) continue;
    counters.push({ name, count });
  }
  return counters;
}
