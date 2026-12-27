// Spec 0286 (Phase 13 step 13, Decision 163, Canvas 86) -- the List's columns:
// the Windows app's twelve (mtgdb/ui/tables.py), and what each heading's
// filter keeps. A number column keeps a smallest and a biggest, a word column
// a part of the text, the others ticked values. The filters work on the
// results already found, after Search (the Windows app's table filters).

import { castReal, foldSearchText, globNumeric, normalizeRulesText } from "./semantics";
import type { PagePrinting } from "./types";

export type ColumnKey =
  | "cost"
  | "name"
  | "type"
  | "set"
  | "year"
  | "ability"
  | "rarity"
  | "cmc"
  | "power"
  | "toughness"
  | "colors"
  | "rules";

export type HeadingFilter =
  | { kind: "text"; text: string }
  | { kind: "numbers"; min: number | null; max: number | null }
  | { kind: "values"; values: string[] };

export type HeadingFilters = Partial<Record<ColumnKey, HeadingFilter>>;

/** Which filter each heading opens. */
export const FILTER_KIND: Record<ColumnKey, HeadingFilter["kind"]> = {
  cost: "values",
  name: "text",
  type: "text",
  set: "values",
  year: "numbers",
  ability: "values",
  rarity: "values",
  cmc: "numbers",
  power: "numbers",
  toughness: "numbers",
  colors: "values",
  rules: "text",
};

/** Common first, as the owner's canvas sorts it. */
export const RARITIES = ["common", "uncommon", "rare", "mythic", "special", "bonus"];
export const rarityRank = (rarity: string | null) => {
  const at = RARITIES.indexOf(rarity ?? "");
  return at < 0 ? RARITIES.length : at;
};

/** A number column's value; null for none, or one that is not a number ("*", "+1"), as Search reads it. */
function numberOf(row: PagePrinting, column: ColumnKey): number | null {
  if (column === "cmc") return row.cmc;
  const raw = column === "year" ? row.year : column === "power" ? row.power : row.toughness;
  return globNumeric(raw) ? castReal(raw!) : null;
}

/** The values a ticked column can keep this row by: an ability each, otherwise one ("" for none). */
export function valuesOf(row: PagePrinting, column: ColumnKey): string[] {
  switch (column) {
    case "ability":
      return row.keywords.length ? row.keywords : [""];
    case "set":
      return [row.set];
    case "rarity":
      return [row.rarity ?? ""];
    case "cost":
      return [row.manaCost];
    default:
      return [row.colors];
  }
}

/** What is typed, folded as its column's text is. */
const foldTyped = (column: ColumnKey, text: string): string =>
  column === "rules" ? normalizeRulesText(text) : foldSearchText(text.trim());

function textOf(row: PagePrinting, column: ColumnKey): string {
  if (column === "rules") return row.foldedRules;
  return foldSearchText(column === "type" ? row.typeLine : row.name);
}

function passingOne(column: ColumnKey, f: HeadingFilter): (row: PagePrinting) => boolean {
  if (f.kind === "text") {
    const typed = foldTyped(column, f.text);
    return (row) => textOf(row, column).includes(typed);
  }
  if (f.kind === "values") return (row) => valuesOf(row, column).some((v) => f.values.includes(v));
  return (row) => {
    const n = numberOf(row, column);
    return n !== null && (f.min === null || n >= f.min) && (f.max === null || n <= f.max);
  };
}

/** The test of a row: whether it passes every heading's filter ([skip]'s aside). */
export function passing(filters: HeadingFilters, skip?: ColumnKey): (row: PagePrinting) => boolean {
  const tests = (Object.entries(filters) as [ColumnKey, HeadingFilter][])
    .filter(([column]) => column !== skip)
    .map(([column, f]) => passingOne(column, f));
  return (row) => tests.every((test) => test(row));
}

/** One value a heading's filter offers, and how many rows have it. */
export interface ValueCount {
  value: string;
  /** A set's name beside its code. */
  name: string | null;
  count: number;
}

/** Every value of [column] among [rows], in the order the filter lists them. */
export function countValues(rows: Iterable<PagePrinting>, column: ColumnKey): ValueCount[] {
  const found = new Map<string, ValueCount & { cmc: number }>();
  for (const row of rows)
    for (const value of valuesOf(row, column)) {
      const has = found.get(value);
      if (has) has.count += 1;
      else {
        const name = column === "set" ? row.setName : null;
        found.set(value, { value, name, count: 1, cmc: row.cmc });
      }
    }
  const text = (v: ValueCount) => v.name ?? v.value;
  return [...found.values()]
    .sort((a, b) => {
      // The rows with none come last.
      if (!a.value || !b.value) return a.value ? -1 : 1;
      if (column === "rarity") return rarityRank(a.value) - rarityRank(b.value);
      if (column === "cost" && a.cmc !== b.cmc) return a.cmc - b.cmc;
      if (column === "colors" && a.value.length !== b.value.length)
        return a.value.length - b.value.length;
      return text(a).localeCompare(text(b));
    })
    .map(({ value, name, count }) => ({ value, name, count }));
}
