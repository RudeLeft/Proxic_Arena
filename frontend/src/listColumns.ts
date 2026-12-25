// The List's columns as the page keeps them -- spec 0286 (Phase 13 step 13,
// Decision 163, Canvas 86). UI-free: the headings, the starting columns, a
// move, a tag's words, and keeping them with the account.

import { apiFetch } from "./auth";
import type { ColumnKey, HeadingFilter } from "./search/columns";

export interface ListColumn {
  column: ColumnKey;
  width: number;
}

/** Every column's heading and its width to start with, in the Windows app's order. */
export const HEADINGS: Record<ColumnKey, { label: string; width: number }> = {
  cost: { label: "Cost", width: 112 },
  name: { label: "Name", width: 230 },
  type: { label: "Type", width: 226 },
  set: { label: "Set", width: 80 },
  year: { label: "Year", width: 86 },
  ability: { label: "Ability", width: 150 },
  rarity: { label: "Rarity", width: 104 },
  cmc: { label: "Mana value", width: 132 },
  power: { label: "Power", width: 92 },
  toughness: { label: "Toughness", width: 126 },
  colors: { label: "Colors", width: 104 },
  rules: { label: "Rules text", width: 360 },
};
const ALL = Object.keys(HEADINGS) as ColumnKey[];

export const NARROWEST = 60;
export const WIDEST = 900;

const asStarted = (column: ColumnKey): ListColumn => ({ column, width: HEADINGS[column].width });

/** The Windows app's starting columns (Decision 150 Q4). */
export const STARTING: ListColumn[] = (
  ["cost", "name", "type", "power", "toughness", "rarity"] as const
).map(asStarted);

/** The columns not shown, for the Columns menu. */
export const notShown = (columns: ListColumn[]): ColumnKey[] =>
  ALL.filter((key) => !columns.some((c) => c.column === key));

/** [column] added at the end, or taken away; the Name always stays. */
export function ticked(columns: ListColumn[], column: ColumnKey): ListColumn[] {
  if (column === "name") return columns;
  return columns.some((c) => c.column === column)
    ? columns.filter((c) => c.column !== column)
    : [...columns, asStarted(column)];
}

/** [column] in [target]'s place; the ones between move over. */
export function moved(columns: ListColumn[], column: ColumnKey, target: ColumnKey): ListColumn[] {
  const to = columns.findIndex((c) => c.column === target);
  const from = columns.find((c) => c.column === column);
  if (!from || to < 0) return columns;
  const rest = columns.filter((c) => c !== from);
  rest.splice(to, 0, from);
  return rest;
}

/** A ticked value as the filter and its tag say it. */
export function valueWords(column: ColumnKey, value: string): string {
  if (!value) return column === "colors" ? "Colorless" : "None";
  if (column === "set") return value.toUpperCase();
  if (column === "cost") return value.replace(/[{}]/g, "");
  if (column === "rarity") return value.charAt(0).toUpperCase() + value.slice(1);
  return value;
}

/** A heading's filter as its tag says it: "Mana value: 3 or less". */
export function filterWords(column: ColumnKey, f: HeadingFilter): string {
  const says =
    f.kind === "text"
      ? `"${f.text.trim()}"`
      : f.kind === "values"
        ? f.values.map((v) => valueWords(column, v)).join(", ")
        : f.min === null
          ? `${f.max} or less`
          : f.max === null
            ? `${f.min} or more`
            : f.min === f.max
              ? `${f.min}`
              : `${f.min} to ${f.max}`;
  return `${HEADINGS[column].label}: ${says}`;
}

/** The player's columns; the starting ones when none are kept or the server did not answer. */
export async function keptColumns(fetchFn: typeof fetch = fetch): Promise<ListColumn[]> {
  try {
    const response = await apiFetch("/api/working-decks/columns", {}, fetchFn);
    if (!response.ok) return STARTING;
    const { columns } = (await response.json()) as { columns: ListColumn[] };
    return columns.length > 0 ? columns : STARTING;
  } catch {
    return STARTING;
  }
}

const send = (method: string, sent: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(sent),
});

/** One save after another, so the last change is the one kept. */
let saving: Promise<unknown> = Promise.resolve();

/** Keeps [columns] with the account; one that does not arrive is kept by the next. */
export function keepColumns(columns: ListColumn[], fetchFn: typeof fetch = fetch): void {
  const sent = send("PUT", { columns: columns === STARTING ? [] : columns });
  saving = saving
    .then(() => apiFetch("/api/working-decks/columns", sent, fetchFn))
    .catch(() => undefined);
}

/** The printings' rules texts, by printing; the search file has them only folded. */
export async function rulesTexts(
  ids: string[],
  fetchFn: typeof fetch = fetch,
): Promise<Record<string, string>> {
  try {
    const response = await apiFetch(
      "/api/working-decks/rules-texts",
      send("POST", { ids }),
      fetchFn,
    );
    return response.ok ? ((await response.json()) as { texts: Record<string, string> }).texts : {};
  } catch {
    return {};
  }
}
