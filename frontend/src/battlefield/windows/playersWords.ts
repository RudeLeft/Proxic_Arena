// Who plays for whom, and a vote's words.

import type { Decision } from "../../match/decision";

/**
 * Spec 0102, item 2 (owner, missed Q7 A) -- the heading of a window you
 * answer for another player (Mindslaver): their name, "Playing for Alice",
 * never a seat number no player knows.
 */
export function playingFor(
  board: { players: readonly { seat: number; name: string }[] } | null | undefined,
  seat: number,
): string {
  const name = board?.players.find((p) => p.seat === seat)?.name;
  return `Playing for ${name ?? "the other player"}`;
}

/** Spec 0243 (Decision 106, S7 A) -- a vote's title, from the seat whose vote it is: "Your vote", "Pat's vote". */
export function voteTitle(
  decision: Pick<Decision, "actedForSeat" | "about">,
  board: { players: readonly { seat: number; name: string }[] },
): string | null {
  const of = decision.about?.vote;
  if (of == null) return null;
  if (of === decision.actedForSeat) return "Your vote";
  return `${board.players.find((p) => p.seat === of)?.name ?? "The other player"}'s vote`;
}

/** The gold line under another player's vote (Illusion of Choice): why you are asked. */
export function voteLine(
  decision: Pick<Decision, "actedForSeat" | "about">,
  board: { players: readonly { seat: number; name: string }[] } | null | undefined,
): string | null {
  const of = decision.about?.vote;
  if (of == null || of === decision.actedForSeat) return null;
  return `You choose how ${board?.players.find((p) => p.seat === of)?.name ?? "the other player"} votes.`;
}
