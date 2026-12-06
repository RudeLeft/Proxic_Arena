// Spec 0155 — Discord voice, worked out for the page: the Lobby Voice box's
// list and fold (owner's "A: Faces strip"), and each room's Join voice link.
// Pure, so the box and the buttons are tested without a page.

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

/** Talking first (owner: "People talking go first"), then in the order they came in. */
export function voiceOrder(people: readonly VoicePerson[]): VoicePerson[] {
  return [...people.filter((p) => p.talking), ...people.filter((p) => !p.talking)];
}

/** What the box shows: everybody, or the first [SHOWN] and a strip for the rest. */
export function voiceFold(
  people: readonly VoicePerson[],
  open: boolean,
): { listed: VoicePerson[]; folded: VoicePerson[] } {
  const ordered = voiceOrder(people);
  if (open || ordered.length <= SHOWN) return { listed: ordered, folded: [] };
  return { listed: ordered.slice(0, SHOWN), folded: ordered.slice(SHOWN) };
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
