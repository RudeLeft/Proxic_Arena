// The Admin page's rooms: the list, closing one, and their words.

import { minutesLeft } from "../base/dates";
import { shortTime } from "../base/words";
import { primedFetch } from "../early/firstReads";
import type { DirectoryRoom } from "../lobby/state";
import { act } from "./adminAction";
import { adminRead } from "./adminCall";

export interface AdminRoom {
  room: DirectoryRoom;
  lastActivityAt: string;
}

export const fetchAdminRooms = (fetchFn: typeof fetch = primedFetch) =>
  adminRead("/api/admin/rooms", (b) => (b["rooms"] as AdminRoom[]) ?? [], fetchFn);

export const forceClose = (roomId: string, fetchFn: typeof fetch = fetch) =>
  act(`/api/admin/rooms/${roomId}/close`, "POST", undefined, fetchFn);

/** "3 hours", "15 min", "now" — how long since anybody did anything in a room. */
export function idleText(lastActivityAt: string, now: number): string {
  const ms = now - Date.parse(lastActivityAt);
  if (Number.isNaN(ms) || ms < 60_000) return "now";
  return shortTime(Math.floor(ms / 60_000));
}

/**
 * Spec 0054, 0115 (W3-035) — when an idle room closes on its own: "closes
 * in 2 hours", "closes in 15 min", and "closes now", never "closes in now".
 */
export function closesText(now: number, clearsAt: string): string {
  const left = minutesLeft(clearsAt, now);
  if (left === 0) return "closes now";
  return `closes in ${shortTime(left)}`;
}

/**
 * Spec 0115 (W3-009, W3-017) — after Force Close, the page's own sentence;
 * the server's `detail` is never pasted in. A room in a game says so, and
 * who was told: the [players] who were in it.
 */
export function forceClosedText(roomName: string, inGame: boolean, players: string[]): string {
  const told = players.length === 2 ? "Both players were" : players[0] ? `${players[0]} was` : null;
  return (
    `${roomName} is closed.` +
    (inGame ? " The game in it ended with no winner." : "") +
    (told ? ` ${told} told an administrator closed it.` : "")
  );
}
