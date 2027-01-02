// Which player sits across from you, in a game of 3 or 4 (the owner's choice): the table
// turns by itself to whoever's turn begins; a click turns it to a player, and it stays
// there until the next turn begins. On your own turn only a click turns it, and it never
// turns by itself while you are choosing something: it turns once you have. A question that
// comes as it turns waits until the cards lie still.

import { useCallback, useEffect, useState } from "react";
import type { Snapshot } from "../../match/board";
import { T } from "../look/lookValues";
import { paced } from "../motion/motion";

/** The cards' way round, as the table turns. */
export const TABLE_TURN_MS = paced(T[1000]);

interface Turned {
  /** The turn it last turned for. */
  turn: string;
  across: number | null;
}

export function useAcross(
  board: Pick<Snapshot, "gameEpoch" | "turn" | "activeSeat" | "seat"> | null,
  choosing: boolean,
): { across: number | null; settling: boolean; turnTo: (seat: number) => void } {
  const [turned, setTurned] = useState<Turned>({ turn: "", across: null });
  const [settling, setSettling] = useState(false);
  const turn = board ? `${board.gameEpoch}:${board.turn}:${board.activeSeat}` : "";
  let now = turned;
  if (board && board.turn > 0 && !choosing && turned.turn !== turn) {
    now = { turn, across: board.activeSeat === board.seat ? turned.across : board.activeSeat };
    // While drawing: the board comes with its table already turned, one glide and not two.
    setTurned(now);
    if (turned.across !== null && now.across !== turned.across) setSettling(true);
  }
  useEffect(() => {
    if (!settling) return undefined;
    const timer = window.setTimeout(() => setSettling(false), TABLE_TURN_MS);
    return () => window.clearTimeout(timer);
  }, [settling, now.across]);
  const turnTo = useCallback((seat: number) => setTurned({ turn, across: seat }), [turn]);
  return { across: now.across, settling, turnTo };
}
