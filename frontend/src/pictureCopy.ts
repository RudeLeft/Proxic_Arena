// Spec 0270 (P13-02; Canvas 73 q3 A, Canvas 75 q4 A, Decision 147) -- the
// Admin page's Card pictures panel: how far Arena's copy of Scryfall's
// pictures has got, Stop / Resume, the 50 GB floor, and three extra lines in
// full words (owner: "it needs to actually spell out what is talking about").
// Stopped on the floor puts the small red dot on the Admin menu word
// (Decision 144 q4 B), beside the card list's.

import { useEffect, useState } from "react";
import { gameDate, gameTime } from "./dates";
import { apiFetch, heard } from "./auth";
import type { Tone } from "./cardList";

export interface PictureCopyState {
  on: boolean;
  listReady: boolean;
  running: boolean;
  /** ADMIN or DISK_FLOOR; null when not stopped. */
  stoppedBy: string | null;
  stoppedAt: string | null;
  freeAtStop: number | null;
  topUp: boolean;
  done: number;
  total: number;
  runDone: number | null;
  runTotal: number | null;
  /** A running copy's card list (Scryfall's date): the one a top-up follows. */
  runListDate: string | null;
  secondsLeft: number | null;
  usedBytes: number;
  freeBytes: number;
  floorBytes: number;
  fillDone: boolean;
  topUpListDate: string | null;
  topUpNew: number | null;
  topUpReplaced: number | null;
  copiedOnLook: number;
  noPicture: number;
  noPictureArtSeries: number;
  failed: number;
  problem: string | null;
  paused: boolean;
  retryAt: string | null;
}

/** What the panel draws. */
export interface PictureLines {
  word: string;
  tone: Tone;
  /** The head's button; null for none. */
  button: "Stop" | "Resume" | null;
  /** The big line. */
  line: string;
  /** The bar, 0-100, and its colour; null for none. */
  bar: { percent: number; tone: "gold" | "grey" | "green" } | null;
  /** A red notice above the big line (the floor). */
  notice: string | null;
  /** Under the bar: the printings Scryfall has no image for (Decision 157). */
  gap: string | null;
  /** The quieter line under that. */
  quiet: string | null;
  /** Decision 147 q4 A: the top-up and on-demand lines. */
  extras: string[];
}

const str = (v: unknown) => (typeof v === "string" ? v : null);
const num = (v: unknown) => (typeof v === "number" ? v : null);

export function asPictureCopy(body: Record<string, unknown>): PictureCopyState {
  return {
    on: body["on"] === true,
    listReady: body["listReady"] === true,
    running: body["running"] === true,
    stoppedBy: str(body["stoppedBy"]),
    stoppedAt: str(body["stoppedAt"]),
    freeAtStop: num(body["freeAtStop"]),
    topUp: body["topUp"] === true,
    done: num(body["done"]) ?? 0,
    total: num(body["total"]) ?? 0,
    runDone: num(body["runDone"]),
    runTotal: num(body["runTotal"]),
    runListDate: str(body["runListDate"]),
    secondsLeft: num(body["secondsLeft"]),
    usedBytes: num(body["usedBytes"]) ?? 0,
    freeBytes: num(body["freeBytes"]) ?? 0,
    floorBytes: num(body["floorBytes"]) ?? 0,
    fillDone: body["fillDone"] === true,
    topUpListDate: str(body["topUpListDate"]),
    topUpNew: num(body["topUpNew"]),
    topUpReplaced: num(body["topUpReplaced"]),
    copiedOnLook: num(body["copiedOnLook"]) ?? 0,
    noPicture: num(body["noPicture"]) ?? 0,
    noPictureArtSeries: num(body["noPictureArtSeries"]) ?? 0,
    failed: num(body["failed"]) ?? 0,
    problem: str(body["problem"]),
    paused: body["paused"] === true,
    retryAt: str(body["retryAt"]),
  };
}

/** The viewer's midnight: "copied today" counts from it. */
function midnight(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
}

