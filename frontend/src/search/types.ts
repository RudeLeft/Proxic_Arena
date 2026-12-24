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
    playable: number[];
  };
  sets: {
    code: string[];
    name: (string | null)[];
    type: (string | null)[];
    universesBeyond: number[];
  };
  printings: {
    card: number[];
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
export const SEARCH_FILE_FORMAT = 1;

/** Any / All / None, as the Windows app's Match boxes. */
export type Match = "any" | "all" | "none";
export type ColorMatch = "within" | "includes" | "exact";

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
};

export type NumberField = "cmc" | "power" | "toughness" | "loyalty" | "defense";

/** The live counts: for every choice, how many printings picking it would leave. */
export interface Context {
  resultCount: number;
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
}

/** One printing in a result list. */
export interface ResultPrinting {
  id: string;
  name: string;
  set: string;
  number: string;
}
