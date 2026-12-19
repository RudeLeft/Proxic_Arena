// Spec 0155 — Discord voice, worked out for the page: the Voice Chat box's
// list and fold (owner's "A: Faces strip"), and each room's Join voice link.
// Pure, so the box and the buttons are tested without a page.

import { apiFetch } from "./auth";
import type { LobbyState, VoiceInfo, VoicePerson } from "./lobby";
import { capital, countWords } from "./words";

/** People listed in the box before the faces strip takes the rest. */
export const SHOWN = 3;

/** Faces drawn in the strip (the rest are counted, not drawn). */
export const STRIP_FACES = 4;

/** The box's live count: "3 in voice", or "empty". */
export function voiceCount(people: readonly VoicePerson[]): string {
  return people.length === 0 ? "empty" : `${people.length} in voice`;
}

/** What the box shows: everybody, or the first [SHOWN] and a strip for the rest. */
export function voiceFold(
  people: readonly VoicePerson[],
  open: boolean,
): { listed: VoicePerson[]; folded: VoicePerson[] } {
  // In the order they came in (owner, 2026-12-06: no "who is talking"; Discord does not say).
  if (open || people.length <= SHOWN) return { listed: [...people], folded: [] };
  return { listed: people.slice(0, SHOWN), folded: people.slice(SHOWN) };
}

/** The strip's words: "+8 more in voice". */
export function moreWords(count: number): string {
  return `+${count} more in voice`;
}

/** Discord voice is set up and working: the box and the buttons show. */
export function voiceOn(voice: VoiceInfo | null): voice is VoiceInfo & { lobbyUrl: string } {
  return !!voice && voice.available && !!voice.lobbyUrl;
}

/** A room's own channel, when voice is on and its channel is made; null otherwise (no button). */
export function tableVoiceUrl(lobby: LobbyState, roomId: string | null | undefined): string | null {
  if (!roomId || !voiceOn(lobby.voice)) return null;
  return lobby.voice.tables[roomId] ?? null;
}

/** For a screen reader: who is in voice, in a sentence. */
export function voiceSummary(people: readonly VoicePerson[]): string {
  if (people.length === 0) return "Nobody is in Lobby voice.";
  return `${capital(countWords(people.length, "person", "people"))} in Lobby voice.`;
}

/**
 * Spec 0156 — what Join voice in YOUR OWN room does (owner: nobody is put
 * into a table's voice without clicking it first):
 * - "in": you are in this table's channel already ("In voice");
 * - "move": your Discord is linked and you are in Lobby or another table's
 *   channel, so the click asks the bot to move you, and no Discord window opens;
 * - "open": anything else (not linked, not in voice, in another channel such
 *   as a music one): the click opens Discord, exactly as before.
 * Decided before the click, from what the server told you alone (VOICE_YOU):
 * a Discord tab opened after waiting for an answer could be blocked.
 * Null when the room has no channel (no button).
 */
export type OwnVoiceMode = "in" | "move" | "open";

export function ownVoice(
  lobby: LobbyState,
  roomId: string | null | undefined,
): { url: string; mode: OwnVoiceMode } | null {
  const url = tableVoiceUrl(lobby, roomId);
  if (!url) return null;
  const you = lobby.voiceYou;
  if (!you?.linked) return { url, mode: "open" };
  if (you.where === "TABLE" && you.roomId === roomId) return { url, mode: "in" };
  if (you.where === "LOBBY" || you.where === "TABLE") return { url, mode: "move" };
  return { url, mode: "open" };
}

/** Spec 0156 — the line under your room's title: where you are in voice, when your Discord is linked. */
export function ownVoiceLine(
  lobby: LobbyState,
  roomId: string | null | undefined,
  roomName: string,
  moved: boolean,
): string | null {
  const own = ownVoice(lobby, roomId);
  if (!own || !lobby.voiceYou?.linked) return null;
  if (own.mode === "in" || moved) return `You're in the voice chat for ${roomName}.`;
  if (lobby.voiceYou.where === "LOBBY") return "You're still in Lobby voice.";
  return null;
}

/** What the bot answered a Join voice click. */
export type MoveAnswer =
  "MOVED" | "ALREADY" | "NOT_IN_VOICE" | "ELSEWHERE" | "NO_CHANNEL" | "FAILED";

/** Spec 0156 — asks the bot to move you into your own room's channel (POST /api/voice/move). */
export async function moveIntoTable(fetchFn: typeof fetch = fetch): Promise<MoveAnswer> {
  try {
    const response = await apiFetch("/api/voice/move", { method: "POST" }, fetchFn);
    const body = (await response.json().catch(() => null)) as { result?: MoveAnswer } | null;
    return response.ok && body?.result ? body.result : "FAILED";
  } catch {
    return "FAILED";
  }
}
