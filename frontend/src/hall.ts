// The Hall of Champions' data — spec 0018. GET /api/hall, read as-is;
// names come from the lobby's PLAYERS list, as the STANDINGS rings do, so
// the server sends players by id only -- and, since P11-E2, each one's
// avatar name beside them (`avatars`), so the faces don't wait for that list.

import { learnAvatars } from "./knownAvatars";
import { primedFetch } from "./early";
import { countWords, numberWord } from "./words";

export interface HallDeck {
  name: string;
  icon: string | null;
  colors: string | null;
}

/** 1, 2, 3, or 4 for Last place. */
export interface HallPlace {
  place: number;
  userId: string;
  rating: number;
  wins: number;
  games: number;
}

export interface HallSeason {
  number: number;
  /** "2026-11": the season's first month. */
  month: string;
  /** Spec 0142 — "2027-01": a two-month season's second month; absent for one month. */
  lastMonth?: string | null;
  endsAt: string;
  places: HallPlace[];
  /** Spec 0141 — the season's finished games; absent from an older server. */
  games?: number;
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
  /** Best first (spec 0135: the best tier, then the newest). */
  badges: HallRowBadge[];
  deck: HallDeck | null;
}

/** Spec 0135 — a badge's tier: the medallion's ring, and its word. */
export type Tier = "common" | "rare" | "epic" | "legendary";

export interface HallRowBadge {
  key: string;
  /**
   * Spec 0141: only where it is not the badge's name (On Fire's run,
   * "Veteran"); otherwise the catalogue's name (hallBadges.ts).
   */
  label?: string | null;
  /** Spec 0135; spec 0141: only where it is not the badge's own tier. */
  tier?: Tier | null;
}

/** Spec 0135 — a player who has a badge, and when they earned it. */
export interface HallBadgeHolder {
  userId: string;
  at: string;
  /** Regular 1, Veteran 2, Centurion 3 (the "games" badge only). */
  level?: number | null;
}

/** Spec 0135 — one badge on the wall: who has it, newest first. */
export interface HallWallBadge {
  key: string;
  holders: HallBadgeHolder[];
}

/** Spec 0135 — how far the viewer is towards a badge ("31 of 100"). */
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
  /** Spec 0134 — when it was set (a run: its last game); absent from an older server. */
  at?: string | null;
  /** Spec 0134 — a run's first game. */
  from?: string | null;
}

/** Spec 0134 — a qualifying player's last game this season. */
export interface HallLastGame {
  result: "win" | "loss" | "draw";
  /** null: a player no longer on the boards. */
  opponent: string | null;
  turn: number | null;
  at: string;
}

/** Spec 0134 — a player still playing their way in, as a full row. */
export interface HallQualifying {
  userId: string;
  games: number;
  wins: number;
  losses?: number;
  draws?: number;
  /** The last five, oldest first: W, L or D. */
  form?: string;
  last?: HallLastGame | null;
}

export interface HallRivalry {
  a: string;
  b: string;
  aWins: number;
  bWins: number;
  draws: number;
  /** Spec 0141 — their last game: the winner (null: a draw), its turn and when; absent from an older server. */
  lastWinner?: string | null;
  lastTurn?: number | null;
  lastAt?: string | null;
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
    /** Spec 0048 — when the holder must finish a game by; null with no holder. */
    defendBy?: string | null;
    /** Spec 0048 — the rule's days (3 since spec 0142). */
    idleDays?: number;
  };
  board: HallRow[];
  allTime: HallRow[];
  qualifying: HallQualifying[];
  records: HallRecord[];
  rivalries: HallRivalry[];
  rival: HallRivalry | null;
  latest: HallLatest[];
  past: HallSeason[];
  /**
   * P11-E2 — the avatar of each player the Hall names who is still an active
   * account (null: the default picture), so their faces are right before the
   * lobby's list arrives. Names still come from that list.
   */
  avatars?: Record<string, string | null>;
  /** Spec 0135 — the badge wall; absent from an older server. */
  badges?: HallWallBadge[];
  /** Spec 0135 — the viewer's progress towards the badges that count. */
  progress?: HallProgress[];
}

/** The Hall, or null when it could not be read. */
export async function fetchHall(fetchFn: typeof fetch = primedFetch): Promise<Hall | null> {
  try {
    const response = await fetchFn("/api/hall", { credentials: "same-origin" });
    if (!response.ok) return null;
    const hall = (await response.json()) as Hall;
    learnAvatars(Object.entries(hall.avatars ?? {}));
    return hall;
  } catch {
    return null;
  }
}

