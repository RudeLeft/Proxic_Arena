// Spec 0273 (Phase 13 P13-04) -- the Deck Builder's search, in the browser.
//
// A port of the Windows Deck Builder's bitset facet index
// (Proxic_Deck_Builder mtgdb/search/facet_index.py, with the filters of
// mtgdb/database/search_queries.py and the word lists of
// mtgdb/database/taxonomy.py). One bit per printing: every filter is a bitset,
// a search is their AND, and a choice's live count is the size of the set the
// other filters leave, ANDed with the choice -- so a count is always what
// picking the choice returns.
//
// Where it differs from the Windows code, on purpose:
//  - a bitset is a Uint32Array, and a count is one pass over the set's bits
//    (no bitset per word-list value is kept; a value's printings are found
//    from its cards when it is asked for, and kept);
//  - a mana-symbol Minimum above one is answered here too (Windows sent it to
//    SQLite);
//  - number filters report the range and count by the filter's own reading of
//    a stat ("+1" is not a number), so a reported range is exactly what
//    picking it returns (Windows read "+1" as 1 for the range only);
//  - Commander's Game Changers are a filter of their own (spec 0287; Windows
//    had them among the Product / status choices), and there is one more,
//    "Only cards Arena can play".

import { rarityRank, type ColumnKey } from "./columns";
import {
  castInteger,
  caseFold,
  foldSearchText,
  globNumeric,
  castReal,
  normalizeRulesText,
  pipThreshold,
  pySplit,
  semanticFaceParts,
  symbolColors,
  combinedManaCost,
  typeKey,
  typeLineFaces,
  typeLineSearchParts,
} from "./semantics";
import type { Context, Criteria, FormatStatus, NumberField, SearchFile, Vocabulary } from "./types";

// -- bitsets -----------------------------------------------------------------

type Bits = Uint32Array;

function pop32(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

export function popcount(bits: Bits): number {
  let n = 0;
  for (let w = 0; w < bits.length; w += 1) if (bits[w]) n += pop32(bits[w]!);
  return n;
}

function and(a: Bits, b: Bits): Bits {
  const out = new Uint32Array(a.length);
  for (let w = 0; w < a.length; w += 1) out[w] = a[w]! & b[w]!;
  return out;
}

function andInto(a: Bits, b: Bits): void {
  for (let w = 0; w < a.length; w += 1) a[w]! &= b[w]!;
}

function orInto(a: Bits, b: Bits): void {
  for (let w = 0; w < a.length; w += 1) a[w]! |= b[w]!;
}

/** Call [each] with every printing in [bits], in order. */
function forEachBit(bits: Bits, each: (p: number) => void): void {
  for (let w = 0; w < bits.length; w += 1) {
    let x = bits[w]!;
    while (x !== 0) {
      const low = x & -x;
      each(w * 32 + 31 - Math.clz32(low));
      x ^= low;
    }
  }
}

// -- the Windows app's fixed keys ---------------------------------------------

const COLOR_CHOICES = ["W", "U", "B", "R", "G", "C"] as const;
const BIT: Record<string, number> = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 };
const WUBRG = 31;
const WUBRGC = 63;
const CONTENT_KEYS = ["card", "token", "emblem", "art"] as const;
const GAME_KEYS = ["paper", "arena", "mtgo"] as const;
/** The file's games bits (server SearchFile.kt GAMES). */
const GAME_BIT: Record<string, number> = { paper: 1, arena: 2, mtgo: 4 };
export const MANA_FEATURE_KEYS = ["hybrid_mana", "phyrexian_mana", "has_x_cost"] as const;
export const SPECIAL_PROPERTY_KEYS = [
  "top_heavy",
  "variable_stats",
  "color_indicator",
  "multi_faced",
] as const;
export const STATUS_PROPERTY_KEYS = [
  "not_universes_beyond",
  "universes_beyond",
  "reserved",
] as const;
const PROPERTY_BIT: Record<string, number> = {
  universes_beyond: 1,
  not_universes_beyond: 2,
  reserved: 4,
  multi_faced: 8,
  single_faced: 16,
  hybrid_mana: 32,
  phyrexian_mana: 64,
  has_x_cost: 128,
  color_indicator: 256,
  variable_stats: 512,
  top_heavy: 1024,
};
/** The list's trait_flags bits (server CardRow.kt). */
const TRAIT = {
  multi: 1,
  hybrid: 2,
  phyrexian: 4,
  x: 8,
  variable: 16,
  topHeavy: 32,
  indicator: 64,
};
const FORMAT_STATUSES = ["playable", "banned", "restricted"] as const;
/** The letters of the file's statuses each choice finds. */
const STATUS_LETTERS: Record<FormatStatus, string> = {
  playable: "lr",
  banned: "b",
  restricted: "r",
};
const RARITIES = ["common", "uncommon", "rare", "mythic", "special", "bonus"];
const NUMBER_FIELDS: NumberField[] = ["cmc", "power", "toughness", "loyalty", "defense"];
const TEXT_QUOTES = new Set(['"', "\u201c", "\u201d"]);
/** Scryfall's subtype catalogs and the category each names (Windows authorities.py). */
const SUBTYPE_AUTHORITIES: [string, string][] = [
  ["artifact-types", "Artifact"],
  ["battle-types", "Battle"],
  ["creature-types", "Creature"],
  ["enchantment-types", "Enchantment"],
  ["land-types", "Land"],
  ["planeswalker-types", "Planeswalker"],
  ["spell-types", "Spell"],
];
const MECHANIC_AUTHORITIES: [string, string][] = [
  ["keyword-abilities", "Keyword ability"],
  ["keyword-actions", "Keyword action"],
  ["ability-words", "Ability word"],
];
/** The rules' supertypes, as the card list update keeps them (server CardListStore.SUPERTYPES). */
const SUPERTYPES_CATALOG = "supertypes";

/** SQLite's LIKE / COLLATE NOCASE fold: A-Z only. */
function asciiLower(text: string): string {
  return text.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** `name COLLATE NOCASE` / SQLite BINARY order. */
function binary(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Python's sorted(key=str.casefold). */
function byCaseFold(a: string, b: string): number {
  return binary(caseFold(a), caseFold(b));
}

/** Python's \w: a letter, a digit or "_". */
const WORD_CHAR = /[\p{L}\p{N}_]/u;

/** One cached Scryfall catalog, cleaned as the Windows app reads it (db.py catalog). */
function cleanCatalog(values: readonly string[] | undefined, squash = false): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values ?? []) {
    const value = squash ? pySplit(raw).join(" ") : raw.trim();
    const key = typeKey(value);
    if (value && !seen.has(key)) {
      seen.add(key);
      out.push(value);
    }
  }
  return out;
}

function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort(binary);
}

function clean(values: readonly string[]): string[] {
  return values.map((value) => value.trim()).filter((value) => value !== "");
}

// -- the index ----------------------------------------------------------------

type Facet =
  | "free_text"
  | "content"
  | "card_types"
  | "supertypes"
  | "subtypes"
  | "keywords"
  | "colors"
  | "produces"
  | "mana_features"
  | "special_properties"
  | "status_properties"
  | "layouts"
  | "released"
  | "games"
  | "paper"
  | "rarities"
  | "set_types"
  | "set_codes"
  | "lang"
  | "pips"
  | NumberField
  | "playable"
  | "format"
  | "game_changers";

const FACETS: Facet[] = [
  "free_text",
  "content",
  "card_types",
  "supertypes",
  "subtypes",
  "keywords",
  "colors",
  "produces",
  "mana_features",
  "special_properties",
  "status_properties",
  "layouts",
  "released",
  "games",
  "paper",
  "rarities",
  "set_types",
  "set_codes",
  "lang",
  "pips",
  "cmc",
  "power",
  "toughness",
  "loyalty",
  "defense",
  "playable",
  "format",
  "game_changers",
];

/** A code per printing for a short list of values. */
class Codes {
  readonly values: string[] = [];
  readonly codes: Int32Array;
  private readonly ids = new Map<string, number>();

  constructor(n: number) {
    this.codes = new Int32Array(n).fill(-1);
  }

  set(p: number, value: string | null | undefined): void {
    if (value === null || value === undefined) return;
    let id = this.ids.get(value);
    if (id === undefined) {
      id = this.values.length;
      this.ids.set(value, id);
      this.values.push(value);
    }
    this.codes[p] = id;
  }

  id(value: string): number | undefined {
    return this.ids.get(value);
  }
}

type Scope = Pick<Criteria, "contentTypes" | "paperOnly" | "games" | "setTypes">;

