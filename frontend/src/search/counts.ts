// The live counts: for every choice, how many picking it would leave (Windows
// FacetIndex.context_counts; spec 0273).

import { and, andInto, forEachBit, popcount, type Bits } from "./bits";
import type { CardIndex, Codes } from "./cardIndex";
import {
  COLOR_CHOICES,
  CONTENT_KEYS,
  EVERY_COLOUR,
  FIVE_COLOURS,
  FORMAT_STATUSES,
  GAME_KEYS,
  MANA_FEATURE_KEYS,
  NUMBER_FIELDS,
  PROPERTY_BIT,
  SPECIAL_PROPERTY_KEYS,
  STATUS_PROPERTY_KEYS,
  byColour,
  maskOf,
} from "./choices";
import type { Counting } from "./counting";
import { FACETS, type Facet, type Filters } from "./filters";
import { COLOR_BITS, byCaseFold, pipThreshold } from "./semantics";
import type { ColorMatch, Context, Criteria, FormatStatus, Match, NumberField } from "./types";
import type { WordLists } from "./wordLists";

export class Counts {
  private english: Bits | null = null;
  private playable: Bits | null = null;
  private gameChangers: Bits | null = null;

  constructor(
    private readonly index: CardIndex,
    private readonly filters: Filters,
    private readonly counting: Counting,
    private readonly lists: WordLists,
  ) {}

  /** Spec 0292 -- how many cards, or printings, [q] finds. */
  count(q: Criteria, cards: boolean): number {
    return this.counting.size(this.filters.filter(q), cards);
  }

