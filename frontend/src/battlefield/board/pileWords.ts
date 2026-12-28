// The words about a pile and a library.

import { countNote } from "../sigils/ControlNote";
import { capital, countWords } from "../../base/words";

/** Spec 0045 -- a library nearly empty ("low", 3 or fewer) or empty. */
export function libraryWarning(count: number): "low" | "empty" | null {
  return count === 0 ? "empty" : count <= 3 ? "low" : null;
}

/**
 * Spec 0234 (Decision 101 S2 A) -- a graveyard or exile tile's note line: its
 * count in digits, how to look, and whether something there can be played.
 */
export function pileNote(count: number, playable: boolean): string {
  const look = count > 0 ? " Open it to look through them." : "";
  return `${countNote(count, "card")}.${look}${playable ? " You can play some of them from there." : ""}`;
}

/** Spec 0045 -- the warning in words; `whose` is null for your own library. */
export function libraryWords(count: number, whose: string | null): string | null {
  if (count === 0)
    return whose === null
      ? "Empty: you lose if you have to draw"
      : `Empty: ${whose} loses if they have to draw`;
  // Decision 102 (spec 0232; checked by spec 0234): "3 cards left", "2 cards left", "One card left".
  if (count <= 3)
    return `${capital(countWords(count, "card"))} left. Drawing from an empty library loses the game.`;
  return null;
}
