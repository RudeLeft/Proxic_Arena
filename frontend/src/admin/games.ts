// The Admin page's games: the list, their records to download, and how each ended, in words.

import { counted, shortTime } from "../base/words";
import { primedFetch } from "../early/firstReads";
import { adminRead } from "./adminCall";
import type { Tone } from "./tone";

/** PHASE_07 §7.56 — a recent match, and its game record if one is kept. */
export interface AdminMatch {
  matchId: string;
  status: string;
  createdAt: string;
  endedAt: string | null;
  players: string;
  recordBytes: number | null;
  /** How it ended: Forge's result, or why it stopped (owner 2026-10-22). */
  ending: string | null;
  /** Spec 0139 (review #14) — the turns a finished game lasted; absent or null when unknown. */
  turns?: number | null;
  /**
   * Spec 0172 (Decision 33) — for a game that stopped while it was played,
   * the worker's record of why: the engine question, the card, the turn, the
   * step and the stack. Admin only.
   */
  failureDetail?: string | null;
}

export interface AdminMatches {
  matches: AdminMatch[];
  keepDays: number;
}

export const fetchAdminMatches = (fetchFn: typeof fetch = primedFetch) =>
  adminRead(
    "/api/admin/matches",
    (b) => ({
      matches: (b["matches"] as AdminMatch[]) ?? [],
      keepDays: typeof b["keepDays"] === "number" ? b["keepDays"] : 0,
    }),
    fetchFn,
  );

/** Where a match's game record downloads from (an administrator's session only). */
export const recordUrl = (matchId: string) =>
  `/api/admin/matches/${encodeURIComponent(matchId)}/record`;

/** "1.4 MB", "820 KB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/**
 * Why a game stopped or never started, in words; the code itself stays in
 * the tooltip. Spec 0115 (W3-022): every code the server can store in a
 * match's `failure_code` -- its own (`MatchWorker`, `MatchRuntime`,
 * `MatchRecords`, `MatchRecovery`) and the worker's start errors
 * (`WorkerMain`'s `error(...)` codes), so no code reaches the page raw.
 */
export const REASON_WORDS: Record<string, string> = {
  WORKER_UNREACHABLE: "couldn't reach the rules engine",
  WORKER_STOPPED: "the rules engine stopped",
  WORKER_INCOMPATIBLE: "the rules engine is the wrong version",
  WORKER_UNCONFIGURED: "the rules engine isn't set up",
  WORKER_MISSING: "the rules engine isn't installed",
  GAME_START_FAILED: "the game could not be set up",
  GAME_START_TIMEOUT: "the game took too long to start",
  DECK_UNAVAILABLE: "a deck was no longer available",
  SERVER_RESTARTED: "the server restarted",
  // The worker's own start errors.
  DECK_UNRESOLVED: "a deck's cards could not be found",
  BUILD_FAILED: "a deck could not be built",
  RESOLVE_FAILED: "the cards could not be checked",
  CARD_POOL_FAILED: "the rules engine's cards could not be loaded",
  LAB_DEAL_REFUSED: "the test deal was refused",
  MALFORMED_MESSAGE: "the rules engine couldn't read the server's message",
  UNKNOWN_TYPE: "the rules engine couldn't read the server's message",
  NO_GAME: "the rules engine had no game running",
  SEARCH_REFUSED: "the rules engine refused a search",
  GAME_RESULT_FAILED: "the game's result could not be read",
};

/**
 * How a game ended, in a few words: "Finished · RudeLeft won", "Didn't
 * start · couldn't reach the rules engine", "Stopped · the server
 * restarted", "Abandoned". [code] is the tooltip: the raw reason, when
 * there was one, and "Problem (CODE)" for a code with no words yet
 * (spec 0115, W3-004: the text then says "reason not known").
 */
export function outcomeText(match: AdminMatch): {
  text: string;
  tone: Tone;
  code: string | null;
} {
  const reason = (prefix: string) => {
    const raw = match.ending?.startsWith(prefix) ? match.ending.slice(prefix.length).trim() : null;
    const words = raw ? REASON_WORDS[raw] : undefined;
    return {
      words,
      code: raw ? (words ? raw : `Problem (${raw})`) : null,
      unknown: !!raw && !words,
    };
  };
  switch (match.status) {
    case "ENDED":
      return {
        text: match.ending ? `Finished · ${match.ending}` : "Finished",
        tone: "ok",
        code: null,
      };
    case "FAILED_STARTUP": {
      const { words, code, unknown } = reason("Did not start:");
      const text = words
        ? `Didn't start · ${words}`
        : unknown
          ? "Didn't start (reason not known)"
          : "Didn't start";
      return { text, tone: "warn", code };
    }
    case "FAILED_RUNTIME": {
      const { words, code, unknown } = reason("Stopped:");
      const text = words
        ? `Stopped · ${words}`
        : unknown
          ? "Stopped (reason not known)"
          : "Stopped by a fault";
      return { text, tone: "bad", code };
    }
    case "TERMINATED":
      return { text: "Abandoned", tone: "plain", code: null };
    case "RUNNING":
      return { text: "Being played", tone: "ok", code: null };
    case "LAUNCHING":
      return { text: "Starting", tone: "plain", code: null };
    default:
      // Spec 0115 (W3-003): never the raw status; it stays in the tooltip.
      return { text: "Unknown state", tone: "plain", code: match.status };
  }
}

/**
 * Spec 0139 (review #14) — a game's result for the Games list: who won, and a
 * concession ("Ash won · Cole conceded", "Draw"); the turn moves to the
 * Lasted column, so "on turn N" leaves the words. Every other state reads as
 * `outcomeText` says it.
 */
export function gameResult(match: AdminMatch): ReturnType<typeof outcomeText> {
  const said = outcomeText(match);
  if (match.status !== "ENDED" || !match.ending) return said;
  const text = match.ending.replace(/ on turn \d+/, "");
  return { ...said, text, tone: text.startsWith("Draw") ? "plain" : "ok" };
}

/** Spec 0139 (review #14) — "12 turns · 18 min", "1 turn · less than 1 minute", "1 hour 5 min"; "" when not known. */
export function lastedText(match: AdminMatch): string {
  const turns =
    typeof match.turns === "number" && match.turns > 0 ? counted(match.turns, "turn") : null;
  const ms = match.endedAt ? Date.parse(match.endedAt) - Date.parse(match.createdAt) : NaN;
  let time: string | null = null;
  if (!Number.isNaN(ms) && ms >= 0) {
    const minutes = Math.floor(ms / 60_000);
    // Spec 0262 (B-09) -- the game's time words (words.ts shortTime): "2 hours 5 min", "1 hour".
    const hours = shortTime(minutes - (minutes % 60));
    time =
      minutes < 1
        ? "less than 1 minute"
        : minutes < 60 || minutes % 60 === 0
          ? shortTime(minutes)
          : `${hours} ${minutes % 60} min`;
  }
  return [turns, time].filter(Boolean).join(" · ");
}
