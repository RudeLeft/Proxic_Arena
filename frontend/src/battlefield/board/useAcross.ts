// Which player sits across from you, in a game of 3 or 4 (the owner's choice): the table
// turns by itself to whoever's turn begins; a click turns it to a player, and it stays
// there until the next turn begins. On your own turn only a click turns it, and it never
// turns by itself while you are choosing something: it turns once you have.

import { useCallback, useState } from "react";
import type { Snapshot } from "../../match/board";

interface Turned {
  /** The turn it last turned for. */
  turn: string;
  across: number | null;
}

export function useAcross(
  board: Pick<Snapshot, "gameEpoch" | "turn" | "activeSeat" | "seat"> | null,
  choosing: boolean,
): { across: number | null; turnTo: (seat: number) => void } {
  const [turned, setTurned] = useState<Turned>({ turn: "", across: null });
  const turn = board ? `${board.gameEpoch}:${board.turn}:${board.activeSeat}` : "";
  let now = turned;
  if (board && board.turn > 0 && !choosing && turned.turn !== turn) {
    now = { turn, across: board.activeSeat === board.seat ? turned.across : board.activeSeat };
    // While drawing: the board comes with its table already turned, one glide and not two.
    setTurned(now);
  }
  const turnTo = useCallback((seat: number) => setTurned({ turn, across: seat }), [turn]);
  return { across: now.across, turnTo };
}