export class SearchIndex {
  readonly file: SearchFile;
  /** Printings, and words of 32 printings. */
  readonly n: number;
  /** Spec 0287 -- [key, name] of every format, the well-known ones first. */
  readonly formats: [string, string][];
  private readonly words: number;
  private readonly universe: Bits;
  private readonly cardOf: Int32Array;
  private readonly setOf: Int32Array;
  /** Each card's printings. */
  private readonly cardStart: Int32Array;
  private readonly cardPrintings: Int32Array;

  private readonly rarity: Codes;
  private readonly year: Codes;
  private readonly lang: Codes;
  private readonly layout: Codes;
  private readonly setType: Codes;
  private readonly setCode: Codes;
  private readonly content: Codes;
  private readonly games: Uint8Array;
  /** Property keys (PROPERTY_BIT) per printing. */
  private readonly properties: Uint16Array;
  /** Colour masks per printing: every face's colours, identity, mana produced. */
  private readonly colorsMask: Uint8Array;
  private readonly identityMask: Uint8Array;
  private readonly producedMask: Uint8Array;

  /** Per card: the stat the number filters read (NaN: none) for the front and back face. */
  private readonly stats: Record<NumberField, Float64Array>;
  private readonly backStats: Record<"power" | "toughness" | "loyalty" | "defense", Float64Array>;
  /** Per card: colours its cost's symbols show, and each symbol's colours. */
  private readonly pipShown: Uint8Array;
  private readonly symbolStart: Int32Array;
  private readonly symbols: Uint8Array;

  /** Type-line words: left-side word keys and subtype words, by card. */
  private readonly leftWords: string[][][] = [];
  private readonly subtypeWords: string[][][] = [];
  private readonly subtypeTexts: string[][] = [];
  private readonly leftIndex = new Map<string, number[]>();
  private readonly subtypeIndex = new Map<string, number[]>();
  private readonly keywordIndex = new Map<string, number[]>();

  private readonly valueCache = new Map<string, { cards: Int32Array; bits: Bits }>();
  private readonly fragmentCache = new Map<Facet, { key: string; bits: Bits }>();
  private readonly vocabularyCache = new Map<string, Vocabulary>();
  private subtypePresence: string[][] | null = null;
  private english: Bits | null = null;
  private playable: Bits | null = null;
  private gameChangers: Bits | null = null;

  constructor(file: SearchFile) {
    this.file = file;
    this.formats = file.formats.key.map((key, i) => [key, file.formats.name[i]!]);
    const printings = file.printings;
    const cards = file.cards;
    const n = printings.id.length;
    const nCards = cards.name.length;
    this.n = n;
    this.words = Math.ceil(n / 32);
    this.universe = new Uint32Array(this.words).fill(0xffffffff);
    if (n % 32) this.universe[this.words - 1] = (2 ** (n % 32) - 1) >>> 0;
    this.cardOf = Int32Array.from(printings.card);
    this.setOf = Int32Array.from(printings.set);

    const count = new Int32Array(nCards + 1);
    for (let p = 0; p < n; p += 1) count[this.cardOf[p]! + 1]! += 1;
    for (let c = 0; c < nCards; c += 1) count[c + 1]! += count[c]!;
    this.cardStart = count;
    this.cardPrintings = new Int32Array(n);
    const fill = count.slice(0, nCards);
    for (let p = 0; p < n; p += 1) this.cardPrintings[fill[this.cardOf[p]!]!++] = p;

    this.rarity = new Codes(n);
    this.year = new Codes(n);
    this.lang = new Codes(n);
    this.layout = new Codes(n);
    this.setType = new Codes(n);
    this.setCode = new Codes(n);
    this.content = new Codes(n);
    this.games = Uint8Array.from(printings.games);
    this.properties = new Uint16Array(n);
    this.colorsMask = new Uint8Array(n);
    this.identityMask = new Uint8Array(n);
    this.producedMask = new Uint8Array(n);
    for (let p = 0; p < n; p += 1) {
      const c = this.cardOf[p]!;
      const s = this.setOf[p]!;
      if (printings.rarity[p]) this.rarity.set(p, printings.rarity[p]);
      const year = (printings.released[p] ?? "").slice(0, 4);
      if (/^\d{4}$/.test(year)) this.year.set(p, year);
      this.lang.set(p, printings.lang[p] ?? "");
      this.layout.set(p, cards.layout[c] ?? "");
      if (file.sets.type[s]) this.setType.set(p, file.sets.type[s]);
      if (file.sets.code[s]) this.setCode.set(p, file.sets.code[s]);
      this.content.set(p, cards.kind[c]);
      const traits = cards.traits[c]!;
      let keys = file.sets.universesBeyond[s]
        ? PROPERTY_BIT.universes_beyond!
        : PROPERTY_BIT.not_universes_beyond!;
      if (cards.reserved[c]) keys |= PROPERTY_BIT.reserved!;
      keys |= traits & TRAIT.multi ? PROPERTY_BIT.multi_faced! : PROPERTY_BIT.single_faced!;
      if (traits & TRAIT.hybrid) keys |= PROPERTY_BIT.hybrid_mana!;
      if (traits & TRAIT.phyrexian) keys |= PROPERTY_BIT.phyrexian_mana!;
      if (traits & TRAIT.x) keys |= PROPERTY_BIT.has_x_cost!;
      if (traits & TRAIT.indicator) keys |= PROPERTY_BIT.color_indicator!;
      if (traits & TRAIT.variable) keys |= PROPERTY_BIT.variable_stats!;
      if (traits & TRAIT.topHeavy) keys |= PROPERTY_BIT.top_heavy!;
      this.properties[p] = keys;
      // A two-faced card's own colours are every face's together (NULL: no back).
      this.colorsMask[p] = (cards.colors[c]! | (cards.backColors[c] ?? 0)) & WUBRG;
      this.identityMask[p] = cards.identity[c]! & WUBRG;
      this.producedMask[p] = cards.produced[c]! & WUBRGC;
    }

    const stat = (values: (string | null)[]) =>
      // "-0" reads as 0, as a player writes it.
      Float64Array.from(values, (value) => (globNumeric(value) ? castReal(value!) + 0 : NaN));
    this.stats = {
      cmc: Float64Array.from(cards.cmc),
      power: stat(cards.power),
      toughness: stat(cards.toughness),
      loyalty: stat(cards.loyalty),
      defense: stat(cards.defense),
    };
    this.backStats = {
      power: stat(cards.backPower),
      toughness: stat(cards.backToughness),
      loyalty: stat(cards.backLoyalty),
      defense: stat(cards.backDefense),
    };

    this.pipShown = new Uint8Array(nCards);
    this.symbolStart = new Int32Array(nCards + 1);
    const symbols: number[] = [];
    for (let c = 0; c < nCards; c += 1) {
      const each = symbolColors(combinedManaCost(cards.manaCost[c]!, cards.backManaCost[c]!));
      let shown = 0;
      for (const mask of each) {
        shown |= mask;
        symbols.push(mask);
      }
      this.pipShown[c] = shown;
      this.symbolStart[c + 1] = symbols.length;
    }
    this.symbols = Uint8Array.from(symbols);

    const add = (index: Map<string, number[]>, key: string, c: number) => {
      const list = index.get(key);
      if (list === undefined) index.set(key, [c]);
      else if (list[list.length - 1] !== c) list.push(c);
    };
    const parsed = new Map<string, { left: string[][]; subtypes: string[] }>();
    for (let c = 0; c < nCards; c += 1) {
      const line = cards.typeLine[c]!;
      let parts = parsed.get(line);
      if (parts === undefined) {
        parts = typeLineSearchParts(line);
        parsed.set(line, parts);
      }
      this.leftWords.push(parts.left);
      this.subtypeTexts.push(parts.subtypes);
      const subWords = parts.subtypes.map(pySplit);
      this.subtypeWords.push(subWords);
      for (const sequence of parts.left) for (const word of sequence) add(this.leftIndex, word, c);
      for (const sequence of subWords) for (const word of sequence) add(this.subtypeIndex, word, c);
      for (const keyword of cards.keywords[c]!) add(this.keywordIndex, caseFold(keyword), c);
    }
  }

  // -- a value's printings -----------------------------------------------------

  private bitsOfCards(cards: Iterable<number>): Bits {
    const bits = new Uint32Array(this.words);
    for (const c of cards) {
      for (let k = this.cardStart[c]!; k < this.cardStart[c + 1]!; k += 1) {
        const p = this.cardPrintings[k]!;
        bits[p >>> 5]! |= 1 << (p & 31);
      }
    }
    return bits;
  }

