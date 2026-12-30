// What the lobby says: why a room closed or cannot start a game, how a game
// ended or did not start, and why a request to join ended.

import { minutesLeft } from "../base/dates";
import { countWords } from "../base/words";
import type { LobbyState, RoomView, MatchSeatView } from "./state";

/**
 * Why a room cannot start a game while an update waits;
 * and why no room can open. The owner's words ("An update is coming
 * — new games start again in a few minutes."), the dash made a full stop
 * (docs/game/PLAYER_WORDS.md); the server refuses with the same.
 */
export const UPDATE_WAITING_ROOM = "An update is coming. New games start again in a few minutes.";

/** "in 5 minutes", "in one minute", "now": a room's closing time, in its sentences. */
export function closesIn(at: string, now: number): string {
  const left = minutesLeft(at, now);
  return left === 0 ? "now" : `in ${countWords(left, "minute")}`;
}

/**
 * What a room with no game says once the update hold has given
 * it a closing time: the minutes left, as the idle warning counts them.
 */
export function updateClosesText(closesAt: string | null | undefined, now: number): string | null {
  if (!closesAt) return null;
  return `This room closes ${closesIn(closesAt, now)} for the update.`;
}

/** What a room waiting in the lobby says while an update waits; null otherwise. */
export function updateReason(state: LobbyState, room: RoomView): string | null {
  return state.updateWaiting && room.status !== "IN_MATCH" ? UPDATE_WAITING_ROOM : null;
}

/** The codes of a game "End the game" ended before its first turn, per side. */
export const AWAY_BEFORE_START = "AWAY_BEFORE_START";
export const ENDED_WHILE_AWAY = "ENDED_WHILE_AWAY";

/**
 * The words for a TERMINATED game: abandoned, or (the owner's choice) ended with no winner before the first turn because
 * the other player was away (the player left waiting), or while this player
 * was away (the away player). By the code, never by words (PROTO-006).
 */
export function terminatedWords(
  state: LobbyState,
  failureCode: string | null,
  participants: MatchSeatView[],
  awaySeat: unknown,
): string {
  if (failureCode === ENDED_WHILE_AWAY)
    return "The game was ended while you were away. It hadn't started, so nobody won, and the room is open again.";
  if (failureCode === AWAY_BEFORE_START) {
    const away = participants.find((seat) => seat.seatNumber === awaySeat)?.userId;
    const name = state.players.find((p) => p.userId === away)?.displayName ?? "The other player";
    return `The game ended with no winner. ${name} left before it started, and the room is open again.`;
  }
  return "The game was abandoned. Nobody won it, and the room is open again.";
}

/** What the host hears when a request ended before they answered it. */
export const REQUEST_TAKEN_BACK = "The player took back their request to join.";

/** Why your request to join ended, when that needs saying; null when it does not. */
export function requestEnded(reason: string, host: string | null): string | null {
  const who = host ?? "The host";
  switch (reason) {
    case "DECLINED":
      return `${who} declined your request to join`;
    case "ROOM_CLOSED":
      return `${who}'s room closed, so your request ended`;
    case "SEAT_FILLED":
      return "The seat was taken, so your request ended";
    case "OFFLINE":
      return `${who} left, so your request ended`;
    default:
      // Accepted (you are seated) or taken back by you: nothing to say.
      return null;
  }
}

/** What went wrong, in words, without Forge's internals. */
export function matchFailed(code: string | null): string {
  switch (code) {
    case "DECK_UNAVAILABLE":
      return "A deck could not be read, so the game did not start. The room is open again.";
    case "WORKER_INCOMPATIBLE":
    case "WORKER_UNCONFIGURED":
    case "WORKER_MISSING":
      return "This server can't run games right now. The room is open again.";
    case "GAME_START_TIMEOUT":
      return "The game took too long to start. The room is open again, so try once more.";
    default:
      return "The game did not start. The room is open again.";
  }
}

export function closedBecause(reason: string | null): string {
  switch (reason) {
    case "HOST_LEFT":
      return "The host left, so the room closed.";
    case "CLOSED_BY_ADMIN":
      // Said plainly (owner wording 2026-10-25). Sent
      // only to the room's members: the host and whoever had the other
      // seat; anyone merely invited hears that the invitation ended.
      return "An administrator closed this room.";
    case "CLOSED_BY_HOST":
      return "The host closed the room.";
    // The room's host was gone too long.
    case "HOST_AWAY":
      return "The host went offline, so the room closed.";
    case "AWAY":
      return "You were away for 10 minutes, so you left the room.";
    case "REMOVED_BY_HOST":
      return "The host removed you from the room.";
    // Closed 10 minutes into an update hold.
    case "UPDATE_COMING":
      return "The room closed for an update. New games start again in a few minutes.";
    default:
      // "IDLE_30": closed after that many minutes of nothing.
      if (reason?.startsWith("IDLE_")) {
        return `This room closed after ${idleWords(Number(reason.slice(5)))} with nothing happening.`;
      }
      // A reason this client has never heard of is still a real
      // departure. Saying something true and vague beats saying
      // the code.
      return "You are no longer in that room.";
  }
}

/** "30 minutes", "2 hours", "90 minutes". */
export function idleWords(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return "a while";
  // Counted as the word list says ("2 hours", "30 minutes").
  if (minutes % 60 === 0) return countWords(minutes / 60, "hour");
  return countWords(minutes, "minute");
}

export const COMMANDER_ROOM = "COMMANDER_1V1";
export const OPEN_FORMAT_ROOM = "OPEN_FORMAT_1V1";

/** What a room can play, by the server's ids. */
export const ROOM_FORMATS = [
  { presetId: OPEN_FORMAT_ROOM, name: "Open Format" },
  { presetId: COMMANDER_ROOM, name: "Commander" },
];
