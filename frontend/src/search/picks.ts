// Spec 0292 (Phase 13 step 15, Decision 169, Canvas 92) -- the picks of a
// search: what goes together, what the choices on offer still hold, each
// pick's own words (the tags, and the advice when nothing fits), and the
// search as it was left, kept in this browser. UI-free.

import type { HeadingFilters } from "./columns";
import type { Sort } from "./protocol";
import { DEFAULT_CRITERIA, type Criteria, type NumberField, type Vocabulary } from "./types";

export const toggled = (list: readonly string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

/** Colorless is no color, so a color lets go of it. */
export const withColor = (colors: readonly string[], color: string): string[] =>
  toggled(color === "C" ? colors : colors.filter((c) => c !== "C"), color);

/** Search Scope: with the last one taken off, it is Cards again. */
export const withContent = (types: readonly string[], type: string): string[] => {
  const next = toggled(types, type);
  return next.length > 0 ? next : DEFAULT_CRITERIA.contentTypes;
};

const orNull = (list: string[]) => (list.length > 0 ? list : null);

/** [q] without the picks that [vocabulary]'s lists no longer offer; [q] itself when all are there. */
export function fitting(q: Criteria, vocabulary: Vocabulary): Criteria {
  const names = (list: readonly (readonly [string, unknown])[]) => list.map(([v]) => v);
  const kept = (picked: string[], offered: string[]) => {
    const left = picked.filter((v) => offered.includes(v));
    return left.length === picked.length ? picked : left;
  };
  const setTypes = q.setTypes && kept(q.setTypes, names(vocabulary.setTypes));
  const sets = q.setCodes && kept(q.setCodes, names(vocabulary.sets));
  const next = {
    supertypes: kept(q.supertypes, vocabulary.supertypes),
    cardTypes: kept(q.cardTypes, vocabulary.cardTypes),
    subtypes: kept(q.subtypes, names(vocabulary.subtypes)),
    keywords: kept(q.keywords, names(vocabulary.keywords)),
    layouts: kept(q.layouts, names(vocabulary.layouts)),
    rarities: kept(q.rarities, vocabulary.rarities),
    setTypes: setTypes && orNull(setTypes),
    setCodes: sets && orNull(sets),
  };
  const same = (Object.keys(next) as (keyof typeof next)[]).every((key) => next[key] === q[key]);
  return same ? q : { ...q, ...next };
}

export const NUMBER_KEYS: Record<NumberField, [keyof Criteria, keyof Criteria]> = {
  cmc: ["cmcMin", "cmcMax"],
  power: ["powerMin", "powerMax"],
  toughness: ["toughnessMin", "toughnessMax"],
  loyalty: ["loyaltyMin", "loyaltyMax"],
  defense: ["defenseMin", "defenseMax"],
};

/** A number's text as typed; null when it is empty or not a number yet ("-"). */
export const numberOf = (text: string): number | null => {
  const n = Number(text.replace("−", "-"));
  return text.trim() === "" || !Number.isFinite(n) ? null : n;
};
export const shownNumber = (n: number) => (n < 0 ? `−${-n}` : String(n));

// -- the search as it was left (Q4 A) -------------------------------------------------

export interface KeptSearch {
  criteria: Criteria;
  /** What the results on the page are of; null before the first Search. */
  searched: Criteria | null;
  view: "pictures" | "list";
  sort: Sort | null;
  filters: HeadingFilters;
}

const KEY = "proxic.deckBuilder.search";
const EMPTY: KeptSearch = {
  criteria: DEFAULT_CRITERIA,
  searched: null,
  view: "pictures",
  sort: null,
  filters: {},
};

/** [kept] with every filter this version knows, and none it doesn't. */
const known = (kept: Partial<Criteria>): Criteria =>
  Object.fromEntries(
    Object.entries(DEFAULT_CRITERIA).map(([key, usual]) => [
      key,
      kept[key as keyof Criteria] === undefined ? usual : kept[key as keyof Criteria],
    ]),
  ) as unknown as Criteria;

export function keptSearch(): KeptSearch {
  try {
    const kept = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as KeptSearch | null;
    if (!kept) return EMPTY;
    return {
      ...EMPTY,
      ...kept,
      criteria: known(kept.criteria),
      searched: kept.searched && known(kept.searched),
    };
  } catch {
    // A private window, or a search that can't be read: empty.
    return EMPTY;
  }
}

export function keepSearch(search: KeptSearch) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(search));
  } catch {
    // A private window: it lasts until the page closes.
  }
}
