// Who an attack is aimed at. In a game for 3 or 4 a player blocks, and counts, only what
// attacks them; in a game for 2 every attacker of the other player does.

import type { Snapshot } from "../../match/board";

/** The player attacked: the one aimed at, or whose planeswalker or battle is. */
export function attackedSeat(
  board: Pick<Snapshot, "combat" | "battlefield">,
  attacker: string | null,
): number | null {
  const target = board.combat?.attackers.find((a) => a.id === attacker)?.target;
  if (!target) return null;
  if ("player" in target) return target.player;
  return board.battlefield.find((c) => c.id === target.object)?.seat ?? null;
}

/** Whether an attacker comes at [seat]. */
export function attackingSeat(
  board: Pick<Snapshot, "combat" | "battlefield" | "around">,
  seat: number,
): (attacker: string) => boolean {
  return (id) => !board.around || attackedSeat(board, id) === seat;
}