  private bitsWhere(test: (p: number) => boolean): Bits {
    const bits = new Uint32Array(this.words);
    for (let p = 0; p < this.n; p += 1) if (test(p)) bits[p >>> 5]! |= 1 << (p & 31);
    return bits;
  }

  private bitsOfCardTest(test: (c: number) => boolean): Bits {
    const nCards = this.file.cards.name.length;
    const cards: number[] = [];
    for (let c = 0; c < nCards; c += 1) if (test(c)) cards.push(c);
    return this.bitsOfCards(cards);
  }

  /** A type, subtype or mechanic's cards and printings (Windows _type_bitset / _subtype_bitset / keyword). */
  private value(
    kind: "type" | "subtype" | "keyword",
    value: string,
  ): { cards: Int32Array; bits: Bits } {
    const cacheKey = `${kind}\u0000${value}`;
    const cached = this.valueCache.get(cacheKey);
    if (cached) return cached;
    let cards: number[];
    if (kind === "keyword") {
      cards = this.keywordIndex.get(typeKey(value)) ?? [];
    } else {
      const key = pySplit(typeKey(value));
      const index = kind === "type" ? this.leftIndex : this.subtypeIndex;
      const sequences = kind === "type" ? this.leftWords : this.subtypeWords;
      const first = key.length > 0 ? (index.get(key[0]!) ?? []) : [];
      cards =
        key.length <= 1
          ? first
          : first.filter((c) => sequences[c]!.some((sequence) => containsRun(sequence, key)));
    }
    const found = { cards: Int32Array.from(cards), bits: this.bitsOfCards(cards) };
    this.valueCache.set(cacheKey, found);
    return found;
  }

  /** How many printings in [bits] the value's cards have. */
  private countCards(bits: Bits, cards: Int32Array): number {
    let n = 0;
    for (const c of cards) {
      for (let k = this.cardStart[c]!; k < this.cardStart[c + 1]!; k += 1) {
        const p = this.cardPrintings[k]!;
        if (bits[p >>> 5]! & (1 << (p & 31))) n += 1;
      }
    }
    return n;
  }

  // -- the filters (Windows _fragments) ------------------------------------------

  private fragment(facet: Facet, q: Criteria): Bits {
    const key = JSON.stringify(fragmentKey(facet, q));
    const cached = this.fragmentCache.get(facet);
    if (cached && cached.key === key) return cached.bits;
    const bits = this.makeFragment(facet, q);
    this.fragmentCache.set(facet, { key, bits });
    return bits;
  }

  private makeFragment(facet: Facet, q: Criteria): Bits {
    const cards = this.file.cards;
    switch (facet) {
      case "free_text":
        return this.freeText(q);
      case "content": {
        const allowed = new Set(q.contentTypes.map(caseFold));
        return this.bitsWhere((p) => allowed.has(this.content.values[this.content.codes[p]!]!));
      }
      case "card_types":
        return this.terms(q.cardTypes, q.cardTypeMode, "type");
      case "supertypes":
        return this.terms(q.supertypes, q.supertypeMode, "type");
      case "subtypes":
        return this.terms(q.subtypes, q.subtypeMode, "subtype");
      case "keywords":
        return this.terms(q.keywords, q.keywordMode, "keyword");
      case "colors": {
        const masks = q.colorScope === "colors" ? this.colorsMask : this.identityMask;
        const requested = q.colors.filter((c) => c in BIT);
        const selected = requested.filter((c) => c !== "C");
        if (selected.length > 0) {
          const want = maskOf(selected);
          return this.bitsWhere((p) => colorSet(masks[p]!, want, q.colorMode, WUBRG));
        }
        if (requested.includes("C")) return this.bitsWhere((p) => masks[p] === 0);
        return this.universe;
      }
      case "produces": {
        const selected = q.produces.filter((c) => c in BIT);
        if (selected.length === 0) return this.universe;
        const want = maskOf(selected);
        const exact = q.producesMode === "exact";
        return this.bitsWhere((p) => {
          const mask = this.producedMask[p]!;
          return colorSet(mask, want, q.producesMode, WUBRGC) && (exact || mask !== 0);
        });
      }
      case "mana_features":
        return this.propertyFilter(q.manaFeatures, q.manaFeatureMode);
      case "special_properties":
        return this.propertyFilter(q.specialProperties, q.specialPropertyMode);
      case "status_properties":
        return this.propertyFilter(q.statusProperties, q.statusPropertyMode);
      case "layouts": {
        const chosen = new Set(clean(q.layouts));
        if (chosen.size === 0) return this.universe;
        const none = q.layoutMode === "none";
        return this.bitsWhere(
          (p) => chosen.has(this.layout.values[this.layout.codes[p]!]!) !== none,
        );
      }
      case "released": {
        const released = this.file.printings.released;
        const from = q.releasedFrom === null ? null : `${pad4(Math.trunc(q.releasedFrom))}-01-01`;
        const to = q.releasedTo === null ? null : `${pad4(Math.trunc(q.releasedTo))}-12-31`;
        if (from === null && to === null) return this.universe;
        return this.bitsWhere((p) => {
          const date = released[p];
          if (!date) return false;
          return (from === null || date >= from) && (to === null || date <= to);
        });
      }
      case "games": {
        const asked = new Set(q.games.map(caseFold));
        const selected = GAME_KEYS.filter((g) => asked.has(g));
        if (selected.length === 0 || selected.length === GAME_KEYS.length) return this.universe;
        const mask = selected.reduce((m, g) => m | GAME_BIT[g]!, 0);
        return this.bitsWhere((p) => (this.games[p]! & mask) !== 0);
      }
      case "paper":
        return q.paperOnly
          ? this.bitsWhere((p) => (this.games[p]! & GAME_BIT.paper!) !== 0)
          : this.universe;
      case "rarities": {
        const chosen = clean(q.rarities);
        return chosen.length === 0 ? this.universe : this.codeFilter(this.rarity, chosen);
      }
      // Picked set types or sets: an empty pick finds nothing (Windows add_printing_filters).
      case "set_types":
        return q.setTypes === null
          ? this.universe
          : this.codeFilter(this.setType, q.setTypes.filter(Boolean));
      case "set_codes":
        return q.setCodes === null
          ? this.universe
          : this.codeFilter(this.setCode, q.setCodes.filter(Boolean));
      case "lang": {
        if (!q.lang) return this.universe;
        const id = this.lang.id(q.lang);
        return this.bitsWhere((p) => this.lang.codes[p] === id);
      }
      case "pips": {
        const selected = q.pips.map((c) => c.trim().toUpperCase()).filter((c) => c in BIT);
        if (selected.length === 0) return this.universe;
        const want = maskOf(selected);
        const threshold = pipThreshold(q.pipMin);
        return this.bitsOfCardTest((c) => this.symbolMatch(c, want, q.pipMode, threshold));
      }
      case "cmc":
      case "power":
      case "toughness":
      case "loyalty":
      case "defense": {
        const [low, high] = range(q, facet);
        if (low === null && high === null) return this.universe;
        const inRange = (v: number) =>
          !Number.isNaN(v) && (low === null || v >= low) && (high === null || v <= high);
        const front = this.stats[facet];
        const back = facet === "cmc" ? null : this.backStats[facet];
        return this.bitsOfCardTest(
          (c) => inRange(front[c]!) || (back !== null && inRange(back[c]!)),
        );
      }
      case "playable":
        return q.onlyPlayable ? this.bitsOfCardTest((c) => cards.playable[c] === 1) : this.universe;
      case "format": {
        if (q.fmt === null) return this.universe;
        const wanted = this.legalitiesWith(q.fmt, q.fmtStatus);
        return this.bitsWhere((p) => wanted[this.file.printings.legality[p]!]!);
      }
      case "game_changers": {
        if (q.gameChangers === "any") return this.universe;
        const only = q.gameChangers === "only" ? 1 : 0;
        return this.bitsOfCardTest((c) => cards.gameChanger[c] === only);
      }
    }
  }

  /** Which of the file's sets of statuses give [format] this status. */
  private legalitiesWith(format: string, status: FormatStatus): boolean[] {
    const at = this.file.formats.key.indexOf(format);
    return this.file.legalities.map((letters) =>
      STATUS_LETTERS[status].includes(letters[at] ?? "-"),
    );
  }

