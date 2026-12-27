// The word lists: what each picker offers in a search's scope (Windows
// taxonomy.py; spec 0273).

import { forEachBit, type Bits } from "./bits";
import type { CardIndex } from "./cardIndex";
import { GAME_BIT, GAME_KEYS } from "./choices";
import { RARITIES } from "./columns";
import type { Counting } from "./counting";
import {
  asciiLower,
  binary,
  byCaseFold,
  caseFold,
  pySplit,
  semanticFaceParts,
  sortedUnique,
  typeKey,
  typeLineFaces,
} from "./semantics";
import type { Criteria, Vocabulary } from "./types";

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

export type Scope = Pick<Criteria, "contentTypes" | "paperOnly" | "games" | "setTypes">;

export class WordLists {
  private readonly vocabularyCache = new Map<string, Vocabulary>();
  private subtypePresence: string[][] | null = null;

  constructor(
    private readonly index: CardIndex,
    private readonly counting: Counting,
  ) {}

  private scopeBits(scope: Scope): Bits {
    const { content, games } = this.index;
    const allowed = new Set(scope.contentTypes.map(caseFold));
    const asked = new Set(scope.games.map(caseFold));
    const platforms = GAME_KEYS.filter((g) => asked.has(g));
    const mask =
      platforms.length > 0 && platforms.length < 3
        ? platforms.reduce((m, g) => m | GAME_BIT[g]!, 0)
        : scope.paperOnly
          ? GAME_BIT.paper!
          : 0;
    return this.index.bitsWhere(
      (p) =>
        allowed.has(content.values[content.codes[p]!]!) && (mask === 0 || (games[p]! & mask) !== 0),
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
    const { file, cardOf, setOf } = this.index;
    const cards = file.cards;
    const inScope = this.scopeBits(scope);
    const cardIn = new Uint8Array(cards.name.length);
    forEachBit(inScope, (p) => {
      cardIn[cardOf[p]!] = 1;
    });
    const present = (value: { cards: Int32Array }) => value.cards.some((c) => cardIn[c] === 1);

    const cardTypes = cleanCatalog(file.catalogs["card-types"]).filter((v) =>
      present(this.index.value("type", v)),
    );
    const supertypes: string[] = [];
    for (const candidate of cleanCatalog(file.catalogs[SUPERTYPES_CATALOG], true)) {
      const match = this.index.value("type", candidate).cards.find((c) => cardIn[c] === 1);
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
      const c = cardOf[p]!;
      const s = setOf[p]!;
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
    const counts = this.counting.statusCounts(
      inScope,
      false,
      this.index.formats.map(([key]) => [key, "playable"]),
    );
    return this.index.formats.filter((_, i) => counts[i]! > 0);
  }

  /** Every subtype catalog value by its key, with the categories that name it. */
  private subtypeCandidates(): Map<string, { value: string; categories: Set<string> }> {
    const candidates = new Map<string, { value: string; categories: Set<string> }>();
    for (const [catalog, category] of SUBTYPE_AUTHORITIES) {
      for (const value of cleanCatalog(this.index.file.catalogs[catalog])) {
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
    this.subtypePresence = this.index.subtypeTexts.map((texts) => texts.flatMap(found));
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
    const { cardOf } = this.index;
    const cards = this.index.file.cards;
    const equivalent: string[] = [];
    for (const [layout] of vocabulary.layouts) {
      for (const [value, kind] of canonical.get(normalize(layout)) ?? []) {
        let has: (c: number) => boolean;
        if (kind === "keyword") {
          const wanted = asciiLower(value);
          has = (c) => cards.keywords[c]!.some((k) => asciiLower(k) === wanted);
        } else {
          const set = new Set(this.index.value(kind, value).cards);
          has = (c) => set.has(c);
        }
        let differs = false;
        forEachBit(inScope, (p) => {
          if (differs) return;
          const c = cardOf[p]!;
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
