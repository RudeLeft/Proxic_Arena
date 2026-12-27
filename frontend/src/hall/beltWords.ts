// The Champion's Belt in words: the Hall's, the Lobby's and Admin's.

import { gameDay } from "../base/dates";
import { countWords } from "../base/words";

/** "12 days", "one day", "5 hours": how long is left. */
export function timeLeft(endsAt: string, now: number): string {
  const ms = Math.max(0, Date.parse(endsAt) - now);
  const days = Math.floor(ms / 86_400_000);
  if (days >= 1) return countWords(days, "day");
  const hours = Math.max(1, Math.ceil(ms / 3_600_000));
  return countWords(hours, "hour");
}

/** "Held for 4 days", "Held for less than a day". */
export function heldFor(since: string | null, now: number): string {
  if (!since) return "";
  const days = Math.floor((now - Date.parse(since)) / 86_400_000);
  return `Held for ${days < 1 ? "less than a day" : countWords(days, "day")}`;
}

/** The Lobby reminds the Belt's holder when this much time or less is left to defend it. */
export const REMIND_MS = 86_400_000;

/** When the Belt must be defended by, in two parts: "Sat, Nov 8" and "4 days left". */
export function defendParts(defendBy: string, now: number): { date: string; left: string } {
  return {
    date: gameDay(defendBy),
    left: Date.parse(defendBy) <= now ? "due now" : `${timeLeft(defendBy, now)} left`,
  };
}

/** "Defend by Sat, Nov 8 · 4 days left". */
export function defendText(defendBy: string, now: number): string {
  const { date, left } = defendParts(defendBy, now);
  return `Defend by ${date} · ${left}`;
}

/** How much of the holder's [days] is left, 0 to 1, for the bar. */
export function defendShare(defendBy: string, now: number, days: number): number {
  return Math.min(1, Math.max(0, (Date.parse(defendBy) - now) / (days * 86_400_000)));
}

/** Whether the holder should be reminded now. */
export function remindHolder(defendBy: string | null | undefined, now: number): boolean {
  return !!defendBy && Date.parse(defendBy) - now <= REMIND_MS;
}

/** After "every": "3 days", "day". */
export function everyDays(days: number): string {
  return days === 1 ? "day" : countWords(days, "day");
}