  /** How many of [bits] have each of the file's sets of statuses. */
  private legalityCounts(bits: Bits): Int32Array {
    const counts = new Int32Array(this.file.legalities.length);
    forEachBit(bits, (p) => {
      counts[this.file.printings.legality[p]!]! += 1;
    });
    return counts;
  }

  private codeFilter(codes: Codes, values: string[]): Bits {
    const wanted = new Set(values.map((v) => codes.id(v)).filter((id) => id !== undefined));
    return this.bitsWhere((p) => wanted.has(codes.codes[p]!));
  }

  private terms(values: string[], mode: string, kind: "type" | "subtype" | "keyword"): Bits {
    const chosen = clean(values);
    if (chosen.length === 0) return this.universe;
    if (mode === "any" || mode === "none") {
      const combined = new Uint32Array(this.words);
      for (const value of chosen) orInto(combined, this.value(kind, value).bits);
      return mode === "none" ? this.not(combined) : combined;
    }
    const combined = this.universe.slice();
    for (const value of chosen) andInto(combined, this.value(kind, value).bits);
    return combined;
  }

  private not(bits: Bits): Bits {
    const out = new Uint32Array(this.words);
    for (let w = 0; w < this.words; w += 1) out[w] = this.universe[w]! & ~bits[w]!;
    return out;
  }

  private propertyFilter(values: string[], mode: Match): Bits {
    const keys = sortedUnique(values).filter((key) => key in PROPERTY_BIT);
    if (keys.length === 0) return this.universe;
    const masks = keys.map((key) => PROPERTY_BIT[key]!);
    if (mode === "all")
      return this.bitsWhere((p) => masks.every((m) => (this.properties[p]! & m) !== 0));
    const any = masks.reduce((a, m) => a | m, 0);
    const none = mode === "none";
    return this.bitsWhere((p) => ((this.properties[p]! & any) !== 0) !== none);
  }

  /** The Windows app's MANA_COST_SYMBOL_MATCH over a card's every-face cost. */
  private symbolMatch(c: number, want: number, mode: Match, threshold: number): boolean {
    const shown = this.pipShown[c]!;
    if (mode === "none") return (want & shown) === 0;
    const presence = mode === "any" ? (want & shown) !== 0 : (want & shown) === want;
    if (!presence) return false;
    let qualifying = 0;
    for (let k = this.symbolStart[c]!; k < this.symbolStart[c + 1]!; k += 1)
      if (this.symbols[k]! & want) qualifying += 1;
    return qualifying >= threshold;
  }

  /** Card Name and Rules Text (Windows _free_text_bitset). */
  private freeText(q: Criteria): Bits {
    if (!q.name && q.names.length === 0 && q.text.length === 0) return this.universe;
    const nameOk = this.nameTest(q.name, q.names);
    const textOk = this.textTest(q.text, q.textMode);
    return this.bitsOfCardTest((c) => nameOk(c) && textOk(c));
  }

  private nameTest(name: string, names: string[]): (c: number) => boolean {
    const cards = this.file.cards;
    const exact = new Set<string>();
    const seen = new Set<string>();
    for (const raw of names) {
      const value = raw.trim();
      if (value && !seen.has(caseFold(value))) {
        seen.add(caseFold(value));
        exact.add(asciiLower(value));
      }
    }
    if (exact.size > 0) return (c) => exact.has(asciiLower(cards.name[c]!));
    if (name) {
      const needle = foldSearchText(name);
      return (c) => cards.nameSearch[c]!.includes(needle);
    }
    return () => true;
  }

  private textTest(text: string[], mode: Match): (c: number) => boolean {
    const cards = this.file.cards;
    const groups: ((corpus: string) => boolean)[] = [];
    for (const term of text) {
      const raw = term.trim();
      if (!raw) continue;
      if (raw.length >= 2 && TEXT_QUOTES.has(raw[0]!) && TEXT_QUOTES.has(raw[raw.length - 1]!)) {
        const phrase = normalizeRulesText(raw.slice(1, -1));
        if (phrase) groups.push((corpus) => corpus.includes(phrase));
        continue;
      }
      const words = pySplit(normalizeRulesText(raw));
      if (words.length > 0) groups.push((corpus) => words.every((word) => corpus.includes(word)));
    }
    if (groups.length === 0) return () => true;
    if (mode === "any") return (c) => groups.some((g) => g(cards.oracleText[c]!));
    if (mode === "none") return (c) => !groups.some((g) => g(cards.oracleText[c]!));
    return (c) => groups.every((g) => g(cards.oracleText[c]!));
  }

  // -- the search ----------------------------------------------------------------

  private fragments(q: Criteria): Bits[] {
    return FACETS.map((facet) => this.fragment(facet, q));
  }

  /** Every printing the search finds. */
  filter(q: Criteria): Bits {
    const result = this.universe.slice();
    for (const bits of this.fragments(q)) andInto(result, bits);
    return result;
  }

  /**
   * The results in the Windows app's order: by name, ASCII case ignored (the
   * file's order); with exactly one set picked, by collector number. [cards]:
   * one printing per card (Pictures), else every printing (List).
   */
  results(q: Criteria, cards = false): Int32Array {
    const found: number[] = [];
    forEachBit(this.filter(q), (p) => found.push(p));
    const chosen = q.setCodes === null ? null : new Set(q.setCodes.filter(Boolean));
    if (chosen !== null && chosen.size === 1) {
      const numbers = this.file.printings.number;
      found.sort(
        (a, b) =>
          castInteger(numbers[a]!) - castInteger(numbers[b]!) ||
          binary(numbers[a]!, numbers[b]!) ||
          a - b,
      );
    }
    return cards ? this.onePerCard(found) : Int32Array.from(found);
  }

  /** The first printing of each card among [found], in their order. */
  onePerCard(found: Iterable<number>): Int32Array {
    const keys = this.keys();
    const seen = new Uint8Array(keys.length);
    const one: number[] = [];
    for (const p of found) {
      const key = keys[this.cardOf[p]!]!;
      if (seen[key] === 0) one.push(p);
      seen[key] = 1;
    }
    return Int32Array.from(one);
  }

  private cardKeys: Int32Array | null = null;

  /** Each of the file's cards by number, the ones Scryfall has as one card (their oracle id) by the same. */
  private keys(): Int32Array {
    if (!this.cardKeys) {
      const { oracleId, name } = this.file.cards;
      const seen = new Map<string, number>();
      this.cardKeys = Int32Array.from(name, (n, c) => {
        const key = oracleId[c] ?? `name:${n}`;
        if (!seen.has(key)) seen.set(key, seen.size);
        return seen.get(key)!;
      });
    }
    return this.cardKeys;
  }

  /** How many cards [bits]' printings are of. */
  private cardsIn(bits: Bits): number {
    const keys = this.keys();
    const seen = new Uint8Array(keys.length);
    let n = 0;
    forEachBit(bits, (p) => {
      const key = keys[this.cardOf[p]!]!;
      if (seen[key] === 0) n += 1;
      seen[key] = 1;
    });
    return n;
  }

  /** Spec 0292 -- how many cards, or printings, [q] finds. */
  count(q: Criteria, cards: boolean): number {
    const bits = this.filter(q);
    return cards ? this.cardsIn(bits) : popcount(bits);
  }

