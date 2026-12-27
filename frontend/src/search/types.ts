// Spec 0273 -- the search file the server sends (server cards/SearchFile.kt),
// the criteria a search is made of, and what the engine answers.

/** The search file, as GET /api/cards/search/{id} sends it (columns, one entry per card / set / printing). */
export interface SearchFile {
  format: number;
  id: string;
  list: string | null;
  catalogs: Record<string, string[]>;
  cards: {
    name: string[];
    nameSearch: string[];
    oracleId: (string | null)[];
    typeLine: string[];
    oracleText: string[];
    manaCost: string[];
    backManaCost: string[];
    cmc: number[];
    power: (string | null)[];
    toughness: (string | null)[];
    loyalty: (string | null)[];
    defense: (string | null)[];
    backPower: (string | null)[];
    backToughness: (string | null)[];
    backLoyalty: (string | null)[];
    backDefense: (string | null)[];
    colors: number[];
    backColors: (number | null)[];
    identity: number[];
    produced: number[];
    traits: number[];
    keywords: string[][];
    layout: (string | null)[];
    kind: string[];
    hasManaCost: number[];
    reserved: number[];
    gameChanger: number[];
    playable: number[];
  };
  sets: {
    code: string[];
    name: (string | null)[];
    type: (string | null)[];
    universesBeyond: number[];
  };
  /** Spec 0287 -- Scryfall's formats, the well-known ones first. */
  formats: { key: string[]; name: string[] };
  /** The distinct sets of statuses: for each format, l(egal), r(estricted), b(anned), n(ot legal) or -. */
  legalities: string[];
  printings: {
    card: number[];
    /** Into `legalities`. */
    legality: number[];
    set: number[];
    id: string[];
    number: string[];
    rarity: (string | null)[];
    released: (string | null)[];
    lang: string[];
    games: number[];
  };
}

/** The file format this engine reads. */
export const SEARCH_FILE_FORMAT = 2;

/** Any / All / None, as the Windows app's Match boxes. */
export type Match = "any" | "all" | "none";
export type ColorMatch = "within" | "includes" | "exact";
/** Playable is legal or restricted, as the Windows app. */
export type FormatStatus = "playable" | "banned" | "restricted";
export type GameChangers = "any" | "none" | "only";

/** One search: every filter of the Windows Deck Builder's Search (spec 0273), plus Arena's "Only cards Arena can play". */
export interface Criteria {
  name: string;
  /** Exact names (a picked suggestion); they win over `name`. */
  names: string[];
  text: string[];
  textMode: Match;
  cardTypes: string[];
  cardTypeMode: Match;
  supertypes: string[];
  supertypeMode: Match;
  subtypes: string[];
  subtypeMode: Match;
  keywords: string[];
  keywordMode: Match;
  colors: string[];
  colorMode: ColorMatch;
  colorScope: "identity" | "colors";
  produces: string[];
  producesMode: ColorMatch;
  cmcMin: number | null;
  cmcMax: number | null;
  powerMin: number | null;
  powerMax: number | null;
  toughnessMin: number | null;
  toughnessMax: number | null;
  loyaltyMin: number | null;
  loyaltyMax: number | null;
  defenseMin: number | null;
  defenseMax: number | null;
  pips: string[];
  pipMin: number | null;
  pipMode: Match;
  manaFeatures: string[];
  manaFeatureMode: Match;
  specialProperties: string[];
  specialPropertyMode: Match;
  statusProperties: string[];
  statusPropertyMode: Match;
  layouts: string[];
  layoutMode: "any" | "none";
  rarities: string[];
  releasedFrom: number | null;
  releasedTo: number | null;
  games: string[];
  paperOnly: boolean;
  /** Null: every set type; an empty list finds nothing (as the Windows app). */
  setTypes: string[] | null;
  setCodes: string[] | null;
  /** "" is every language. */
  lang: string;
  contentTypes: string[];
  onlyPlayable: boolean;
  /** Spec 0287 -- a format's key, or null for any; for decks played elsewhere (FMT-001). */
  fmt: string | null;
  fmtStatus: FormatStatus;
  /** Commander's Game Changers. */
  gameChangers: GameChangers;
}

