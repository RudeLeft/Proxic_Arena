// Reads a whole board (a snapshot) from what the server sent: each part kept
// to its shape, anything malformed left out.

import { asText, asTexts } from "../base/read";
import { COLOUR_WORDS } from "../base/words";
import { asSticker } from "../cards/cardStates";
import {
  type PlayerStateKind,
  type PlayerState,
  type StackRest,
  type SkippedStep,
  type Snapshot,
  type SnapshotCommander,
  type Survivor,
  type SnapshotReveal,
  type ReportMark,
  type ThisTurn,
  type SnapshotPlayer,
  type ManaRun,
  type SnapshotEmblem,
  type SeenHand,
  type StackEntry,
  targetKey,
  type TargetRef,
  type CombatState,
  type LifeChanges,
  type LifeChange,
  type DamageState,
  type CombatFight,
  type CommandWords,
  type StickerSheet,
  type SnapshotMove,
  type SnapshotPayment,
  type PaidMana,
  type SnapshotPassing,
  type SnapshotRoll,
} from "./board";
import { asNumber, asHash } from "./readValues";
import { keptCards, asCards, asCounters } from "./readCards";

const STATE_KINDS: readonly PlayerStateKind[] = [
  "hexproof",
  "shroud",
  "protection",
  "cantLose",
  "lifeCantChange",
  "speed",
  "extraLand",
  "noMaxHand",
  "cantGainLife",
  "cantCast",
  "castLimit",
  "drawLimit",
  "cantPlayLands",
  "skipTurn",
  "skipStep",
  "handLimit",
  "extraTurn",
  "preventAll",
];
/** Nothing without their number. */
const COUNTED_STATES: readonly PlayerStateKind[] = [
  "speed",
  "castLimit",
  "drawLimit",
  "skipTurn",
  "handLimit",
  "extraTurn",
];
const STATE_HOWS = ["while", "eot", "nextTurn", "game"] as const;

/** The states, keeping only well-formed ones of the kinds the page knows. */
export function asPlayerStates(value: unknown): PlayerState[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.flatMap((entry): PlayerState[] => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const kind = STATE_KINDS.find((k) => k === e["kind"]);
    if (!kind) return [];
    const what = asText(e["what"]) ?? undefined;
    const from = asText(e["from"]) ?? undefined;
    const how = from ? STATE_HOWS.find((h) => h === e["how"]) : undefined;
    const until = how === "nextTurn" ? (asNumber(e["until"]) ?? undefined) : undefined;
    const n = asNumber(e["n"]) ?? undefined;
    const says = from ? (asText(e["says"]) ?? undefined) : undefined;
    if (COUNTED_STATES.includes(kind) && n === undefined) return [];
    // Speed starts at 1.
    if (kind === "speed" && n! < 1) return [];
    return [
      {
        kind,
        ...(n !== undefined ? { n } : {}),
        ...(what ? { what } : {}),
        ...(from ? { from } : {}),
        ...(how ? { how } : {}),
        ...(until !== undefined ? { until } : {}),
        ...(says ? { says } : {}),
      },
    ];
  });
  return out.length > 0 ? out : undefined;
}

/** A stack entry's `rest`, when it is a whole one; anything else is no rest. */
function asRest(value: unknown): StackRest | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const row = value as Record<string, unknown>;
  const ms = row["ms"];
  const arriveMs = row["arriveMs"];
  if (typeof ms !== "number" || typeof arriveMs !== "number" || ms <= 0) return undefined;
  return { ms, arriveMs, ...(row["click"] === true ? { click: true } : {}) };
}

/** The wire's `skipped`, kept to its shape; undefined for none. */
export function asSkipped(value: unknown): SkippedStep[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.flatMap((entry): SkippedStep[] => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const step = asText(e["step"]);
    if (!step) return [];
    const from = asText(e["from"]) ?? undefined;
    const card = from ? (asText(e["card"]) ?? undefined) : undefined;
    return [{ step, ...(from ? { from } : {}), ...(card ? { card } : {}) }];
  });
  return out.length > 0 ? out : undefined;
}

