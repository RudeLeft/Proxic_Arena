// The players' names and plate colours, for the pieces beside the table.

import { createContext } from "react";
import type { Snapshot } from "../../match/board";
import type { MatchView } from "../../lobby/state";
import { cardOf } from "../windows/windowParts";

/**
 * Spec 0047 -- who sits where, for the plates' pictures: the match on the
 * screen, which a spectator has although the lobby holds no match of theirs.
 */
export const SeatsContext = createContext<MatchView["participants"] | null>(null);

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
