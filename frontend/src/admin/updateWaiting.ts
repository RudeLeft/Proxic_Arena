// Holding new games before an update (specs 0056 and 0146): its state, its switch and its words.

import { minutesLeft } from "../base/dates";
import { countWords, lowerFirst } from "../base/words";
import { adminAct, adminRead, str } from "./adminCall";

/** Spec 0056 — a game being played now: who, and the turn once the board has said. */
interface RunningGame {
  matchId: string;
  players: string;
  turn?: number | null;
}

/** Spec 0146 — a room open with no game in it, which the hold waits for. */
interface WaitingRoom {
  roomId: string;
  name: string;
  /** "RudeLeft, Pat". */
  players: string;
  /** When the hold closes it; null while the hold is off. */
  closesAt: string | null;
}

export interface UpdateWaitingState {
  on: boolean;
  games: RunningGame[];
  /** Spec 0146 — the switch is on by hand. */
  manual: boolean;
  /** Spec 0146 — a published release newer than the server ("1.83.0"); null when none. */
  release: string | null;
  /** Spec 0146 — the administrator switched the automatic hold off for [release]. */
  cancelled: boolean;
  /** Spec 0146 — the server is stopping and waits for its games. */
  stopping: boolean;
  /** Spec 0146 — rooms open with no game in them. */
  rooms: WaitingRoom[];
  /** Spec 0146 — no games and no rooms: the update can go now. */
  safe: boolean;
  /** Spec 0146 — whether the server asks GitHub for new releases at all. */
  releaseCheck: boolean;
}

/** Spec 0056, 0146 — no game and no room (the owner's words, 0146 section 12). */
export const SAFE_TO_UPDATE = "Safe to update now: no games, no rooms";

/**
 * Spec 0146 — the panel's first line: "Update 1.83.0 is ready — safe to
 * update now: no games, no rooms", or what it is still waiting for.
 */
export function updateHeadline(state: UpdateWaitingState): { text: string; safe: boolean } {
  const waiting = [
    state.games.length > 0 ? countWords(state.games.length, "game") : null,
    state.rooms.length > 0 ? countWords(state.rooms.length, "room") : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" and ");
  const still = waiting ? `waiting for ${waiting} to finish` : "waiting for a room to close";
  if (state.release && state.cancelled) {
    return {
      text: `Update ${state.release} is ready — not held: new rooms and games can start`,
      safe: false,
    };
  }
  if (state.release) {
    return {
      text: `Update ${state.release} is ready — ${state.safe ? lowerFirst(SAFE_TO_UPDATE) : still}`,
      safe: state.safe,
    };
  }
  if (state.safe) return { text: SAFE_TO_UPDATE, safe: true };
  return { text: `Not safe yet: ${waiting || "a room is open"}`, safe: false };
}

/** Spec 0146 — "Late game · RudeLeft, Pat · closes in 7 minutes", for a room the hold waits for. */
export function waitingRoomText(room: WaitingRoom, now: number): string {
  const who = room.players ? `${room.name} · ${room.players}` : room.name;
  if (!room.closesAt) return who;
  const left = minutesLeft(room.closesAt, now);
  return left === 0 ? `${who} · closing now` : `${who} · closes in ${countWords(left, "minute")}`;
}

/** "RudeLeft vs Pat · turn 9", or without the turn before the board has said. */
export function runningGameText(game: RunningGame): string {
  return typeof game.turn === "number" && game.turn > 0
    ? `${game.players} · turn ${game.turn}`
    : game.players;
}

function asUpdateWaiting(body: Record<string, unknown>): UpdateWaitingState {
  const games = Array.isArray(body["games"]) ? (body["games"] as RunningGame[]) : [];
  const rooms = Array.isArray(body["rooms"])
    ? (body["rooms"] as Record<string, unknown>[]).map((room) => ({
        roomId: str(room["roomId"]) ?? "",
        name: str(room["name"]) ?? "A room",
        players: str(room["players"]) ?? "",
        closesAt: str(room["closesAt"]),
      }))
    : [];
  return {
    on: body["on"] === true,
    games,
    manual: body["manual"] === true,
    release: str(body["release"]),
    cancelled: body["cancelled"] === true,
    stopping: body["stopping"] === true,
    rooms,
    // An older server says nothing of rooms: safe is then no games.
    safe:
      typeof body["safe"] === "boolean"
        ? body["safe"]
        : games.length === 0 && rooms.length === 0 && !body["roomsOpen"],
    releaseCheck: body["releaseCheck"] === true,
  };
}

export const fetchUpdateWaiting = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/update-waiting", asUpdateWaiting, fetchFn);

/** Switch "Update waiting" on or off; the new state, or why not. */
export const setUpdateWaiting = (on: boolean, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/update-waiting", "POST", { on }, asUpdateWaiting, fetchFn);