export function asSnapshot(value: unknown): Snapshot | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const revision = asNumber(row["stateRevision"]);
  // The public view is seat 0, nobody's; drawn from `viewFrom`.
  const spectator = row["spectator"] === true;
  const seat = spectator ? (asNumber(row["viewFrom"]) ?? 1) : asNumber(row["seat"]);
  if (revision === null || seat === null) return null;
  return {
    stateRevision: revision,
    seat,
    ...(spectator ? { spectator: true } : {}),
    // Absent means the first game: an older worker never restarts.
    gameEpoch: asNumber(row["gameEpoch"]) ?? 1,
    dayTime: asText(row["dayTime"]),
    turn: asNumber(row["turn"]) ?? 0,
    phase: asText(row["phase"]) ?? "",
    ...(asSkipped(row["skipped"]) ? { skipped: asSkipped(row["skipped"]) } : {}),
    ...(asNumber(row["extraCombats"]) ? { extraCombats: asNumber(row["extraCombats"])! } : {}),
    activeSeat: asNumber(row["activeSeat"]) ?? 0,
    prioritySeat: asNumber(row["prioritySeat"]),
    players: asPlayers(row["players"]),
    notices: asTexts(row["notices"]),
    passing: asPassing(row["passing"]),
    battlefield: keptCards(row["battlefield"]),
    rolls: asRolls(row["rolls"]),
    payments: asPayments(row["payments"]),
    moves: asMoves(row["moves"]),
    hand: keptCards(row["hand"]),
    otherHands: keptCards(row["otherHands"]),
    ...(Array.isArray(row["seenHands"]) ? { seenHands: asSeenHands(row["seenHands"]) } : {}),
    casting: asCards(row["casting"]),
    graveyard: keptCards(row["graveyard"]),
    exile: keptCards(row["exile"]),
    stack: asStack(row["stack"]),
    copying: asStack(row["copying"]),
    combat: asCombat(row["combat"]),
    damage: asDamage(row["damage"]),
    life: asLife(row["life"]),
    phased: asPhased(row["phased"]),
    survived: asSurvived(row["survived"]),
    left: asLeft(row["left"]),
    blockerCandidates: asTexts(row["blockerCandidates"]),
    blockRefused: asBlockRefused(row["blockRefused"]),
    shuffles: asSeats(row["shuffles"]),
    crewed: asCrewed(row["crewed"]),
    reveal: asReveal(row["reveal"]),
    action: asAction(row["action"]),
    pulse: asPulse(row["pulse"]),
    emblems: asEmblems(row["emblems"]),
    libraryTop: asCards(row["libraryTop"]),
    knownTop: asCards(row["knownTop"]),
    sideboard: asCards(row["sideboard"]),
    companions: asCards(row["companions"]),
    commanders: asCommanders(row["commanders"]),
  };
}

const PLACES = [
  "command",
  "stack",
  "battlefield",
  "graveyard",
  "exile",
  "hand",
  "library",
] as const;

/** Each player's commanders; one without a card id gets a stand-in, so its card can still be read. */
function asCommanders(value: unknown): SnapshotCommander[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry, at) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const seat = asNumber(e["seat"]);
    const id = asText(e["id"]) ?? `commander:${at}`;
    const [card] = asCards([{ ...(e["card"] as object | undefined), id }]);
    if (seat === null || !card) return [];
    const damage = Array.isArray(e["damage"]) ? (e["damage"] as Record<string, unknown>[]) : [];
    return [
      {
        seat,
        place: PLACES.find((p) => p === e["place"]) ?? "hidden",
        card,
        manaCost: asText(e["manaCost"]) ?? "",
        casts: asNumber(e["casts"]) ?? 0,
        damage: damage.flatMap((d) => {
          const hit = asNumber(d["seat"]);
          const dealt = asNumber(d["dealt"]);
          return hit !== null && dealt !== null ? [{ seat: hit, dealt }] : [];
        }),
      },
    ];
  });
}

/** The permanents to pulse gold, once per key; null when absent or malformed. */
function asPulse(value: unknown): { key: string; cards: string[] } | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const key = asText(row["key"]);
  const cards = asTexts(row["cards"]);
  return key && cards.length > 0 ? { key, cards } : null;
}

/** The round's phase changes, keeping only well-formed ones. */
function asPhased(value: unknown): { card: string; out: boolean }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const card = asText(e["card"]);
    return card && typeof e["out"] === "boolean" ? [{ card, out: e["out"] }] : [];
  });
}

