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
export function badgeName(badge: { label: string }): string {
  return badge.label.split(/:| · /)[0]!.trim();
}

/** Spec 0019 — what a badge means, for its tooltip. */
export function badgeTip(badge: { key: string; label: string }): string {
  switch (badge.key) {
    case "belt":
      return "Holds the Champion's Belt right now.";
    case "on-fire": {
      return `${capital(numberWord(runOf(badge.label)))} wins in a row (a loss or a draw ends the run).`;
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
      return badgeInfo(badge.key)?.how ?? badge.label;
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

/** Spec 0135 — one badge: its name, how it is earned, its tier and its symbol (drawn in the page). */
export interface BadgeInfo {
  key: string;
  name: string;
  how: string;
  tier: Tier;
  symbol: string;
}

/**
 * Spec 0135 — every badge, today's six then the fifteen new (canvas 2's
 * list), then spec 0136's ten from each game's numbers. "games" levels up: Regular, Veteran, Centurion ({@link GAME_LEVELS}).
 */
export const BADGES: readonly BadgeInfo[] = [
  {
    key: "belt",
    name: "Belt Holder",
    how: "Holds the Champion's Belt right now.",
    tier: "legendary",
    symbol: "crown",
  },
  {
    key: "on-fire",
    name: "On Fire",
    how: "Three wins in a row, and counting.",
    tier: "epic",
    symbol: "flame",
  },
  {
    key: "giant-slayer",
    name: "Giant Slayer",
    how: "Beat the season's leader, this season.",
    tier: "rare",
    symbol: "sword",
  },
  {
    key: "speed-demon",
    name: "Speed Demon",
    how: "Won by turn five this season.",
    tier: "rare",
    symbol: "bolt",
  },
  {
    key: "never-conceded",
    name: "Never Conceded",
    how: "Played ten games and never conceded one.",
    tier: "rare",
    symbol: "flag",
  },
  {
    key: "deck-master",
    name: "Deck Master",
    how: "Won with five different decks.",
    tier: "epic",
    symbol: "cards",
  },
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
    key: "usurper",
    name: "Usurper",
    how: "Took the Belt from its holder.",
    tier: "rare",
    symbol: "fist",
  },
  {
    key: "iron-wall",
    name: "Iron Wall",
    how: "Defended the Belt three times in one reign.",
    tier: "epic",
    symbol: "shield",
  },
  {
    key: "season-champion",
    name: "Season Champion",
    how: "Finished a season in first place.",
    tier: "legendary",
    symbol: "star",
  },
  {
    key: "podium",
    name: "Podium",
    how: "Finished a season in the top three.",
    tier: "rare",
    symbol: "podium",
  },
  {
    key: "wooden-spoon",
    name: "Wooden Spoon",
    how: "Finished a season dead last. Wear it proudly.",
    tier: "common",
    symbol: "spoon",
  },
  {
    key: "marathon",
    name: "Marathon",
    how: "Won a game that reached turn 20.",
    tier: "rare",
    symbol: "glass",
  },
  {
    key: "upset",
    name: "Upset",
    how: "Beat a player rated 100 or more above you.",
    tier: "rare",
    symbol: "target",
  },
  {
    key: "nemesis",
    name: "Nemesis",
    how: "Beat the same player five times in a row.",
    tier: "epic",
    symbol: "skull",
  },
  {
    key: "loyal",
    name: "Loyal",
    how: "Won ten games with the same deck.",
    tier: "rare",
    symbol: "heart",
  },
  {
    key: "alternate-ending",
    name: "Alternate Ending",
    how: "Won through a card that says you win the game.",
    tier: "epic",
    symbol: "book",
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
    key: "peacemaker",
    name: "Peacemaker",
    how: "Drew a game. It's rarer than you think.",
    tier: "rare",
    symbol: "peace",
  },
  // Spec 0136 -- from each game's numbers: games before it have none, so these start empty.
  {
    key: "haymaker",
    name: "Haymaker",
    how: "Dealt 15 or more damage in one turn.",
    tier: "epic",
    symbol: "burst",
  },
  {
    key: "overkill",
    name: "Overkill",
    how: "Finished an opponent at −10 life or lower.",
    tier: "rare",
    symbol: "overkill",
  },
  {
    key: "flawless",
    name: "Flawless",
    how: "Won without losing a single life.",
    tier: "legendary",
    symbol: "gem",
  },
  {
    key: "back-from-the-brink",
    name: "Back from the Brink",
    how: "Won after falling to three life or less.",
    tier: "epic",
    symbol: "brink",
  },
  {
    key: "fountain-of-youth",
    name: "Fountain of Youth",
    how: "Reached 40 life in a game.",
    tier: "rare",
    symbol: "fountain",
  },
  {
    key: "venomous",
    name: "Venomous",
    how: "Won with poison counters.",
    tier: "rare",
    symbol: "vial",
  },
  {
    key: "library-burner",
    name: "Library Burner",
    how: "Won by emptying the opponent's library.",
    tier: "rare",
    symbol: "books",
  },
  {
    key: "swarm",
    name: "Swarm",
    how: "Made ten or more tokens in one game.",
    tier: "rare",
    symbol: "swarm",
  },
  {
    key: "spellslinger",
    name: "Spellslinger",
    how: "Cast five or more spells in one turn.",
    tier: "epic",
    symbol: "sparkle",
  },
  {
    key: "against-the-odds",
    name: "Against the Odds",
    how: "Mulliganed down to five cards and still won.",
    tier: "epic",
    symbol: "dice",
  },
];

/** Spec 0135 — the "games" badge's levels: games played, name and tier. */
export const GAME_LEVELS: readonly { games: number; name: string; tier: Tier }[] = [
  { games: 10, name: "Regular", tier: "common" },
  { games: 25, name: "Veteran", tier: "rare" },
  { games: 100, name: "Centurion", tier: "epic" },
];

export function badgeInfo(key: string): BadgeInfo | undefined {
  return BADGES.find((b) => b.key === key);
}

/** A row badge's tier: the server's, else the catalogue's. */
export function tierOf(badge: { key: string; tier?: Tier | undefined }): Tier {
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

/** Spec 0135 — the leaderboard's badges: the best three by tier, then how many more. */
export function bestBadges<T extends { key: string; tier?: Tier | undefined }>(
  badges: T[],
): { shown: T[]; rest: T[] } {
  const sorted = [...badges].sort((a, b) => TIER_RANK[tierOf(b)] - TIER_RANK[tierOf(a)]);
  return { shown: sorted.slice(0, 3), rest: sorted.slice(3) };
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
