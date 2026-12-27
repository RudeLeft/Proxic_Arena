// Spec 0292 (Decision 169 Q6 A, Canvas 92) -- what each filter of the Deck
// Builder does, in the note shown while a player points at it.

import type { ColorMatch, Match } from "../search/types";

export const FADED = "It fits no card together with your other picks.";

export const FILTER_NOTES = {
  playable: "Leaves out the cards Arena can't play yet.",
  name: "Any part of the name. Pick a name from the list to find just that card.",
  format:
    "Cards allowed in one format, for a deck you play elsewhere. In Arena every game is Open Format.",
  gameChangers: "Commander's list of its strongest cards.",
  supertype: "The word before the card type: Legendary, Basic, Snow. Either face of a card counts.",
  cardType: "Creature, Instant, Land and so on. Either face of a card counts.",
  subtype: "The words after the dash: Goblin, Equipment, Forest. Either face of a card counts.",
  color: "Which colors a card has.",
  colorless: "Cards with no color. It can't go together with a color.",
  stats: "The numbers printed on the card. A * is no number: find those under Special Properties.",
  scope: "What to look for. With several on, any of them is found.",
  manaValue: "All the mana in a card's cost, added up. Fill in one box or both.",
  produced: "The mana a card can make, whatever color the card is.",
  symbols:
    "The mana symbols in the cost. A symbol of 2 colors counts for each of them, but as 1 symbol.",
  costFeatures:
    "Hybrid symbols can be paid with either of 2 kinds of mana, Phyrexian ones with 2 life.",
  loyalty: "The number a planeswalker starts with.",
  defense: "The number a battle starts with.",
  mechanics: "Abilities with a name of their own, like Flying, Scry or Landfall.",
  rules: 'Words anywhere in the rules text. Put "quotes" around words that must stand together.',
  form: "How the card is made: split, adventure, 2-faced and so on.",
  special: "Uncommon things about a card.",
  printings: "Which printings are found: where they can be played, their language and their set.",
  rarity: "The rarity of the printing itself. A card can be common in one set and rare in another.",
  released: "The year the printing came out. Fill in one box or both.",
  status:
    "Universes Beyond is Magic with other worlds. Reserved List cards are never printed again.",
} as const;

/** Any, All and None, for the picks of one filter. */
export const MATCH_NOTES: Record<Match, string> = {
  any: "At least 1 of your picks.",
  all: "Every one of your picks.",
  none: "None of your picks: cards that have one are left out.",
};

export const SCOPE_NOTES = {
  identity:
    "Every color on the card, the symbols in its rules text too. Commander decks go by this.",
  colors: "Only the colors the card itself is.",
} as const;

export const COLOR_NOTES: Record<ColorMatch, string> = {
  within:
    "Only these colors, or fewer. Red and green finds red cards, green cards, red-green cards and colorless ones.",
  includes: "All of these colors, and maybe more. Red and green also finds red-green-blue cards.",
  exact: "Exactly these colors. Red and green finds only red-green cards.",
};

export const PRODUCES_NOTES: Record<ColorMatch, string> = {
  within: "Makes at least 1 of these, and nothing else.",
  includes: "Makes all of these, and maybe more.",
  exact: "Makes exactly these.",
};