/** The round's entries that left without resolving, well-formed ones only. */
function asLeft(value: unknown): { stack: string; why: "countered" | "ended"; by?: string }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const stack = asText(e["stack"]);
    const why = e["why"];
    const by = asText(e["by"]);
    return stack && (why === "countered" || why === "ended")
      ? [{ stack, why, ...(by ? { by } : {}) }]
      : [];
  });
}

/** The round's lone blocks refused for menace, keeping only well-formed ones. */
function asBlockRefused(value: unknown): { attacker: string; blockers: string[]; why: "menace" }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const attacker = asText(e["attacker"]);
    const blockers = asTexts(e["blockers"]);
    return attacker && e["why"] === "menace"
      ? [{ attacker, blockers, why: "menace" as const }]
      : [];
  });
}

/** The round's survivors, keeping only well-formed ones. */
function asSurvived(value: unknown): Survivor[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry): Survivor[] => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const card = asText(e["card"]);
    const how = e["how"];
    if (card && how === "umbra") {
      const by = asText(e["by"]);
      return [{ card, how, ...(by ? { by } : {}) }];
    }
    return card && (how === "regenerated" || how === "indestructible" || how === "shield")
      ? [{ card, how }]
      : [];
  });
}

/** Seat numbers, keeping only numbers. */
function asSeats(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((v) => (typeof v === "number" ? [v] : []));
}

/** Each vehicle crewed this round, and what crewed it. */
function asCrewed(value: unknown): { card: string; by: string[] }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const card = asText(e["card"]);
    const by = (Array.isArray(e["by"]) ? (e["by"] as unknown[]) : []).flatMap((b) => {
      const id = asText(b);
      return id ? [id] : [];
    });
    return card ? [{ card, by }] : [];
  });
}

function asReveal(value: unknown): SnapshotReveal | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const key = asText(row["key"]);
  const cards = asCards(row["cards"]);
  if (!key || cards.length === 0) return null;
  const said = asText(row["said"]);
  const why = asText(row["why"]);
  // The owner's choice: a card that specialized: the chosen colour's plate.
  const marks = asMarks(row["marks"]);
  return {
    key,
    title: asText(row["title"]) ?? "Revealed:",
    cards,
    stamp: asNumber(row["stamp"]) ?? 0,
    // A reveal paid as a cost: who, the card, why.
    ...(said
      ? {
          said,
          by: asNumber(row["by"]) ?? 0,
          source: asText(row["source"]) ?? "",
          ...(why ? { why } : {}),
          ...(marks.length ? { marks } : {}),
        }
      : {}),
  };
}

/** A report: who acted, the sentence, the cards (a look may have none). */
function asAction(value: unknown, nested = false): SnapshotReveal | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const key = asText(row["key"]);
  const said = asText(row["said"]);
  if (!key || !said) return null;
  const marks = asMarks(row["marks"]);
  // The older reports gathered with it, one level deep.
  const gathered =
    !nested && Array.isArray(row["gathered"])
      ? (row["gathered"] as unknown[]).flatMap((one) => {
          const r = asAction(one, true);
          return r ? [r] : [];
        })
      : [];
  return {
    key,
    title: said,
    said,
    cards: asCards(row["cards"]),
    stamp: asNumber(row["stamp"]) ?? 0,
    by: asNumber(row["by"]) ?? 0,
    source: asText(row["source"]) ?? "",
    ...(asText(row["byWords"]) ? { byWords: asText(row["byWords"])! } : {}),
    ...(marks.length ? { marks } : {}),
    ...(gathered.length ? { gathered } : {}),
    ...(!nested && Array.isArray(row["earlierCards"]) && row["earlierCards"].length > 0
      ? { earlierCards: (row["earlierCards"] as unknown[]).map((n) => asText(n) ?? "") }
      : {}),
  };
}

/** A report's pictures that are not cards; anything unknown is left out. */
function asMarks(value: unknown): ReportMark[] {
  if (!Array.isArray(value)) return [];
  const out: ReportMark[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    if (row["kind"] === "coin") out.push({ kind: "coin", won: row["won"] === true });
    const color = COLOUR_WORDS.find((c) => c === row["color"]);
    if (row["kind"] === "color" && color) out.push({ kind: "color", color });
    const dungeon = asText(row["dungeon"]);
    if (row["kind"] === "dungeon" && dungeon) out.push({ kind: "dungeon", dungeon });
  }
  return out;
}

