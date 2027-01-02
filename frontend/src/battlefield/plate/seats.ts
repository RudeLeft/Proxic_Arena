// The players' names and plate colours, for the pieces beside the table.

import { createContext } from "react";
import type { Snapshot } from "../../match/board";
import type { People } from "../board/people";
import type { MatchView } from "../../lobby/state";
import { cardOf } from "../windows/windowParts";

/**
 * Who sits where, for the plates' pictures: the match on the
 * screen, which a spectator has although the lobby holds no match of theirs;
 * and each player's colour and face in a game of 3 or 4.
 */
export const SeatsContext = createContext<{
  seats: MatchView["participants"];
  people: People | null;
} | null>(null);

// --- helpers -----------------------------------------------------------------------

export function nameOf(board: Snapshot | null, id: string): string {
  if (!board) return id;
  if (id.startsWith("player:")) {
    const seat = Number(id.slice("player:".length));
    return board.players.find((p) => p.seat === seat)?.name ?? "the other player";
  }
  const stackEntry = board.stack.find((entry) => entry.id === id);
  if (stackEntry) return stackEntry.name;
  const card = cardOf(board, id);
  if (!card) return "That card";
  return card.faceDown && !card.known ? "Face-down card" : card.name;
}