/** "2026-11" -> "November". */
export function monthName(month: string): string {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, number! - 1, 1)).toLocaleString("en", {
    month: "long",
    timeZone: "UTC",
  });
}

/**
 * Spec 0142 — a season's name: "November" (one month), "December and
 * January" (two, from December 2026).
 */
export function seasonName(season: Pick<HallSeason, "month" | "lastMonth">): string {
  const first = monthName(season.month);
  return season.lastMonth ? `${first} and ${monthName(season.lastMonth)}` : first;
}

/** "12 days", "one day", "five hours" — how long the season has left (spec 0114 W2-068). */
export function timeLeft(endsAt: string, now: number): string {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return countWords(days, "day");
  const hours = Math.max(1, Math.ceil(ms / 3_600_000));
  return countWords(hours, "hour");
}

/** "Held for four days", "Held since today". */
export function heldFor(since: string | null, now: number): string {
  if (!since) return "";
  const days = Math.floor((now - Date.parse(since)) / 86_400_000);
  if (days < 1) return "Held since today";
  return `Held for ${countWords(days, "day")}`;
}

/** Spec 0048 — the rule's days when the server does not say (it always does); 3 since spec 0142. */
export const BELT_DAYS = 3;

/** Spec 0048 — the holder is reminded in the lobby this close to the date (one day since spec 0142). */
export const REMIND_MS = 1 * 86_400_000;

