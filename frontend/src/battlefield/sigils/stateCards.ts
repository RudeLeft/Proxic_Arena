/**
 * Spec 0213: the names a card's must-block state points at, from the board. Kept apart from
 * states.ts (which pulls in the sigil pictures) so plain-data code -- fromSnapshot, and the
 * browser tests that import it -- never loads the picture glob.
 */

import type { CardStates } from "../../cards/cardStates";

/**
 * Spec 0213 -- the names of the battlefield cards [card]'s states point at
 * (the attackers it must block), as this viewer's board names them; a card
 * the viewer may not identify is "a face-down creature". Undefined for none.
 */
export function stateCards(
  card: { states?: CardStates | undefined },
  battlefield: readonly { id: string; name: string }[],
): Record<string, string> | undefined {
  const ids = card.states?.mustBlock?.attackers ?? [];
  if (ids.length === 0) return undefined;
  const out: Record<string, string> = {};
  for (const id of ids) {
    const c = battlefield.find((b) => b.id === id);
    if (c) out[id] = c.name && c.name !== "Face-down" ? c.name : "a face-down creature";
  }
  return out;
}
