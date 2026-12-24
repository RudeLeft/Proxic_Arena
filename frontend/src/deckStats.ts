// Spec 0277 (Phase 13 step 7, Decision 153) -- the deck stats' numbers, ported
// from the Windows app's mtgdb/deck/analysis.py (read only): types by the front
// face, colored symbols in costs and the cards that make each color, the curve
// and its breakdown by type or color, the average mana value, the opening-hand
// land odds and every card's draw odds (hypergeometric, going first: 7, 9 and
// 12 cards seen), and the sample hand. Main deck only, as the Windows app.
// UI-free: the stats window (BuilderStats.tsx) draws these.

/** One main-deck line as the stats read it, from the card file. */
export interface StatCard {
  name: string;
  quantity: number;
  typeLine: string;
  manaCost: string;
  cmc: number;
  /** Color identity letters (W U B R G). */
  identity: string[];
  /** Mana the card makes (W U B R G C); empty when it makes none. */
  produced: string[];
}

export const COLOR_LETTERS = ["W", "U", "B", "R", "G"] as const;
export type ColorLetter = (typeof COLOR_LETTERS)[number];

const TYPE_ORDER: [string, string][] = [
  ["Land", "Lands"],
  ["Creature", "Creatures"],
  ["Planeswalker", "Planeswalkers"],
  ["Battle", "Battles"],
  ["Instant", "Instants"],
  ["Sorcery", "Sorceries"],
  ["Artifact", "Artifacts"],
  ["Enchantment", "Enchantments"],
];

/** The type line of the face a card is played from ("Sorcery // Land" is a sorcery). */
export function frontFace(typeLine: string | null | undefined): string {
  const value = typeLine ?? "";
  const at = value.indexOf("//");
  return at >= 0 ? value.slice(0, at).trim() : value;
}

export const isLand = (card: { typeLine: string }) => frontFace(card.typeLine).includes("Land");

/** "Creatures", "Instants" ... "Other": the Windows app's classify_type. */
export function classifyType(typeLine: string | null | undefined): string {
  const value = frontFace(typeLine);
  for (const [needle, label] of TYPE_ORDER) if (value.includes(needle)) return label;
  return "Other";
}

const SYMBOL = /\{([^}]+)\}/g;
const bucketOf = (cmc: number) => Math.min(Math.trunc(cmc || 0), 7);

export interface DeckAnalysis {
  total: number;
  types: Record<string, number>;
  /** Nonland cards by mana value 0 to 7+. */
  curve: number[];
  averageManaValue: number;
  pips: Record<ColorLetter, number>;
  sources: Record<ColorLetter, number>;
  /** Cards that make any mana. */
  manaSourceCards: number;
  lands: number;
  /** Average lands in an opening seven, and the chance of 2 to 4. */
  landAverage: number;
  landChance: number;
}

const perColor = (): Record<ColorLetter, number> => ({ W: 0, U: 0, B: 0, R: 0, G: 0 });

/** analyze_deck: the stats in one pass over the main deck. */
export function analyzeDeck(cards: StatCard[]): DeckAnalysis {
  const curve = new Array<number>(8).fill(0);
  const pips = perColor();
  const sources = perColor();
  const types: Record<string, number> = {};
  let total = 0;
  let lands = 0;
  let manaValue = 0;
  let spells = 0;
  let manaSourceCards = 0;
  for (const card of cards) {
    const q = card.quantity;
    total += q;
    const label = classifyType(card.typeLine);
    types[label] = (types[label] ?? 0) + q;
    for (const [, token] of card.manaCost.toUpperCase().matchAll(SYMBOL))
      for (const color of COLOR_LETTERS) if (token!.includes(color)) pips[color] += q;
    if (card.produced.length > 0) {
      manaSourceCards += q;
      for (const color of COLOR_LETTERS) if (card.produced.includes(color)) sources[color] += q;
    }
    if (isLand(card)) {
      lands += q;
      continue;
    }
    manaValue += (card.cmc || 0) * q;
    spells += q;
    curve[bucketOf(card.cmc)]! += q;
  }
  const [landAverage, landChance] = landOdds(total, lands);
  return {
    total,
    types,
    curve,
    averageManaValue: spells ? manaValue / spells : 0,
    pips,
    sources,
    manaSourceCards,
    lands,
    landAverage,
    landChance,
  };
}

/** The Windows app's light-color rule: no card makes it, or fewer than half its symbols do. */
export const isLight = (pips: number, sources: number) =>
  (pips > 0 && sources === 0) || (pips > 0 && sources > 0 && sources * 2 < pips);

export const TYPE_SEGMENTS = [
  "Creatures",
  "Instants",
  "Sorceries",
  "Artifacts",
  "Enchantments",
  "Planeswalkers",
  "Battles",
  "Other",
] as const;
export const COLOR_SEGMENTS = ["W", "U", "B", "R", "G", "Multi", "Colorless"] as const;

/** curve_breakdown: the eight nonland buckets split by type or by color identity. */
export function curveBreakdown(
  cards: StatCard[],
  mode: "type" | "color",
): { labels: readonly string[]; buckets: Record<string, number>[] } {
  const labels: readonly string[] = mode === "type" ? TYPE_SEGMENTS : COLOR_SEGMENTS;
  const segment = (card: StatCard): string => {
    if (mode === "type") {
      const label = classifyType(card.typeLine);
      return labels.includes(label) ? label : "Other";
    }
    if (card.identity.length === 0) return "Colorless";
    return card.identity.length > 1 ? "Multi" : card.identity[0]!;
  };
  const buckets = Array.from({ length: 8 }, () =>
    Object.fromEntries(labels.map((l) => [l, 0])),
  ) as Record<string, number>[];
  for (const card of cards) {
    if (isLand(card)) continue;
    buckets[bucketOf(card.cmc)]![segment(card)]! += card.quantity;
  }
  return { labels, buckets };
}

