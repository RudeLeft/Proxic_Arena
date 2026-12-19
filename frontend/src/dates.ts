/**
 * Spec 0232 (Phase 12 Decision 101 S3c and S3d) -- the game's one date and
 * time style, written by the game itself so every viewer reads the same
 * words whatever language their computer is set to:
 *
 *   - a date is month first, short: "Dec 17"; the year only when it is not
 *     this year: "Dec 17, 2025";
 *   - a deadline keeps its weekday, the same way: "Sun, Dec 20";
 *   - a time is the 12-hour clock with no leading zero: "4:07 PM", "7:14 AM";
 *   - a date with its time: "Dec 17, 4:07 PM".
 *
 * The time zone is the viewer's own (the clock on their wall); only the
 * words are fixed. A date-only value ("2026-11-01") is read in UTC
 * (`{ utc: true }`), so its day never moves. The server's emails use the
 * same style (`EmailFrame.until`, "Thu, Dec 17 at 8:19 PM UTC").
 */

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export interface DateStyle {
  /** Read the date's own day in UTC (a date-only value, "2026-11-01"). */
  utc?: boolean;
  /** "Now", for whether the year is shown. */
  now?: Date;
  /** Also the seconds, for a log's lines: "4:07:32 PM". */
  seconds?: boolean;
}

function parts(at: string | number | Date, utc = false) {
  const d = at instanceof Date ? at : new Date(at);
  if (Number.isNaN(d.getTime())) return null;
  return {
    year: utc ? d.getUTCFullYear() : d.getFullYear(),
    month: utc ? d.getUTCMonth() : d.getMonth(),
    day: utc ? d.getUTCDate() : d.getDate(),
    weekday: utc ? d.getUTCDay() : d.getDay(),
    hours: utc ? d.getUTCHours() : d.getHours(),
    minutes: utc ? d.getUTCMinutes() : d.getMinutes(),
    seconds: d.getUTCSeconds(),
  };
}

/** "Dec 17", or "Dec 17, 2025" when not this year; "" for a date that can't be read. */
export function gameDate(at: string | number | Date, style: DateStyle = {}): string {
  const p = parts(at, style.utc);
  if (!p) return "";
  const now = style.now ?? new Date();
  const thisYear = style.utc ? now.getUTCFullYear() : now.getFullYear();
  return `${MONTHS[p.month]} ${p.day}${p.year === thisYear ? "" : `, ${p.year}`}`;
}

/** A deadline's date, with its weekday: "Sun, Dec 20". */
export function gameDay(at: string | number | Date, style: DateStyle = {}): string {
  const p = parts(at, style.utc);
  if (!p) return "";
  return `${DAYS[p.weekday]}, ${gameDate(at, style)}`;
}

/** "4:07 PM", "7:14 AM", "12:00 PM": the 12-hour clock, no leading zero. */
export function gameTime(at: string | number | Date, style: DateStyle = {}): string {
  const p = parts(at, style.utc);
  if (!p) return "";
  const hour = p.hours % 12 === 0 ? 12 : p.hours % 12;
  const seconds = style.seconds ? `:${String(p.seconds).padStart(2, "0")}` : "";
  return `${hour}:${String(p.minutes).padStart(2, "0")}${seconds} ${p.hours < 12 ? "AM" : "PM"}`;
}

/** "Dec 17, 4:07 PM". */
export function gameDateTime(at: string | number | Date, style: DateStyle = {}): string {
  const date = gameDate(at, style);
  return date ? `${date}, ${gameTime(at, style)}` : "";
}

/**
 * Spec 0240 -- whole minutes left until [at], to the nearest: the one rounding
 * for "closes in N minutes". The page's clock moves every 15 seconds and may
 * be a few behind the server's; rounded up, a room that had just been given
 * 30 minutes said 31. Under a minute is 0, "now".
 */
export function minutesLeft(at: string, now: number): number {
  const ms = Date.parse(at) - now;
  return ms < 60_000 ? 0 : Math.round(ms / 60_000);
}