  /** The live counts (Windows FacetIndex.context_counts). */
  context(q: Criteria): Context {
    const vocabulary = this.vocabulary(q);
    const fragments = this.fragments(q);
    const k = fragments.length;
    const prefix: Bits[] = [this.universe];
    for (let i = 0; i < k; i += 1) prefix.push(and(prefix[i]!, fragments[i]!));
    const suffix: Bits[] = new Array<Bits>(k + 1);
    suffix[k] = this.universe;
    for (let i = k - 1; i >= 0; i -= 1) suffix[i] = and(suffix[i + 1]!, fragments[i]!);
    const base = prefix[k]!;
    const relaxed = (facet: Facet, also?: Facet): Bits => {
      if (also === undefined) {
        const i = FACETS.indexOf(facet);
        return and(prefix[i]!, suffix[i + 1]!);
      }
      const out = this.universe.slice();
      FACETS.forEach((f, i) => {
        if (f !== facet && f !== also) andInto(out, fragments[i]!);
      });
      return out;
    };

    const typeCounts = (
      facet: Facet,
      values: string[],
      selected: string[],
      mode: Match,
      kind: "type" | "subtype" | "keyword",
    ) => this.predictive(relaxed(facet), values, selected, mode, (v) => this.value(kind, v));

    const setTypeVocab = vocabulary.setTypes.map(([t]) => t).sort(byCaseFold);
    const out: Context = {
      resultCount: popcount(base),
      cardCount: this.cardsIn(base),
      cardTypeCounts: typeCounts(
        "card_types",
        vocabulary.cardTypes,
        q.cardTypes,
        q.cardTypeMode,
        "type",
      ),
      supertypeCounts: typeCounts(
        "supertypes",
        vocabulary.supertypes,
        q.supertypes,
        q.supertypeMode,
        "type",
      ),
      subtypeCounts: typeCounts(
        "subtypes",
        vocabulary.subtypes.map(([v]) => v),
        q.subtypes,
        q.subtypeMode,
        "subtype",
      ),
      keywordCounts: typeCounts(
        "keywords",
        vocabulary.keywords.map(([v]) => v),
        q.keywords,
        q.keywordMode,
        "keyword",
      ),
      colorCounts: this.colorCounts(
        relaxed("colors"),
        q.colorScope === "colors" ? this.colorsMask : this.identityMask,
        q.colors,
        q.colorMode,
        false,
      ),
      producesCounts: this.colorCounts(
        relaxed("produces"),
        this.producedMask,
        q.produces,
        q.producesMode,
        true,
      ),
      layoutCounts: this.codePredictive(
        relaxed("layouts"),
        this.layout,
        vocabulary.layouts.map(([l]) => l),
        q.layouts,
        q.layoutMode,
      ),
      rarityCounts: this.codePredictive(
        relaxed("rarities"),
        this.rarity,
        vocabulary.rarities,
        q.rarities,
        "any",
      ),
      setTypeCounts: this.codePredictive(
        relaxed("set_types"),
        this.setType,
        setTypeVocab,
        q.setTypes ?? [],
        "any",
      ),
      setCounts: this.codePredictive(
        relaxed("set_codes"),
        this.setCode,
        vocabulary.sets.map(([code]) => code),
        q.setCodes ?? [],
        "any",
      ),
      manaFeatureCounts: this.propertyCounts(
        relaxed("mana_features"),
        MANA_FEATURE_KEYS,
        q.manaFeatures,
        q.manaFeatureMode,
      ),
      specialPropertyCounts: this.propertyCounts(
        relaxed("special_properties"),
        SPECIAL_PROPERTY_KEYS,
        q.specialProperties,
        q.specialPropertyMode,
      ),
      statusPropertyCounts: this.propertyCounts(
        relaxed("status_properties"),
        STATUS_PROPERTY_KEYS,
        q.statusProperties,
        q.statusPropertyMode,
      ),
      contentCounts: this.codeCounts(relaxed("content"), this.content, CONTENT_KEYS),
      gameCounts: this.gameCounts(relaxed("games", "paper")),
      releaseYearCounts: nonZero(this.codeCounts(relaxed("released"), this.year, this.year.values)),
      numericRanges: { cmc: null, power: null, toughness: null, loyalty: null, defense: null },
      numericApplicability: { cmc: 0, power: 0, toughness: 0, loyalty: 0, defense: 0 },
      pipCounts: this.pipCounts(relaxed("pips"), q.pips, q.pipMin, q.pipMode),
      englishCount: 0,
      allLanguageCount: 0,
      playableCount: 0,
      formatCounts: {},
      formatStatusCounts: { playable: 0, banned: 0, restricted: 0 },
      gameChangerCounts: { any: 0, none: 0, only: 0 },
    };
    const legality = this.legalityCounts(relaxed("format"));
    const inFormat = (format: string, status: FormatStatus) =>
      this.legalitiesWith(format, status).reduce((n, has, i) => (has ? n + legality[i]! : n), 0);
    for (const [key] of vocabulary.formats) out.formatCounts[key] = inFormat(key, q.fmtStatus);
    if (q.fmt !== null)
      for (const status of FORMAT_STATUSES)
        out.formatStatusCounts[status] = inFormat(q.fmt, status);
    const anyChanger = relaxed("game_changers");
    this.gameChangers ??= this.makeFragment("game_changers", { ...q, gameChangers: "only" });
    const any = popcount(anyChanger);
    const only = popcount(and(anyChanger, this.gameChangers));
    out.gameChangerCounts = { any, none: any - only, only };
    for (const field of NUMBER_FIELDS) {
      const [bounds, applicable] = this.numeric(relaxed(field), field);
      out.numericRanges[field] = bounds;
      out.numericApplicability[field] = applicable;
    }
    const languages = relaxed("lang");
    out.allLanguageCount = popcount(languages);
    this.english ??= this.makeFragment("lang", { ...q, lang: "en" });
    out.englishCount = popcount(and(languages, this.english));
    this.playable ??= this.makeFragment("playable", { ...q, onlyPlayable: true });
    out.playableCount = popcount(and(relaxed("playable"), this.playable));
    return out;
  }

  /** Windows _predictive for a type, subtype or mechanic list. */
  private predictive(
    relaxed: Bits,
    vocabulary: string[],
    selected: string[],
    mode: Match,
    value: (v: string) => { cards: Int32Array; bits: Bits },
  ): Record<string, number> {
    const keys = [...new Set(vocabulary.filter(Boolean))];
    const allowed = new Set(keys);
    const sel = selected.filter((v) => allowed.has(v));
    const result: Record<string, number> = {};
    if (mode === "all") {
      const base = relaxed.slice();
      for (const v of sel) andInto(base, value(v).bits);
      for (const key of keys) result[key] = this.countCards(base, value(key).cards);
    } else if (mode === "none") {
      const noSel = relaxed.slice();
      for (const v of sel) andInto(noSel, this.not(value(v).bits));
      const total = popcount(noSel);
      for (const key of keys) result[key] = total - this.countCards(noSel, value(key).cards);
    } else {
      for (const key of keys) result[key] = this.countCards(relaxed, value(key).cards);
    }
    return result;
  }

  /** Windows _predictive for a value each printing has one of (layout, rarity, set type, set). */
  private codePredictive(
    relaxed: Bits,
    codes: Codes,
    vocabulary: string[],
    selected: string[],
    mode: string,
  ): Record<string, number> {
    const keys = [...new Set(vocabulary.filter(Boolean))];
    const allowed = new Set(keys);
    const sel = new Set(selected.filter((v) => allowed.has(v)).map((v) => codes.id(v) ?? -2));
    const result: Record<string, number> = {};
    if (mode === "none") {
      const counts = new Int32Array(codes.values.length);
      let total = 0;
      forEachBit(relaxed, (p) => {
        const code = codes.codes[p]!;
        if (sel.has(code)) return;
        total += 1;
        if (code >= 0) counts[code]! += 1;
      });
      for (const key of keys) {
        const id = codes.id(key);
        result[key] = total - (id === undefined ? 0 : counts[id]!);
      }
      return result;
    }
    // Any: each value's own printings (Layout offers Any and None only; the rest are Any).
    const counts = this.codeCounts(relaxed, codes, keys);
    for (const key of keys) result[key] = counts[key]!;
    return result;
  }

  private codeCounts(bits: Bits, codes: Codes, keys: readonly string[]): Record<string, number> {
    const counts = new Int32Array(codes.values.length);
    forEachBit(bits, (p) => {
      const code = codes.codes[p]!;
      if (code >= 0) counts[code]! += 1;
    });
    const result: Record<string, number> = {};
    for (const key of keys) {
      const id = codes.id(key);
      result[key] = id === undefined ? 0 : counts[id]!;
    }
    return result;
  }

  private gameCounts(bits: Bits): Record<string, number> {
    const counts = [0, 0, 0];
    forEachBit(bits, (p) => {
      const g = this.games[p]!;
      if (g & 1) counts[0]! += 1;
      if (g & 2) counts[1]! += 1;
      if (g & 4) counts[2]! += 1;
    });
    return { paper: counts[0]!, arena: counts[1]!, mtgo: counts[2]! };
  }

  private propertyCounts(
    relaxed: Bits,
    keys: readonly string[],
    selected: string[],
    mode: Match,
  ): Record<string, number> {
    const masks = keys.map((key) => PROPERTY_BIT[key]!);
    const sel = selected.filter((v) => keys.includes(v)).map((key) => PROPERTY_BIT[key]!);
    const counts = new Int32Array(keys.length);
    let total = 0;
    forEachBit(relaxed, (p) => {
      const has = this.properties[p]!;
      if (mode === "all" && !sel.every((m) => has & m)) return;
      if (mode === "none" && sel.some((m) => has & m)) return;
      total += 1;
      masks.forEach((m, i) => {
        if (has & m) counts[i]! += 1;
      });
    });
    const result: Record<string, number> = {};
    keys.forEach((key, i) => {
      result[key] = mode === "none" ? total - counts[i]! : counts[i]!;
    });
    return result;
  }

