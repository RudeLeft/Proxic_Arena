// Reads a question from what the server sent. It never removes an option the
// game offers, except one with no id, which could not be chosen.

import { asText, asTexts } from "../base/read";
import { asSticker } from "../cards/cardStates";
import type {
  NotNowRow,
  TriggerSource,
  Decision,
  DecisionEarlier,
  DecisionPicking,
  DamageFight,
  NumberLayout,
  DivideLayout,
  TargetsLayout,
  NameLayout,
  DecisionArrange,
  StickerLayout,
  WindowSticker,
  DiceLayout,
  DecisionAbout,
  DecisionOption,
  OptionUse,
} from "./decision";
import { asNumber } from "./readValues";
import { asCards } from "./readCards";

/** {objectId: [{label, why}]}, keeping only well-formed rows. */
function asNotNow(value: unknown): Record<string, NotNowRow[]> {
  const out: Record<string, NotNowRow[]> = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return out;
  for (const [id, rows] of Object.entries(value as Record<string, unknown>)) {
    if (!Array.isArray(rows)) continue;
    const kept = rows.flatMap((row) => {
      const r = row as Record<string, unknown>;
      const use: NotNowRow["use"] =
        r?.["use"] === "land" || r?.["use"] === "spell" ? r["use"] : undefined;
      return typeof r?.["label"] === "string" && typeof r?.["why"] === "string"
        ? [{ label: r["label"], why: r["why"], ...(use ? { use } : {}) }]
        : [];
    });
    if (kept.length > 0) out[id] = kept;
  }
  return out;
}

/** Each trigger's own card, by option id. */
function asSources(value: unknown): Record<string, TriggerSource> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const out: Record<string, TriggerSource> = {};
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (typeof entry !== "object" || entry === null) continue;
    const r = entry as Record<string, unknown>;
    const card = asText(r["card"]);
    const name = asText(r["name"]);
    const place = r["place"] === "top" ? "top" : r["place"] === "underneath" ? "underneath" : null;
    if (card && name && place) out[id] = { card, name, place, says: asText(r["says"]) };
  }
  return Object.keys(out).length > 0 ? out : null;
}

export function asDecision(message: Record<string, unknown>): Decision | null {
  const decisionId = asNumber(message["decisionId"]);
  const actedForSeat = asNumber(message["actedForSeat"]);
  const stateVersion = asNumber(message["stateVersion"]);
  if (decisionId === null || actedForSeat === null || stateVersion === null) return null;
  return {
    decisionId,
    actedForSeat,
    stateVersion,
    kind: asText(message["kind"]) ?? "unknown",
    options: asOptions(message["options"]),
    // Absent means optional, matching the server: an older
    // server cannot accidentally make a decision unrefusable.
    mandatory: message["mandatory"] === true,
    prompt: asText(message["prompt"]),
    searchable: message["searchable"] === true,
    optionCount: asNumber(message["optionCount"]) ?? 0,
    results: null,
    unavailable: asReasons(message["unavailable"]),
    notNow: asNotNow(message["notNow"]),
    owing: asText(message["owing"]),
    refused: asText(message["refused"]),
    about: asAbout(message["about"]),
    resolving: asText(message["resolving"]),
    looking: asCards(message["looking"]),
    arrange: asArrange(message["arrange"]),
    window: message["window"] === true,
    picking: asPicking(message["picking"]),
    earlier: asEarlier(message["earlier"]),
  };
}

/** A row without its seat, or a card without its id, is dropped; a row of none too. */
function asEarlier(value: unknown): DecisionEarlier[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (typeof row !== "object" || row === null) return [];
    const r = row as Record<string, unknown>;
    const seat = asNumber(r["seat"]);
    const cards = Array.isArray(r["cards"])
      ? r["cards"].flatMap((one) => {
          if (typeof one !== "object" || one === null) return [];
          const c = one as Record<string, unknown>;
          const id = asText(c["id"]);
          return id ? [{ id, name: asText(c["name"]) ?? "" }] : [];
        })
      : [];
    return seat !== null && cards.length > 0 ? [{ seat, cards }] : [];
  });
}

/** Anything malformed is no picking at all; a pick without its ids is dropped. */
function asPicking(value: unknown): DecisionPicking | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const word = asText(v["word"]);
  if (!word) return null;
  const picked = Array.isArray(v["picked"])
    ? v["picked"].flatMap((one) => {
        if (typeof one !== "object" || one === null) return [];
        const p = one as Record<string, unknown>;
        const objectId = asText(p["objectId"]);
        const actionId = asText(p["actionId"]);
        return objectId && actionId
          ? [{ objectId, actionId, label: asText(p["label"]) ?? "" }]
          : [];
      })
    : [];
  const most = asNumber(v["most"]);
  const powerNeeded = asNumber(v["powerNeeded"]);
  return {
    word,
    tone: asText(v["tone"]) ?? "other",
    lean: v["lean"] === true,
    picked,
    // The count, when the game gives it.
    ...(most !== null && most > 0 ? { least: asNumber(v["least"]) ?? 0, most } : {}),
    ...(powerNeeded !== null ? { power: { n: asNumber(v["power"]) ?? 0, of: powerNeeded } } : {}),
  };
}

