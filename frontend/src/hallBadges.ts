// The Hall's badges on the page -- spec 0019 (their tooltips), spec 0135 (the
// badge wall, tiers, and the leaderboard's medallions). Its own module, used
// by the Hall page only: the Lobby and Admin share hall.ts's chunk, and the
// catalogue is not theirs to download.

import {
  dayText,
  type HallBadgeHolder,
  type HallProgress,
  type HallWallBadge,
  type Tier,
} from "./hall";
import { capital, numberWord } from "./words";

/**
 * Spec 0114 (W2-151) -- a badge's name on its chip: "On Fire", never the run
 * the server writes after it ("On Fire: six wins in a row"), which the
 * tooltip says ({@link badgeTip}). Keeps the chip as short as it was.
 */
export function badgeName(badge: { key?: string; label?: string | null }): string {
  // Spec 0141: the server leaves the label out where it is the badge's name.
  const label = badge.label ?? (badge.key ? badgeInfo(badge.key)?.name : undefined) ?? "";
  return label.split(/:| · /)[0]!.trim();
}

/** Spec 0019 — what a badge means, for its tooltip. */
export function badgeTip(badge: { key: string; label?: string | null }): string {
  switch (badge.key) {
    case "belt":
      return "Holds the Champion's Belt right now.";
    case "on-fire": {
      return `${capital(numberWord(runOf(badge.label ?? "")))} wins in a row (a loss or a draw ends the run).`;
    }
    case "giant-slayer":
      return "Beat the player leading the season, this season.";
    case "speed-demon":
      return "Won a game by turn five this season.";
    case "never-conceded":
      return "Played ten or more games and never conceded one.";
    case "deck-master":
      return "Won with five or more different decks.";
    default:
      return badgeInfo(badge.key)?.how ?? badge.label ?? badge.key;
  }
}

/** Spec 0135 — the tier in words, never colour alone (owner decision 3). */
export const TIER_WORDS: Record<Tier, string> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

const TIER_RANK: Record<Tier, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };

/** Spec 0141 — the wall's sections, hardest first. */
export const TIER_ORDER: readonly Tier[] = ["legendary", "epic", "rare", "common"];

/** Spec 0141 — each section's one line (canvas redesign-1203-8-badges48). */
export const TIER_LINES: Record<Tier, string> = {
  legendary: "The rarest feats: a season, the Belt, or a game nobody forgets.",
  epic: "Hard to pull off, and worth showing off.",
  rare: "Takes a good game, a good deck, or a good week.",
  common: "Everyone's first steps into the Arena.",
};

/** Spec 0135 — one badge: its name, how it is earned, its tier and its symbol (drawn in the page). */
export interface BadgeInfo {
  key: string;
  name: string;
  how: string;
  tier: Tier;
  symbol: string;
}

/**
 * Spec 0141 — all 48 badges, 12 in each tier, in the canvas's order
 * (redesign-1203-8-badges48): Legendary, Epic, Rare, Common, each with its
 * words. "games" levels up: Regular, Veteran, Centurion ({@link GAME_LEVELS}),
 * all Common.
 */