  /** Windows _color_counts: each colour added to what is picked. */
  private colorCounts(
    relaxed: Bits,
    masks: Uint8Array,
    selected: string[],
    mode: ColorMode,
    produced: boolean,
  ): Record<string, number> {
    const picked = selected.filter((c) => c in BIT);
    const counts = [0, 0, 0, 0, 0, 0];
    const members = produced ? WUBRGC : WUBRG;
    const targets = COLOR_CHOICES.map((candidate) => {
      const target = new Set([...picked, candidate]);
      const onlyC = !produced && target.size === 1 && target.has("C");
      const real = maskOf([...target].filter((c) => c !== "C" || produced));
      return { onlyC, real, has: candidate === "C" && !produced ? 0 : BIT[candidate]! };
    });
    forEachBit(relaxed, (p) => {
      const mask = masks[p]!;
      targets.forEach((t, i) => {
        let match: boolean;
        if (t.onlyC) match = mask === 0;
        else if (mode === "includes") match = (mask & t.real) === t.real;
        else if (mode === "exact") match = (mask & members) === (t.real & members);
        else match = (mask & members & ~t.real) === 0 && (!produced || mask !== 0);
        if (match && mode === "within") match = t.has === 0 ? mask === 0 : (mask & t.has) !== 0;
        if (match) counts[i]! += 1;
      });
    });
    return Object.fromEntries(COLOR_CHOICES.map((c, i) => [c, counts[i]!]));
  }

  /** Windows _predict_pips: each colour added to what is picked, at the Minimum. */
  private pipCounts(
    relaxed: Bits,
    selected: string[],
    minimum: number | null,
    mode: Match,
  ): Record<string, number> {
    const picked = maskOf(selected.map((c) => c.toUpperCase()).filter((c) => c in BIT));
    const threshold = pipThreshold(minimum);
    const counts = [0, 0, 0, 0, 0, 0];
    forEachBit(relaxed, (p) => {
      const c = this.cardOf[p]!;
      const shown = this.pipShown[c]!;
      COLOR_CHOICES.forEach((candidate, i) => {
        const bit = BIT[candidate]!;
        const wanted = picked | bit;
        if (mode === "none") {
          if ((wanted & shown) === 0) counts[i]! += 1;
          return;
        }
        let counted: number;
        if (mode === "any") {
          // Measured alone: a picked colour's symbols cannot help the candidate reach the Minimum.
          if ((shown & bit) === 0) return;
          counted = bit;
        } else {
          if ((wanted & shown) !== wanted) return;
          counted = wanted;
        }
        if (threshold > 1) {
          let n = 0;
          for (let k = this.symbolStart[c]!; k < this.symbolStart[c + 1]!; k += 1)
            if (this.symbols[k]! & counted) n += 1;
          if (n < threshold) return;
        }
        counts[i]! += 1;
      });
    });
    return Object.fromEntries(COLOR_CHOICES.map((c, i) => [c, counts[i]!]));
  }

  /** The range a number filter can still find, and how many printings have the number. */
  private numeric(relaxed: Bits, field: NumberField): [[number, number] | null, number] {
    const cards = this.file.cards;
    const front = this.stats[field];
    const back = field === "cmc" ? null : this.backStats[field];
    let low = Infinity;
    let high = -Infinity;
    let applicable = 0;
    forEachBit(relaxed, (p) => {
      const c = this.cardOf[p]!;
      const a = front[c]!;
      const b = back === null ? NaN : back[c]!;
      if (!Number.isNaN(a)) {
        low = Math.min(low, a);
        high = Math.max(high, a);
      }
      if (!Number.isNaN(b)) {
        low = Math.min(low, b);
        high = Math.max(high, b);
      }
      if (field === "cmc" ? cards.hasManaCost[c] === 1 : !Number.isNaN(a) || !Number.isNaN(b))
        applicable += 1;
    });
    return [low === Infinity ? null : [low, high], applicable];
  }

  // -- the word lists (Windows taxonomy.py) ------------------------------------------

  private scopeBits(scope: Scope): Bits {
    const allowed = new Set(scope.contentTypes.map(caseFold));
    const asked = new Set(scope.games.map(caseFold));
    const platforms = GAME_KEYS.filter((g) => asked.has(g));
    const mask =
      platforms.length > 0 && platforms.length < 3
        ? platforms.reduce((m, g) => m | GAME_BIT[g]!, 0)
        : scope.paperOnly
          ? GAME_BIT.paper!
          : 0;
    return this.bitsWhere(
      (p) =>
        allowed.has(this.content.values[this.content.codes[p]!]!) &&
        (mask === 0 || (this.games[p]! & mask) !== 0),
    );
  }

  /** The choices each list offers in this search's scope. */
  vocabulary(scope: Scope): Vocabulary {
    const asked = new Set(scope.games.map(caseFold));
    const platforms = GAME_KEYS.filter((g) => asked.has(g));
    const setTypes =
      scope.setTypes && scope.setTypes.length > 0
        ? sortedUnique(scope.setTypes.filter(Boolean))
        : null;
    const key = JSON.stringify([
      [...scope.contentTypes].sort(),
      platforms.length > 0 && platforms.length < 3 ? platforms : scope.paperOnly,
      setTypes,
    ]);
    const cached = this.vocabularyCache.get(key);
    if (cached) return cached;
    const made = this.makeVocabulary(scope, setTypes);
    this.vocabularyCache.set(key, made);
    return made;
  }

  private makeVocabulary(scope: Scope, setTypes: string[] | null): Vocabulary {
    const file = this.file;
    const cards = file.cards;
    const inScope = this.scopeBits(scope);
    const cardIn = new Uint8Array(cards.name.length);
    forEachBit(inScope, (p) => {
      cardIn[this.cardOf[p]!] = 1;
    });
    const present = (value: { cards: Int32Array }) => value.cards.some((c) => cardIn[c] === 1);

    const cardTypes = cleanCatalog(file.catalogs["card-types"]).filter((v) =>
      present(this.value("type", v)),
    );
    const supertypes: string[] = [];
    for (const candidate of cleanCatalog(file.catalogs[SUPERTYPES_CATALOG], true)) {
      const match = this.value("type", candidate).cards.find((c) => cardIn[c] === 1);
      if (match !== undefined)
        supertypes.push(observedLeftPhrase(cards.typeLine[match]!, candidate) ?? candidate);
    }

    // Subtypes: Scryfall's catalogs, kept when a scoped type line holds one (Windows subtype_catalog).
    const candidates = this.subtypeCandidates();
    const presence = this.subtypePresenceByCard(candidates);
    const observed = new Set<string>();
    for (let c = 0; c < cards.name.length; c += 1)
      if (cardIn[c]) for (const key of presence[c]!) observed.add(key);
    const subtypes: [string, string][] = [...observed]
      .map((key): [string, string] => {
        const entry = candidates.get(key)!;
        return [entry.value, [...entry.categories].sort(binary).join(" / ")];
      })
      .sort((a, b) => byCaseFold(a[1], b[1]) || byCaseFold(a[0], b[0]));

    const mechanics = new Map<string, [string, string]>();
    for (const [catalog, label] of MECHANIC_AUTHORITIES) {
      for (const value of cleanCatalog(file.catalogs[catalog])) {
        if (!mechanics.has(typeKey(value))) mechanics.set(typeKey(value), [value, label]);
      }
    }
    const seenKeywords = new Set<string>();
    for (let c = 0; c < cards.name.length; c += 1) {
      if (cardIn[c])
        for (const keyword of cards.keywords[c]!) if (keyword) seenKeywords.add(typeKey(keyword));
    }
    const keywords = [...seenKeywords]
      .filter((key) => mechanics.has(key))
      .map((key) => mechanics.get(key)!)
      .sort((a, b) => byCaseFold(a[1], b[1]) || byCaseFold(a[0], b[0]));

    const layoutCounts = new Map<string, number>();
    const rarities = new Set<string>();
    const years = new Set<string>();
    const typeSets = new Map<string, Set<string>>();
    const sets = new Map<string, { name: string | null; latest: string | null }>();
    const allowedTypes = setTypes === null ? null : new Set(setTypes);
    forEachBit(inScope, (p) => {
      const c = this.cardOf[p]!;
      const s = this.setOf[p]!;
      const layout = cards.layout[c];
      if (layout) layoutCounts.set(layout, (layoutCounts.get(layout) ?? 0) + 1);
      const rarity = file.printings.rarity[p];
      if (rarity) rarities.add(rarity);
      const released = file.printings.released[p];
      if (released && released.length >= 4 && /^\d+$/.test(released.slice(0, 4)))
        years.add(released.slice(0, 4));
      const code = file.sets.code[s]!;
      const type = file.sets.type[s];
      if (type) {
        let codes = typeSets.get(type);
        if (codes === undefined) typeSets.set(type, (codes = new Set()));
        codes.add(code);
      }
      if (allowedTypes === null || (type && allowedTypes.has(type))) {
        const entry = sets.get(code);
        if (entry === undefined)
          sets.set(code, { name: file.sets.name[s] ?? null, latest: released ?? null });
        else if (released && (entry.latest === null || released > entry.latest)) {
          entry.latest = released;
          entry.name = file.sets.name[s] ?? entry.name;
        }
      }
    });
    const layouts = [...layoutCounts].sort((a, b) => b[1] - a[1] || binary(a[0], b[0]));
    const vocabulary: Vocabulary = {
      cardTypes,
      supertypes,
      subtypes,
      keywords,
      layouts,
      equivalentLayouts: [],
      rarities: [
        ...RARITIES.filter((r) => rarities.has(r)),
        ...[...rarities].filter((r) => !RARITIES.includes(r)).sort(byCaseFold),
      ],
      releaseYears: [...years].sort(binary).reverse(),
      setTypes: [...typeSets]
        .map(([t, codes]): [string, number] => [t, codes.size])
        .sort((a, b) => b[1] - a[1] || binary(a[0], b[0])),
      sets: [...sets]
        .sort(
          ([, a], [, b]) =>
            // MAX(released_at) DESC (no date last), then set_name (no name first).
            (a.latest === b.latest
              ? 0
              : a.latest === null
                ? 1
                : b.latest === null
                  ? -1
                  : binary(b.latest, a.latest)) ||
            (a.name === b.name
              ? 0
              : a.name === null
                ? -1
                : b.name === null
                  ? 1
                  : binary(a.name, b.name)),
        )
        .map(([code, entry]): [string, string] => [code, entry.name || code]),
      formats: this.formatsIn(inScope),
    };
    vocabulary.equivalentLayouts = this.equivalentLayouts(vocabulary, inScope);
    return vocabulary;
  }

