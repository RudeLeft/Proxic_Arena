// The stack's cards, and the ones just gone that are still drawn.

import type { Snapshot, StackEntry } from "../../match/board";
import { sameTrigger } from "../windows/triggers";
import { copyThing, joinsAimed, sameCopy } from "./copies";

/**
 * The round's moves, each one that left the table, the stack or the
 * viewer's own hand for a place this viewer cannot see (the other player's
 * hand, any library) given the card it was on the board drawn before.
 *
 * The game sends no id for a card now in a zone hidden from the viewer
 * (2026-11-08, Krark, the Thumbless returning a Lightning Bolt to its
 * owner's hand: an id is a live handle on a card wherever it goes), only
 * "a card went from Alice's battlefield to her hand". The page still holds
 * the board it drew, so it knows which card is gone from there: animation
 * only (header), never an identity sent on. Known limit: when two cards
 * leave the same place for two different hidden places in one round, they
 * are paired in the order the game moved them and the board listed them,
 * which can swap the two glides.
 */
export function withLeavers(
  snapshot: Snapshot,
  previous: Snapshot | null,
): NonNullable<Snapshot["moves"]> {
  const moves = snapshot.moves ?? [];
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch) return moves;
  if (moves.every((m) => m.card)) return moves;
  const here = new Set<string>([
    ...[
      ...snapshot.battlefield,
      ...snapshot.hand,
      ...snapshot.otherHands,
      ...snapshot.graveyard,
      ...snapshot.exile,
      ...snapshot.casting,
    ].map((c) => c.id),
    ...snapshot.stack.flatMap((e) => (e.source ? [e.source] : [])),
  ]);
  const claimed = new Set(moves.flatMap((m) => (m.card ? [m.card] : [])));
  const gone = (id: string) => !here.has(id) && !claimed.has(id);
  const leftFrom = (place: { zone: string; seat: number | null }): string[] => {
    if (place.zone === "battlefield") {
      // The battlefield's seat is its controller's, as the card's is.
      return previous.battlefield
        .filter((c) => gone(c.id) && (place.seat === null || c.seat === place.seat))
        .map((c) => c.id);
    }
    if (place.zone === "stack") {
      return previous.stack
        .filter((e) => e.kind === "spell" && e.source && gone(e.source))
        .filter((e) => place.seat === null || e.controller === place.seat)
        .map((e) => e.source!);
    }
    if (place.zone === "hand" && place.seat === snapshot.seat) {
      return previous.hand.filter((c) => gone(c.id)).map((c) => c.id);
    }
    return [];
  };
  return moves.map((move) => {
    if (move.card || (move.to.zone !== "hand" && move.to.zone !== "library")) return move;
    const card = leftFrom(move.from)[0];
    if (!card) return move;
    claimed.add(card);
    return { ...move, card };
  });
}

/**
 * The board for this snapshot. [previous] is the snapshot drawn before
 * it, or null on the first one (nothing animates in from anywhere).
 */
/**
 * Spec 0043 (owner 2026-10-31) -- the stack as it is drawn: the same trigger
 * many times over (nine Skirk Drill Sergeants' "may pay {2}{R}") is one card,
 * "×9" -- the object that resolves next leads, and the order stays Forge's.
 */
export function stackGroups(
  list: readonly StackEntry[],
): { entry: StackEntry; ids: string[]; things: string[] }[] {
  const groups: { entry: StackEntry; ids: string[]; things: string[] }[] = [];
  for (const entry of list) {
    const last = groups[groups.length - 1];
    // Spec 0079 (Q3 B): a storm's copies aimed at the same thing, the same.
    // Spec 0082: and the one of its batch being aimed now joins them.
    if (
      last &&
      (sameTrigger(last.entry, entry) ||
        sameCopy(last.entry, entry) ||
        joinsAimed(last.entry, entry))
    ) {
      last.ids.push(entry.id);
      last.things.push(copyThing(entry));
    } else groups.push({ entry, ids: [entry.id], things: [copyThing(entry)] });
  }
  return groups;
}
