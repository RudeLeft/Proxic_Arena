// The owner's choice: a required choice with 1 answer is made for the player, where they can see
// it: the card wears the gold gem for a moment first. Never a "may", never a target of a spell,
// never where the cards are ones to look at (another hand, a library).

import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { T } from "../look/lookValues";

/** How long the chosen card wears its gem before the game goes on. */
export const ONE_ANSWER_MS = T[900]; // not paced: time to see what was chosen

const KINDS = new Set([
  "chooseSingleEntityForEffect",
  "chooseEntitiesForEffect",
  "choosePermanentsToSacrifice",
  "choosePermanentsToDestroy",
]);

export interface OneAnswer {
  decisionId: number;
  actionId: string;
  /** The card or player chosen. */
  objectId: string;
}

export function oneAnswer(decision: Decision | null, board: Snapshot | null): OneAnswer | null {
  if (!decision || !board || !decision.mandatory || !KINDS.has(decision.kind)) return null;
  if (decision.looking.length > 0 || Object.keys(decision.unavailable).length > 0) return null;
  const [only, ...more] = decision.options;
  const objectId = only?.objectId;
  if (!only || !objectId || more.length > 0 || decision.picking?.picked.length) return null;
  const seen =
    objectId.startsWith("player:") || board.battlefield.some((card) => card.id === objectId);
  return seen ? { decisionId: decision.decisionId, actionId: only.actionId, objectId } : null;
}