export const BADGES: readonly BadgeInfo[] = [
  // Legendary.
  {
    key: "belt",
    name: "Belt Holder",
    how: "Holds the Champion's Belt right now.",
    tier: "legendary",
    symbol: "crown",
  },
  {
    key: "season-champion",
    name: "Season Champion",
    how: "Finished a season in first place.",
    tier: "legendary",
    symbol: "star",
  },
  {
    key: "flawless",
    name: "Flawless",
    how: "Won without losing a single life.",
    tier: "legendary",
    symbol: "gem",
  },
  {
    key: "nemesis",
    name: "Nemesis",
    how: "Beat the same player five times in a row.",
    tier: "legendary",
    symbol: "skull",
  },
  {
    key: "iron-wall",
    name: "Iron Wall",
    how: "Defended the Belt three times in one reign.",
    tier: "legendary",
    symbol: "shield",
  },
  {
    key: "against-the-odds",
    name: "Against the Odds",
    how: "Mulliganed down to five cards and still won.",
    tier: "legendary",
    symbol: "dice",
  },
  {
    key: "back-from-the-brink",
    name: "Back from the Brink",
    how: "Won after falling to three life or less.",
    tier: "legendary",
    symbol: "brink",
  },
  {
    key: "perfect-season",
    name: "Perfect Season",
    how: "Went a whole season unbeaten, five games or more.",
    tier: "legendary",
    symbol: "check",
  },
  {
    key: "grand-slam",
    name: "Grand Slam",
    how: "Won with a one-color deck in each of the five colors.",
    tier: "legendary",
    symbol: "five",
  },
  {
    key: "dynasty",
    name: "Dynasty",
    how: "Won two seasons.",
    tier: "legendary",
    symbol: "dynasty",
  },
  {
    key: "clean-sweep",
    name: "Clean Sweep",
    how: "Beat every other ranked player in one season.",
    tier: "legendary",
    symbol: "broom",
  },
  {
    key: "infinite",
    name: "Infinite",
    how: "Dealt 100 damage or gained 100 life in one game.",
    tier: "legendary",
    symbol: "infinity",
  },
  // Epic.
  {
    key: "speed-demon",
    name: "Speed Demon",
    how: "Won by turn five this season.",
    tier: "epic",
    symbol: "bolt",
  },
  {
    key: "giant-slayer",
    name: "Giant Slayer",
    how: "Beat the season's leader, this season.",
    tier: "epic",
    symbol: "sword",
  },
  {
    key: "loyal",
    name: "Loyal",
    how: "Won ten games with the same deck.",
    tier: "epic",
    symbol: "heart",
  },
  {
    key: "library-burner",
    name: "Library Burner",
    how: "Won by emptying the opponent's library.",
    tier: "epic",
    symbol: "books",
  },
  {
    key: "haymaker",
    name: "Haymaker",
    how: "Dealt 15 or more damage in one turn.",
    tier: "epic",
    symbol: "burst",
  },
  {
    key: "spellslinger",
    name: "Spellslinger",
    how: "Cast five or more spells in one turn.",
    tier: "epic",
    symbol: "sparkle",
  },
  {
    key: "deck-master",
    name: "Deck Master",
    how: "Won with five different decks.",
    tier: "epic",
    symbol: "cards",
  },
  {
    key: "alternate-ending",
    name: "Alternate Ending",
    how: "Won through a card that says you win the game.",
    tier: "epic",
    symbol: "book",
  },
  {
    key: "by-a-thread",
    name: "By a Thread",
    how: "Won with exactly one life left.",
    tier: "epic",
    symbol: "needle",
  },
  {
    key: "pacifist",
    name: "Pacifist",
    how: "Won without attacking once.",
    tier: "epic",
    symbol: "branch",
  },
  {
    key: "board-wipe",
    name: "Board Wipe",
    how: "Five or more creatures died at the same time.",
    tier: "epic",
    symbol: "wave",
  },
  {
    key: "mana-screwed",
    name: "Mana Screwed",
    how: "Won with two lands or fewer on the battlefield.",
    tier: "epic",
    symbol: "screw",
  },
  // Rare.
  {
    key: "on-fire",
    name: "On Fire",
    how: "Three wins in a row, and counting.",
    tier: "rare",
    symbol: "flame",
  },
  {
    key: "podium",
    name: "Podium",
    how: "Finished a season in the top three.",
    tier: "rare",
    symbol: "podium",
  },
  {
    key: "upset",
    name: "Upset",
    how: "Beat a player rated 100 or more above you.",
    tier: "rare",
    symbol: "target",
  },
  {
    key: "fountain-of-youth",
    name: "Fountain of Youth",
    how: "Reached 40 life in a game.",
    tier: "rare",
    symbol: "fountain",
  },
  {
    key: "overkill",
    name: "Overkill",
    how: "Won with your opponent at −10 life or below.",
    tier: "rare",
    symbol: "overkill",
  },
  {
    key: "usurper",
    name: "Usurper",
    how: "Took the Belt from its holder.",
    tier: "rare",
    symbol: "fist",
  },
  {
    key: "peacemaker",
    name: "Peacemaker",
    how: "Drew a game. It's rarer than you think.",
    tier: "rare",
    symbol: "peace",
  },
  {
    key: "venomous",
    name: "Venomous",
    how: "Won with poison counters.",
    tier: "rare",
    symbol: "vial",
  },
  {
    key: "domain",
    name: "Domain",
    how: "Had all five basic land types on the battlefield at once.",
    tier: "rare",
    symbol: "pentagon",
  },
  {
    key: "hat-trick",
    name: "Hat-trick",
    how: "Won three games in one day.",
    tier: "rare",
    symbol: "hat",
  },
  {
    key: "old-rivals",
    name: "Old Rivals",
    how: "Played 25 games against the same player.",
    tier: "rare",
    symbol: "swords",
  },
  {
    key: "blackjack",
    name: "Blackjack",
    how: "Dealt exactly 21 damage in a game.",
    tier: "rare",
    symbol: "spade",
  },
  // Common.
  {
    key: "first-blood",
    name: "First Blood",
    how: "Won a first game.",
    tier: "common",
    symbol: "drop",
  },
  {
    key: "games",
    name: "Regular",
    how: "Played ten games, then 25 for Veteran and 100 for Centurion.",
    tier: "common",
    symbol: "scroll",
  },
  {
    key: "night-owl",
    name: "Night Owl",
    how: "Finished a game after midnight.",
    tier: "common",
    symbol: "moon",
  },
  {
    key: "iron-man",
    name: "Iron Man",
    how: "Played five games in one day.",
    tier: "common",
    symbol: "sun",
  },
  {
    key: "wooden-spoon",
    name: "Wooden Spoon",
    how: "Finished a season dead last. Wear it proudly.",
    tier: "common",
    symbol: "spoon",
  },
  {
    key: "never-conceded",
    name: "Never Conceded",
    how: "Played ten games and never conceded one.",
    tier: "common",
    symbol: "flag",
  },
  {
    key: "marathon",
    name: "Marathon",
    how: "Won a game that reached turn 20.",
    tier: "common",
    symbol: "glass",
  },
  {
    key: "swarm",
    name: "Swarm",
    how: "Made ten or more tokens in one game.",
    tier: "common",
    symbol: "swarm",
  },
  {
    key: "mono-mage",
    name: "Mono Mage",
    how: "Won with a one-color deck.",
    tier: "common",
    symbol: "orb",
  },
  {
    key: "life-to-spare",
    name: "Life to Spare",
    how: "Won with 30 life or more.",
    tier: "common",
    symbol: "plus",
  },
  {
    key: "generous",
    name: "Generous",
    how: "Shared a deck with another player.",
    tier: "common",
    symbol: "gift",
  },
  {
    key: "mana-flooded",
    name: "Mana Flooded",
    how: "Won with twelve or more lands on the battlefield.",
    tier: "common",
    symbol: "flood",
  },
];