/** A player's {@link ThisTurn}, or undefined when absent or malformed. */
function asThisTurn(value: unknown): ThisTurn | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const row = value as Record<string, unknown>;
  const spells = asNumber(row["spells"]);
  const lifeGained = asNumber(row["lifeGained"]);
  if (spells === null || lifeGained === null) return undefined;
  return {
    spells,
    drawn: asNumber(row["drawn"]) ?? 0,
    landPlayed: row["landPlayed"] === true,
    lifeGained,
    lifeLost: asNumber(row["lifeLost"]) ?? 0,
    attacked: row["attacked"] === true,
    leftBattlefield: row["leftBattlefield"] === true,
    crime: row["crime"] === true,
  };
}

function asPlayers(value: unknown): SnapshotPlayer[] {
  if (!Array.isArray(value)) return [];
  const players: SnapshotPlayer[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const seat = asNumber(row["seat"]);
    if (seat === null) continue;
    players.push({
      seat,
      name: asText(row["name"]) ?? `Seat ${seat}`,
      life: asNumber(row["life"]) ?? 0,
      preventNext:
        (asNumber(row["preventNext"]) ?? 0) > 0 ? asNumber(row["preventNext"])! : undefined,
      controlledBy: asNumber(row["controlledBy"]) ?? undefined,
      controlledFrom: asText(row["controlledFrom"]) ?? undefined,
      thisTurn: asThisTurn(row["thisTurn"]),
      out: asText(row["out"]) ?? undefined,
      lostTo: asText(row["lostTo"]) ?? undefined,
      unpaid: row["unpaid"] === true || undefined,
      handCount: asNumber(row["handCount"]) ?? 0,
      libraryCount: asNumber(row["libraryCount"]) ?? 0,
      graveyardCount: asNumber(row["graveyardCount"]) ?? 0,
      mulligans: asNumber(row["mulligans"]) ?? 0,
      counters: asCounters(row["counters"]),
      designations: asTexts(row["designations"]),
      command: asTexts(row["command"]),
      commandWords: asCommandWords(row["commandWords"]),
      ringTempted: asNumber(row["ringTempted"]) ?? 0,
      coolness: asNumber(row["coolness"]) ?? undefined,
      dungeonsCompleted: asTexts(row["dungeonsCompleted"]),
      manaPool: asManaPool(row["manaPool"]),
      manaFrom: asManaFrom(row["manaFrom"]),
      commandIds: Array.isArray(row["commandIds"]) ? asTexts(row["commandIds"]) : undefined,
      stickerSheets: asStickerSheets(row["stickerSheets"]),
      states: asPlayerStates(row["states"]),
    });
  }
  return players;
}

/** The pool's runs, keeping only well-formed ones. */
function asManaFrom(value: unknown): ManaRun[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const colour = asText(e["colour"]);
    const n = asNumber(e["n"]);
    if (!colour || n === null || n <= 0) return [];
    const from = asText(e["from"]);
    return [{ colour, n, ...(from ? { from } : {}) }];
  });
}

/** The emblems, keeping only well-formed ones. */
function asEmblems(value: unknown): SnapshotEmblem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const e = (typeof entry === "object" && entry !== null ? entry : {}) as Record<string, unknown>;
    const id = asText(e["id"]);
    const seat = asNumber(e["seat"]);
    if (!id || seat === null) return [];
    return [
      {
        id,
        seat,
        from: asText(e["from"]) ?? undefined,
        name: asText(e["name"]) ?? undefined,
        art: asHash(e["art"]),
        crop: asHash(e["crop"]),
      },
    ];
  });
}

/** The hands this viewer has looked at, as they were seen. */
function asSeenHands(value: unknown[]): SeenHand[] {
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const hand = entry as Record<string, unknown>;
    const seat = asNumber(hand["seat"]);
    if (seat === null) return [];
    const cards = keptCards(hand["cards"]);
    const since = Array.isArray(hand["since"]) ? (hand["since"] as unknown[]) : [];
    return [
      {
        seat,
        turn: asNumber(hand["turn"]) ?? 0,
        of: asNumber(hand["of"]) ?? cards.length,
        cards,
        since: since.flatMap((row) => {
          if (typeof row !== "object" || row === null) return [];
          const one = row as Record<string, unknown>;
          const what = asText(one["what"]);
          const name = asText(one["name"]);
          const then = asText(one["then"]);
          return what
            ? [
                {
                  what,
                  count: asNumber(one["count"]) ?? 1,
                  ...(name ? { name } : {}),
                  ...(then ? { then } : {}),
                },
              ]
            : [];
        }),
      },
    ];
  });
}

