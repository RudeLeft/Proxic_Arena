// What the page asks the server about a room.
//
// Every mutation carries `expectedRoomRevision` where the server
// accepts one. That is the point of the field: a second
// click on a view that has moved is refused with 409 instead of
// overwriting a change this page never saw.

import { apiFetch, NETWORK_FAILURE } from "../account/auth";
import { primedFetch } from "../early/firstReads";
import { asFilled } from "../base/read";
import { asRoom } from "./readMessages";
import { call, MALFORMED, JSON_HEADERS, type RoomFailure } from "./request";
import type { ComputerLevel, RoomView } from "./state";

/** The room you are in (null: none), or that the server did not say. */
export async function currentRoomAnswer(
  fetchFn: typeof fetch = primedFetch,
): Promise<{ ok: true; room: RoomView | null } | { ok: false }> {
  try {
    const response = await apiFetch("/api/rooms/current", {}, fetchFn);
    if (!response.ok) return { ok: false };
    const body = (await response.json()) as Record<string, unknown>;
    return { ok: true, room: asRoom(body["room"]) };
  } catch {
    return { ok: false };
  }
}

export type RoomResult = { ok: true; room: RoomView } | { ok: false; failure: RoomFailure };

async function roomCall(...asked: Parameters<typeof call>): Promise<RoomResult> {
  const answer = await call(...asked);
  if (!answer.ok) return answer;
  const room = asRoom(answer.body["room"]);
  return room ? { ok: true, room } : { ok: false, failure: MALFORMED };
}

/**
 * Open a room, optionally named; blank is "<you>'s
 * room". Every game can be spectated: nothing to choose.
 */
export function createRoom(fetchFn: typeof fetch = fetch, name?: string): Promise<RoomResult> {
  const trimmed = name?.trim();
  return roomCall(
    "/api/rooms",
    {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify(trimmed ? { name: trimmed } : {}),
    },
    fetchFn,
  );
}

export function leaveRoom(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/leave`, { method: "POST" }, fetchFn);
}

export function closeRoom(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/close`, { method: "POST" }, fetchFn);
}

/** Keep it open: the room's clock starts again for everybody in it. */
export function keepRoomOpen(roomId: string, fetchFn: typeof fetch = fetch): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/keep-open`, { method: "POST" }, fetchFn);
}

export function removeMember(
  roomId: string,
  userId: string,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/members/${userId}?expectedRoomRevision=${revision}`,
    { method: "DELETE" },
    fetchFn,
  );
}

export function selectDeck(
  roomId: string,
  deckId: string | null,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/my-deck`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ deckId, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

/** The host chooses how many play. */
export function setPlayerCount(
  roomId: string,
  playerCount: number,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/player-count`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ playerCount, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

/** The host seats a computer, or changes its deck or how well it plays. */
export function setComputer(
  roomId: string,
  /** [userId]: which computer to change; none seats another. */
  setup: { level: ComputerLevel; deckId: string | null; userId?: string },
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/computer`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ ...setup, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

/** The host changes what the room plays. */
export function setFormat(
  roomId: string,
  presetId: string,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/format`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ presetId, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

export function setReady(
  roomId: string,
  ready: boolean,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(
    `/api/rooms/${roomId}/ready`,
    {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ ready, expectedRoomRevision: revision }),
    },
    fetchFn,
  );
}

export function cancelPreparation(
  roomId: string,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  return roomCall(`/api/rooms/${roomId}/cancel-preparation`, { method: "POST" }, fetchFn);
}

/**
 * Prepare the match.
 *
 * Answers with the ROOM on success, because the room's status
 * changes to READY_FOR_MATCH and that is what the page renders. The
 * setup itself is for the match launch (gameRequests.ts); a lobby does
 * not need its contents.
 */
export async function prepareMatch(
  roomId: string,
  revision: number,
  fetchFn: typeof fetch = fetch,
): Promise<RoomResult> {
  // Checking two decks can outlast the connection on a busy server, which drops
  // a request unanswered for 30 s. Asked again from the same revision, it joins
  // the check already running, so the room is never left locked with nobody
  // waiting for it.
  const ask = () =>
    roomCall(
      `/api/rooms/${roomId}/prepare-match?expectedRoomRevision=${revision}`,
      { method: "POST" },
      fetchFn,
      "The game could not be prepared.",
    );
  let result = await ask();
  for (let again = 0; again < 2 && !result.ok && result.failure === NETWORK_FAILURE; again += 1)
    result = await ask();
  return result;
}

/**
 * The setup id the launch needs.
 *
 * Fetched rather than remembered. The host may have prepared the
 * match in a previous page load, or on another device, and a
 * "Start match" button that only works when THIS tab did the
 * preparing is a button that mysteriously does nothing.
 */
export async function fetchMatchSetupId(
  roomId: string,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  try {
    const response = await apiFetch(`/api/rooms/${roomId}/match-setup`, {}, fetchFn);
    if (!response.ok) return null;
    const body = (await response.json()) as Record<string, unknown>;
    const setup = body["setup"];
    if (typeof setup !== "object" || setup === null) return null;
    return asFilled((setup as Record<string, unknown>)["setupId"]);
  } catch {
    return null;
  }
}
