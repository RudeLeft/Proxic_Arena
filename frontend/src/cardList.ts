// Spec 0268 (P13-01; Canvas 73, Decision 144) -- the Admin page's card list
// line: what Arena's copy of Scryfall's card list is, how today's check went,
// and when the next one runs, in the game's own date words (dates.ts).
//
// The server checks Scryfall every day at 04:00 (its own clock); a failed
// check keeps the last good list. Three days of failed checks in a row puts a
// small red dot on the Admin menu word (Shell.tsx) and on the section's name,
// for administrators only, never in a game; it goes by itself once a check
// goes fine.

import { useEffect, useState } from "react";
import { gameDate, gameTime } from "./dates";
import { apiFetch, heard } from "./auth";

export interface CardListState {
  /** The server checks Scryfall at all. */
  on: boolean;
  /** Scryfall's date for the live list's file; null before the first list. */
  listDate: string | null;
  printings: number | null;
  lastCheckAt: string | null;
  /** NEW_LIST, UNCHANGED, NOT_YET or FAILED. */
  lastCheck: string | null;
  /** Why the last check failed, in plain words ("Scryfall didn't answer"). */
  problem: string | null;
  /** The first failed check since the last good one. */
  failingSince: string | null;
  failedAt: string | null;
  nextCheckAt: string | null;
  /** The earliest a new file may be downloaded (one download a day). */
  downloadAgainAt: string | null;
  updating: boolean;
  /** ASKING, DOWNLOADING or LOADING, while updating. */
  step: string | null;
  newDate: string | null;
}

export type Tone = "ok" | "warn" | "bad" | "plain";

/** The card list part of "Cards and Pictures": its state word, and two lines. */
export interface CardListLines {
  word: string;
  tone: Tone;
  /** The first line; a failure is drawn as a notice. */
  line: string;
  failed: boolean;
  /** The second, quieter line. */
  next: string;
  /** Check now is offered (not while a check runs, nor when checks are off). */
  canCheck: boolean;
}

/** The red dot: this many failed days in a row (owner, Canvas 73 question 4). */
export const ALERT_DAYS = 3;

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : null);

export function asCardList(body: Record<string, unknown>): CardListState {
  return {
    on: body["on"] === true,
    listDate: str(body["listDate"]),
    printings: num(body["printings"]),
    lastCheckAt: str(body["lastCheckAt"]),
    lastCheck: str(body["lastCheck"]),
    problem: str(body["problem"]),
    failingSince: str(body["failingSince"]),
    failedAt: str(body["failedAt"]),
    nextCheckAt: str(body["nextCheckAt"]),
    downloadAgainAt: str(body["downloadAgainAt"]),
    updating: body["updating"] === true,
    step: str(body["step"]),
    newDate: str(body["newDate"]),
  };
}