  /** The live counts (Windows FacetIndex.context_counts): of cards, or of printings. */
  context(q: Criteria, cards = false): Context {
    const vocabulary = this.lists.vocabulary(q);
    const fragments = this.filters.fragments(q);
    const k = fragments.length;
    const prefix: Bits[] = [this.index.universe];
    for (let i = 0; i < k; i += 1) prefix.push(and(prefix[i]!, fragments[i]!));
    const suffix: Bits[] = new Array<Bits>(k + 1);
    suffix[k] = this.index.universe;
    for (let i = k - 1; i >= 0; i -= 1) suffix[i] = and(suffix[i + 1]!, fragments[i]!);
    const base = prefix[k]!;
    const relaxed = (facet: Facet, also?: Facet): Bits => {
      if (also === undefined) {
        const i = FACETS.indexOf(facet);
        return fragments[i] === this.index.universe ? base : and(prefix[i]!, suffix[i + 1]!);
      }
      const out = this.index.universe.slice();
      FACETS.forEach((f, i) => {
        if (f !== facet && f !== also) andInto(out, fragments[i]!);
      });
      return out;
    };
    /** For what a card's printings share. */
    const ofCards = (facet: Facet): Bits =>
      cards ? this.counting.onePrinting(relaxed(facet)) : relaxed(facet);

    const typeCounts = (
      facet: Facet,
      values: string[],
      selected: string[],
      mode: Match,
      kind: "type" | "subtype" | "keyword",
    ) =>
      this.predictive(relaxed(facet), cards, values, selected, mode, (v) =>
        this.index.value(kind, v),
      );

    const setTypeVocab = vocabulary.setTypes.map(([t]) => t).sort(byCaseFold);
    const out: Context = {
      resultCount: popcount(base),
      cardCount: this.counting.size(base, true),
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
        ofCards("colors"),
        cards,
        q.colorScope === "colors" ? this.index.colorsMask : this.index.identityMask,
        q.colors,
        q.colorMode,
        false,
      ),
      producesCounts: this.colorCounts(
        ofCards("produces"),
        cards,
        this.index.producedMask,
        q.produces,
        q.producesMode,
        true,
      ),
      layoutCounts: this.codePredictive(
        ofCards("layouts"),
        cards,
        this.index.layout,
        vocabulary.layouts.map(([l]) => l),
        q.layouts,
        q.layoutMode,
      ),
      rarityCounts: this.codePredictive(
        relaxed("rarities"),
        cards,
        this.index.rarity,
        vocabulary.rarities,
        q.rarities,
        "any",
      ),
      setTypeCounts: this.codePredictive(
        relaxed("set_types"),
        cards,
        this.index.setType,
        setTypeVocab,
        q.setTypes ?? [],
        "any",
      ),
      setCounts: this.codePredictive(
        relaxed("set_codes"),
        cards,
        this.index.setCode,
        vocabulary.sets.map(([code]) => code),
        q.setCodes ?? [],
        "any",
      ),
      manaFeatureCounts: this.propertyCounts(
        ofCards("mana_features"),
        cards,
        MANA_FEATURE_KEYS,
        q.manaFeatures,
        q.manaFeatureMode,
      ),
      specialPropertyCounts: this.propertyCounts(
        ofCards("special_properties"),
        cards,
        SPECIAL_PROPERTY_KEYS,
        q.specialProperties,
        q.specialPropertyMode,
      ),
      statusPropertyCounts: this.propertyCounts(
        relaxed("status_properties"),
        cards,
        STATUS_PROPERTY_KEYS,
        q.statusProperties,
        q.statusPropertyMode,
      ),
      contentCounts: this.codeCounts(ofCards("content"), cards, this.index.content, CONTENT_KEYS),
      gameCounts: this.gameCounts(relaxed("games", "paper"), cards),
      releaseYearCounts: nonZero(
        this.codeCounts(relaxed("released"), cards, this.index.year, this.index.year.values),
      ),
      numericRanges: { cmc: null, power: null, toughness: null, loyalty: null, defense: null },
      numericApplicability: { cmc: 0, power: 0, toughness: 0, loyalty: 0, defense: 0 },
      pipCounts: this.pipCounts(ofCards("pips"), cards, q.pips, q.pipMin, q.pipMode),
      englishCount: 0,
      allLanguageCount: 0,
      playableCount: 0,
      formatCounts: {},
      formatStatusCounts: { playable: 0, banned: 0, restricted: 0 },
      gameChangerCounts: { any: 0, none: 0, only: 0 },
    };
    const inFormat = this.counting.statusCounts(relaxed("format"), cards, [
      ...vocabulary.formats.map(([key]): [string, FormatStatus] => [key, q.fmtStatus]),
      ...(q.fmt === null
        ? []
        : FORMAT_STATUSES.map((status): [string, FormatStatus] => [q.fmt!, status])),
    ]);
    vocabulary.formats.forEach(([key], i) => (out.formatCounts[key] = inFormat[i]!));
    if (q.fmt !== null)
      FORMAT_STATUSES.forEach(
        (status, i) => (out.formatStatusCounts[status] = inFormat[vocabulary.formats.length + i]!),
      );
    const anyChanger = relaxed("game_changers");
    this.gameChangers ??= this.filters.makeFragment("game_changers", {
      ...q,
      gameChangers: "only",
    });
    out.gameChangerCounts = {
      any: this.counting.size(anyChanger, cards),
      none: this.counting.size(and(anyChanger, this.index.not(this.gameChangers)), cards),
      only: this.counting.size(and(anyChanger, this.gameChangers), cards),
    };
    for (const field of NUMBER_FIELDS) {
      const [bounds, applicable] = this.numeric(ofCards(field), cards, field);
      out.numericRanges[field] = bounds;
      out.numericApplicability[field] = applicable;
    }
    const languages = relaxed("lang");
    out.allLanguageCount = this.counting.size(languages, cards);
    this.english ??= this.filters.makeFragment("lang", { ...q, lang: "en" });
    out.englishCount = this.counting.size(and(languages, this.english), cards);
    this.playable ??= this.filters.makeFragment("playable", { ...q, onlyPlayable: true });
    out.playableCount = this.counting.size(and(relaxed("playable"), this.playable), cards);
    return out;
  }

  /** Windows _predictive for a type, subtype or mechanic list. */
  private predictive(
    relaxed: Bits,
    cards: boolean,
    vocabulary: string[],
    selected: string[],
    mode: Match,
    value: (v: string) => { cards: Int32Array; bits: Bits },
  ): Record<string, number> {
    const keys = [...new Set(vocabulary.filter(Boolean))];
    const allowed = new Set(keys);
    let base = relaxed;
    if (mode !== "any")
      for (const v of selected)
        if (allowed.has(v))
          base = and(base, mode === "all" ? value(v).bits : this.index.not(value(v).bits));
    const total = this.counting.size(base, cards);
    const count = cards
      ? this.cardCounter(base, mode === "none")
      : (of: Int32Array) => this.index.countCards(base, of);
    return Object.fromEntries(
      keys.map((key) => {
        const n = count(value(key).cards);
        return [key, mode === "none" ? total - n : n];
      }),
    );
  }

  /**
   * How many cards of a value's list are in [bits]. [whole]: only the ones with nothing else
   * there, as taking the value away leaves a card by any other printing of it.
   */
  private cardCounter(bits: Bits, whole: boolean): (of: Int32Array) => number {
    const { cardOf } = this.index;
    const keys = this.index.keys();
    const there = new Uint8Array(keys.length);
    forEachBit(this.counting.onePrinting(bits), (p) => {
      there[cardOf[p]!] = 1;
    });
    // The file's cards that Scryfall has as one share a key.
    const sharing = new Uint8Array(keys.length);
    for (let c = 0; c < keys.length; c += 1) if (there[c]) sharing[keys[c]!]! += 1;
    const seen = new Int32Array(keys.length);
    const had = new Uint8Array(keys.length);
    let asked = 0;
    return (of) => {
      asked += 1;
      let n = 0;
      for (const c of of) {
        if (there[c] === 0) continue;
        const key = keys[c]!;
        if (seen[key] !== asked) {
          seen[key] = asked;
          had[key] = 0;
        }
        had[key]! += 1;
        if (had[key] === (whole ? sharing[key] : 1)) n += 1;
      }
      return n;
    };
  }

  /** Windows _predictive for a value each printing has one of (layout, rarity, set type, set). */
  private codePredictive(
    relaxed: Bits,
    cards: boolean,
    codes: Codes,
    vocabulary: string[],
    selected: string[],
    mode: string,
  ): Record<string, number> {
    const keys = [...new Set(vocabulary.filter(Boolean))];
    // Any: each value's own printings (Layout offers Any and None only; the rest are Any).
    if (mode !== "none") return this.codeCounts(relaxed, cards, codes, keys);
    const allowed = new Set(keys);
    const sel = new Set(selected.filter((v) => allowed.has(v)).map((v) => codes.id(v) ?? -2));
    // How many have nothing but each value: the rest are left without it.
    const only = new Int32Array(codes.values.length);
    let total = 0;
    let last = -1;
    let code = -1;
    const done = () => {
      if (code >= 0) only[code]! += 1;
    };
    this.counting.visit(relaxed, cards, (p, unit) => {
      const own = codes.codes[p]!;
      if (sel.has(own)) return;
      if (unit === last) {
        if (own !== code) code = -1;
        return;
      }
      done();
      total += 1;
      last = unit;
      code = own;
    });
    done();
    return Object.fromEntries(
      keys.map((key) => {
        const id = codes.id(key);
        return [key, total - (id === undefined ? 0 : only[id]!)];
      }),
    );
  }

  private codeCounts(
    bits: Bits,
    cards: boolean,
    codes: Codes,
    keys: readonly string[],
  ): Record<string, number> {
    const counts = new Int32Array(codes.values.length);
    const last = new Int32Array(codes.values.length).fill(-1);
    this.counting.visit(bits, cards, (p, unit) => {
      const code = codes.codes[p]!;
      if (code < 0 || last[code] === unit) return;
      last[code] = unit;
      counts[code]! += 1;
    });
    return Object.fromEntries(
      keys.map((key) => {
        const id = codes.id(key);
        return [key, id === undefined ? 0 : counts[id]!];
      }),
    );
  }

  private gameCounts(bits: Bits, cards: boolean): Record<string, number> {
    const { games } = this.index;
    const counts = this.counting.choiceCounts(bits, cards, GAME_KEYS.length, (p) => games[p]!);
    return Object.fromEntries(GAME_KEYS.map((key, i) => [key, counts[i]!]));
  }

  private propertyCounts(
    relaxed: Bits,
    cards: boolean,
    keys: readonly string[],
    selected: string[],
    mode: Match,
  ): Record<string, number> {
    const sel = selected
      .filter((v) => keys.includes(v))
      .reduce((mask, key) => mask | PROPERTY_BIT[key]!, 0);
    // A printing's own properties give its choices.
    const has = Uint8Array.from({ length: PROPERTY_BIT.top_heavy! * 2 }, (_, own) => {
      if (mode === "all" && (own & sel) !== sel) return 0;
      if (mode === "none" && (own & sel) !== 0) return 0;
      return keys.reduce(
        (choices, key, i) =>
          ((own & PROPERTY_BIT[key]!) !== 0) !== (mode === "none") ? choices | (1 << i) : choices,
        0,
      );
    });
    const { properties } = this.index;
    const counts = this.counting.choiceCounts(
      relaxed,
      cards,
      keys.length,
      (p) => has[properties[p]!]!,
    );
    return Object.fromEntries(keys.map((key, i) => [key, counts[i]!]));
  }

  /** Windows _color_counts: each colour added to what is picked. */
  private colorCounts(
    relaxed: Bits,
    cards: boolean,
    masks: Uint8Array,
    selected: string[],
    mode: ColorMatch,
    produced: boolean,
  ): Record<string, number> {
    const picked = selected.filter((c) => c in COLOR_BITS);
    const members = produced ? EVERY_COLOUR : FIVE_COLOURS;
    const targets = COLOR_CHOICES.map((candidate) => {
      const target = new Set([...picked, candidate]);
      const onlyC = !produced && target.size === 1 && target.has("C");
      const real = maskOf([...target].filter((c) => c !== "C" || produced));
      return { onlyC, real, has: candidate === "C" && !produced ? 0 : COLOR_BITS[candidate]! };
    });
    const matches = (t: (typeof targets)[number], mask: number): boolean => {
      if (t.onlyC) return mask === 0;
      if (mode === "includes") return (mask & t.real) === t.real;
      if (mode === "exact") return (mask & members) === (t.real & members);
      return (
        (mask & members & ~t.real) === 0 &&
        (!produced || mask !== 0) &&
        (t.has === 0 ? mask === 0 : (mask & t.has) !== 0)
      );
    };
    // A printing's colours give its choices.
    const has = Uint8Array.from({ length: EVERY_COLOUR + 1 }, (_, mask) =>
      targets.reduce((choices, t, i) => (matches(t, mask) ? choices | (1 << i) : choices), 0),
    );
    return byColour(
      this.counting.choiceCounts(relaxed, cards, COLOR_CHOICES.length, (p) => has[masks[p]!]!),
    );
  }

  /** Windows _predict_pips: each colour added to what is picked, at the Minimum. */
  private pipCounts(
    relaxed: Bits,
    cards: boolean,
    selected: string[],
    minimum: number | null,
    mode: Match,
  ): Record<string, number> {
    const picked = maskOf(selected.map((c) => c.toUpperCase()).filter((c) => c in COLOR_BITS));
    const threshold = pipThreshold(minimum);
    // A cost's colours give its choices, but for the Minimum. Under Any a colour is measured
    // alone: a picked colour's symbols cannot help it reach the Minimum.
    const wanted = COLOR_CHOICES.map((c) =>
      mode === "any" ? COLOR_BITS[c]! : picked | COLOR_BITS[c]!,
    );
    const has = Uint8Array.from({ length: EVERY_COLOUR + 1 }, (_, shown) =>
      wanted.reduce(
        (choices, want, i) =>
          (mode === "none" ? (want & shown) === 0 : (want & shown) === want)
            ? choices | (1 << i)
            : choices,
        0,
      ),
    );
    const { cardOf, pipShown, symbolStart, symbols } = this.index;
    const enough = (c: number, choices: number): number => {
      let left = choices;
      for (let i = 0; i < wanted.length; i += 1) {
        if (!(choices & (1 << i))) continue;
        let n = 0;
        for (let k = symbolStart[c]!; k < symbolStart[c + 1]!; k += 1)
          if (symbols[k]! & wanted[i]!) n += 1;
        if (n < threshold) left &= ~(1 << i);
      }
      return left;
    };
    const counted = mode !== "none" && threshold > 1;
    return byColour(
      this.counting.choiceCounts(relaxed, cards, COLOR_CHOICES.length, (p) => {
        const c = cardOf[p]!;
        const choices = has[pipShown[c]!]!;
        return counted && choices ? enough(c, choices) : choices;
      }),
    );
  }

  /** The range a number filter can still find, and how many have the number. */
  private numeric(
    relaxed: Bits,
    cards: boolean,
    field: NumberField,
  ): [[number, number] | null, number] {
    const { cardOf } = this.index;
    const { hasManaCost } = this.index.file.cards;
    const front = this.index.stats[field];
    const back = field === "cmc" ? null : this.index.backStats[field];
    let low = Infinity;
    let high = -Infinity;
    let applicable = 0;
    let last = -1;
    this.counting.visit(relaxed, cards, (p, unit) => {
      const c = cardOf[p]!;
      const a = front[c]!;
      const b = back === null ? NaN : back[c]!;
      if (a < low) low = a;
      if (a > high) high = a;
      if (b < low) low = b;
      if (b > high) high = b;
      if (unit === last) return;
      if (field === "cmc" ? hasManaCost[c] === 1 : !Number.isNaN(a) || !Number.isNaN(b)) {
        applicable += 1;
        last = unit;
      }
    });
    return [low === Infinity ? null : [low, high], applicable];
  }
}

function nonZero(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(counts).filter(([, n]) => n > 0));
}