function asManaPool(value: unknown): Record<string, number> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const pool: Record<string, number> = {};
  for (const [colour, amount] of Object.entries(value as Record<string, unknown>)) {
    const n = asNumber(amount);
    if (n !== null && n > 0 && /^[WUBRGC]$/.test(colour)) pool[colour] = n;
  }
  return pool;
}

/** A stack entry's x, modes, extra, kicks, hits and per-target shares. */
function spellChoices(row: Record<string, unknown>): Partial<StackEntry> {
  const out: Partial<StackEntry> = {};
  const x = asNumber(row["x"]);
  if (x !== null) out.x = x;
  if (Array.isArray(row["modes"])) {
    const modes = row["modes"].flatMap((m) => {
      if (typeof m !== "object" || m === null) return [];
      const r = m as Record<string, unknown>;
      const text = asText(r["text"]);
      return text ? [{ text, chosen: r["chosen"] === true }] : [];
    });
    if (modes.length > 0) out.modes = modes;
  }
  const extra = asTexts(row["extra"]);
  if (extra.length > 0) out.extra = extra;
  const kicks = asNumber(row["kicks"]);
  if (kicks !== null && kicks > 0) out.kicks = kicks;
  const hits = asTexts(row["hits"]).filter((id) => id.startsWith("card:"));
  if (hits.length > 0) out.hits = hits;
  if (Array.isArray(row["targets"])) {
    const shares: Record<string, number> = {};
    for (const t of row["targets"] as unknown[]) {
      const ref = asTarget(t);
      const amount =
        typeof t === "object" && t !== null
          ? asNumber((t as Record<string, unknown>)["amount"])
          : null;
      if (ref && amount !== null) shares[targetKey(ref)] = amount;
    }
    if (Object.keys(shares).length > 0) out.shares = shares;
  }
  return out;
}

/** A target as the server writes it, or null. Never parsed out of a label. */
function asTarget(value: unknown): TargetRef | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const object = asText(row["object"]);
  if (object) return { object };
  const player = asNumber(row["player"]);
  return player === null ? null : { player };
}

