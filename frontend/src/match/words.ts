// What the page says when an answer, a concession or "End the game" is
// refused, or on its way.

import { andList, countWords } from "../base/words";
import type { SnapshotReveal } from "./board";
import type { AbandonAsk } from "./state";

/** Where a concession stands, in words; null when there is none. */
export function concessionText(concession: string | null, many = false): string | null {
  switch (concession) {
    case null:
      return null;
    case "SENT":
      return many ? "You conceded. The others play on." : "You conceded. Ending the game…";
    case "NOT_STARTED":
      return "You can concede once the game has begun. Before that, Abandon ends it with no winner.";
    case "GAME_OVER":
      return "The game is already over.";
    case "NOT_A_PLAYER":
      return "Only a player in this game can concede.";
    case "UNREACHABLE":
      return "The game did not receive that. It may have stopped.";
    default:
      return "That concession was not accepted.";
  }
}

/** What the asker reads in the menu's place while the other player has not answered Abandon Game. */
export function abandonText(
  ask: AbandonAsk | null | undefined,
  mySeat: number | null,
  name: string,
  /** With 3 or 4: the names whose answer is still to come. */
  still: readonly string[] | null = null,
): string | null {
  if (!ask || ask.declined) return null;
  if (still && (ask.seat === mySeat || ask.agreed?.includes(mySeat ?? -1)))
    return still.length > 0
      ? `Ending the game if everyone agrees. Waiting for ${andList([...still])}.`
      : "Ending the game.";
  if (ask.seat !== mySeat) return null;
  return `You asked ${name} to end the game. Waiting for an answer.`;
}

/** Where "End the game" stands, in words; null when there is none. */
export function awayEndText(
  awayEnd: string | null | undefined,
  name: string,
  awayMinutes = 10,
  // Before the first turn nobody concedes: the game just ends.
  started = true,
): string | null {
  switch (awayEnd) {
    case null:
    case undefined:
      return null;
    case "SENT":
      return started ? `Ending the game: ${name} concedes.` : "Ending the game.";
    case "NOT_AWAY":
      return `${name} is back, or hasn't been gone ${countWords(awayMinutes, "minute")} yet.`;
    case "UNREACHABLE":
      return "The game did not receive that. It may have stopped.";
    default:
      // The game's own refusal is told in the report window.
      return awayEndReport(awayEnd) ? null : "The game could not be ended that way.";
  }
}

/**
 * The reasons the GAME gives for refusing "End the game" (after it
 * was sent). Not NOT_STARTED: that ends the game with no winner
 * (the server's MatchDecisions.concedeRefused), and the server never sends it here.
 */
const AWAY_END_GAME_REFUSALS = new Set(["GAME_OVER", "NO_SEAT", "NO_GAME"]);

/** Where to leave a game that cannot be ended for the away player. */
const LEAVE_FROM_MENU = "You can leave it from the game menu: Abandon Game ends it with no winner.";

/**
 * The owner's choice: the game refused the concession
 * "End the game" sent for the away player: the report window for the player
 * who pressed it (the game's own, under its shield), or null when this is not
 * such a refusal. The away player is never told.
 */
export function awayEndReport(awayEnd: string | null | undefined): SnapshotReveal | null {
  if (!awayEnd || !AWAY_END_GAME_REFUSALS.has(awayEnd)) return null;
  const report = {
    key: `away-end:${awayEnd}`,
    title: "End the game",
    cards: [],
    byWords: "The game",
    source: "End the game",
  };
  if (awayEnd === "GAME_OVER") return { ...report, said: "The game is already over." };
  return { ...report, said: "The game couldn't be ended.", why: LEAVE_FROM_MENU };
}

/** Why an answer was refused, in words a player can act on. */
export function refusalText(reason: string | null): string {
  switch (reason) {
    case "STALE_STATE":
    case "STALE_DECISION":
      return "The game moved on before that arrived. Have another look.";
    case "DUPLICATE":
      return "That was already answered.";
    case "NOT_PENDING":
      return "There was nothing waiting for an answer.";
    case "WRONG_SEAT":
    case "NOT_YOURS":
      return "That decision is not yours to make.";
    case "PASS_NOT_ALLOWED":
      return "You can't skip this. The rules require a choice.";
    case "UNREACHABLE":
      return "The game did not receive that. It may have stopped.";
    case "NOT_SEARCHABLE":
      return "That question is answered from the list, not by searching.";
    case "PAUSED":
      return "The game is paused until everyone is back.";
    default:
      return "That answer was not accepted.";
  }
}