/** Spec 0135 — the "games" badge's levels: games played, name and tier. */
export const GAME_LEVELS: readonly { games: number; name: string; tier: Tier }[] = [
  { games: 10, name: "Regular", tier: "common" },
  // Spec 0141: Common at every level (the ring matches its section).
  { games: 25, name: "Veteran", tier: "common" },
  { games: 100, name: "Centurion", tier: "common" },
];

export function badgeInfo(key: string): BadgeInfo | undefined {
  return BADGES.find((b) => b.key === key);
}

/** A row badge's tier: the server's, else the catalogue's. */
export function tierOf(badge: { key: string; tier?: Tier | null | undefined }): Tier {
  return badge.tier ?? badgeInfo(badge.key)?.tier ?? "common";
}

/** Spec 0135 — the badge filters on the wall. */
export type WallFilter = "everyone" | "mine" | "todo";

/** Spec 0135 — one medallion on the wall, as the viewer sees it. */
export interface WallEntry {
  info: BadgeInfo;
  /** The name shown: a level's for "games" ("Veteran"). */
  name: string;
  tier: Tier;
  holders: HallBadgeHolder[];
  /** The viewer's own, if they have it. */
  mine: HallBadgeHolder | null;
  /** How far the viewer is ("31 of 100"), when the badge counts towards something. */
  progress: { have: number; need: number; next?: string } | null;
}

/**
 * Spec 0135 — the wall, in its order: the viewer's badges first (newest
 * first), then the ones they are closest to, then the rest as listed.
 */