function asCombat(value: unknown): CombatState | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const attackers: CombatState["attackers"] = [];
  for (const entry of Array.isArray(row["attackers"]) ? (row["attackers"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const a = entry as Record<string, unknown>;
    const id = asText(a["id"]);
    const target = asTarget(a["target"]);
    if (id && target) attackers.push({ id, target });
  }
  const blocks: CombatState["blocks"] = [];
  for (const entry of Array.isArray(row["blocks"]) ? (row["blocks"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const b = entry as Record<string, unknown>;
    const blocker = asText(b["blocker"]);
    const attacker = asText(b["attacker"]);
    if (blocker && attacker) blocks.push({ blocker, attacker });
  }
  return { attackers, blocks };
}

const LIFE_KINDS = new Set(["damage", "loss", "gain", "poison"]);

/** The round's life changes; anything malformed is left out. */
function asLife(value: unknown): LifeChanges | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const key = asText(row["key"]);
  if (!key) return null;
  const changes: LifeChange[] = [];
  for (const entry of Array.isArray(row["changes"]) ? (row["changes"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const c = entry as Record<string, unknown>;
    const player = asNumber(c["player"]);
    const amount = asNumber(c["amount"]);
    const kind = c["kind"];
    if (player === null || amount === null || amount <= 0) continue;
    if (typeof kind !== "string" || !LIFE_KINDS.has(kind)) continue;
    const source = asText(c["source"]);
    changes.push({
      player,
      kind: kind as LifeChange["kind"],
      amount,
      ...(source ? { source } : {}),
      ...(c["combat"] === true ? { combat: true } : {}),
    });
  }
  return { key, changes };
}

function asDamage(value: unknown): DamageState | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const key = asText(row["key"]);
  if (!key) return null;
  const hits: DamageState["hits"] = [];
  for (const entry of Array.isArray(row["hits"]) ? (row["hits"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const h = entry as Record<string, unknown>;
    const source = asText(h["source"]);
    const target = asTarget(h["target"]);
    const amount = asNumber(h["amount"]);
    if (source && target && amount !== null)
      hits.push({
        source,
        target,
        amount,
        ...(h["deathtouch"] === true ? { deathtouch: true } : {}),
        ...(h["infect"] === true ? { infect: true } : {}),
        ...(typeof h["prevented"] === "number" && h["prevented"] > 0
          ? { prevented: h["prevented"] }
          : {}),
        ...(h["by"] === "shield" || h["by"] === "prevent-next" ? { by: h["by"] } : {}),
      });
  }
  const step = row["combat"];
  const spellFight = row["fight"] === true;
  if (step !== "first-strike" && step !== "regular" && !spellFight) return { key, hits };
  const fights: CombatFight[] = [];
  for (const entry of Array.isArray(row["fights"]) ? (row["fights"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const f = entry as Record<string, unknown>;
    const attacker = asText(f["attacker"]);
    const defender = asTarget(f["defender"]);
    if (!attacker || !defender) continue;
    const blockers = (Array.isArray(f["blockers"]) ? (f["blockers"] as unknown[]) : []).flatMap(
      (b) => {
        const id = asText(b);
        return id ? [id] : [];
      },
    );
    fights.push({ attacker, defender, blockers });
  }
  const gains: NonNullable<DamageState["gains"]> = [];
  for (const entry of Array.isArray(row["gains"]) ? (row["gains"] as unknown[]) : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const g = entry as Record<string, unknown>;
    const player = asNumber(g["player"]);
    const amount = asNumber(g["amount"]);
    const source = asText(g["source"]);
    if (player !== null && amount !== null)
      gains.push({ player, amount, ...(source ? { source } : {}) });
  }
  if (step !== "first-strike" && step !== "regular") return { key, hits, fight: true, fights };
  return { key, hits, combat: step, fights, gains };
}

/** The command zone's words, keeping only well-formed entries. */
function asCommandWords(value: unknown): CommandWords[] {
  if (!Array.isArray(value)) return [];
  const words: CommandWords[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const name = asText(row["name"]);
    if (!name) continue;
    const rooms = Array.isArray(row["rooms"])
      ? (row["rooms"] as unknown[]).flatMap((room) => {
          if (typeof room !== "object" || room === null) return [];
          const r = room as Record<string, unknown>;
          const roomName = asText(r["name"]);
          if (!roomName) return [];
          return [
            {
              name: roomName,
              says: asText(r["says"]) ?? "",
              next: asTexts(r["next"]),
              here: r["here"] === true,
            },
          ];
        })
      : undefined;
    words.push({ name, says: asText(row["says"]) ?? undefined, rooms });
  }
  return words;
}

function asStack(value: unknown): StackEntry[] {
  if (!Array.isArray(value)) return [];
  const items: StackEntry[] = [];
  for (const entry of value) {
    if (typeof entry !== "object" || entry === null) continue;
    const row = entry as Record<string, unknown>;
    const id = asText(row["id"]);
    if (!id) continue;
    const description = asText(row["description"]) ?? "";
    items.push({
      id,
      description,
      source: asText(row["source"]),
      name: asText(row["name"]) ?? description,
      ...(row["rebalanced"] === true ? { rebalanced: true as const } : {}),
      controller: asNumber(row["controller"]),
      kind: asText(row["kind"]) ?? "spell",
      art: asHash(row["art"]),
      crop: asHash(row["crop"]),
      manaCost: asText(row["manaCost"]),
      // The owner's choice: a spell's words (none for a face-down one: the worker sends none).
      rulesText: asText(row["rulesText"]) ?? undefined,
      flipped: row["flipped"] === true ? true : undefined,
      lying: row["lying"] === true ? true : undefined,
      why: asText(row["why"]),
      copy: row["copy"] === true ? true : undefined,
      copyOf: asText(row["copyOf"]) ?? undefined,
      group: asText(row["group"]) ?? undefined,
      copyingId: asText(row["copyingId"]) ?? undefined,
      aiming: row["aiming"] === true ? true : undefined,
      // What the spell is.
      splitSecond: row["splitSecond"] === true ? true : undefined,
      counters: row["counters"] === true ? true : undefined,
      cantBeCountered: row["cantBeCountered"] === true ? true : undefined,
      ward: row["ward"] === true ? true : undefined,
      // Resting before it resolves.
      rest: asRest(row["rest"]),
      // The monarch's or the initiative's own trigger.
      from: row["from"] === "monarch" || row["from"] === "initiative" ? row["from"] : undefined,
      targets: Array.isArray(row["targets"])
        ? (row["targets"] as unknown[]).map(asTarget).filter((t): t is TargetRef => t !== null)
        : [],
      // What its caster chose; all optional (an older worker sends none).
      ...spellChoices(row),
    });
  }
  return items;
}

/** The player's sheets, kept to their shape. */
function asStickerSheets(value: unknown): StickerSheet[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out = value.flatMap((sheet): StickerSheet[] => {
    if (!sheet || typeof sheet !== "object") return [];
    const r = sheet as Record<string, unknown>;
    const name = asText(r["name"]);
    if (!name || !Array.isArray(r["stickers"])) return [];
    const stickers = (r["stickers"] as unknown[]).flatMap((x) => {
      const one = asSticker(x);
      return one ? [one] : [];
    });
    return [{ name, stickers }];
  });
  return out.length > 0 ? out : undefined;
}

const MOVE_WHYS = new Set([
  "destroyed",
  "sacrificed",
  "cycled",
  "discarded",
  "countered",
  "died",
  "fizzled",
  "flickered",
]);

function asMoves(value: unknown): SnapshotMove[] {
  if (!Array.isArray(value)) return [];
  const place = (v: unknown) => {
    const p = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
    return { zone: asText(p["zone"]) ?? "other", seat: asNumber(p["seat"]) };
  };
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    const why = asText(e["why"]);
    const where = asText(e["where"]);
    return [
      {
        card: asText(e["card"]),
        from: place(e["from"]),
        to: place(e["to"]),
        why: MOVE_WHYS.has(why ?? "") ? (why as SnapshotMove["why"]) : null,
        into: asText(e["into"]),
        where: where === "top" || where === "bottom" || where === "shuffled" ? where : null,
        last: asLast(e["last"]),
        via: e["via"] ? place(e["via"]) : null,
        ...(e["spent"] === true ? { spent: true } : {}),
      },
    ];
  });
}

/** A move's last size; anything malformed is none. */
function asLast(value: unknown): { power: number; toughness: number } | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const power = asNumber(row["power"]);
  const toughness = asNumber(row["toughness"]);
  return power === null || toughness === null ? null : { power, toughness };
}

function asPayments(value: unknown): SnapshotPayment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    const n = asNumber(e["n"]);
    const seat = asNumber(e["seat"]);
    const payment = asNumber(e["payment"]);
    if (n === null || seat === null || payment === null) return [];
    const mana = Array.isArray(e["mana"])
      ? e["mana"].flatMap((m): PaidMana[] => {
          if (typeof m !== "object" || m === null) return [];
          const r = m as Record<string, unknown>;
          const colour = asText(r["colour"]);
          const from = asText(r["from"]);
          if (!colour || !from) return [];
          return [{ colour, shard: asText(r["shard"]), from }];
        })
      : [];
    return [
      {
        n,
        seat,
        payment,
        for: asText(e["for"]),
        kind: asText(e["kind"]) ?? "ability",
        cost: asText(e["cost"]),
        owing: asText(e["owing"]),
        mana,
        ...(asNumber(e["back"]) ? { back: asNumber(e["back"])! } : {}),
      },
    ];
  });
}

function asPassing(value: unknown): SnapshotPassing | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  const turn = asNumber(row["turn"]);
  const why = asText(row["why"]);
  return turn === null || why === null ? null : { turn, why };
}

/** The dice rolled lately, as the worker keeps them. */
function asRolls(value: unknown): SnapshotRoll[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null) return [];
    const e = entry as Record<string, unknown>;
    const n = asNumber(e["n"]);
    const seat = asNumber(e["seat"]);
    if (n === null || seat === null) return [];
    const results = Array.isArray(e["results"])
      ? e["results"].map((r) => asNumber(r)).filter((r): r is number => r !== null)
      : [];
    return [
      {
        n,
        seat,
        source: asText(e["source"]),
        name: asText(e["name"]),
        sides: asNumber(e["sides"]) ?? 6,
        results,
      },
    ];
  });
}
