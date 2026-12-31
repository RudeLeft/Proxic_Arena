// The owner's choice: "Pass Until My Turn", on another player's turn.
//
// The page passes each time the game asks whether to respond, and nothing
// else: a block, a discard or any other question is still the player's. It
// ends when their own turn begins, when they can block, and when something new
// on the stack aims at them or at something of theirs.

import type { Snapshot, StackEntry } from "../../match/board";
import type { Decision } from "../../match/decision";

/** What was on the stack when it was pressed: the player has already seen it. */
export type PassHold = ReadonlySet<string>;

export const PASS_UNTIL = {
  word: "Pass Until My Turn",
  note: "Passes until your turn. Stops when you can block, or when something targets you or a card of yours.",
};
export const PASSING_UNTIL = {
  word: "Stop Passing",
  note: "Passing until your turn. Choose this to be asked again.",
};

export const holdFrom = (board: Snapshot): PassHold => new Set(board.stack.map((e) => e.id));

/** Another player's turn is on: the only time the button is there. */
export const canHold = (board: Snapshot): boolean =>
  !board.spectator && board.turn > 0 && board.activeSeat !== board.seat;

function aimsAtMe(entry: StackEntry, board: Snapshot): boolean {
  return entry.targets.some((target) => {
    if ("player" in target) return target.player === board.seat;
    return (
      board.battlefield.some((c) => c.id === target.object && c.seat === board.seat) ||
      board.graveyard.some((c) => c.id === target.object && c.seat === board.seat) ||
      board.stack.some((e) => e.id === target.object && e.controller === board.seat)
    );
  });
}

/** Whether passing stops here. */
export function holdEnds(hold: PassHold, board: Snapshot, decision: Decision | null): boolean {
  return (
    !canHold(board) ||
    decision?.kind === "declareBlockers" ||
    board.stack.some((e) => e.controller !== board.seat && !hold.has(e.id) && aimsAtMe(e, board))
  );
}