export async function fetchCardList(fetchFn: typeof fetch = fetch): Promise<CardListState | null> {
  try {
    const response = heard(await fetchFn("/api/admin/card-list", { credentials: "same-origin" }));
    if (!response.ok) return null;
    return asCardList((await response.json()) as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Check now: the state with the check under way, or why not. */
export async function checkCardListNow(
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; state: CardListState } | { ok: false; message: string }> {
  let response: Response;
  try {
    response = await apiFetch("/api/admin/card-list/check", { method: "POST" }, fetchFn);
  } catch {
    return { ok: false, message: "The server could not be reached." };
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (response.ok && body) return { ok: true, state: asCardList(body) };
  return { ok: false, message: str(body?.["detail"]) ?? "That did not work." };
}

/** Whole days between two moments on the viewer's calendar. */
function daysApart(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

/** How many days in a row the check has failed (0 while checks go fine). */
export function failedDays(state: CardListState): number {
  if (!state.failingSince || !state.failedAt) return 0;
  return daysApart(new Date(state.failingSince), new Date(state.failedAt)) + 1;
}

/** "today 4:00 AM", "yesterday 4:00 AM", "tomorrow 4:00 AM", "Dec 19, 4:00 AM". */
export function whenWords(at: string, now: Date): string {
  const days = daysApart(now, new Date(at));
  const time = gameTime(at);
  if (days === 0) return `today ${time}`;
  if (days === -1) return `yesterday ${time}`;
  if (days === 1) return `tomorrow ${time}`;
  return `${gameDate(at, { now })}, ${time}`;
}

/** "Today's", "Yesterday's", "Dec 21's". */
function dayOwn(at: string, now: Date): string {
  const days = daysApart(now, new Date(at));
  if (days === 0) return "Today's";
  if (days === -1) return "Yesterday's";
  return `${gameDate(at, { now })}'s`;
}

/** "Dec 21, 22 and 23": the month once while it stays the same. */
function dayList(first: string, count: number, now: Date): string {
  const start = new Date(first);
  const days = Array.from({ length: count }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const prev = i > 0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) : null;
    return prev && prev.getMonth() === d.getMonth() ? String(d.getDate()) : gameDate(d, { now });
  });
  return `${days.slice(0, -1).join(", ")} and ${days[days.length - 1]}`;
}

export function cardListLines(state: CardListState, now: Date): CardListLines {
  const list = state.listDate ? gameDate(state.listDate, { now }) : null;
  const inUse =
    list && state.printings !== null
      ? `Scryfall's list of ${list} · ${state.printings.toLocaleString("en-US")} printings`
      : "Arena has no card list yet.";
  const next = state.nextCheckAt ? whenWords(state.nextCheckAt, now) : null;
  const orPress = next ? `Next check ${next}, or press Check now` : "Press Check now to try again";

  if (!state.on) {
    return {
      word: "Off",
      tone: "plain",
      line: inUse,
      failed: false,
      next: "This server doesn't check Scryfall for new lists. That's switched off in its settings.",
      canCheck: false,
    };
  }
  if (state.updating) {
    const day = state.newDate ? gameDate(state.newDate, { now }) : null;
    // Decision 157 (Canvas 82, A1): numbered steps; no percentage, the
    // picture copy's panel shows the long wait.
    const line =
      state.step === "DOWNLOADING" && day
        ? `Step 2 of 3: Downloading the ${day} card list…`
        : state.step === "LOADING" && day
          ? `Step 3 of 3: Verifying the ${day} card list…`
          : "Step 1 of 3: Checking Scryfall for a newer card list…";
    return {
      word: "Checking",
      tone: "warn",
      line,
      failed: false,
      next: list
        ? `Games continue using the ${list} card list until the update is complete.`
        : "Games carry on as normal.",
      canCheck: false,
    };
  }
  const still = list ? ` Still using ${list}'s list.` : " Arena has no card list yet.";
  const days = failedDays(state);
  if (days > 0 && state.failedAt) {
    const why = state.problem ?? "the reason was not recorded";
    const line =
      days === 1
        ? `${dayOwn(state.failedAt, now)} check failed: ${why}.`
        : days === 2
          ? `The checks of ${dayList(state.failingSince!, 2, now)} both failed (${why}).`
          : days === 3
            ? `The checks of ${dayList(state.failingSince!, 3, now)} all failed (${why}).`
            : `Every check since ${gameDate(state.failingSince!, { now })} has failed (${why}).`;
    const waited =
      state.lastCheck === "NOT_YET" &&
      state.lastCheckAt !== null &&
      Date.parse(state.lastCheckAt) > Date.parse(state.failedAt);
    return {
      word: days >= 2 ? `Check failed ${days} days running` : "Check failed",
      tone: "bad",
      line: line + still,
      failed: true,
      next:
        waited && state.downloadAgainAt
          ? `Downloaded once in the last day (Scryfall's limit) · the next check after ${whenWords(state.downloadAgainAt, now)} tries again`
          : orPress,
      canCheck: true,
    };
  }
  if (!list) {
    return {
      word: "No list yet",
      tone: "warn",
      line: inUse,
      failed: false,
      next: orPress,
      canCheck: true,
    };
  }
  const checked = state.lastCheckAt
    ? `Checked ${whenWords(state.lastCheckAt, now)}` +
      (state.lastCheck === "NEW_LIST"
        ? ", new list switched in"
        : state.lastCheck === "NOT_YET" && state.downloadAgainAt
          ? `, a newer list waits until ${whenWords(state.downloadAgainAt, now)} (one download a day)`
          : "")
    : null;
  return {
    word: "In use",
    tone: "ok",
    line: inUse,
    failed: false,
    next:
      [checked, next ? `next check ${next}` : null].filter(Boolean).join(" · ") ||
      "Not checked yet",
    canCheck: true,
  };
}

/** The red dot's words ("Card list check failed 3 days running (Dec 21, 22 and 23)."), or null for no dot. */
export function cardListAlert(state: CardListState | null, now = new Date()): string | null {
  const days = state ? failedDays(state) : 0;
  if (!state?.failingSince || days < ALERT_DAYS) return null;
  const when =
    days === ALERT_DAYS
      ? dayList(state.failingSince, days, now)
      : `every check since ${gameDate(state.failingSince, { now })}`;
  return `Card list check failed ${days} days running (${when}). Open Admin to see it.`;
}

// The dot's reading, shared by the header and the Admin page: read at most
// every five minutes while a page is seen, and at once by the Admin page's
// own reads (so the dot goes as soon as a check there goes fine).
const ALERT_READ_MS = 5 * 60_000;
const FIRST_READ_MS = 5_000;
let shared: CardListState | null = null;
let sharedAt = 0;
const listeners = new Set<() => void>();

export function shareCardList(state: CardListState) {
  shared = state;
  sharedAt = Date.now();
  for (const listener of listeners) listener();
}

/**
 * The red dot's words for an administrator outside a game ([enabled]), or
 * null. The header [reads] (its first read a few seconds after the page opens,
 * behind the page's own); the Admin page only listens.
 */
export function useCardListAlert(enabled: boolean, reads = false): string | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    const look = () => {
      if (document.hidden || Date.now() - sharedAt < ALERT_READ_MS) return;
      sharedAt = Date.now();
      void fetchCardList().then((state) => state && shareCardList(state));
    };
    const first = reads ? window.setTimeout(look, FIRST_READ_MS) : 0;
    const timer = reads ? window.setInterval(look, 60_000) : 0;
    if (reads) document.addEventListener("visibilitychange", look);
    return () => {
      listeners.delete(listener);
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [enabled, reads]);
  return enabled ? cardListAlert(shared) : null;
}
