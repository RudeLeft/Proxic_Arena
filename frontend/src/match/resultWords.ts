// How a game ended, in words: the result line, a game the server stopped
// under, and one that failed.

import type { MatchView } from "../lobby/lobby";

/**
 * Spec 0056 — a game the server stopped under (an update, a restart): told
 * plainly, never as a result and never as a plain "game over". The
 * owner-approved words, for the banner (title and line) and in full.
 */
export const SERVER_UPDATE_TITLE = "The server is being updated";
export const SERVER_UPDATE_LINE =
  "This game couldn't be finished before the update. It isn't counted as a win or a loss. Your room is still here.";
export const SERVER_UPDATE_WORDS = `${SERVER_UPDATE_TITLE}. ${SERVER_UPDATE_LINE}`;

/**
 * Spec 0056 — this game ended because the server stopped: the server said
 * so on the game's socket ([stopping]), or the match ended SERVER_RESTARTED
 * (at the stop, or found by the next start's recovery).
 */
export function serverWasUpdated(match: MatchView, stopping = false): boolean {
  return (
    stopping || (match.status === "FAILED_RUNTIME" && match.failureCode === "SERVER_RESTARTED")
  );
}

/**
 * Spec 0172 (Phase 12 Standard 3, Decision 33) -- a game that failed: the
 * Game over banner's sub-line and the result's sentence, word for word as
 * the owner chose them. The admins' record has the details.
 */
export const FAILED_WORDS =
  "Something went wrong, so this game has no winner. The admins have the details.";

/**
 * FORGE decided this, and the page only reads it.
 *
 * Nothing here looks at life totals, connections or who left.
 * The winner is a SEAT the server sent; turning it into "you" or
 * a name is the only interpretation allowed, and it uses the
 * participant list the page already holds.
 */
export function resultText(
  match: MatchView,
  mySeat: number | null,
  /** Spec 0067 -- a spectator (no seat of their own): each seat's player by name. */
  nameOf: ((seat: number) => string | undefined) | null = null,
): string {
  if (serverWasUpdated(match)) return SERVER_UPDATE_WORDS;
  if (match.status === "FAILED_RUNTIME" || match.outcome?.kind === "FAILED") {
    // §6.154 — not a loss for anybody. A match that stopped is a
    // fault, and recording a winner for it would be a lie.
    // Spec 0172 (Decision 33) -- the owner's words, exactly.
    return FAILED_WORDS;
  }
  const outcome = match.outcome;
  if (!outcome) return "The game is over.";

  const turn = outcome.endedOnTurn > 0 ? ` on turn ${outcome.endedOnTurn}` : "";
  if (outcome.kind === "DRAW") return `The game was a draw${turn}.`;
  if (outcome.kind !== "WINNER" || outcome.winningSeat === null) {
    return `The game ended without a result${turn}.`;
  }
  // P6-AP — Forge's own sentence for why, when it gave one. Every
  // PlayerOutcome reads "has won ...", so "The winner" is its
  // subject; nothing about it is reworded.
  // §7.55 — a concession, said as one: Forge's result, and who gave up.
  // Spec 0067 -- a spectator is nobody's "you": the players by name.
  const named = mySeat === null && nameOf ? nameOf : null;
  if (named) {
    // Spec 0113 (W1-132): never "Seat 2".
    const winner = named(outcome.winningSeat) ?? "A player";
    if (outcome.concededSeat !== null) {
      return `${named(outcome.concededSeat) ?? "A player"} conceded${turn}. ${winner} won.`;
    }
    return outcome.reason ? `${winWords(winner, outcome.reason, turn)}.` : `${winner} won${turn}.`;
  }
  if (outcome.concededSeat !== null) {
    if (outcome.concededSeat === mySeat) return `You conceded${turn}. Your opponent won.`;
    if (outcome.winningSeat === mySeat) return `Your opponent conceded${turn}. You won.`;
  }
  // Spec 0113 (W1-131): "You won on turn 5 because of Laboratory Maniac.",
  // never "The winner has won ...".
  const won = (who: string) =>
    outcome.reason ? `${winWords(who, outcome.reason, turn)}.` : `${who} won${turn}.`;
  if (outcome.winningSeat === mySeat) return won("You");

  // The match participant list carries seats, not names (§5.47
  // keeps other people's decks out of it, and names were never
  // needed before). With two seats "your opponent" is exact; with
  // more it would not be, so the seat is named instead. FMT-005
  // keeps that case representable even though Open Format is two.
  return match.participants.length === 2 ? won("Your opponent") : won("Another player");
}

/**
 * Spec 0113 (W1-131) -- who won, and Forge's reason why, as one sentence.
 * Every PlayerOutcome reads "has won ..." ("has won due to effect of
 * 'Laboratory Maniac'", "has won because all opponents have lost"), so its
 * subject is the winner: "Bob won on turn 5 because of Laboratory Maniac".
 * A reason in another shape follows a colon. No full stop.
 */
export function winWords(who: string, reason: string, turn = ""): string {
  const why = reason.trim().replace(/\.$/, "");
  const effect = /^has won due to (?:the )?effect of '(.+)'$/i.exec(why);
  if (effect) return `${who} won${turn} because of ${effect[1]!}`;
  const rest = /^has won\b\s*(.*)$/i.exec(why);
  if (rest) return rest[1] ? `${who} won${turn} ${rest[1]}` : `${who} won${turn}`;
  return `${who} won${turn}: ${why}`;
}
