// Spec 0283 (Phase 13 step 10, Decision 160, Canvas 83) -- the cards picked
// for comparing: two to seven exact printings, in the order they were picked.
// UI-free.

import type { Shown } from "./BuilderDeckLines";
import type { WorkingLine } from "./workingDecks";

/** One picked printing. Two printings of a card are two entries. */
export interface Compared {
  /** The printing. */
  id: string;
  /** The deck line one copy of it makes. */
  line: WorkingLine;
  typeLine: string;
  foldedRules: string;
}

export const COMPARE_MIN = 2;
export const COMPARE_MAX = 7;
export const COMPARE_FULL = "7 is the most. Take one out first.";

/** The picks once [card] is pressed: taken out if it was in, else added last; null when there is no room. */
export function toggled(picked: readonly Compared[], card: Compared): Compared[] | null {
  if (picked.some((c) => c.id === card.id)) return picked.filter((c) => c.id !== card.id);
  return picked.length >= COMPARE_MAX ? null : [...picked, card];
}

/** The lines of one part of the deck that are [card]'s printing (a line may name no printing: the check says which it is). */
export function linesOf(deck: readonly Shown[], card: Compared, sideboard: boolean): Shown[] {
  return deck.filter(
    (s) =>
      Boolean(s.line.sideboard) === sideboard &&
      (s.card
        ? s.card.printingId === card.id
        : s.line.cardName === card.line.cardName &&
          s.line.setCode?.toUpperCase() === card.line.setCode?.toUpperCase() &&
          s.line.collectorNumber === card.line.collectorNumber),
  );
}