function asFight(value: unknown): DamageFight | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const damage = asNumber(v["damage"]);
  if (!damage || !Array.isArray(v["blockers"])) return null;
  const blockers = v["blockers"].flatMap((b) => {
    if (typeof b !== "object" || b === null) return [];
    const one = b as Record<string, unknown>;
    const card = asText(one["card"]);
    return card ? [{ card, lethal: asNumber(one["lethal"]) ?? 0 }] : [];
  });
  const usual = v["usual"];
  const split =
    typeof usual === "object" && usual !== null && !Array.isArray(usual)
      ? (usual as Record<string, unknown>)
      : null;
  return {
    damage,
    attacker: asText(v["attacker"]),
    blockers,
    trample: v["trample"] === true,
    divides: v["divides"] === true,
    ...(split
      ? {
          usual: { blockers: asNumbers(split["blockers"]), player: asNumber(split["player"]) ?? 0 },
        }
      : {}),
  };
}

function asNumbers(value: unknown): number[] {
  return Array.isArray(value) ? value.map(asNumber).filter((n): n is number => n !== null) : [];
}

function asNumberLayout(value: unknown): NumberLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const values = asNumbers(v["values"]);
  if (values.length === 0) return null;
  return {
    values,
    canMake: asNumber(v["canMake"]),
    keyword: asText(v["keyword"]),
    each: asText(v["each"]),
    says: asText(v["says"]),
    counts: asText(v["counts"]),
  };
}

function asDivide(value: unknown): DivideLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const total = asNumber(v["total"]);
  if (!total || !Array.isArray(v["targets"])) return null;
  const targets = v["targets"].map((t) => {
    const one = (typeof t === "object" && t !== null ? t : {}) as Record<string, unknown>;
    return { object: asText(one["object"]), lethal: asNumber(one["lethal"]) };
  });
  return {
    total,
    what: asText(v["what"]) ?? "amount",
    targets,
    at: asNumber(v["at"]) ?? 0,
    values: asNumbers(v["values"]),
  };
}

function asTargets(value: unknown): TargetsLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  return {
    chosen: asTexts(v["chosen"]),
    enough: v["enough"] === true,
    more: asNumber(v["more"]) ?? 0,
    cancel: asText(v["cancel"]),
    ...(asNumber(v["least"]) !== null ? { least: asNumber(v["least"])! } : {}),
    ...(asNumber(v["most"]) !== null ? { most: asNumber(v["most"])! } : {}),
    ...(typeof v["afford"] === "number" ? { afford: v["afford"] } : {}),
    ...((asNumber(v["earlier"]) ?? 0) > 0 ? { earlier: asNumber(v["earlier"])! } : {}),
    ...(typeof v["usedUp"] === "number" ? { usedUp: v["usedUp"] } : {}),
    ...(v["smallerX"] === true ? { smallerX: true } : {}),
    ...(typeof v["evenly"] === "number" ? { evenly: v["evenly"] } : {}),
    ...(asText(v["perTarget"]) ? { perTarget: asText(v["perTarget"])! } : {}),
    ...(v["mode"] === true ? { mode: true } : {}),
    ...((asNumber(v["damage"]) ?? 0) > 0 ? { damage: asNumber(v["damage"])! } : {}),
    ...(v["other"] === true ? { other: true } : {}),
    ...(v["may"] === true ? { may: true } : {}),
    ...(Array.isArray(v["back"]) ? { back: asTexts(v["back"]) } : {}),
  };
}

function asNameLayout(value: unknown): NameLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  return {
    title: asText(v["title"]) ?? "Name a card",
    says: asText(v["says"]),
    objects: asTexts(v["objects"]),
  };
}

