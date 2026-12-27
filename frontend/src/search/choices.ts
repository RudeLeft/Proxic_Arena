// The card search's fixed choices -- the Windows app's keys (spec 0273), and
// the bits the search file and the index keep them as.

import { COLOR_BITS } from "./semantics";
import type { ColorMatch, FormatStatus, NumberField } from "./types";

export const COLOR_CHOICES = ["W", "U", "B", "R", "G", "C"] as const;
/** The five colours, and with Colorless, as COLOR_BITS. */
export const FIVE_COLOURS = 31;
export const EVERY_COLOUR = 63;
export const CONTENT_KEYS = ["card", "token", "emblem", "art"] as const;
export const GAME_KEYS = ["paper", "arena", "mtgo"] as const;
/** The file's games bits (server SearchFile.kt GAMES). */
export const GAME_BIT: Record<string, number> = { paper: 1, arena: 2, mtgo: 4 };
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
export const PROPERTY_BIT: Record<string, number> = {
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
export const TRAIT = {
  multi: 1,
  hybrid: 2,
  phyrexian: 4,
  x: 8,
  variable: 16,
  topHeavy: 32,
  indicator: 64,
};
export const FORMAT_STATUSES = ["playable", "banned", "restricted"] as const;
/** The letters of the file's statuses each choice finds. */
export const STATUS_LETTERS: Record<FormatStatus, string> = {
  playable: "lr",
  banned: "b",
  restricted: "r",
};
export const NUMBER_FIELDS: NumberField[] = ["cmc", "power", "toughness", "loyalty", "defense"];

export function maskOf(colors: readonly string[]): number {
  return colors.reduce((mask, c) => mask | (COLOR_BITS[c] ?? 0), 0);
}

/** Windows _color_set: includes / exact / within over a colour mask. */
export function colorSet(mask: number, want: number, mode: ColorMatch, members: number): boolean {
  if (mode === "includes") return (mask & want) === want;
  if (mode === "exact") return (mask & members) === (want & members);
  return (mask & members & ~want) === 0;
}

export const byColour = (counts: number[]): Record<string, number> =>
  Object.fromEntries(COLOR_CHOICES.map((c, i) => [c, counts[i]!]));
