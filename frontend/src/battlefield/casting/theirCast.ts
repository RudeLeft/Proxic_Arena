// (A · Rise from his hand) where the other
// player's spell is cast from, as this viewer may know it.
//
// Pure, like fromSnapshot: the board where the card first appears being
// cast, and the one before it, in; where it rose from out. Only what the
// snapshot already says publicly: the card being cast (the stack zone is
// public, CR 601.2a), the round's moves ("a card went from Bob's hand to
// the stack"), his hand count, and the piles every viewer sees. Which of
// his hidden cards it was is never known, never asked: all backs look
// alike, so it leaves from the middle of his fan.

import type { Snapshot, SnapshotCard, StackEntry } from "../../match/board";
import { commandSpot, type CommandSpot } from "../board/companion";
import { placeOf } from "../board/around";
import type { Place } from "../board/sizes";

type CastZone = "hand" | "graveyard" | "exile" | "library" | CommandSpot | "prepared";

export interface CastOrigin {
  zone: CastZone;
  /** Whose side of the table the place is on, as this viewer sees it. */
  side: Place;
  /** Shown the whole way (a card this viewer already saw face up there). */
  faceUp: boolean;
  /** A card in their hand this viewer was shown: that card, not a back. */
  shown: string | null;
  /** From a hidden hand: the back that left (the middle of the fan as it was). */
  back: number | null;
  /** A prepared spell's cast copy: the creature whose mark it rises out of. */
  on?: string;
}

const ZONES: readonly string[] = ["hand", "graveyard", "exile", "library", "command"];

/** Their hidden cards in hand: the hand count less the cards shown to this viewer. */
export function hiddenInHand(snapshot: Snapshot, seat: number): number {
  const count = snapshot.players.find((p) => p.seat === seat)?.handCount ?? 0;
  const shown = snapshot.otherHands.filter((card) => card.seat === seat).length;
  return Math.max(0, count - shown);
}

/**
 * The creature a prepared spell being cast was prepared on: the
 * one that named it (`prepared`) on the board before, and that the copy says
 * it copies (`copyOf`) -- the game's link both ways, never a name. Null for
 * any other spell.
 */
export function preparedOn(card: SnapshotCard, before: Snapshot): string | null {
  if (!card.copy || !card.copyOf) return null;
  const creature = before.battlefield.find((c) => c.id === card.copyOf && c.prepared === card.id);
  return creature ? creature.id : null;
}

/** Where `card`, first being cast on `now`, came from. */
export function castOrigin(
  card: SnapshotCard,
  now: Snapshot,
  previous: Snapshot | null,
): CastOrigin {
  const side = placeOf(card.seat, now.seat, now.around);
  // A prepared spell rises out of the gold square on its creature.
  const on = preparedOn(card, previous ?? now);
  if (on) return { zone: "prepared", side, faceUp: true, shown: null, back: null, on };
  // Or the board before's, when the game moved it to the stack
  // a board ahead of the spell (a suspended card cast at 0, on its way).
  const moveNow = (now.moves ?? []).find((m) => m.card === card.id && m.to.zone === "stack");
  const transit = moveNow
    ? undefined
    : (previous?.moves ?? []).find(
        (m) =>
          m.card === card.id &&
          m.to.zone === "stack" &&
          (m.from.zone === "graveyard" || m.from.zone === "exile"),
      );
  const move = moveNow ?? transit;
  const was = (list: readonly SnapshotCard[] | undefined) =>
    list?.find((other) => other.id === card.id) ?? null;
  let zone: CastZone;
  if (move && ZONES.includes(move.from.zone)) zone = move.from.zone as CastZone;
  else if (was(previous?.graveyard)) zone = "graveyard";
  else if (was(previous?.exile)) zone = "exile";
  else if (previous?.commanders?.some((c) => c.place === "command" && c.card.id === card.id))
    zone = "command";
  else zone = "hand";
  if (zone === "command") zone = commandSpot(previous ?? now, card.id) ?? zone;
  const seenNow = card.known && !card.faceDown;
  if (zone === "hand") {
    const shown = was(previous?.otherHands) ? card.id : null;
    const hidden = previous ? hiddenInHand(previous, card.seat) : 0;
    return {
      zone,
      side,
      faceUp: shown !== null && seenNow,
      shown,
      back: shown === null && hidden > 0 ? Math.floor((hidden - 1) / 2) : null,
    };
  }
  let faceUp: boolean;
  if (zone === "graveyard" || zone === "command" || zone === "partner") faceUp = true;
  else if (zone === "exile") {
    const there = was(previous?.exile);
    // On its way (in no list the board before): face up when it is now.
    faceUp = there ? !there.faceDown && there.known !== false : !!transit;
  } else {
    // The top of a library, only when this viewer was shown it.
    faceUp = !!was(previous?.reveal?.cards) || !!was(now.reveal?.cards);
    // Or it stood on the library's tile (Future Sight's top card).
    faceUp ||= !!was(previous?.libraryTop);
  }
  return { zone, side, faceUp: faceUp && seenNow, shown: null, back: null };
}