export async function fetchPictureCopy(
  fetchFn: typeof fetch = fetch,
): Promise<PictureCopyState | null> {
  try {
    const since = encodeURIComponent(midnight(new Date()));
    const response = heard(
      await fetchFn(`/api/admin/pictures?since=${since}`, { credentials: "same-origin" }),
    );
    if (!response.ok) return null;
    return asPictureCopy((await response.json()) as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** Stop or Resume: the state after, or why not. */
export async function pressPictureCopy(
  what: "stop" | "resume",
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; state: PictureCopyState } | { ok: false; message: string }> {
  let response: Response;
  try {
    response = await apiFetch(`/api/admin/pictures/${what}`, { method: "POST" }, fetchFn);
  } catch {
    return { ok: false, message: "The server could not be reached." };
  }
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (response.ok && body) return { ok: true, state: asPictureCopy(body) };
  return { ok: false, message: str(body?.["detail"]) ?? "That did not work." };
}

/** "18.2 GB", "231 GB": a decimal under 100; under 1 GB in MB ("24 MB"), early in a fill. */
export function gigabytes(bytes: number): string {
  const gb = bytes / 1e9;
  if (gb < 1) return `${Math.round(bytes / 1e6)} MB`;
  return `${gb < 100 ? gb.toFixed(1) : Math.round(gb).toLocaleString("en-US")} GB`;
}

const count = (n: number) => n.toLocaleString("en-US");

/** The bar's words (owner, 2026-12-25): "1.4%", "100%"; never rounded up to 100. */
export function percentWords(percent: number): string {
  return percent >= 100 ? "100%" : `${(Math.floor(percent * 10) / 10).toFixed(1)}%`;
}

/** "About 2 hours remaining", "About 40 minutes remaining"; before a pace, "Estimating time remaining…". */
function timeLeft(seconds: number | null): string {
  if (seconds === null) return "Estimating time remaining…";
  const minutes = Math.max(1, Math.round(seconds / 60));
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : [Math.round(minutes / 60), "hour"];
  return `About ${n} ${unit}${n === 1 ? "" : "s"} remaining`;
}

/** "at 2:05 PM" today, "on Dec 21 at 2:05 PM" another day. */
function atWords(at: string, now: Date): string {
  const when = new Date(at);
  const today = when.toDateString() === now.toDateString();
  return today ? `at ${gameTime(at)}` : `on ${gameDate(at, { now })} at ${gameTime(at)}`;
}

const plural = (n: number, one: string, many: string) => `${count(n)} ${n === 1 ? one : many}`;

/** Decision 147 q4 A, in full words. */
export function extraLines(state: PictureCopyState, now: Date): string[] {
  const lines: string[] = [];
  if (state.fillDone && state.topUpListDate) {
    const update = `the ${gameDate(state.topUpListDate, { now })} card list update`;
    const fresh = state.topUpNew ?? 0;
    const replaced = state.topUpReplaced ?? 0;
    const parts = [
      fresh > 0 ? plural(fresh, "new printing", "new printings") : null,
      replaced > 0
        ? plural(replaced, "picture Scryfall replaced", "pictures Scryfall replaced")
        : null,
    ].filter(Boolean);
    lines.push(
      parts.length > 0
        ? `Copied after ${update}: ${parts.join(", ")}`
        : `Nothing new to copy after ${update}`,
    );
  }
  lines.push(
    `${plural(state.copiedOnLook, "image", "images")} copied on demand today when cards were opened.`,
  );
  return lines;
}

/** Decision 157: why the copy's whole is lower than the card list's printings. */
export function gapLine(state: PictureCopyState): string {
  if (state.noPicture === 0) return "Scryfall has an image for every printing.";
  const printings = plural(state.noPicture, "additional printing", "additional printings");
  const art =
    state.noPictureArtSeries === 0
      ? ""
      : state.noPictureArtSeries === state.noPicture
        ? state.noPicture === 1
          ? ", an Art Series card"
          : ", all of them Art Series cards"
        : `, including ${plural(state.noPictureArtSeries, "Art Series card", "Art Series cards")}`;
  return `Scryfall has no images available for ${printings}${art}.`;
}

export function pictureLines(state: PictureCopyState, now: Date): PictureLines {
  const none = { bar: null, notice: null, gap: null, quiet: null, extras: [] };
  if (!state.on) {
    return {
      ...none,
      word: "Off",
      tone: "plain",
      button: null,
      line: "This server doesn't copy Scryfall's pictures. That's switched off in its settings.",
    };
  }
  if (!state.listReady) {
    return {
      ...none,
      word: "Waiting",
      tone: "warn",
      button: null,
      line: "The copy starts once Arena has Scryfall's card list.",
    };
  }
  const percent = state.total > 0 ? (100 * state.done) / state.total : 0;
  const progress = `${count(state.done)} of ${count(state.total)} card images copied`;
  const used = `${gigabytes(state.usedBytes)} used`;
  const free = `${gigabytes(state.freeBytes)} free`;
  const floor = gigabytes(state.floorBytes).replace(".0 ", " ");
  const extras = extraLines(state, now);
  const gap = gapLine(state);

  if (state.stoppedBy === "DISK_FLOOR") {
    const when = state.stoppedAt ? ` ${atWords(state.stoppedAt, now)}` : "";
    return {
      word: "Stopped: disk nearly full",
      tone: "bad",
      button: "Resume",
      notice:
        `Stopped by itself${when}: only ${gigabytes(state.freeAtStop ?? state.freeBytes)} free on the ` +
        `server's data disk (it stops below ${floor}). Free some space, then press Resume.`,
      line: `${progress} · ${used}`,
      bar: { percent, tone: "grey" },
      quiet: null,
      gap,
      extras,
    };
  }
  if (state.stoppedBy) {
    const when = state.stoppedAt ? ` ${atWords(state.stoppedAt, now)}` : "";
    return {
      word: "Stopped",
      tone: "plain",
      button: "Resume",
      notice: null,
      line: `${progress} · ${used} · ${free}`,
      bar: { percent, tone: "grey" },
      quiet: `You stopped it${when}. Resume carries on with the next printing. A card someone opens meanwhile is still copied on the spot.`,
      gap,
      extras,
    };
  }
  const gamesFirst = `Games receive CPU priority. Copying stops automatically if free space drops below ${floor}.`;
  if (state.running) {
    const left = ` · ${timeLeft(state.secondsLeft)}`;
    if (state.topUp && state.runTotal !== null && state.runListDate) {
      const runPercent = state.runTotal > 0 ? (100 * (state.runDone ?? 0)) / state.runTotal : 0;
      return {
        word: "Top-up running",
        tone: "warn",
        button: "Stop",
        notice: null,
        line:
          `Copying ${count(state.runDone ?? 0)} of ${count(state.runTotal)} after the ` +
          `${gameDate(state.runListDate, { now })} card list update · ${used} · ${free}${left}`,
        bar: { percent: runPercent, tone: "gold" },
        quiet: gamesFirst,
        gap,
        extras,
      };
    }
    return {
      word: state.topUp ? "Top-up running" : "First fill running",
      tone: "warn",
      button: "Stop",
      notice: null,
      line: `${progress} · ${used} · ${free}${left}`,
      bar: { percent, tone: "gold" },
      quiet: gamesFirst,
      gap,
      extras,
    };
  }
  if (state.done >= state.total) {
    return {
      word: "Complete",
      tone: "ok",
      button: null,
      notice: null,
      line: `All ${count(state.total)} card images copied · ${used} · ${free}`,
      bar: { percent: 100, tone: "green" },
      quiet: null,
      gap,
      extras,
    };
  }
  const retry = state.retryAt ? ` Trying again ${atWords(state.retryAt, now)}.` : "";
  const why = state.problem ? `: ${state.problem}` : "";
  return {
    word: "Waiting",
    tone: "warn",
    button: "Stop",
    notice: null,
    line: `${progress} · ${used} · ${free}`,
    bar: { percent, tone: "gold" },
    quiet: state.paused
      ? `10 pictures in a row could not be fetched${why}.${retry}`
      : state.failed > 0
        ? `${plural(state.failed, "printing", "printings")} could not be copied${why}.${retry}`
        : "The copy carries on in a moment.",
    gap,
    extras,
  };
}

/** The red dot's words when the copy stopped on the floor, or null. */
export function pictureAlert(state: PictureCopyState | null): string | null {
  if (state?.stoppedBy !== "DISK_FLOOR") return null;
  return `Card pictures stopped: the disk is nearly full (${gigabytes(state.freeAtStop ?? state.freeBytes)} free). Open Admin to see and resume.`;
}

/** The card list's and the picture copy's dot words as one dot's, or null. */
export function alertWords(...words: (string | null)[]): string | null {
  return words.filter(Boolean).join(" ") || null;
}

// The dot's reading, as the card list's (cardList.ts): the header reads at
// most every five minutes while a page is seen; the Admin page's own reads
// update it at once.
const ALERT_READ_MS = 5 * 60_000;
const FIRST_READ_MS = 5_000;
let shared: PictureCopyState | null = null;
let sharedAt = 0;
const listeners = new Set<() => void>();

export function sharePictureCopy(state: PictureCopyState) {
  shared = state;
  sharedAt = Date.now();
  for (const listener of listeners) listener();
}

/** The red dot's words for an administrator outside a game ([enabled]), or null. */
export function usePictureAlert(enabled: boolean, reads = false): string | null {
  const [, redraw] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const listener = () => redraw((n) => n + 1);
    listeners.add(listener);
    const look = () => {
      if (document.hidden || Date.now() - sharedAt < ALERT_READ_MS) return;
      sharedAt = Date.now();
      void fetchPictureCopy().then((state) => state && sharePictureCopy(state));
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
  return enabled ? pictureAlert(shared) : null;
}
