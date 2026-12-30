// The Hall's badges on the page: the catalogue, a badge's words, and the wall's
// order. Its own module, so the Lobby and Admin, which use the Belt's words,
// don't download the catalogue.

import { gameDate } from "../base/dates";
import {
  type HallBadgeHolder,
  type HallProgress,
  type HallRowBadge,
  type HallWallBadge,
  type Tier,
} from "./hall";

/** A badge's name: "On Fire", without the run the server's label adds ("On Fire: 6 wins in a row"). */
export function badgeName(badge: { key?: string; label?: string | null | undefined }): string {
  const label = badge.label ?? (badge.key ? badgeInfo(badge.key)?.name : undefined) ?? "";
  return label.split(/:| · /)[0]!.trim();
}

/** What a badge means, for its note: the catalogue's words, or how long an On Fire run is. */
export function badgeTip({ key, label, run }: HallRowBadge): string {
  const wins = key === "on-fire" ? (run ?? label?.match(/\d+/)?.[0]) : undefined;
  if (wins) return `${wins} wins in a row (a loss or a draw ends the run).`;
  return badgeInfo(key)?.how ?? label ?? key;
}

/** Owner's choice: a badge's tier is always said in words as well as shown by its ring. */
export const TIER_WORDS: Record<Tier, string> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

const TIER_RANK: Record<Tier, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };

/** The wall's sections, hardest first. */
const TIER_ORDER: readonly Tier[] = ["legendary", "epic", "rare", "common"];

/** One badge: its name, how it is earned, its tier and its symbol (drawn in the page). */
interface BadgeInfo {
  key: string;
  name: string;
  how: string;
  tier: Tier;
  symbol: string;
}

/**
 * All 48 badges, 12 in each tier, in the wall's order. "games" levels up:
 * Regular, Veteran, Centurion ({@link GAME_LEVELS}).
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
    how: "Beat the same player 5 times in a row.",
    tier: "legendary",
    symbol: "skull",
  },
  {
    key: "iron-wall",
    name: "Iron Wall",
    how: "Defended the Belt 3 times in one reign.",
    tier: "legendary",
    symbol: "shield",
  },
  {
    key: "against-the-odds",
    name: "Against the Odds",
    how: "Mulliganed down to 5 cards and still won.",
    tier: "legendary",
    symbol: "dice",
  },
  {
    key: "back-from-the-brink",
    name: "Back from the Brink",
    how: "Won after falling to 3 life or less.",
    tier: "legendary",
    symbol: "brink",
  },
  {
    key: "perfect-season",
    name: "Perfect Season",
    how: "Went a whole season unbeaten, 5 games or more.",
    tier: "legendary",
    symbol: "check",
  },
  {
    key: "grand-slam",
    name: "Grand Slam",
    how: "Won with a one-color deck in each of the 5 colors.",
    tier: "legendary",
    symbol: "five",
  },
  {
    key: "dynasty",
    name: "Dynasty",
    how: "Won 2 seasons.",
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
    how: "Won by turn 5 this season.",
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
    how: "Won 10 games with the same deck.",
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
    how: "Cast 5 or more spells in one turn.",
    tier: "epic",
    symbol: "sparkle",
  },
  {
    key: "deck-master",
    name: "Deck Master",
    how: "Won with 5 different decks.",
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
    how: "5 or more creatures died at the same time.",
    tier: "epic",
    symbol: "wave",
  },
  {
    key: "mana-screwed",
    name: "Mana Screwed",
    how: "Won with 2 lands or fewer on the battlefield.",
    tier: "epic",
    symbol: "screw",
  },
  // Rare.
  {
    key: "on-fire",
    name: "On Fire",
    how: "3 wins in a row, and counting.",
    tier: "rare",
    symbol: "flame",
  },
  {
    key: "podium",
    name: "Podium",
    how: "Finished a season in the top 3.",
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
    how: "Reached 40 life, or 60 in Commander.",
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
    how: "Had all 5 basic land types on the battlefield at once.",
    tier: "rare",
    symbol: "pentagon",
  },
  {
    key: "hat-trick",
    name: "Hat-Trick",
    how: "Won 3 games in one day.",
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
    how: "Played 10 games, then 25 for Veteran and 100 for Centurion.",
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
    how: "Played 5 games in one day.",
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
    how: "Played 10 games and never conceded one.",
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
    how: "Made 10 or more tokens in one game.",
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
    how: "Won with 30 life or more, or 50 in Commander.",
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
    how: "Won with 12 or more lands on the battlefield.",
    tier: "common",
    symbol: "flood",
  },
];

/** The "games" badge's levels. */
const GAME_LEVELS: readonly { games: number; name: string }[] = [
  { games: 10, name: "Regular" },
  { games: 25, name: "Veteran" },
  { games: 100, name: "Centurion" },
];

