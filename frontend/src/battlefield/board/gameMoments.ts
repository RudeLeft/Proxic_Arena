// A restarted game, an opening hand, and the cards that moved between two pictures of the game.

import type { LifeChanges, Snapshot, SnapshotCard } from "../../match/board";
import { isBetweenGames } from "../windows/restart";
import { isWing, placeOf } from "./around";
import { commandSpot, type CommandSpot } from "./companion";
import type { Opening, OpeningSide, RestartSweep, TileFace, TileMove, TileZone } from "./boardData";
import type { Place, Side } from "./sizes";

/** The restart's sweep, from [previous] (game 1's last board) to [snapshot] (the empty table). */
export function restartOf(snapshot: Snapshot, previous: Snapshot): RestartSweep {
  const viewer = snapshot.seat;
  const side = (seat: number): Side => (seat === viewer ? "viewer" : "opponent");
  const owners = new Map<string, "viewer" | "opponent">();
  const tokens = new Set<string>();
  for (const card of previous.battlefield) {
    owners.set(card.id, side(card.owner ?? card.seat));
    if (card.token) tokens.add(card.id);
  }
  for (const card of previous.hand) owners.set(card.id, side(card.owner ?? card.seat));
  for (const card of previous.otherHands) owners.set(card.id, side(card.owner ?? card.seat));
  const landing = new Map<"viewer" | "opponent", number>();
  const piles: RestartSweep["piles"] = [];
  for (const now of snapshot.players) {
    const was = previous.players.find((p) => p.seat === now.seat);
    if (!was) continue;
    landing.set(side(now.seat), Math.max(0, now.libraryCount - was.libraryCount));
    const stays = new Set(snapshot.graveyard.map((c) => c.id));
    const gy = was.graveyardCount - now.graveyardCount;
    if (gy > 0)
      piles.push({
        side: side(now.seat),
        zone: "graveyard",
        n: gy,
        ids: previous.graveyard
          .filter((c) => c.seat === now.seat && !stays.has(c.id))
          .map((c) => c.id),
      });
    const kept = new Set(snapshot.exile.map((c) => c.id));
    const leaving = previous.exile.filter((c) => c.seat === now.seat && !kept.has(c.id));
    if (leaving.length > 0)
      piles.push({
        side: side(now.seat),
        zone: "exile",
        n: leaving.length,
        ids: leaving.map((c) => c.id),
      });
  }
  return {
    key: `restart:${previous.gameEpoch}:${previous.stateRevision}:${snapshot.stateRevision}`,
    owners,
    tokens,
    landing,
    piles,
  };
}

/** Both lives back to the starting life, as rising numbers (the game's numbers). */
export function restartLife(snapshot: Snapshot, previous: Snapshot): LifeChanges | null {
  const changes: LifeChanges["changes"] = [];
  for (const now of snapshot.players) {
    const was = previous.players.find((p) => p.seat === now.seat);
    if (!was || was.life === now.life) continue;
    changes.push({
      player: now.seat,
      kind: now.life > was.life ? "gain" : "loss",
      amount: Math.abs(now.life - was.life),
    });
  }
  return changes.length > 0 ? { key: `restart-life:${snapshot.stateRevision}`, changes } : null;
}

/** The update's opening moves (null after the first turn, or none). */
export function openingOf(snapshot: Snapshot, previous: Snapshot | null): Opening | null {
  if (snapshot.turn !== 0 || !previous) return null;
  // Game 2's deal after a restart: its board follows the
  // sweep's empty table, one epoch before it. Any other change of epoch: none.
  const dealtAfterRestart =
    snapshot.gameEpoch === previous.gameEpoch + 1 && isBetweenGames(previous);
  if (previous.gameEpoch !== snapshot.gameEpoch && !dealtAfterRestart) return null;
  const viewer = snapshot.seat;
  const sides = new Map<Place, OpeningSide>();
  const of = (seat: number) => {
    const key = seat === viewer ? "viewer" : "opponent";
    const now = sides.get(key) ?? { out: 0, where: null, dealt: 0, ids: [] };
    sides.set(key, now);
    return now;
  };
  for (const move of snapshot.moves ?? []) {
    const { from, to } = move;
    if (from.seat === null || to.seat === null || from.seat !== to.seat) continue;
    // A hand at the side of the table is only its count: nothing is dealt there.
    if (isWing(placeOf(from.seat, viewer, snapshot.around))) continue;
    if (from.zone === "hand" && to.zone === "library") {
      const side = of(from.seat);
      side.out += 1;
      side.where = move.where ?? side.where;
    } else if (from.zone === "library" && to.zone === "hand") {
      const side = of(to.seat);
      side.dealt += 1;
      if (move.card && to.seat === viewer) side.ids.push(move.card);
    }
  }
  return sides.size > 0 ? { key: `${snapshot.gameEpoch}:${snapshot.stateRevision}`, sides } : null;
}