/** n choose k (exact for Open Format's 100 cards: comb(100, 12) is under 2^53). */
function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  const m = Math.min(k, n - k);
  let r = 1;
  for (let i = 1; i <= m; i += 1) r = (r * (n - m + i)) / i;
  return r < 2 ** 53 ? Math.round(r) : r;
}

/** The chance of drawing at least [want] of [copies] in [draws] cards from [deckSize]. */
export function hyperAtLeast(deckSize: number, copies: number, draws: number, want = 1): number {
  if (deckSize <= 0 || copies <= 0 || draws <= 0) return 0;
  const n = Math.min(draws, deckSize);
  const total = comb(deckSize, n);
  let misses = 0;
  for (let count = 0; count < Math.min(want, copies + 1); count += 1)
    if (count <= n && copies >= count && deckSize - copies >= n - count)
      misses += comb(copies, count) * comb(deckSize - copies, n - count);
  return 1 - misses / total;
}

/** The chance of drawing between [lower] and [upper] (both counted) of [copies]. */
export function hyperBetween(
  deckSize: number,
  copies: number,
  draws: number,
  lower: number,
  upper: number,
): number {
  if (deckSize <= 0 || draws <= 0) return 0;
  const n = Math.min(draws, deckSize);
  const total = comb(deckSize, n);
  let favorable = 0;
  for (let count = lower; count <= upper; count += 1)
    if (count >= 0 && count <= copies && n - count <= deckSize - copies && count <= n)
      favorable += comb(copies, count) * comb(deckSize - copies, n - count);
  return favorable / total;
}

/** _land_odds: average lands in an opening seven, and the chance of 2 to 4. */
export function landOdds(deckSize: number, lands: number): [number, number] {
  if (deckSize <= 0) return [0, 0];
  const draws = Math.min(7, deckSize);
  return [(draws * lands) / deckSize, hyperBetween(deckSize, lands, draws, 2, 4)];
}

/** opening_land_stats: main-deck size, lands, average lands in seven, chance of 2 to 4. */
export function openingLandStats(cards: StatCard[]): [number, number, number, number] {
  const size = cards.reduce((n, c) => n + c.quantity, 0);
  const lands = cards.filter(isLand).reduce((n, c) => n + c.quantity, 0);
  if (size === 0) return [0, 0, 0, 0];
  const [average, chance] = landOdds(size, lands);
  return [size, lands, average, chance];
}

/** The chance of exactly 0 to 7 lands in the opening seven (the bars under the land odds). */
export const landChances = (deckSize: number, lands: number): number[] =>
  Array.from({ length: 8 }, (_, k) => hyperBetween(deckSize, lands, Math.min(7, deckSize), k, k));

export interface DrawOdds {
  deckSize: number;
  copies: number;
  opening: number;
  turn3: number;
  turn6: number;
}

/** card_draw_odds: every copy of [name] in the main deck, going first (7, 9 and 12 cards seen). */
export function cardDrawOdds(cards: StatCard[], name: string): DrawOdds {
  const deckSize = cards.reduce((n, c) => n + c.quantity, 0);
  const copies = cards.filter((c) => c.name === name).reduce((n, c) => n + c.quantity, 0);
  return {
    deckSize,
    copies,
    opening: hyperAtLeast(deckSize, copies, Math.min(7, deckSize)),
    turn3: hyperAtLeast(deckSize, copies, Math.min(9, deckSize)),
    turn6: hyperAtLeast(deckSize, copies, Math.min(12, deckSize)),
  };
}

/** Every copy of every line, shuffled (Fisher-Yates): a sample hand is its first seven. */
export function shuffled<T extends { quantity: number }>(lines: T[], random = Math.random): T[] {
  const pool: T[] = [];
  for (const line of lines) for (let i = 0; i < line.quantity; i += 1) pool.push(line);
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool;
}

/** A chance as the stats show it: 39.9%, or "less than 0.1%". */
export const percent = (x: number) =>
  x > 0 && x < 0.0005 ? "less than 0.1%" : `${(100 * x).toFixed(1)}%`;

const BITS: [string, number][] = [
  ["W", 1],
  ["U", 2],
  ["B", 4],
  ["R", 8],
  ["G", 16],
  ["C", 32],
];
/** The letters of a card file color mask (W 1, U 2, B 4, R 8, G 16, C 32). */
export const lettersOf = (mask: number) => BITS.filter(([, bit]) => mask & bit).map(([l]) => l);

/**
 * A deck line as the stats read it: its numbers from the card file's [facts];
 * a card the file does not hold keeps the check's type line and mana value.
 */
export function statCardOf(
  name: string,
  quantity: number,
  facts: {
    typeLine: string;
    manaCost: string;
    cmc: number;
    identity: number;
    produced: number;
  } | null,
  known: { typeLine: string; cmc: number } | null,
): StatCard {
  return {
    name,
    quantity,
    typeLine: facts?.typeLine ?? known?.typeLine ?? "",
    manaCost: facts?.manaCost ?? "",
    cmc: facts?.cmc ?? known?.cmc ?? 0,
    identity: facts ? lettersOf(facts.identity).filter((l) => l !== "C") : [],
    produced: facts ? lettersOf(facts.produced) : [],
  };
}