/**
 * A spell cast with no payment step (Memnite, Ornithopter, a
 * cascade or a free cast from exile): the game never shows it being cast
 * (`casting` is only there while a payment question is open), so it is first
 * seen on the stack. The card that rises for it, as `casting` would have
 * carried it -- or null: none this round.
 *
 * Read only from what `now` already says publicly: the stack entry (the
 * stack is public), the round's move "hand / graveyard / exile / library ->
 * stack", and, from a pile, the card as it lay there. The other player's
 * (to a spectator, either player's); your own only from a pile -- your own
 * casts from your hand rise from the card you clicked, as they always have.
 */
export function freeCast(now: Snapshot, previous: Snapshot | null): SnapshotCard | null {
  if (!previous || previous.gameEpoch !== now.gameEpoch || previous.seat !== now.seat) return null;
  if (now.casting.length > 0) return null;
  // A card the game moved to the stack a board before it put the
  // spell there (a suspended card cast at 0: the board between has it in no
  // list): that board's move, the card still on its way then.
  const onItsWay = (previous.moves ?? []).filter(
    (m) =>
      !!m.card &&
      m.to.zone === "stack" &&
      (m.from.zone === "graveyard" || m.from.zone === "exile") &&
      !previous.stack.some((e) => e.source === m.card && (e.kind ?? "spell") === "spell") &&
      !previous.casting.some((c) => c.id === m.card),
  );
  for (const move of [...(now.moves ?? []), ...onItsWay]) {
    const id = move.card;
    if (!id || move.to.zone !== "stack" || !ZONES.includes(move.from.zone)) continue;
    const entry = now.stack.find((e) => e.source === id && (e.kind ?? "spell") === "spell");
    if (!entry || entry.copy) continue;
    if (previous.stack.some((e) => e.source === id && (e.kind ?? "spell") === "spell")) continue;
    if (previous.casting.some((c) => c.id === id)) continue;
    const seat = entry.controller ?? move.from.seat ?? now.seat;
    const theirs = seat !== now.seat || !!now.spectator;
    if (!theirs && move.from.zone === "hand") continue;
    const pile =
      move.from.zone === "graveyard"
        ? previous.graveyard
        : move.from.zone === "exile"
          ? previous.exile
          : (previous.commanders ?? []).map((c) => c.card);
    return entryCard(
      entry,
      id,
      seat,
      pile.find((c) => c.id === id),
    );
  }
  return null;
}

/** The card a stack entry is, as the stack shows it (it is public there); [lay]: what is known of it besides. */
export function entryCard(
  entry: StackEntry,
  id: string,
  seat: number,
  lay?: SnapshotCard,
): SnapshotCard {
  const down = entry.name === "Face-down";
  return {
    ...(lay ?? {
      tapped: false,
      kind: "other",
      types: "",
      power: null,
      toughness: null,
      damage: 0,
      sick: false,
      attacking: false,
      blocking: false,
      counters: [],
      keywords: [],
      attachedTo: null,
      ringBearer: false,
      sector: null,
      sprocket: null,
      enteredAt: null,
      token: false,
    }),
    id,
    seat,
    name: entry.name,
    art: entry.art,
    crop: entry.crop ?? null,
    manaCost: entry.manaCost,
    faceDown: down,
    known: !down,
  };
}

/**
 * Whether their spell, being cast on `before` and gone from it on `now`
 * (not on the stack), was cancelled: back where it came from, and no move
 * of it off the stack this round (a spell that resolved moved from the
 * stack to where it went).
 */
export function castCancelled(
  card: SnapshotCard,
  origin: CastOrigin,
  before: { handCount: number; libraryCount: number },
  now: Snapshot,
): boolean {
  if (now.stack.some((entry) => entry.source === card.id)) return false;
  if ((now.moves ?? []).some((m) => m.card === card.id && m.from.zone === "stack")) return false;
  const player = now.players.find((p) => p.seat === card.seat);
  switch (origin.zone) {
    case "hand":
      return (player?.handCount ?? 0) > before.handCount;
    case "library":
      return (player?.libraryCount ?? 0) > before.libraryCount;
    case "graveyard":
      return now.graveyard.some((other) => other.id === card.id);
    case "exile":
      return now.exile.some((other) => other.id === card.id);
    case "command":
    case "partner":
      return !!now.commanders?.some((c) => c.place === "command" && c.card.id === card.id);
    case "prepared":
      // Back on its creature, prepared again.
      return now.battlefield.some((other) => other.prepared === card.id);
  }
}