  private formatsIn(inScope: Bits): [string, string][] {
    const counts = this.legalityCounts(inScope);
    return this.formats.filter(([key]) =>
      this.legalitiesWith(key, "playable").some((has, i) => has && counts[i]! > 0),
    );
  }

  /** Every subtype catalog value by its key, with the categories that name it. */
  private subtypeCandidates(): Map<string, { value: string; categories: Set<string> }> {
    const candidates = new Map<string, { value: string; categories: Set<string> }>();
    for (const [catalog, category] of SUBTYPE_AUTHORITIES) {
      for (const value of cleanCatalog(this.file.catalogs[catalog])) {
        const key = pySplit(typeKey(value)).join(" ");
        if (!key) continue;
        let entry = candidates.get(key);
        if (entry === undefined) candidates.set(key, (entry = { value, categories: new Set() }));
        entry.categories.add(category);
      }
    }
    return candidates;
  }

  /**
   * The catalog subtypes each card's type line holds, as the Windows app's
   * pattern finds them: the longest value first at each place, bounded by
   * anything but a word character or "-" (so "Urza" is found in "Urza's").
   */
  private subtypePresenceByCard(candidates: Map<string, unknown>): string[][] {
    if (this.subtypePresence) return this.subtypePresence;
    const byFirst = new Map<string, string[]>();
    for (const key of [...candidates.keys()].sort((a, b) => b.length - a.length || binary(a, b))) {
      const list = byFirst.get(key[0]!);
      if (list) list.push(key);
      else byFirst.set(key[0]!, [key]);
    }
    const boundary = (ch: string | undefined) =>
      ch === undefined || (ch !== "-" && !WORD_CHAR.test(ch));
    const byText = new Map<string, string[]>();
    const found = (text: string): string[] => {
      const known = byText.get(text);
      if (known) return known;
      const out: string[] = [];
      let i = 0;
      while (i < text.length) {
        let matched = 0;
        if (boundary(text[i - 1])) {
          for (const key of byFirst.get(text[i]!) ?? []) {
            if (text.startsWith(key, i) && boundary(text[i + key.length])) {
              out.push(key);
              matched = key.length;
              break;
            }
          }
        }
        i += matched || 1;
      }
      byText.set(text, out);
      return out;
    };
    this.subtypePresence = this.subtypeTexts.map((texts) => texts.flatMap(found));
    return this.subtypePresence;
  }

  /** Layouts whose printings are exactly a same-named type's, subtype's or mechanic's (Windows equivalent_layouts). */
  private equivalentLayouts(vocabulary: Vocabulary, inScope: Bits): string[] {
    const normalize = (value: string) => pySplit(caseFold(value.replaceAll("_", " "))).join(" ");
    const canonical = new Map<string, [string, "type" | "subtype" | "keyword"][]>();
    const add = (value: string, kind: "type" | "subtype" | "keyword") => {
      const key = normalize(value);
      if (!key) return;
      const list = canonical.get(key);
      if (list) list.push([value, kind]);
      else canonical.set(key, [[value, kind]]);
    };
    for (const value of vocabulary.cardTypes) add(value, "type");
    for (const value of vocabulary.supertypes) add(value, "type");
    for (const [value] of vocabulary.subtypes) add(value, "subtype");
    for (const [value] of vocabulary.keywords) add(value, "keyword");
    const cards = this.file.cards;
    const equivalent: string[] = [];
    for (const [layout] of vocabulary.layouts) {
      for (const [value, kind] of canonical.get(normalize(layout)) ?? []) {
        let has: (c: number) => boolean;
        if (kind === "keyword") {
          const wanted = asciiLower(value);
          has = (c) => cards.keywords[c]!.some((k) => asciiLower(k) === wanted);
        } else {
          const set = new Set(this.value(kind, value).cards);
          has = (c) => set.has(c);
        }
        let differs = false;
        forEachBit(inScope, (p) => {
          if (differs) return;
          const c = this.cardOf[p]!;
          if (((cards.layout[c] ?? "") === layout) !== has(c)) differs = true;
        });
        if (!differs) {
          equivalent.push(layout);
          break;
        }
      }
    }
    return equivalent.sort(byCaseFold);
  }

  // -- Card Name suggestions (Windows name_suggestions) -------------------------------

  /** Names that start with what is typed, then (from three letters) names holding it anywhere. */
  suggestions(query: string, limit = 20): string[] {
    const typed = query.trim();
    if (!typed) return [];
    const cards = this.file.cards;
    const needle = foldSearchText(typed);
    const prefix = new Set<string>();
    const contains = new Set<string>();
    for (let c = 0; c < cards.name.length; c += 1) {
      if (cards.kind[c] === "art") continue;
      const folded = cards.nameSearch[c]!;
      if (folded.startsWith(needle)) prefix.add(cards.name[c]!);
      else if (typed.length >= 3 && folded.includes(needle)) contains.add(cards.name[c]!);
    }
    const nocase = (a: string, b: string) => binary(asciiLower(a), asciiLower(b));
    const names = [...prefix].sort(nocase).slice(0, limit);
    if (typed.length >= 3 && names.length < limit) {
      const length = (s: string) => [...s].length;
      names.push(
        ...[...contains]
          .sort((a, b) => length(a) - length(b) || nocase(a, b))
          .slice(0, limit - names.length),
      );
    }
    return names;
  }

  // -- Spec 0277: the deck stats' facts -------------------------------------------

  private byName: Map<string, number> | null = null;

  /**
   * Each name's card file facts (null: not in the file), for the deck stats:
   * the name as the deck holds it, case aside, or a two-faced card's front.
   */
  facts(names: string[]): (CardFacts | null)[] {
    const cards = this.file.cards;
    if (!this.byName) {
      const byName = new Map<string, number>();
      for (let c = 0; c < cards.name.length; c += 1) {
        if (cards.kind[c] === "art") continue;
        const name = cards.name[c]!.toLowerCase();
        if (!byName.has(name)) byName.set(name, c);
      }
      for (let c = 0; c < cards.name.length; c += 1) {
        const front = cards.name[c]!.split(" // ")[0]!.toLowerCase();
        if (cards.kind[c] !== "art" && !byName.has(front)) byName.set(front, c);
      }
      this.byName = byName;
    }
    return names.map((name) => {
      const c = this.byName!.get(name.toLowerCase());
      if (c === undefined) return null;
      return {
        name: cards.name[c]!,
        typeLine: cards.typeLine[c]!,
        manaCost: cards.manaCost[c]!,
        cmc: cards.cmc[c]!,
        identity: cards.identity[c]!,
        produced: cards.produced[c]!,
      };
    });
  }

