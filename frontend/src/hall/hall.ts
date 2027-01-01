// The Hall of Champions' answer, GET /api/hall. It names players by id: their
// names come from the lobby's player list, and each one's picture comes with
// the answer (`avatars`), so the faces don't wait for that list.

import { learnAvatars } from "../ui/knownAvatars";
import { primedFetch } from "../early/firstReads";

/** Games a player finishes in a season to be ranked: the server's Seasons.RANKED. */
export const RANKED_GAMES = 5;

interface HallDeck {
  name: string;
  icon: string | null;
  colors: string | null;
}

/** 1, 2, 3, or 4 for Last place. */
export interface HallPlace {
  place: number;
  userId: string;
  rating: number;
}

export interface HallSeason {
  number: number;
  /** "2026-11": the season's first month. */
  month: string;
  /** "2027-01": a two-month season's second month; absent for one month. */
  lastMonth?: string | null;
  endsAt: string;
  places: HallPlace[];
  /** The season's finished games. */
  games: number;
}

export interface HallRow {
  userId: string;
  rank: number;
  move: number | null;
  rating: number;
  change: number;
  wins: number;
  losses: number;
  draws: number;
  form: string;
  /** The best tier first, then the newest. */
  badges: HallRowBadge[];
  deck: HallDeck | null;
}

/** A badge's tier: the medallion's ring, and its word. */
export type Tier = "common" | "rare" | "epic" | "legendary";

export interface HallRowBadge {
  key: string;
  /** Only where it is not the catalogue's name (hallBadges.ts): "On Fire: 5 wins in a row", "Veteran". */
  label?: string | null | undefined;
  /** On Fire's wins in a row, where the label does not say them (seasonFacts.ts). */
  run?: number | null | undefined;
}

/** A player who has a badge, and when they earned it. */
export interface HallBadgeHolder {
  userId: string;
  at: string;
  /** Regular 1, Veteran 2, Centurion 3 (the "games" badge only). */
  level?: number | null;
  /** On Fire only: the wins in a row. */
  run?: number | null;
}

/** One badge on the wall: who has it, newest first. */
export interface HallWallBadge {
  key: string;
  holders: HallBadgeHolder[];
}

/** How far the viewer is towards a badge ("31 of 100"). */
export interface HallProgress {
  key: string;
  have: number;
  need: number;
}

export interface HallRecord {
  key: string;
  label: string;
  userId: string;
  value: number;
  detail: string;
  /** When it was set (a run: its last game). */
  at: string | null;
  /** Commander's own, for a record Open Format keeps apart. */
  commander?: boolean;
  /** A run's first game. */
  from: string | null;
}

/** A qualifying player's last game this season. */
export interface HallLastGame {
  result: "win" | "loss" | "draw";
  /** Who it was with, 1 but in a game for 3 or 4; none: a player no longer on the boards. */
  opponents: string[];
  turn: number | null;
  at: string;
}

/** A player still playing their way in. */
export interface HallQualifying {
  userId: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  /** The last five, oldest first: W, L or D. */
  form: string;
  last: HallLastGame | null;
}

export interface HallRivalry {
  a: string;
  b: string;
  aWins: number;
  bWins: number;
  draws: number;
  /** Their last game: the winner (null: a draw), its turn and when. */
  lastWinner: string | null;
  lastTurn: number | null;
  lastAt: string | null;
}

export interface HallLatest {
  at: string;
  kind: "win" | "draw" | "belt";
  players: string[];
  turn: number | null;
  change: number | null;
  beltTaken: boolean;
}

export interface Hall {
  season: HallSeason;
  belt: {
    holder: string | null;
    since: string | null;
    defences: number;
    /** When the holder must finish a game by; null with no holder. */
    defendBy: string | null;
    /** The rule's days: finish a game this often. */
    idleDays: number;
  };
  board: HallRow[];
  allTime: HallRow[];
  qualifying: HallQualifying[];
  records: HallRecord[];
  rivalries: HallRivalry[];
  rival: HallRivalry | null;
  latest: HallLatest[];
  past: HallSeason[];
  /** The picture of each player named here whose account is active (null: the default one). */
  avatars: Record<string, string | null>;
  /** The badge wall. */
  badges: HallWallBadge[];
  /** The viewer's progress towards the badges that count. */
  progress: HallProgress[];
}

/** The Hall, or null when it could not be read. */
export async function fetchHall(fetchFn: typeof fetch = primedFetch): Promise<Hall | null> {
  try {
    const response = await fetchFn("/api/hall", { credentials: "same-origin" });
    if (!response.ok) return null;
    const hall = (await response.json()) as Hall;
    learnAvatars(Object.entries(hall.avatars));
    return hall;
  } catch {
    return null;
  }
}