/** `arrange.why`: card id to the game's words, strings only. */
function asWhy(value: unknown): Record<string, string> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [id, words] of Object.entries(value as Record<string, unknown>)) {
    if (typeof words === "string") out[id] = words;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function asBlock(value: unknown): Record<string, string[]> | null {
  if (!value || typeof value !== "object") return null;
  return Object.fromEntries(Object.entries(value).map(([id, can]) => [id, asTexts(can)]));
}

function asArrange(value: unknown): DecisionArrange | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const piles = Array.isArray(v["piles"])
    ? v["piles"].flatMap((pile) => {
        if (typeof pile !== "object" || pile === null) return [];
        const p = pile as Record<string, unknown>;
        const cards = asTexts(p["cards"]);
        return [{ cards, count: asNumber(p["count"]) ?? cards.length }];
      })
    : null;
  return {
    attack: Array.isArray(v["attack"]) ? asTexts(v["attack"]) : null,
    must: typeof v["must"] === "string" ? v["must"] : null,
    block: asBlock(v["block"]),
    says: asText(v["says"]),
    to: asText(v["to"]),
    first: asText(v["first"]),
    shuffle: v["shuffle"] === true,
    zone: asText(v["zone"]),
    owner: asNumber(v["owner"]),
    why: asWhy(v["why"]),
    split: typeof v["split"] === "string" || v["split"] === true,
    piles: piles && piles.length === 2 ? piles : null,
    damage: asFight(v["damage"]),
    number: asNumberLayout(v["number"]),
    divide: asDivide(v["divide"]),
    name: asNameLayout(v["name"]),
    targets: asTargets(v["targets"]),
    dice: asDice(v["dice"]),
    binary: asText(v["binary"]),
    crankNext: asNumber(v["crankNext"]),
    named: asNamed(v["named"]),
    dungeons: asDungeons(v["dungeons"]),
    modes: asModes(v["modes"]),
    sources: asSources(v["sources"]),
    discard: asNumber(v["discard"]),
    clash: v["clash"] === true,
    companion: v["companion"] === true,
    openingUse: v["openingUse"] === true,
    stickers: asStickerLayout(v["stickers"]),
    stickerName: asStickerName(v["stickerName"]),
  };
}

function asStickerLayout(value: unknown): StickerLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const sheets = Array.isArray(v["sheets"])
    ? (v["sheets"] as unknown[]).flatMap((sheet) => {
        if (!sheet || typeof sheet !== "object") return [];
        const r = sheet as Record<string, unknown>;
        const name = asText(r["name"]);
        if (!name || !Array.isArray(r["stickers"])) return [];
        const stickers = (r["stickers"] as unknown[]).flatMap((x): WindowSticker[] => {
          const one = asSticker(x);
          if (!one) return [];
          const row = x as Record<string, unknown>;
          const option = asText(row["option"]);
          const why = asText(row["why"]);
          return [{ ...one, ...(option ? { option } : {}), ...(why ? { why } : {}) }];
        });
        return [{ name, stickers }];
      })
    : [];
  if (sheets.length === 0) return null;
  const only = asSticker({ kind: v["only"] })?.kind ?? null;
  return {
    target: asText(v["target"]),
    targetName: asText(v["targetName"]),
    tickets: asNumber(v["tickets"]) ?? 0,
    free: v["free"] === true,
    only,
    sheets,
  };
}

function asStickerName(value: unknown): { word: string; target: string | null } | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const word = asText(v["word"]);
  return word ? { word, target: asText(v["target"]) } : null;
}

function asModes(value: unknown): NonNullable<DecisionArrange["modes"]> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const num = asNumber(v["num"]);
  if (num === null) return null;
  const nums = (x: unknown) => (Array.isArray(x) ? x.map((n) => asNumber(n) ?? 0) : []);
  return {
    num,
    min: asNumber(v["min"]) ?? 1,
    repeat: v["repeat"] === true,
    budget: asNumber(v["budget"]),
    spent: asNumber(v["spent"]),
    chosen: asTexts(v["chosen"]),
    paws: nums(v["paws"]),
    escalate: asText(v["escalate"]),
    cant: Array.isArray(v["cant"])
      ? (v["cant"] as unknown[]).flatMap((row) => {
          if (typeof row !== "object" || row === null) return [];
          const r = row as Record<string, unknown>;
          const text = asText(r["text"]);
          return text ? [{ at: asNumber(r["at"]) ?? 0, text, why: asText(r["why"]) ?? "" }] : [];
        })
      : [],
  };
}

function asNamed(value: unknown): NonNullable<DecisionArrange["named"]> | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Record<string, unknown>;
  if (!Array.isArray(v["cards"])) return null;
  const cards = (v["cards"] as unknown[]).flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    const name = asText(e["name"]);
    return name
      ? [{ name, types: asText(e["types"]) ?? undefined, text: asText(e["text"]) ?? undefined }]
      : [];
  });
  return cards.length ? { cards, does: asText(v["does"]) } : null;
}

function asDungeons(value: unknown): NonNullable<DecisionArrange["dungeons"]> | null {
  if (!Array.isArray(value)) return null;
  const out = value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    const name = asText(e["name"]);
    if (!name || !Array.isArray(e["rooms"])) return [];
    const rooms = (e["rooms"] as unknown[]).flatMap((room) => {
      if (typeof room !== "object" || room === null) return [];
      const r = room as Record<string, unknown>;
      const roomName = asText(r["name"]);
      return roomName
        ? [{ name: roomName, says: asText(r["says"]) ?? "", next: asTexts(r["next"]) }]
        : [];
    });
    return [{ name, rooms }];
  });
  return out.length ? out : null;
}