  /** One printing for a result list (spec 0274: what Pictures and List show of it). */
  printing(p: number): PagePrinting {
    const c = this.cardOf[p]!;
    const cards = this.file.cards;
    const set = this.setOf[p]!;
    return {
      id: this.file.printings.id[p]!,
      name: cards.name[c]!,
      set: this.file.sets.code[set]!,
      setName: this.file.sets.name[set] ?? null,
      number: this.file.printings.number[p]!,
      year: (this.file.printings.released[p] ?? "").slice(0, 4),
      playable: cards.playable[c] === 1,
      manaCost: combinedManaCost(cards.manaCost[c]!, cards.backManaCost[c]!),
      typeLine: cards.typeLine[c]!,
      foldedRules: cards.oracleText[c]!,
      cmc: cards.cmc[c] ?? 0,
      colors: [..."WUBRG"].filter((_, i) => this.colorsMask[p]! & (1 << i)).join(""),
      keywords: cards.keywords[c]!.filter(Boolean),
      power: cards.power[c] ?? null,
      toughness: cards.toughness[c] ?? null,
      rarity: this.file.printings.rarity[p] ?? null,
      layout: cards.layout[c] ?? null,
    };
  }

  /**
   * Spec 0274 -- List sorted by a heading, as the Windows app's table sorts
   * (mtgdb/search/results.py table_sort_key): by the column, then the name;
   * equal rows keep the results' own order, either way round. Spec 0286: every
   * column, and Rarity from common to mythic (Canvas 86).
   */
  sorted(results: Int32Array, column: ColumnKey, descending: boolean): Int32Array {
    const cards = this.file.cards;
    const keyOf = (p: number): (number | string)[] => {
      const c = this.cardOf[p]!;
      const name = caseFold(cards.name[c]!);
      switch (column) {
        case "cost":
          return [cards.cmc[c] ?? 0, name];
        case "power":
        case "toughness": {
          const raw = cards[column][c] ?? null;
          return raw !== null && PY_FLOAT.test(raw)
            ? [0, Number(raw), name]
            : [1, caseFold(raw ?? ""), name];
        }
        case "type":
          return [caseFold(cards.typeLine[c]!), name];
        case "rarity":
          return [rarityRank(this.file.printings.rarity[p] ?? null), name];
        case "cmc":
          return [cards.cmc[c] ?? 0, name];
        case "year":
          return [this.file.printings.released[p] ?? "", name];
        case "set":
          return [this.file.sets.code[this.setOf[p]!]!, name];
        case "ability":
          return [caseFold(cards.keywords[c]!.join(", ")), name];
        case "rules":
          return [cards.oracleText[c]!, name];
        case "colors": {
          const mask = this.colorsMask[p]!;
          return [[1, 2, 4, 8, 16].filter((bit) => mask & bit).length, mask, name];
        }
        default:
          return [name, name];
      }
    };
    const keys = new Map<number, (number | string)[]>();
    for (const p of results) keys.set(p, keyOf(p));
    const compare = (a: number, b: number) => {
      const x = keys.get(a)!;
      const y = keys.get(b)!;
      for (let i = 0; i < x.length; i += 1) {
        const order =
          typeof x[i] === "number" && typeof y[i] === "number"
            ? (x[i] as number) - (y[i] as number)
            : binary(String(x[i]), String(y[i]));
        if (order !== 0) return order;
      }
      return 0;
    };
    return Int32Array.from(
      [...results].sort((a, b) => (descending ? compare(b, a) : compare(a, b))),
    );
  }
}

/** What Python's float() reads as a number (a printed "*" or "1+*" is not one). */
const PY_FLOAT = /^\s*[-+]?(\d+(\.\d*)?|\.\d+)\s*$/;

/** One printing as Pictures and List show it. */
/** Spec 0277 -- what the deck stats read of a card: masks are COLOR_BITS (W 1, U 2, B 4, R 8, G 16, C 32). */
export interface CardFacts {
  name: string;
  typeLine: string;
  manaCost: string;
  cmc: number;
  identity: number;
  produced: number;
}

export interface PagePrinting {
  id: string;
  name: string;
  set: string;
  setName: string | null;
  number: string;
  year: string;
  playable: boolean;
  manaCost: string;
  typeLine: string;
  /** The rules text as the file holds it: folded for searching, never shown. */
  foldedRules: string;
  cmc: number;
  /** Of either face, as letters in WUBRG order. */
  colors: string;
  keywords: string[];
  power: string | null;
  toughness: string | null;
  rarity: string | null;
  layout: string | null;
}

type Match = Criteria["textMode"];
type ColorMode = Criteria["colorMode"];

function containsRun(sequence: string[], key: string[]): boolean {
  for (let j = 0; j + key.length <= sequence.length; j += 1) {
    let all = true;
    for (let k = 0; k < key.length; k += 1) {
      if (sequence[j + k] !== key[k]) {
        all = false;
        break;
      }
    }
    if (all) return true;
  }
  return false;
}

/** The Oracle casing of a left-side phrase (Windows _observed_left_phrase). */
function observedLeftPhrase(typeLine: string, candidate: string): string | null {
  const target = pySplit(typeKey(candidate));
  if (target.length === 0) return null;
  for (const [left, right] of typeLineFaces(typeLine)) {
    const [words] = semanticFaceParts(left, right);
    const keys = words.map(typeKey);
    for (let i = 0; i + target.length <= keys.length; i += 1) {
      if (target.every((t, k) => keys[i + k] === t))
        return words.slice(i, i + target.length).join(" ");
    }
  }
  return null;
}

function maskOf(colors: readonly string[]): number {
  return colors.reduce((mask, c) => mask | (BIT[c] ?? 0), 0);
}

/** Windows _color_set: includes / exact / within over a colour mask. */
function colorSet(mask: number, want: number, mode: ColorMode, members: number): boolean {
  if (mode === "includes") return (mask & want) === want;
  if (mode === "exact") return (mask & members) === (want & members);
  return (mask & members & ~want) === 0;
}

function pad4(year: number): string {
  return String(year).padStart(4, "0");
}

function nonZero(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}

function range(q: Criteria, field: NumberField): [number | null, number | null] {
  switch (field) {
    case "cmc":
      return [q.cmcMin, q.cmcMax];
    case "power":
      return [q.powerMin, q.powerMax];
    case "toughness":
      return [q.toughnessMin, q.toughnessMax];
    case "loyalty":
      return [q.loyaltyMin, q.loyaltyMax];
    case "defense":
      return [q.defenseMin, q.defenseMax];
  }
}

/** The criteria one filter reads: its bitset is made again only when they change. */
function fragmentKey(facet: Facet, q: Criteria): unknown {
  switch (facet) {
    case "free_text":
      return [q.name, q.names, q.text, q.textMode];
    case "content":
      return q.contentTypes;
    case "card_types":
      return [q.cardTypes, q.cardTypeMode];
    case "supertypes":
      return [q.supertypes, q.supertypeMode];
    case "subtypes":
      return [q.subtypes, q.subtypeMode];
    case "keywords":
      return [q.keywords, q.keywordMode];
    case "colors":
      return [q.colors, q.colorMode, q.colorScope];
    case "produces":
      return [q.produces, q.producesMode];
    case "mana_features":
      return [q.manaFeatures, q.manaFeatureMode];
    case "special_properties":
      return [q.specialProperties, q.specialPropertyMode];
    case "status_properties":
      return [q.statusProperties, q.statusPropertyMode];
    case "layouts":
      return [q.layouts, q.layoutMode];
    case "released":
      return [q.releasedFrom, q.releasedTo];
    case "games":
      return q.games;
    case "paper":
      return q.paperOnly;
    case "rarities":
      return q.rarities;
    case "set_types":
      return q.setTypes;
    case "set_codes":
      return q.setCodes;
    case "lang":
      return q.lang;
    case "pips":
      return [q.pips, q.pipMin, q.pipMode];
    case "playable":
      return q.onlyPlayable;
    case "format":
      return [q.fmt, q.fmtStatus];
    case "game_changers":
      return q.gameChangers;
    default:
      return range(q, facet);
  }
}