export function wallEntries(
  hall: { badges?: HallWallBadge[] | undefined; progress?: HallProgress[] | undefined },
  me: string | null,
): WallEntry[] {
  const holdersOf = new Map((hall.badges ?? []).map((b) => [b.key, b.holders]));
  const progressOf = new Map((hall.progress ?? []).map((p) => [p.key, p]));
  const entries = BADGES.map((info): WallEntry => {
    const holders = holdersOf.get(info.key) ?? [];
    const mine = (me && holders.find((h) => h.userId === me)) || null;
    const raw = progressOf.get(info.key);
    let name = info.name;
    let tier = info.tier;
    let progress: WallEntry["progress"] = raw ? { have: raw.have, need: raw.need } : null;
    if (info.key === "games") {
      // The level the viewer has; otherwise the first, with the next level's count.
      const level = GAME_LEVELS[(mine?.level ?? 1) - 1]!;
      name = level.name;
      tier = level.tier;
      const next = raw && GAME_LEVELS.find((l) => l.games === raw.need);
      if (raw && next && mine) progress = { have: raw.have, need: raw.need, next: next.name };
    }
    return { info, name, tier, holders, mine, progress };
  });
  const share = (e: WallEntry) =>
    e.progress && e.progress.need > 0 ? e.progress.have / e.progress.need : 0;
  const mine = entries
    .filter((e) => e.mine)
    .sort((a, b) => Date.parse(b.mine!.at) - Date.parse(a.mine!.at));
  const close = entries.filter((e) => !e.mine && share(e) > 0).sort((a, b) => share(b) - share(a));
  const rest = entries.filter((e) => !e.mine && share(e) === 0);
  return [...mine, ...close, ...rest];
}

/** Spec 0135 — the wall's filters: Everyone's (all), Mine, Still to earn. */
export function filterWall(entries: WallEntry[], filter: WallFilter): WallEntry[] {
  if (filter === "mine") return entries.filter((e) => e.mine);
  if (filter === "todo") return entries.filter((e) => !e.mine);
  return entries;
}

/** Spec 0135 — "31 of 100", "four of five" (counts to ten in words, as everywhere). */
export function progressText(progress: { have: number; need: number; next?: string }): string {
  const count = `${numberWord(progress.have)} of ${numberWord(progress.need)}`;
  return progress.next ? `${count} to ${progress.next}` : count;
}

/** Spec 0135 — when a player earned a badge, for the hover: "Pat earned it on Nov 3", "Pat: Veteran since Nov 3". */
export function earnedText(holder: HallBadgeHolder, name: string): string {
  const level = holder.level ? GAME_LEVELS[holder.level - 1] : undefined;
  return level
    ? `${name}: ${level.name} since ${dayText(holder.at)}`
    : `${name} earned it on ${dayText(holder.at)}`;
}

/**
 * Spec 0141 (3A) — the leaderboard's badges: every one, Legendary first, then
 * Epic, Rare, Common (the server's order kept inside a tier: the newest
 * first). No "+N".
 */
export function rowBadges<T extends { key: string; tier?: Tier | null | undefined }>(
  badges: T[],
): T[] {
  return [...badges].sort((a, b) => TIER_RANK[tierOf(b)] - TIER_RANK[tierOf(a)]);
}

/** Spec 0141 — one tier's section of the wall: its badges, in the wall's order, after the filter. */
export interface WallSection {
  tier: Tier;
  /** How many badges the tier has in all (12). */
  count: number;
  entries: WallEntry[];
}

/**
 * Spec 0141 — the wall in four sections, Legendary to Common, each its
 * badges in the wall's order (earned newest first, then closest, then the
 * rest); the filter works within each section, and a section it leaves
 * empty is not shown.
 */
export function wallSections(entries: WallEntry[], filter: WallFilter): WallSection[] {
  const shown = filterWall(entries, filter);
  return TIER_ORDER.map((tier) => ({
    tier,
    count: BADGES.filter((b) => b.tier === tier).length,
    entries: shown.filter((e) => e.info.tier === tier),
  })).filter((section) => section.entries.length > 0);
}

/**
 * The run in an On Fire badge's label, whether the server writes it in
 * digits ("On Fire · 5") or words ("On Fire: five wins in a row"); three,
 * the badge's least, when it says neither.
 */
function runOf(label: string): number {
  const digits = label.match(/\d+/)?.[0];
  if (digits) return Number(digits);
  const words = label.toLowerCase().split(/[^a-z]+/);
  for (let n = 10; n >= 0; n--) if (words.includes(numberWord(n))) return n;
  return 3;
}
