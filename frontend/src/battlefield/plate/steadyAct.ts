// The act button holds still: what it says changes only once the game has settled.

import { useEffect, useState } from "react";
import type { Snapshot, SnapshotPassing } from "../../match/board";
import { T } from "../look/lookValues";

/** Spec 0002 — how long nobody must be asked before the rail says "Resolving…". */
const RESOLVING_AFTER_MS = T[500]; // not paced: a wait (spec 0106)

/**
 * Spec 0002 — true once nobody has been asked for [RESOLVING_AFTER_MS]:
 * questions follow each other in milliseconds, and saying "Resolving…"
 * for each gap would flicker.
 */
export function useResolving(asking: { seat: number | null } | null): boolean {
  const nobody = asking !== null && asking.seat === null;
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    setQuiet(false);
    if (!nobody) return undefined;
    const timer = setTimeout(() => setQuiet(true), RESOLVING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [nobody]);
  return nobody && quiet;
}

/**
 * Spec 0097, item 2 -- the viewer's own turn being passed for them, from the
 * board: only while it is still that turn and theirs. Null otherwise (a
 * spectator never).
 */
export function passingOf(board: Snapshot, mySeat: number): SnapshotPassing | null {
  const passing = board.passing;
  if (!passing || board.spectator) return null;
  return passing.turn === board.turn && board.activeSeat === mySeat ? passing : null;
}

/**
 * Spec 0124 (Q2 "Bob's move") -- the other player is acting during your turn:
 * they are being asked something, or something is on the stack (theirs, or
 * a trigger resolving). "Passing" then gives way to the waiting line.
 */
export function othersMove(
  board: Snapshot,
  mySeat: number,
  asking: { seat: number | null } | null,
): boolean {
  return board.stack.length > 0 || (asking?.seat != null && asking.seat !== mySeat);
}

/** Spec 0002 — the last seat the server said was asked. */
export function useLastAsked(asking: { seat: number | null } | null): number | null {
  const [last, setLast] = useState<number | null>(null);
  const seat = asking?.seat ?? null;
  useEffect(() => {
    if (seat !== null) setLast(seat);
  }, [seat]);
  return seat ?? last;
}
