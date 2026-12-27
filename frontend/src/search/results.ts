// What a search finds: its results in order, a printing's own row, the Card
// Name suggestions, and the deck stats' facts.

import { forEachBit } from "./bits";
import type { CardIndex } from "./cardIndex";
import { rarityRank, type ColumnKey } from "./columns";
import type { Filters } from "./filters";
import {
  asciiLower,
  binary,
  caseFold,
  castInteger,
  combinedManaCost,
  foldSearchText,
} from "./semantics";
import type { CardFacts, Criteria, PagePrinting } from "./types";

export class Results {
  constructor(
    private readonly index: CardIndex,
    private readonly filters: Filters,
  ) {}

  /**
   * The results in the Windows app's order: by name, ASCII case ignored (the
   * file's order); with exactly one set picked, by collector number. [cards]:
   * one printing per card (Pictures), else every printing (List).
   */
  results(q: Criteria, cards = false): Int32Array {
    const found: number[] = [];
    forEachBit(this.filters.filter(q), (p) => found.push(p));
    const chosen = q.setCodes === null ? null : new Set(q.setCodes.filter(Boolean));
    if (chosen !== null && chosen.size === 1) {
      const numbers = this.index.file.printings.number;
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
    const { cardOf } = this.index;
    const keys = this.index.keys();
    const seen = new Uint8Array(keys.length);
    const one: number[] = [];
    for (const p of found) {
      const key = keys[cardOf[p]!]!;
      if (seen[key] === 0) one.push(p);
      seen[key] = 1;
    }
    return Int32Array.from(one);
  }

  // -- Card Name suggestions (Windows name_suggestions) -------------------------------

  /** Names that start with what is typed, then (from three letters) names holding it anywhere. */
  suggestions(query: string, limit = 20): string[] {
    const typed = query.trim();
    if (!typed) return [];
    const cards = this.index.file.cards;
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
    const cards = this.index.file.cards;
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
    const { file, cardOf, setOf, colorsMask } = this.index;
    const c = cardOf[p]!;
    const cards = file.cards;
    const set = setOf[p]!;
    return {
      id: file.printings.id[p]!,
      name: cards.name[c]!,
      set: file.sets.code[set]!,
      setName: file.sets.name[set] ?? null,
      number: file.printings.number[p]!,
      year: (file.printings.released[p] ?? "").slice(0, 4),
      playable: cards.playable[c] === 1,
      manaCost: combinedManaCost(cards.manaCost[c]!, cards.backManaCost[c]!),
      typeLine: cards.typeLine[c]!,
      foldedRules: cards.oracleText[c]!,
      cmc: cards.cmc[c] ?? 0,
      colors: [..."WUBRG"].filter((_, i) => colorsMask[p]! & (1 << i)).join(""),
      keywords: cards.keywords[c]!.filter(Boolean),
      power: cards.power[c] ?? null,
      toughness: cards.toughness[c] ?? null,
      rarity: file.printings.rarity[p] ?? null,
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
    const { file, cardOf, setOf, colorsMask } = this.index;
    const cards = file.cards;
    const keyOf = (p: number): (number | string)[] => {
      const c = cardOf[p]!;
      const name = caseFold(cards.name[c]!);
      switch (column) {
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
          return [rarityRank(file.printings.rarity[p] ?? null), name];
        case "cost":
        case "cmc":
          return [cards.cmc[c] ?? 0, name];
        case "year":
          return [file.printings.released[p] ?? "", name];
        case "set":
          return [file.sets.code[setOf[p]!]!, name];
        case "ability":
          return [caseFold(cards.keywords[c]!.join(", ")), name];
        case "rules":
          return [cards.oracleText[c]!, name];
        case "colors": {
          const mask = colorsMask[p]!;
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
