// The choices the Deck Builder's filters offer that are not in the card file:
// each one's key and its words. The filters and their tags read them.

import type { ColorMatch, Match } from "../search/types";

/** A Scryfall word ("modal_dfc", "draft_innovation") as the Windows app shows it. */
export const words = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const CONTENT: [string, string][] = [
  ["card", "Cards"],
  ["token", "Tokens"],
  ["emblem", "Emblems"],
  ["art", "Art Series"],
];
export const GAMES: [string, string][] = [
  ["paper", "Paper"],
  ["arena", "MTG Arena"],
  ["mtgo", "MTGO"],
];
export const MANA_FEATURES: [string, string][] = [
  ["hybrid_mana", "Hybrid"],
  ["phyrexian_mana", "Phyrexian"],
  ["has_x_cost", "X"],
];
export const SPECIAL: [string, string][] = [
  ["top_heavy", "Power Greater Than Toughness"],
  ["variable_stats", "Variable Power or Toughness (*)"],
  ["color_indicator", "Has a Color Indicator"],
  ["multi_faced", "Has Multiple Faces"],
];
export const STATUS: [string, string][] = [
  ["not_universes_beyond", "Not Universes Beyond"],
  ["universes_beyond", "Universes Beyond"],
  ["reserved", "Reserved List"],
];
export const ANY_ALL_NONE: [Match, string][] = [
  ["any", "Any"],
  ["all", "All"],
  ["none", "None"],
];
export const WITHIN: [ColorMatch, string][] = [
  ["within", "Within"],
  ["includes", "Contains"],
  ["exact", "Exactly"],
];
