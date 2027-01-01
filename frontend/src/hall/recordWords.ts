// The words of records, results and seasons.

import { gameDate } from "../base/dates";
import type { HallLastGame, HallLatest, HallRecord, HallRivalry, HallRow } from "./hall";
import type { Names } from "../base/people";
import { andList, counted, countWords, thousands } from "../base/words";

/** A season by its months: "November 2026", "December 2026 and January 2027". */
export function seasonName(months: readonly string[]): string {
  return andList(
    months.map((month) => {
      const [year, number] = month.split("-").map(Number);
      return new Date(Date.UTC(year!, number! - 1, 1)).toLocaleString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
    }),
  );
}

/** "1,184" */
export const ratingText = thousands;

/** Win share in whole percent, draws counted as games; 0 and 100 only when it is exactly that. */
export function winPercent({ wins, losses, draws }: Pick<HallRow, "wins" | "losses" | "draws">) {
  const games = wins + losses + draws;
  if (wins === 0) return 0;
  if (wins === games) return 100;
  return Math.min(99, Math.max(1, Math.round((wins * 100) / games)));
}

const onTurn = (turn: number | null) => (turn ? ` on turn ${turn}` : "");

/** The players an id, or ids with spaces between, stand for: "Pat", "Pat, Sam and Ash". */
const named = (ids: string, name: Names["name"]) => andList(ids.split(" ").map(name));

/** A rivalry's last game: "Last: Pat won on turn 9 · Dec 3", "Last: a draw on turn 15 · Nov 29". */
export function rivalryLast(rivalry: HallRivalry, { name }: Names): string {
  if (!rivalry.lastAt) return "";
  const what = rivalry.lastWinner ? `${name(rivalry.lastWinner)} won` : "a draw";
  return `Last: ${what}${onTurn(rivalry.lastTurn)} · ${gameDate(rivalry.lastAt)}`;
}

/** A Latest card's headline ("Pat beat RudeLeft") and the parts of its line, before the time. */
export function latestCard(
  item: HallLatest,
  { name, start }: Names,
  idleDays: number,
): { head: string; line: string[] } {
  const [first, second, ...more] = item.players;
  const beaten = andList([second, ...more].map(name));
  const turn = item.turn ? [`turn ${item.turn}`] : [];
  switch (item.kind) {
    case "draw":
      return {
        head: `${andList([start(first), ...[second, ...more].map(name)])} drew`,
        line: turn,
      };
    case "belt":
      return {
        head: `${start(first)} took over the Belt`,
        line: [`${start(second)} hadn't played for ${countWords(idleDays, "day")}`],
      };
    default:
      return {
        head: `${start(first)} beat ${beaten}`,
        line: [...turn, ...(item.beltTaken ? ["takes the Belt"] : [])],
      };
  }
}

/** A record card's detail line, from what the record carries. */
export function recordDetail(record: HallRecord, { name }: Names): string {
  const when = record.at ? gameDate(record.at) : "";
  const from = record.from ? gameDate(record.from) : "";
  const dated = (what: string) => [what, when].filter(Boolean).join(" · ");
  switch (record.key) {
    case "longest-game":
    case "biggest-upset":
    case "longest-time":
    case "closest-call":
      return dated(`beat ${named(record.detail, name)}`);
    case "damage-game":
    case "damage-turn":
      return dated(`vs ${named(record.detail, name)}`);
    case "win-streak":
      return from && when && from !== when ? `${from} to ${when}` : when;
    case "deck-count":
      return record.value === 1 ? "different deck" : "different decks";
    case "most-games":
      return dated(`${record.value === 1 ? "game" : "games"} played out`);
    case "season-wins":
      return record.detail ? seasonName(record.detail.split("/")) : when;
    case "peak-rating":
      return when ? `reached ${when}` : "";
    case "belt-reign":
      if (record.detail === "now") return from ? `since ${from}, and holding` : "and holding";
      return from ? `from ${from}` : when;
    case "belt-defences":
      return from ? `in the reign from ${from}` : when;
    default:
      return dated(record.detail);
  }
}

/** The records counted in something other than bare numbers. */
const UNITS: Record<string, string> = {
  "biggest-upset": "point",
  "belt-reign": "day",
  "longest-time": "minute",
  "spells-turn": "spell",
  "biggest-army": "token",
};

/** A record's figure: "Turn 4", "1,140", "220 points", "63 life", "Won at 1". */
export function recordValue({ key, value }: Pick<HallRecord, "key" | "value">): string {
  switch (key) {
    case "fastest-win":
    case "longest-game":
      return `Turn ${value}`;
    case "highest-life":
    case "life-gained":
      return `${thousands(value)} life`;
    case "closest-call":
      return `Won at ${value}`;
    default:
      return UNITS[key] ? counted(value, UNITS[key]) : thousands(value);
  }
}

/** A qualifying player's last game, before its time: "Last: beat Cole on turn 9". */
export function lastGameText(last: HallLastGame, { name }: Names): string {
  const did = { win: "beat", loss: "lost to", draw: "drew with" }[last.result];
  return `Last: ${did} ${named(last.opponents.join(" "), name)}${onTurn(last.turn)}`;
}
