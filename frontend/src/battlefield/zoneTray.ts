// Phase 9 W-18 and W-19 -- the graveyard and exile tray, and the close-up's
// "what has changed": the words and the grouping, apart from the drawing.

import type { SeenHand, SeenSince, SnapshotCard } from "../match";
import { counterName } from "./Board";
import { capital, someWords } from "../words";

/** Spec 0215 -- "sideboard": your own, from the Sideboard tile (nothing to choose). */
export type ZoneName = "graveyard" | "exile" | "hand" | "sideboard";

/** Phase 9 W-18 -- identical cards (same name and picture, nothing on them) as one. */
export function groupCopies(
  cards: SnapshotCard[],
  /** Spec 0106 Amendment 1 -- cards kept apart (each one castable from the viewer). */
  apart: ReadonlySet<string> = new Set(),
): { card: SnapshotCard; copies: number }[] {
  const out: { card: SnapshotCard; copies: number }[] = [];
  for (const card of cards) {
    const plain =
      card.counters.length === 0 && !card.exiledBy && !card.playable && !apart.has(card.id);
    const twin = plain
      ? out.find(
          (o) =>
            o.card.name === card.name &&
            o.card.rebalanced === card.rebalanced &&
            o.card.art === card.art &&
            o.card.counters.length === 0 &&
            !o.card.exiledBy &&
            !o.card.playable &&
            !apart.has(o.card.id),
        )
      : undefined;
    if (twin) twin.copies += 1;
    else out.push({ card, copies: 1 });
  }
  return out;
}

/** Phase 9 W-18 -- why a card is where it is, in a few words. */
export function zoneNotes(card: SnapshotCard, zone: ZoneName): string[] {
  const notes: string[] = [];
  if (zone === "exile" && card.playable) notes.push("You may play it");
  if (zone === "exile" && card.exiledBy) notes.push(`Exiled by ${card.exiledBy}`);
  // A suspended card's time counters say when it comes back.
  for (const c of card.counters) {
    // Spec 0113 (W1-112): the players' name ("+1/+1", "time"), in words.
    notes.push(capital(someWords(c.count, `${counterName(c.name)} counter`)));
  }
  return notes;
}

/** Phase 9 W-19 -- "2/3" when counters or effects have changed it, else null. */
export function printedPt(card: SnapshotCard): string | null {
  if (card.basePower === undefined || card.baseToughness === undefined) return null;
  if (card.basePower === card.power && card.baseToughness === card.toughness) return null;
  return `${card.basePower}/${card.baseToughness}`;
}

/** "1 Opt", "2 cards": digits, as the canvas has them. */
const counted = (row: SeenSince) =>
  `${row.count} ${row.name ?? (row.count === 1 ? "card" : "cards")}`;

/** What left or came to the hand, said of [who] ("1 Opt", "2 cards"). */
const SINCE: Record<string, string> = {
  cast: "cast",
  played: "played",
  put: "put onto the battlefield",
  faceDown: "played face down",
  discarded: "discarded",
  exiled: "exiled",
  foretold: "foretold",
  exiledFaceDown: "exiled face down",
  onLibrary: "put on top of the library",
  underLibrary: "put on the bottom of the library",
  intoLibrary: "put into the library",
  left: "gone from the hand",
  shown: "shown to you again",
  drawn: "drawn",
  taken: "put into the hand from the library",
  returned: "returned to the hand",
};

/** What became of one nobody was shown. */
const THEN: Record<string, string> = {
  up: "turned up",
  battlefield: "put onto the battlefield",
  cast: "cast",
  graveyard: "put into the graveyard",
  exile: "exiled",
  hand: "returned to the hand",
  library: "put into the library",
  left: "gone",
};

/**
 * Spec 0245 (Decision 107 S9 B) -- what everybody saw happen to a hand since
 * this viewer looked: "1 Opt cast. 1 card played face down, then turned up:
 * Willbender. 1 card drawn." Only the worker's facts, which are the table's;
 * while one is still unseen it says it could be any of them.
 */
export function sinceThen(hand: SeenHand): string {
  const said = hand.since.map((row) => {
    if (!row.then) return `${counted(row)} ${SINCE[row.what] ?? SINCE["left"]}.`;
    const { name, ...unseen } = row;
    return `${counted(unseen)} ${SINCE[row.what] ?? SINCE["left"]}, then ${THEN[row.then] ?? THEN["left"]}${name ? `: ${name}` : ""}.`;
  });
  const open = hand.since.map((row) => (!row.name && UNSEEN.has(row.what) ? row.count : 0));
  const last = open.map((n) => n > 0).lastIndexOf(true);
  // Right behind the last one nobody has seen: "It" is that card.
  if (last >= 0)
    said[last] +=
      open.reduce((sum, n) => sum + n) === 1
        ? " It could be one of these, or a card drawn later."
        : " They could be any of these, or cards drawn later.";
  return said.join(" ");
}

const UNSEEN: ReadonlySet<string> = new Set([
  "faceDown",
  "foretold",
  "exiledFaceDown",
  "onLibrary",
  "underLibrary",
  "intoLibrary",
  "left",
]);

/** Spec 0245 -- "You looked on turn 4", or how much of the hand was shown then. */
export function lookedOn(hand: SeenHand): string {
  const when = hand.turn > 0 ? `on turn ${hand.turn}` : "before the first turn";
  return hand.of > hand.cards.length
    ? `You saw ${hand.cards.length} of ${hand.of} cards ${when}`
    : `You looked ${when}`;
}