function asDice(value: unknown): DiceLayout | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const how = asText(v["how"]);
  if (!how) return null;
  const rolls = Array.isArray(v["rolls"])
    ? v["rolls"].map((r) => asNumber(r)).filter((r): r is number => r !== null)
    : [];
  const by = Array.isArray(v["by"])
    ? v["by"].flatMap((entry) => {
        if (typeof entry !== "object" || entry === null) return [];
        const e = entry as Record<string, unknown>;
        const id = asText(e["id"]);
        const name = asText(e["name"]);
        return id && name ? [{ id, name }] : [];
      })
    : [];
  return {
    how,
    sides: asNumber(v["sides"]) ?? 6,
    rolls,
    by,
    price: asText(v["price"]),
    power: asNumber(v["power"]),
    toughness: asNumber(v["toughness"]),
  };
}

function asAbout(value: unknown): DecisionAbout | null {
  const pairs = asReasons(value);
  if (!pairs["name"]) return null;
  const count = (key: string) => {
    const n = Number(pairs[key]);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  return {
    name: pairs["name"],
    kind: pairs["kind"] ?? "spell",
    from: pairs["from"] ?? null,
    copy: count("copy"),
    copies: count("copies"),
    // Only when the game sent them.
    ...(pairs["card"] ? { card: pairs["card"] } : {}),
    ...(pairs["act"] ? { act: pairs["act"] } : {}),
    ...(pairs["title"] ? { title: pairs["title"] } : {}),
    ...(pairs["line"] ? { line: pairs["line"] } : {}),
    ...(count("vote") ? { vote: count("vote")! } : {}),
    ...(pairs["effect"] ? { effect: pairs["effect"] } : {}),
    ...(pairs["pay"] ? { pay: pairs["pay"] } : {}),
    ...(pairs["then"] ? { then: pairs["then"] } : {}),
    ...(pairs["keyword"] ? { keyword: pairs["keyword"] } : {}),
    // What backing out gives back.
    ...(pairs["untap"] === "true" ? { untap: true } : {}),
    ...(pairs["kept"] ? { kept: pairs["kept"].split("\n").filter((n) => n.length > 0) } : {}),
    ...(pairs["cancel"] === "stop" ? { cancel: "stop" as const } : {}),
    // Cancel at a spell's first "Choose one".
    ...(pairs["cancel"] === "cast" ? { cancel: "cast" as const } : {}),
    // A tax, and an "unless".
    ...(pairs["cancel"] === "decline" ? { cancel: "decline" as const } : {}),
    ...(pairs["tax"] === "attack" || pairs["tax"] === "block" ? { tax: pairs["tax"] } : {}),
    ...(pairs["creature"] ? { creature: pairs["creature"] } : {}),
    ...(pairs["source"] ? { source: pairs["source"] } : {}),
    ...(pairs["sources"]
      ? { sources: pairs["sources"].split("\n").filter((n) => n.length > 0) }
      : {}),
    ...(pairs["unless"] ? { unless: pairs["unless"] } : {}),
    ...(pairs["decline"] ? { decline: pairs["decline"] } : {}),
  };
}

function asReasons(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [id, why] of Object.entries(value as Record<string, unknown>)) {
    if (typeof why === "string") out[id] = why;
  }
  return out;
}

export function asOptions(value: unknown): DecisionOption[] {
  if (!Array.isArray(value)) return [];
  const options: DecisionOption[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const actionId = asText(row["actionId"]);
    // An option with no id is one that cannot be chosen. Dropped
    // rather than shown as a button that does nothing.
    if (!actionId) continue;
    options.push({
      actionId,
      label: asText(row["label"]),
      objectId: asText(row["objectId"]),
      // Only an explicit false dims: absent means payable.
      payable: row["payable"] !== false,
      ...(typeof row["missing"] === "number" ? { missing: row["missing"] } : {}),
      ...(typeof row["yours"] === "number" ? { yours: row["yours"] } : {}),
      cost: asText(row["cost"]),
      types: asText(row["types"]),
      use: asUse(row["use"]),
      fight: asFight(row["fight"]),
      ...(row["role"] === "yes" || row["role"] === "no" ? { role: row["role"] } : {}),
    });
  }
  return options;
}

function asUse(value: unknown): OptionUse | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const kind = asText(row["kind"]);
  const title = asText(row["title"]);
  if (!kind || !title) return null;
  return { kind, title, line: asText(row["line"]), cost: asText(row["cost"]) };
}