/** "Sat, Nov 8" (spec 0114 W2-155: the American order the Deck Depot uses). */
export function shortDate(at: string): string {
  return new Date(at).toLocaleDateString("en-US", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

/** Spec 0048 — "Defend by Sat, Nov 8 · four days left". */
export function defendText(defendBy: string, now: number): string {
  const ms = Date.parse(defendBy) - now;
  const left = ms <= 0 ? "due now" : `${timeLeft(defendBy, now)} left`;
  return `Defend by ${shortDate(defendBy)} · ${left}`;
}

/** Spec 0048 — how much of the holder's time is left, 0..1, for the bar. */
export function defendShare(defendBy: string, now: number, days: number = BELT_DAYS): number {
  const ms = Date.parse(defendBy) - now;
  return Math.min(1, Math.max(0, ms / (days * 86_400_000)));
}

/** Spec 0048 — whether the holder should be reminded now (one day or less to go, spec 0142). */
export function remindHolder(defendBy: string | null | undefined, now: number): boolean {
  return !!defendBy && Date.parse(defendBy) - now <= REMIND_MS;
}

/** "1,184" */
export const ratingText = (rating: number) => rating.toLocaleString("en");

/** "won nine of 12", "won three of five" */
export const wonText = (wins: number, games: number) =>
  `won ${numberWord(wins)} of ${numberWord(games)}`;

/** Win share, whole percent; draws count as games. */
export function winPercent(row: Pick<HallRow, "wins" | "losses" | "draws">): number {
  const games = row.wins + row.losses + row.draws;
  return games === 0 ? 0 : Math.round((row.wins * 100) / games);
}

/** One Latest line in words. */
export function latestText(
  item: HallLatest,
  name: (userId: string) => string,
  idleDays: number = BELT_DAYS,
): string {
  const [first = "", second = ""] = item.players;
  const turn = item.turn ? ` on turn ${numberWord(item.turn)}` : "";
  switch (item.kind) {
    case "draw":
      return `${name(first)} and ${name(second)} drew${turn}`;
    case "belt":
      return `${name(first)} took over the Belt: ${name(second)} hadn't played for ${countWords(idleDays, "day")}`;
    default:
      // Spec 0114 W2-075: the rating change at the end, not wedged mid-sentence.
      return (
        `${name(first)} beat ${name(second)}${turn}` +
        (item.beltTaken ? " and took the Belt" : "") +
        (item.change ? ` (+${item.change})` : "")
      );
  }
}

/**
 * Spec 0141 — a rivalry card's last line: "Last: Pat won on turn nine · Dec 3",
 * "Last: a draw on turn 15 · Nov 29"; empty when the server does not say.
 */
export function rivalryLast(rivalry: HallRivalry, name: (userId: string) => string): string {
  if (!rivalry.lastAt) return "";
  const turn = rivalry.lastTurn ? ` on turn ${numberWord(rivalry.lastTurn)}` : "";
  const what = rivalry.lastWinner ? `${name(rivalry.lastWinner)} won${turn}` : `a draw${turn}`;
  return `Last: ${what} · ${dayText(rivalry.lastAt)}`;
}

/**
 * Spec 0141 — a Latest card's words: the headline ("Pat beat RudeLeft",
 * "Dana and Bree drew", "Ash took over the Belt") and the line under it
 * ("turn nine", "takes the Belt", "RudeLeft hadn't played for three days"),
 * without the time, which the card adds.
 */
export function latestCard(
  item: HallLatest,
  name: (userId: string) => string,
  idleDays: number = BELT_DAYS,
): { head: string; line: string[] } {
  const [first = "", second = ""] = item.players;
  const turn = item.turn ? [`turn ${numberWord(item.turn)}`] : [];
  switch (item.kind) {
    case "draw":
      return { head: `${name(first)} and ${name(second)} drew`, line: turn };
    case "belt":
      return {
        head: `${name(first)} took over the Belt`,
        line: [`${name(second)} hadn't played for ${countWords(idleDays, "day")}`],
      };
    default:
      return {
        head: `${name(first)} beat ${name(second)}`,
        line: [...turn, ...(item.beltTaken ? ["takes the Belt"] : [])],
      };
  }
}

/** Spec 0114 W2-063: "Up two places", "Down one place". */
export function moveWords(move: number): string {
  return `${move > 0 ? "Up" : "Down"} ${countWords(Math.abs(move), "place")}`;
}

const FORM_WORDS: Record<string, string> = { W: "won", L: "lost", D: "drawn" };

/** Spec 0114 W2-066: "won, lost, drawn, won, won" for "WLDWW". */
export function formWords(form: string): string {
  return form
    .split("")
    .map((mark) => FORM_WORDS[mark] ?? mark)
    .join(", ");
}

/** Spec 0114 W2-067: "three wins to one", "one win to two" (said aloud). */
export function winsTo(a: number, b: number): string {
  return `${countWords(a, "win")} to ${numberWord(b)}`;
}

/** Spec 0114 W2-058: "every three days", "every day". */
export function everyDays(days: number): string {
  return days === 1 ? "day" : countWords(days, "day");
}

/**
 * "Most wins in a season"'s season: "November 2026" for "2026-11"; spec 0142:
 * "December 2026 and January 2027" for "2026-12/2027-01".
 */
export function seasonWords(detail: string): string {
  return detail
    .split("/")
    .map((month) => `${monthName(month)} ${month.slice(0, 4)}`)
    .join(" and ");
}

/** Spec 0134 — a record card's date: "Nov 28". */
export function dayText(at: string): string {
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Spec 0134 — a record card's detail line, from what the record carries. */
export function recordDetail(record: HallRecord, name: (userId: string) => string): string {
  const when = record.at ? dayText(record.at) : "";
  switch (record.key) {
    case "fastest-win":
      return [record.detail, when].filter(Boolean).join(" · ");
    case "longest-game":
      return [`beat ${name(record.detail)}`, when].filter(Boolean).join(" · ");
    case "win-streak": {
      const from = record.from ? dayText(record.from) : "";
      if (from && when && from !== when) return `${from} to ${when}`;
      return when;
    }
    case "deck-count":
      return "different decks";
    // Spec 0135's records.
    case "most-games":
      return ["games played out", when].filter(Boolean).join(" · ");
    case "season-wins":
      return record.detail ? seasonWords(record.detail) : when;
    case "peak-rating":
      return when ? `reached ${when}` : "";
    case "biggest-upset":
    case "longest-time":
      return [`beat ${name(record.detail)}`, when].filter(Boolean).join(" · ");
    case "belt-reign": {
      const from = record.from ? dayText(record.from) : "";
      if (record.detail === "now") return from ? `since ${from}, and holding` : "and holding";
      return from && when ? `from ${from}` : when;
    }
    case "belt-defences":
      return record.from ? `in the reign from ${dayText(record.from)}` : when;
    // Spec 0136's records: against whom, or the deck (the default).
    case "damage-game":
    case "damage-turn":
      return [`vs ${name(record.detail)}`, when].filter(Boolean).join(" · ");
    case "closest-call":
      return [`beat ${name(record.detail)}`, when].filter(Boolean).join(" · ");
    default:
      return [record.detail, when].filter(Boolean).join(" · ");
  }
}

/**
 * Spec 0134 — a record's figure: "Turn 4" for a turn, the number otherwise;
 * spec 0135: "1,140" for a rating, "220 points", "12 days", "95 minutes".
 */
export function recordValue(record: Pick<HallRecord, "key" | "value">): string {
  const v = record.value;
  switch (record.key) {
    case "fastest-win":
    case "longest-game":
      return `Turn ${v}`;
    case "peak-rating":
      return ratingText(v);
    case "biggest-upset":
      return `${v} ${v === 1 ? "point" : "points"}`;
    case "belt-reign":
      return `${v} ${v === 1 ? "day" : "days"}`;
    case "longest-time":
      return `${v} ${v === 1 ? "minute" : "minutes"}`;
    // Spec 0136: "63 life", "Won at 1", "7 spells", "31 tokens".
    case "highest-life":
    case "life-gained":
      return `${v} life`;
    case "closest-call":
      return `Won at ${v}`;
    case "spells-turn":
      return `${v} ${v === 1 ? "spell" : "spells"}`;
    case "biggest-army":
      return `${v} ${v === 1 ? "token" : "tokens"}`;
    default:
      return String(v);
  }
}

/**
 * Spec 0134 — a qualifying row's last line: "Last: beat Cole on turn nine ·
 * yesterday", "Last: lost to Pat on turn 14 · three days ago", "Last: drew
 * with Ash".
 */
export function lastGameText(
  last: HallLastGame,
  name: (userId: string) => string,
  ago: (at: string) => string,
): string {
  const other = last.opponent ? name(last.opponent) : "a former player";
  const turn = last.turn ? ` on turn ${numberWord(last.turn)}` : "";
  const what =
    last.result === "win"
      ? `beat ${other}`
      : last.result === "loss"
        ? `lost to ${other}`
        : `drew with ${other}`;
  return `Last: ${what}${turn} · ${ago(last.at)}`;
}

/** Spec 0134 — "#1 · 1,086 · three badges" on the title row, or how close you are. */
/** Spec 0138 — Account's "Your season": what the Hall says about [me]. */
export type SeasonFacts =
  | {
      kind: "ranked";
      place: number;
      /** Spec 0145 (7) — how many are ranked: the board's rows ("3rd of 6"). */
      of: number;
      rating: number;
      /** Spec 0145 (7) — the points to the place above; null at the top. */
      behind: { points: number; place: number } | null;
      badges: number;
      /** Spec 0145 (7) — the row's badges, for the Hall's mini medallions. */
      held: HallRowBadge[];
    }
  | {
      kind: "qualifying";
      games: number;
      badges: number;
      /** Spec 0145 (7) — the badges held, for the same mini medallions. */
      held: HallRowBadge[];
    };

/**
 * Spec 0138 — [me]'s place, rating and badge count on [hall]'s board; or,
 * still playing their way in (or with no game yet), the games played of the
 * five. Badges: the leaderboard row's, as the Hall's own title row counts
 * them; off the board, the wall's badges [me] holds. Spec 0145 (7): ranked,
 * also how many are ranked and the points behind the nearest place above
 * (the lowest place better than [me]'s), all from the same board: no new
 * request.
 */
export function seasonFacts(
  hall: Pick<Hall, "board" | "qualifying" | "badges">,
  me: string | null,
): SeasonFacts | null {
  if (!me) return null;
  const row = hall.board.find((r) => r.userId === me);
  if (row) {
    const above = hall.board
      .filter((r) => r.rank < row.rank)
      .reduce<HallRow | null>((best, r) => (best === null || r.rank > best.rank ? r : best), null);
    return {
      kind: "ranked",
      place: row.rank,
      of: hall.board.length,
      rating: row.rating,
      behind: above ? { points: above.rating - row.rating, place: above.rank } : null,
      badges: row.badges.length,
      held: row.badges,
    };
  }
  const held = (hall.badges ?? [])
    .filter((b) => b.holders.some((h) => h.userId === me))
    .map((b) => ({ key: b.key }));
  const q = hall.qualifying.find((r) => r.userId === me);
  return { kind: "qualifying", games: q?.games ?? 0, badges: held.length, held };
}

export function standingText(
  hall: Pick<Hall, "board" | "qualifying">,
  me: string | null,
): { main: string; sub: string } | null {
  if (!me) return null;
  const row = hall.board.find((r) => r.userId === me);
  if (row) {
    return {
      main: `#${row.rank} · ${ratingText(row.rating)}`,
      sub: countWords(row.badges.length, "badge"),
    };
  }
  const q = hall.qualifying.find((r) => r.userId === me);
  if (q) return { main: "Playing your way in", sub: `${numberWord(q.games)} of five games` };
  return { main: "Not ranked yet", sub: "five games to be ranked" };
}
