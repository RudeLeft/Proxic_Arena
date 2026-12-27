// The card search's filters: each one as the set of printings it leaves, and
// all of them together (Windows _fragments; spec 0273).

import { andInto, orInto, type Bits } from "./bits";
import type { CardIndex, Codes } from "./cardIndex";
import {
  EVERY_COLOUR,
  FIVE_COLOURS,
  GAME_BIT,
  GAME_KEYS,
  PROPERTY_BIT,
  colorSet,
  maskOf,
} from "./choices";
import {
  COLOR_BITS,
  asciiLower,
  caseFold,
  clean,
  foldSearchText,
  normalizeRulesText,
  pipThreshold,
  pySplit,
  sortedUnique,
} from "./semantics";
import type { Criteria, Match, NumberField } from "./types";

const TEXT_QUOTES = new Set(['"', "\u201c", "\u201d"]);

export type Facet =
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

export const FACETS: Facet[] = [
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

export class Filters {
  private readonly fragmentCache = new Map<Facet, { key: string; bits: Bits }>();

  constructor(private readonly index: CardIndex) {}

  private fragment(facet: Facet, q: Criteria): Bits {
    const key = JSON.stringify(fragmentKey(facet, q));
    const cached = this.fragmentCache.get(facet);
    if (cached && cached.key === key) return cached.bits;
    const bits = this.makeFragment(facet, q);
    this.fragmentCache.set(facet, { key, bits });
    return bits;
  }

  makeFragment(facet: Facet, q: Criteria): Bits {
    const { file, universe, content, games, layout, lang, colorsMask, identityMask, producedMask } =
      this.index;
    const cards = file.cards;
    switch (facet) {
      case "free_text":
        return this.freeText(q);
      case "content": {
        const allowed = new Set(q.contentTypes.map(caseFold));
        return this.index.bitsWhere((p) => allowed.has(content.values[content.codes[p]!]!));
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
        const masks = q.colorScope === "colors" ? colorsMask : identityMask;
        const requested = q.colors.filter((c) => c in COLOR_BITS);
        const selected = requested.filter((c) => c !== "C");
        if (selected.length > 0) {
          const want = maskOf(selected);
          return this.index.bitsWhere((p) => colorSet(masks[p]!, want, q.colorMode, FIVE_COLOURS));
        }
        if (requested.includes("C")) return this.index.bitsWhere((p) => masks[p] === 0);
        return universe;
      }
      case "produces": {
        const selected = q.produces.filter((c) => c in COLOR_BITS);
        if (selected.length === 0) return universe;
        const want = maskOf(selected);
        const exact = q.producesMode === "exact";
        return this.index.bitsWhere((p) => {
          const mask = producedMask[p]!;
          return colorSet(mask, want, q.producesMode, EVERY_COLOUR) && (exact || mask !== 0);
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
        if (chosen.size === 0) return universe;
        const none = q.layoutMode === "none";
        return this.index.bitsWhere((p) => chosen.has(layout.values[layout.codes[p]!]!) !== none);
      }
      case "released": {
        const released = file.printings.released;
        const from = q.releasedFrom === null ? null : `${pad4(Math.trunc(q.releasedFrom))}-01-01`;
        const to = q.releasedTo === null ? null : `${pad4(Math.trunc(q.releasedTo))}-12-31`;
        if (from === null && to === null) return universe;
        return this.index.bitsWhere((p) => {
          const date = released[p];
          if (!date) return false;
          return (from === null || date >= from) && (to === null || date <= to);
        });
      }
      case "games": {
        const asked = new Set(q.games.map(caseFold));
        const selected = GAME_KEYS.filter((g) => asked.has(g));
        if (selected.length === 0 || selected.length === GAME_KEYS.length) return universe;
        const mask = selected.reduce((m, g) => m | GAME_BIT[g]!, 0);
        return this.index.bitsWhere((p) => (games[p]! & mask) !== 0);
      }
      case "paper":
        return q.paperOnly
          ? this.index.bitsWhere((p) => (games[p]! & GAME_BIT.paper!) !== 0)
          : universe;
      case "rarities": {
        const chosen = clean(q.rarities);
        return chosen.length === 0 ? universe : this.codeFilter(this.index.rarity, chosen);
      }
      // Picked set types or sets: an empty pick finds nothing (Windows add_printing_filters).
      case "set_types":
        return q.setTypes === null
          ? universe
          : this.codeFilter(this.index.setType, q.setTypes.filter(Boolean));
      case "set_codes":
        return q.setCodes === null
          ? universe
          : this.codeFilter(this.index.setCode, q.setCodes.filter(Boolean));
      case "lang": {
        if (!q.lang) return universe;
        const id = lang.id(q.lang);
        return this.index.bitsWhere((p) => lang.codes[p] === id);
      }
      case "pips": {
        const selected = q.pips.map((c) => c.trim().toUpperCase()).filter((c) => c in COLOR_BITS);
        if (selected.length === 0) return universe;
        const want = maskOf(selected);
        const threshold = pipThreshold(q.pipMin);
        return this.index.bitsOfCardTest((c) => this.symbolMatch(c, want, q.pipMode, threshold));
      }
      case "cmc":
      case "power":
      case "toughness":
      case "loyalty":
      case "defense": {
        const [low, high] = range(q, facet);
        if (low === null && high === null) return universe;
        const inRange = (v: number) =>
          !Number.isNaN(v) && (low === null || v >= low) && (high === null || v <= high);
        const front = this.index.stats[facet];
        const back = facet === "cmc" ? null : this.index.backStats[facet];
        return this.index.bitsOfCardTest(
          (c) => inRange(front[c]!) || (back !== null && inRange(back[c]!)),
        );
      }
      case "playable":
        return q.onlyPlayable
          ? this.index.bitsOfCardTest((c) => cards.playable[c] === 1)
          : universe;
      case "format": {
        if (q.fmt === null) return universe;
        const wanted = this.index.legalitiesWith(q.fmt, q.fmtStatus);
        return this.index.bitsWhere((p) => wanted[file.printings.legality[p]!]!);
      }
      case "game_changers": {
        if (q.gameChangers === "any") return universe;
        const only = q.gameChangers === "only" ? 1 : 0;
        return this.index.bitsOfCardTest((c) => cards.gameChanger[c] === only);
      }
    }
  }

  private codeFilter(codes: Codes, values: string[]): Bits {
    const wanted = new Set(values.map((v) => codes.id(v)).filter((id) => id !== undefined));
    return this.index.bitsWhere((p) => wanted.has(codes.codes[p]!));
  }

  private terms(values: string[], mode: string, kind: "type" | "subtype" | "keyword"): Bits {
    const chosen = clean(values);
    if (chosen.length === 0) return this.index.universe;
    if (mode === "any" || mode === "none") {
      const combined = new Uint32Array(this.index.words);
      for (const value of chosen) orInto(combined, this.index.value(kind, value).bits);
      return mode === "none" ? this.index.not(combined) : combined;
    }
    const combined = this.index.universe.slice();
    for (const value of chosen) andInto(combined, this.index.value(kind, value).bits);
    return combined;
  }

  private propertyFilter(values: string[], mode: Match): Bits {
    const { properties } = this.index;
    const keys = sortedUnique(values).filter((key) => key in PROPERTY_BIT);
    if (keys.length === 0) return this.index.universe;
    const masks = keys.map((key) => PROPERTY_BIT[key]!);
    if (mode === "all")
      return this.index.bitsWhere((p) => masks.every((m) => (properties[p]! & m) !== 0));
    const any = masks.reduce((a, m) => a | m, 0);
    const none = mode === "none";
    return this.index.bitsWhere((p) => ((properties[p]! & any) !== 0) !== none);
  }

  /** The Windows app's MANA_COST_SYMBOL_MATCH over a card's every-face cost. */
  private symbolMatch(c: number, want: number, mode: Match, threshold: number): boolean {
    const { pipShown, symbolStart, symbols } = this.index;
    const shown = pipShown[c]!;
    if (mode === "none") return (want & shown) === 0;
    const presence = mode === "any" ? (want & shown) !== 0 : (want & shown) === want;
    if (!presence) return false;
    let qualifying = 0;
    for (let k = symbolStart[c]!; k < symbolStart[c + 1]!; k += 1)
      if (symbols[k]! & want) qualifying += 1;
    return qualifying >= threshold;
  }

  /** Card Name and Rules Text (Windows _free_text_bitset). */
  private freeText(q: Criteria): Bits {
    if (!q.name && q.names.length === 0 && q.text.length === 0) return this.index.universe;
    const nameOk = this.nameTest(q.name, q.names);
    const textOk = this.textTest(q.text, q.textMode);
    return this.index.bitsOfCardTest((c) => nameOk(c) && textOk(c));
  }

  private nameTest(name: string, names: string[]): (c: number) => boolean {
    const cards = this.index.file.cards;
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
    const cards = this.index.file.cards;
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

  fragments(q: Criteria): Bits[] {
    return FACETS.map((facet) => this.fragment(facet, q));
  }

  /** Every printing the search finds. */
  filter(q: Criteria): Bits {
    const result = this.index.universe.slice();
    for (const bits of this.fragments(q)) andInto(result, bits);
    return result;
  }
}

function pad4(year: number): string {
  return String(year).padStart(4, "0");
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