/** The Windows app's Search as it opens (ui/search.py), with Arena's playable box off. */
export const DEFAULT_CRITERIA: Criteria = {
  name: "",
  names: [],
  text: [],
  textMode: "all",
  cardTypes: [],
  cardTypeMode: "any",
  supertypes: [],
  supertypeMode: "any",
  subtypes: [],
  subtypeMode: "any",
  keywords: [],
  keywordMode: "any",
  colors: [],
  colorMode: "within",
  colorScope: "identity",
  produces: [],
  producesMode: "includes",
  cmcMin: null,
  cmcMax: null,
  powerMin: null,
  powerMax: null,
  toughnessMin: null,
  toughnessMax: null,
  loyaltyMin: null,
  loyaltyMax: null,
  defenseMin: null,
  defenseMax: null,
  pips: [],
  pipMin: 1,
  pipMode: "all",
  manaFeatures: [],
  manaFeatureMode: "any",
  specialProperties: [],
  specialPropertyMode: "any",
  statusProperties: [],
  statusPropertyMode: "any",
  layouts: [],
  layoutMode: "any",
  rarities: [],
  releasedFrom: null,
  releasedTo: null,
  games: ["paper", "arena", "mtgo"],
  paperOnly: false,
  setTypes: null,
  setCodes: null,
  lang: "en",
  contentTypes: ["card"],
  onlyPlayable: false,
  fmt: null,
  fmtStatus: "playable",
  gameChangers: "any",
};

/**
 * Spec 0287 -- [q] for [fmt], or for any format. Game Changers are
 * Commander's: another format has none to filter by.
 */
export const inFormat = (q: Criteria, fmt: string | null): Criteria => ({
  ...q,
  fmt,
  fmtStatus: fmt === null ? "playable" : q.fmtStatus,
  gameChangers: fmt === "commander" ? q.gameChangers : "any",
});

export type NumberField = "cmc" | "power" | "toughness" | "loyalty" | "defense";

/** The live counts: for every choice, how many printings picking it would leave. */
export interface Context {
  resultCount: number;
  /** Spec 0292 -- the cards those printings are of. */
  cardCount: number;
  cardTypeCounts: Record<string, number>;
  supertypeCounts: Record<string, number>;
  subtypeCounts: Record<string, number>;
  keywordCounts: Record<string, number>;
  colorCounts: Record<string, number>;
  producesCounts: Record<string, number>;
  layoutCounts: Record<string, number>;
  rarityCounts: Record<string, number>;
  setTypeCounts: Record<string, number>;
  setCounts: Record<string, number>;
  manaFeatureCounts: Record<string, number>;
  specialPropertyCounts: Record<string, number>;
  statusPropertyCounts: Record<string, number>;
  contentCounts: Record<string, number>;
  gameCounts: Record<string, number>;
  releaseYearCounts: Record<string, number>;
  /** The range still possible for each number filter (null: none), and how many printings have one. */
  numericRanges: Record<NumberField, [number, number] | null>;
  numericApplicability: Record<NumberField, number>;
  pipCounts: Record<string, number>;
  englishCount: number;
  allLanguageCount: number;
  playableCount: number;
  /** Each format's printings of the status picked, and the picked format's of each status. */
  formatCounts: Record<string, number>;
  formatStatusCounts: Record<FormatStatus, number>;
  gameChangerCounts: Record<GameChangers, number>;
}

/** The choices each list offers for a scope (Search Scope, Printing Type, set types). */
export interface Vocabulary {
  cardTypes: string[];
  supertypes: string[];
  /** [subtype, its category] */
  subtypes: [string, string][];
  /** [mechanic, "Keyword ability" / "Keyword action" / "Ability word"] */
  keywords: [string, string][];
  /** [layout, printings] */
  layouts: [string, number][];
  /** Layouts the same as a same-named type, subtype or mechanic (the Windows app hides them). */
  equivalentLayouts: string[];
  rarities: string[];
  releaseYears: string[];
  /** [set type, sets] */
  setTypes: [string, number][];
  /** [code, name], newest first */
  sets: [string, string][];
  /** [key, name] of every format with a card that can be played in it */
  formats: [string, string][];
}

/** Spec 0277 -- what the deck stats read of a card: masks are COLOR_BITS (W 1, U 2, B 4, R 8, G 16, C 32). */
export interface CardFacts {
  name: string;
  typeLine: string;
  manaCost: string;
  cmc: number;
  identity: number;
  produced: number;
}

/** One printing as Pictures and List show it. */
export interface PagePrinting {
  id: string;
  name: string;
  set: string;
  setName: string | null;
  number: string;
  year: string;
  playable: boolean;
  manaCost: string;
  typeLine: string;
  /** The rules text as the file holds it: folded for searching, never shown. */
  foldedRules: string;
  cmc: number;
  /** Of either face, as letters in the order W U B R G. */
  colors: string;
  keywords: string[];
  power: string | null;
  toughness: string | null;
  rarity: string | null;
  layout: string | null;
}
