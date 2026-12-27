// What the page asks the server about a game: the one you are in, the one a room
// is playing, starting one and abandoning one.

import { apiFetch } from "../account/auth";
import { primedFetch } from "../early/firstReads";
import { asMatch } from "./readMessages";
import { call, MALFORMED, JSON_HEADERS, type RoomFailure } from "./request";
import type { MatchView } from "./state";

/** The game at [path] as the server sent it (null: none), or that the server did not say. */
export async function matchAnswer(
  path: string,
  fetchFn: typeof fetch,
): Promise<{ ok: true; match: Record<string, unknown> | null } | { ok: false }> {
  try {
    const response = await apiFetch(path, {}, fetchFn);
    if (!response.ok) return { ok: false };
    const body = (await response.json()) as Record<string, unknown>;
    const match = body["match"];
    return {
      ok: true,
      match:
        typeof match === "object" && match !== null ? (match as Record<string, unknown>) : null,
    };
  } catch {
    return { ok: false };
  }
}

async function matchCall(...asked: Parameters<typeof call>): Promise<MatchResult> {
  const answer = await call(...asked);
  if (!answer.ok) return answer;
  const match = asMatch(answer.body["match"]);
  return match ? { ok: true, match } : { ok: false, failure: MALFORMED };
}

/**
 * Spec 0047 — the game a room is playing, to watch; spec 0067 — with "the
 * server did not answer" kept apart from "no", so a spectator's page rides
 * out a network hiccup instead of ending the game for them (the plain
 * yes-or-no form had no caller left and went in spec 0226). `match` when
 * there is a game to spectate; `none` when the server says there is none;
 * `notFound` when the address names no room at all (400, spec 0259 item 6:
 * it was taken as "no answer" and the page looked for ever); `unknown` on no
 * answer.
 */
export async function watchRoomAnswer(
  roomId: string,
  fetchFn: typeof fetch = primedFetch,
): Promise<
  | { kind: "match"; match: MatchView }
  | { kind: "none" }
  | { kind: "notFound" }
  | { kind: "unknown" }
> {
  try {
    const response = await apiFetch(
      `/api/matches/watch/${encodeURIComponent(roomId)}`,
      {},
      fetchFn,
    );
    if (response.status === 404 || response.status === 409) return { kind: "none" };
    if (response.status === 400) return { kind: "notFound" };
    if (!response.ok) return { kind: "unknown" };
    const body = (await response.json()) as Record<string, unknown>;
    const match = asMatch(body["match"]);
    return match ? { kind: "match", match } : { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

type MatchResult = { ok: true; match: MatchView } | { ok: false; failure: RoomFailure };

/**
 * §6.10, §6.17 — start it. The answer is LAUNCHING, not RUNNING.
 *
 * The body carries ONLY the setup id: not seats, not decks, not
 * the preset. §6.10 is explicit about it, and the reason is that a
 * client which can name its own seat can name somebody else's.
 */
export function launchMatch(setupId: string, fetchFn: typeof fetch = fetch): Promise<MatchResult> {
  return matchCall(
    "/api/matches",
    { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ setupId }) },
    fetchFn,
    "The game could not be started.",
  );
}

/**
 * §6.17 — end a match that has stopped responding.
 *
 * The browser names a MATCH it is in, and nothing else: §6.164
 * forbids it controlling a worker, so there is no pid, path or
 * handle here and the server decides what ending it means.
 */
export function abandonMatch(matchId: string, fetchFn: typeof fetch = fetch): Promise<MatchResult> {
  return matchCall(
    `/api/matches/${matchId}/abandon`,
    { method: "POST" },
    fetchFn,
    "The game could not be abandoned.",
  );
}

/**
 * Spec 0122 -- whether the signed-in player is still in game [matchId], asked
 * afresh (never a primed answer): true or false, or null when it could not be
 * asked (a network error: no conclusion).
 */
export async function stillInGame(matchId: string): Promise<boolean | null> {
  const now = await currentMatchAnswer(fetch);
  return now.ok ? now.match?.matchId === matchId : null;
}

/**
 * §6.114 — the game you are in (null: none), or that the server did not say.
 * Asked on load, so a refresh lands you back in it.
 */
export async function currentMatchAnswer(
  fetchFn: typeof fetch = primedFetch,
): Promise<{ ok: true; match: MatchView | null } | { ok: false }> {
  const now = await matchAnswer("/api/matches/current", fetchFn);
  return now.ok ? { ok: true, match: asMatch(now.match) } : now;
}