/** The level a holder of the "games" badge has reached; undefined for any other badge. */
export const gamesLevel = (holder: HallBadgeHolder) => GAME_LEVELS[(holder.level ?? 0) - 1];

export function badgeInfo(key: string): BadgeInfo | undefined {
  return BADGES.find((b) => b.key === key);
}

export function tierOf(key: string): Tier {
  return badgeInfo(key)?.tier ?? "common";
}

/** The wall's filters: Everyone's (all), Mine, Still to Earn. */
export type WallFilter = "everyone" | "mine" | "todo";

/** One medallion on the wall, as the viewer sees it. */
export interface WallEntry {
  info: BadgeInfo;
  /** The name shown: a level's for "games" ("Veteran"). */
  name: string;
  holders: HallBadgeHolder[];
  /** The viewer's own, if they have it. */
  mine: HallBadgeHolder | null;
  /** How far the viewer is ("31 of 100"), when the badge counts towards something. */
  progress: { have: number; need: number; next?: string } | null;
}

/**
 * The wall, in its order: the viewer's badges first (newest first), then the
 * ones they are closest to, then the rest as listed.
 */
export function wallEntries(
  hall: { badges: HallWallBadge[]; progress: HallProgress[] },
  me: string | null,
): WallEntry[] {
  const holdersOf = new Map(hall.badges.map((b) => [b.key, b.holders]));
  const progressOf = new Map(hall.progress.map((p) => [p.key, p]));
  const entries = BADGES.map((info): WallEntry => {
    const holders = holdersOf.get(info.key) ?? [];
    const mine = (me && holders.find((h) => h.userId === me)) || null;
    const raw = progressOf.get(info.key);
    let name = info.name;
    const progress: WallEntry["progress"] = raw ? { have: raw.have, need: raw.need } : null;
    if (info.key === "games" && mine) {
      // The level the viewer has, and the way to the next.
      name = gamesLevel(mine)?.name ?? name;
      const next = raw && GAME_LEVELS.find((l) => l.games === raw.need);
      if (progress && next) progress.next = next.name;
    }
    return { info, name, holders, mine, progress };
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

function filterWall(entries: WallEntry[], filter: WallFilter): WallEntry[] {
  if (filter === "mine") return entries.filter((e) => e.mine);
  if (filter === "todo") return entries.filter((e) => !e.mine);
  return entries;
}

/** "4 of 5", "31 of 100 to Centurion". */
export function progressText(progress: { have: number; need: number; next?: string }): string {
  const count = `${progress.have} of ${progress.need}`;
  return progress.next ? `${count} to ${progress.next}` : count;
}

/** When a player earned a badge, for the hover: "Pat earned it on Nov 3", "Pat: Veteran since Nov 3". */
export function earnedText(holder: HallBadgeHolder, name: string): string {
  const level = gamesLevel(holder);
  return level
    ? `${name}: ${level.name} since ${gameDate(holder.at)}`
    : `${name} earned it on ${gameDate(holder.at)}`;
}

/** A player's badges, Legendary first, then Epic, Rare, Common; the order given is kept inside a tier. */
export function rowBadges<T extends { key: string }>(badges: T[]): T[] {
  return [...badges].sort((a, b) => TIER_RANK[tierOf(b.key)] - TIER_RANK[tierOf(a.key)]);
}

/** One tier's section of the wall. */
interface WallSection {
  tier: Tier;
  /** How many badges the tier has in all. */
  count: number;
  entries: WallEntry[];
}

/** The wall in sections, Legendary to Common, each in the wall's order; one the filter empties is left out. */
export function wallSections(entries: WallEntry[], filter: WallFilter): WallSection[] {
  const shown = filterWall(entries, filter);
  return TIER_ORDER.map((tier) => ({
    tier,
    count: BADGES.filter((b) => b.tier === tier).length,
    entries: shown.filter((e) => e.info.tier === tier),
  })).filter((section) => section.entries.length > 0);
}
