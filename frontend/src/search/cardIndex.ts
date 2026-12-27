// The card search's data, built once from the search file (spec 0273): every
// printing's and card's own columns, and each type, subtype and mechanic's cards.

import type { Bits } from "./bits";
import { EVERY_COLOUR, FIVE_COLOURS, PROPERTY_BIT, STATUS_LETTERS, TRAIT } from "./choices";
import {
  caseFold,
  castReal,
  combinedManaCost,
  globNumeric,
  pySplit,
  symbolColors,
  typeKey,
  typeLineSearchParts,
} from "./semantics";
import type { FormatStatus, NumberField, SearchFile } from "./types";

/** What a word list's value is. */
export type ValueKind = "type" | "subtype" | "keyword";

/** A code per printing for a short list of values. */
export class Codes {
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

export class CardIndex {
  readonly file: SearchFile;
  /** Printings, and words of 32 printings. */
  readonly n: number;
  /** Spec 0287 -- [key, name] of every format, the well-known ones first. */
  readonly formats: [string, string][];
  readonly words: number;
  readonly universe: Bits;
  readonly cardOf: Int32Array;
  readonly setOf: Int32Array;
  /** Each card's printings. */
  readonly cardStart: Int32Array;
  readonly cardPrintings: Int32Array;

  readonly rarity: Codes;
  readonly year: Codes;
  readonly lang: Codes;
  readonly layout: Codes;
  readonly setType: Codes;
  readonly setCode: Codes;
  readonly content: Codes;
  readonly games: Uint8Array;
  /** Property keys (PROPERTY_BIT) per printing. */
  readonly properties: Uint16Array;
  /** Colour masks per printing: every face's colours, identity, mana produced. */
  readonly colorsMask: Uint8Array;
  readonly identityMask: Uint8Array;
  readonly producedMask: Uint8Array;

  /** Per card: the stat the number filters read (NaN: none) for the front and back face. */
  readonly stats: Record<NumberField, Float64Array>;
  readonly backStats: Record<"power" | "toughness" | "loyalty" | "defense", Float64Array>;
  /** Per card: colours its cost's symbols show, and each symbol's colours. */
  readonly pipShown: Uint8Array;
  readonly symbolStart: Int32Array;
  readonly symbols: Uint8Array;

  /** Type-line words: left-side word keys and subtype words, by card. */
  private readonly leftWords: string[][][] = [];
  private readonly subtypeWords: string[][][] = [];
  readonly subtypeTexts: string[][] = [];
  private readonly leftIndex = new Map<string, number[]>();
  private readonly subtypeIndex = new Map<string, number[]>();
  private readonly keywordIndex = new Map<string, number[]>();

  private readonly valueCards = new Map<string, Int32Array>();
  private readonly valueBits = new Map<string, Bits>();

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
      this.colorsMask[p] = (cards.colors[c]! | (cards.backColors[c] ?? 0)) & FIVE_COLOURS;
      this.identityMask[p] = cards.identity[c]! & FIVE_COLOURS;
      this.producedMask[p] = cards.produced[c]! & EVERY_COLOUR;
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

  bitsOfCards(cards: Iterable<number>): Bits {
    const bits = new Uint32Array(this.words);
    for (const c of cards) {
      for (let k = this.cardStart[c]!; k < this.cardStart[c + 1]!; k += 1) {
        const p = this.cardPrintings[k]!;
        bits[p >>> 5]! |= 1 << (p & 31);
      }
    }
    return bits;
  }

  bitsWhere(test: (p: number) => boolean): Bits {
    const bits = new Uint32Array(this.words);
    for (let p = 0; p < this.n; p += 1) if (test(p)) bits[p >>> 5]! |= 1 << (p & 31);
    return bits;
  }

  bitsOfCardTest(test: (c: number) => boolean): Bits {
    const nCards = this.file.cards.name.length;
    const cards: number[] = [];
    for (let c = 0; c < nCards; c += 1) if (test(c)) cards.push(c);
    return this.bitsOfCards(cards);
  }

  /** A type, subtype or mechanic's printings, made when it is picked (Windows _type_bitset / _subtype_bitset / keyword). */
  printingsOf(kind: ValueKind, value: string): Bits {
    const cacheKey = `${kind}\u0000${value}`;
    let bits = this.valueBits.get(cacheKey);
    if (!bits) this.valueBits.set(cacheKey, (bits = this.bitsOfCards(this.cardsOf(kind, value))));
    return bits;
  }

  /** A type, subtype or mechanic's cards. */
  cardsOf(kind: ValueKind, value: string): Int32Array {
    const cacheKey = `${kind}\u0000${value}`;
    const cached = this.valueCards.get(cacheKey);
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
    const found = Int32Array.from(cards);
    this.valueCards.set(cacheKey, found);
    return found;
  }

  /** How many printings in [bits] the value's cards have. */
  countCards(bits: Bits, cards: Int32Array): number {
    let n = 0;
    for (const c of cards) {
      for (let k = this.cardStart[c]!; k < this.cardStart[c + 1]!; k += 1) {
        const p = this.cardPrintings[k]!;
        if (bits[p >>> 5]! & (1 << (p & 31))) n += 1;
      }
    }
    return n;
  }

  not(bits: Bits): Bits {
    const out = new Uint32Array(this.words);
    for (let w = 0; w < this.words; w += 1) out[w] = this.universe[w]! & ~bits[w]!;
    return out;
  }

  /** Which of the file's sets of statuses give [format] this status. */
  legalitiesWith(format: string, status: FormatStatus): boolean[] {
    const at = this.file.formats.key.indexOf(format);
    return this.file.legalities.map((letters) =>
      STATUS_LETTERS[status].includes(letters[at] ?? "-"),
    );
  }

  private cardKeys: Int32Array | null = null;

  /** Each of the file's cards by number, the ones Scryfall has as one card (their oracle id) by the same. */
  keys(): Int32Array {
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
}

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