export function faceOf(card: SnapshotCard): TileFace {
  return {
    name: card.name,
    kind: card.kind,
    types: card.types,
    power: card.power,
    toughness: card.toughness,
    art: card.art,
    crop: card.crop ?? null,
    faceDown: card.faceDown,
    known: card.known,
  };
}

/** A commander going back to its box; nothing else that goes to the command zone is drawn there. */
export const toCommanderBox = (
  board: Pick<Snapshot, "commanders">,
  move: NonNullable<Snapshot["moves"]>[number],
): CommandSpot | null => (move.to.zone === "command" ? commandSpot(board, move.card) : null);

const TILE_ZONES: readonly string[] = ["library", "graveyard", "exile"];

/**
 * The round's discards, mills, and cards out of a graveyard or
 * exile, in the order the game made them. Each has the face this viewer saw
 * (graveyards are public; face-up exile too). A move into a place this
 * viewer cannot see carries no card: it is paired with the card gone from
 * that graveyard or exile on the board drawn before (the same seat's, the
 * game's order against the board's order), animation only.
 */
export function tileMovesOf(
  snapshot: Snapshot,
  previous: Snapshot | null,
  moves: NonNullable<Snapshot["moves"]>,
): TileMove[] {
  // No moves, nothing to pair: the table is not read.
  if (!previous || previous.gameEpoch !== snapshot.gameEpoch || moves.length === 0) return [];
  const viewer = snapshot.seat;
  const side = (seat: number) => placeOf(seat, viewer, snapshot.around);
  const seenNow = new Set(
    [
      ...snapshot.battlefield,
      ...snapshot.hand,
      ...snapshot.otherHands,
      ...snapshot.graveyard,
      ...snapshot.exile,
      ...snapshot.casting,
      ...(snapshot.commanders ?? []).map((c) => c.card),
    ].map((c) => c.id),
  );
  for (const e of snapshot.stack) if (e.source) seenNow.add(e.source);
  const claimed = new Set(moves.flatMap((m) => (m.card ? [m.card] : [])));
  const pile = (s: Snapshot, zone: string) =>
    zone === "graveyard" ? s.graveyard : zone === "exile" ? s.exile : [];
  const out: TileMove[] = [];
  for (const move of moves) {
    const from = move.from;
    const to = move.to;
    if (from.seat === null || to.seat === null) continue;
    const fromTile = TILE_ZONES.includes(from.zone);
    // Discarded (a hand to a graveyard) or milled (a library to a graveyard).
    // Or exiled straight from a hand (Force of Will's cost) or
    // a library (cascade, Karn): the same lift and stream, to the exile pile.
    // Its face is the exile's as this viewer is sent it: a card exiled face
    // down stays a back.
    if (
      (from.zone === "hand" || from.zone === "library") &&
      (to.zone === "graveyard" || to.zone === "exile")
    ) {
      const now = move.card ? pile(snapshot, to.zone).find((c) => c.id === move.card) : undefined;
      if (!now) continue;
      out.push({
        card: now.id,
        from: { zone: from.zone, side: side(from.seat) },
        to: { zone: to.zone, side: side(to.seat) },
        face: faceOf(now),
        hidden: false,
        where: null,
      });
      continue;
    }
    if (!fromTile || from.zone === "library") continue;
    if (
      !["hand", "battlefield", ...TILE_ZONES].includes(to.zone) &&
      !toCommanderBox(snapshot, move)
    )
      continue;
    if (to.zone === from.zone) continue;
    let card = move.card;
    let was = card ? pile(previous, from.zone).find((c) => c.id === card) : undefined;
    if (!card) {
      // Gone from that graveyard (or exile), seen nowhere now, not named by another move.
      was = pile(previous, from.zone).find(
        (c) => c.seat === from.seat && !seenNow.has(c.id) && !claimed.has(c.id),
      );
      if (!was) continue;
      card = was.id;
      claimed.add(card);
    }
    const there =
      was ??
      [
        ...snapshot.battlefield,
        ...snapshot.hand,
        ...snapshot.exile,
        ...snapshot.graveyard,
        ...(snapshot.commanders ?? []).map((c) => c.card),
      ].find((c) => c.id === card);
    if (!there) continue;
    const hidden =
      to.zone === "library" ||
      (to.zone === "hand" && to.seat !== viewer && !snapshot.otherHands.some((c) => c.id === card));
    out.push({
      card,
      from: { zone: from.zone as TileZone, side: side(from.seat) },
      to: {
        zone: toCommanderBox(snapshot, move) ?? (to.zone as TileMove["to"]["zone"]),
        side: side(to.seat),
      },
      face: faceOf(there),
      hidden,
      where: to.zone === "library" ? (move.where ?? null) : null,
    });
  }
  return out;
}
