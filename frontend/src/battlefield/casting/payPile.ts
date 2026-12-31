// The owner's choice: 1 click on a pile of lands pays all that is missing.
//
// Only while every single thing that could pay is a land of the clicked pile:
// then the cards are the same and there is nothing to decide. Any other land,
// a mana rock, floating mana or life that could pay makes it a real decision,
// and a click pays with 1 land as before. The game still asks for each land and
// checks each answer; the page only answers with the next land of the pile.

import type { Snapshot } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";

const TAKES_BACK = "unpick:";

/** The land of [pile] to pay with next, or null when the player decides. */
export function nextOfPile(decision: Decision, pile: ReadonlySet<string>): DecisionOption | null {
  if (decision.kind !== "applyManaToCost") return null;
  const paying = decision.options.filter((o) => !o.actionId.startsWith(TAKES_BACK));
  return paying.every((o) => o.objectId && pile.has(o.objectId)) ? (paying[0] ?? null) : null;
}

/** The lands a click on [members] pays with, or null when it pays with 1. */
export function pileToPay(
  decision: Decision,
  members: readonly string[] | undefined,
  board: Snapshot | null,
): ReadonlySet<string> | null {
  if (!board || !members || members.length < 2) return null;
  const pile = new Set(members);
  const lands = board.battlefield.filter((c) => pile.has(c.id) && c.kind === "land");
  return lands.length === pile.size && nextOfPile(decision, pile) ? pile : null;
}
