// Who sits where round the table, in a game of 3 or 4 (the owner's choice: the Turning
// Table): one player across from you with full-size cards, the others small at the sides.
// A game for 2 has no `Around`: whoever is not you is across.

import type { Snapshot, SnapshotPlayer } from "../../match/board";
import type { Place, Wing } from "./sizes";

export interface Around {
  /** The player across from you. */
  across: number;
  left?: number;
  right?: number;
  /** Every other player in turn order from you, the ones who are out too: their plates' order. */
  plates: readonly number[];
}

type Seated = Pick<Snapshot, "seat" | "players">;

/** The other players in turn order, whoever plays after you first. */
export function othersOf({ seat, players }: Seated): SnapshotPlayer[] {
  const at = (p: SnapshotPlayer) => (p.seat > seat ? 0 : 1);
  return players.filter((p) => p.seat !== seat).sort((a, b) => at(a) - at(b) || a.seat - b.seat);
}

/**
 * The table turned to [across]; when that player is out (or null), to the one who sits
 * opposite. With 4 the players keep their order round the table as it turns; with 3 the
 * one at the side stays on their own side. Undefined in a game for 2.
 */
export function aroundOf(board: Seated, across: number | null): Around | undefined {
  if (board.players.length < 3) return undefined;
  const all = othersOf(board);
  const plates = all.map((p) => p.seat);
  const live = all.filter((p) => !p.out).map((p) => p.seat);
  const n = live.length;
  // Nobody else is left: the last one stays across, for the end of the game.
  if (n === 0) return { across: across ?? plates[0]!, plates };
  const found = across === null ? -1 : live.indexOf(across);
  const i = found >= 0 ? found : n === 3 ? 1 : 0;
  const turned: Around = { across: live[i]!, plates };
  if (n === 3) {
    turned.left = live[(i + 2) % 3]!;
    turned.right = live[(i + 1) % 3]!;
  } else if (n === 2) {
    if (i === 1) turned.left = live[0]!;
    else turned.right = live[1]!;
  }
  return turned;
}

/** Where [seat] sits, as [viewer] sees the table. */
export function placeOf(seat: number, viewer: number, around: Around | undefined): Place {
  if (seat === viewer) return "viewer";
  if (around?.left === seat) return "left";
  if (around?.right === seat) return "right";
  return "opponent";
}

export const isWing = (place: Place): place is Wing => place === "left" || place === "right";

export const WINGS: readonly Wing[] = ["left", "right"];

/** The player across from you: in a game for 2, the other one. */
export function acrossPlayer(
  board: (Seated & Pick<Snapshot, "around">) | null | undefined,
): SnapshotPlayer | undefined {
  if (!board) return undefined;
  const { around } = board;
  return board.players.find((p) => (around ? p.seat === around.across : p.seat !== board.seat));
}
