// What a click means, given the question Forge is asking — PHASE_07
// §7.24-§7.33.
//
// Pure, so the rules can be tested without a board:
//
// - Every gesture ends in a server-issued actionId (§7.24). Nothing here
//   makes one up, reads a label to decide what it does, or decides what
//   is legal: the options ARE the legal answers, and each says which
//   object it is about (§7.61 B5).
// - On your move (AMENDMENT 12, owner 2026-10-21): a card with exactly
//   ONE thing it can do does it on the click -- play the land, tap it for
//   mana, cast the spell. With several, they are offered (§7.28). A click
//   never ATTACKS: attacking is Forge's declare-attackers question, a
//   context of its own (§7.26, §6.52).
// - A card nothing is asked about is just selected (§7.25).
// - Inside one (choose a target, an attacker, a card to discard...), the
//   context defines the click (§7.27): a highlighted object with exactly
//   one answer is that answer; with several, they are offered (§7.29).
// - Options about nothing on the board (a mode, a colour, a card in a
//   library) are listed, so every answer stays reachable (§7.29, §7.33).

import type { Decision, DecisionOption } from "../../match/decision";
import { isDoneId } from "../casting/choosing";

/** Forge's main question: what to do with priority. */
export const PRIORITY_KIND = "chooseSpellAbilityToPlay";

export interface Question {
  /** "priority" — clicks select; "choose" — the context defines the click. */
  context: "priority" | "choose";
  /** Options about an object the board can show, by that object's id. */
  onBoard: Map<string, DecisionOption[]>;
  /** Everything else, listed so it stays reachable. */
  listed: DecisionOption[];
  /** Whether "no" / pass is an answer (§6.x: some questions have none). */
  canPass: boolean;
  /**
   * Phase 9 Amendment 17 -- the answer that backs out, when the game
   * gives one of its own (a target question: there a pass with enough
   * chosen means "no more"). Null: backing out is a pass. Never listed.
   */
  cancel: string | null;
  /** Phase 9 Amendment 17 -- the targets already chosen (snapshot ids). */
  chosen: readonly string[];
  /**
   * Spec 0107 -- "Change split" options (a blocked trampler's, on your move
   * at declare blockers): neither a card's action nor listed; the board
   * draws each as a small button under its attacker.
   */
  splits: readonly { attacker: string; actionId: string }[];
}

/**
 * Sort a question's options into the ones the board answers by
 * clicking and the ones a list answers. [visible] is every object id
 * the board is drawing (permanents, hand, stack entries, players as
 * "player:SEAT").
 */
export function questionOf(decision: Decision, visible: ReadonlySet<string>): Question {
  const context = decision.kind === PRIORITY_KIND ? "priority" : "choose";
  const cancelId = decision.arrange?.targets?.cancel ?? null;
  const cancel =
    cancelId && decision.options.some((o) => o.actionId === cancelId) ? cancelId : null;
  const splits = decision.options.flatMap((o) =>
    o.fight?.attacker ? [{ attacker: o.fight.attacker, actionId: o.actionId }] : [],
  );
  // Spec 0175 (Decision 37) -- Done is the window's gold Done button
  // (choosing.ts `doneOf`), never a card's action or a listed choice.
  const options = decision.options.filter(
    (option) => option.actionId !== cancel && !option.fight && !isDoneId(option.actionId),
  );
  const onBoard = new Map<string, DecisionOption[]>();
  for (const option of options) {
    if (option.objectId && visible.has(option.objectId)) {
      onBoard.set(option.objectId, [...(onBoard.get(option.objectId) ?? []), option]);
    }
  }
  // Listed: what the board cannot show, and -- inside a context -- what
  // it cannot tell apart: two modes of one spell are one card on the
  // board, so they are listed too (the card still offers them).
  // Spec 0183 (fix a) -- a spell's modes are always listed, even one: the
  // card on the board is the spell, not the mode, and its "Choose one"
  // window showed no button when only one mode could be chosen.
  const modes = decision.kind === "chooseModeForAbility";
  const listed = options.filter((option) => {
    const mine = option.objectId ? onBoard.get(option.objectId) : undefined;
    return modes || !mine || (context === "choose" && mine.length > 1);
  });
  return {
    context,
    onBoard,
    listed,
    canPass: !decision.mandatory,
    cancel,
    chosen: decision.arrange?.targets?.chosen ?? [],
    splits,
  };
}

/** What clicking one object does now. */
type ClickResult =
  /** Send this answer. */
  | { kind: "answer"; actionId: string }
  /** Show these answers for the object, and let the player pick (§7.28). */
  | { kind: "offer"; objectId: string; options: DecisionOption[] }
  /** Just select it: inspect, no answer (§7.25). */
  | { kind: "select"; objectId: string };

/** Spec 0057's kinds of option that discard the card for something (the server says which). */
const THROWS_AWAY = new Set(["cycling", "landcycling", "channel"]);

/** Spec 0061, item 1 -- this option throws its card away (cycling, landcycling, channel). */
export function throwsAway(option: DecisionOption): boolean {
  return THROWS_AWAY.has(option.use?.kind ?? "");
}

export function clickOn(
  question: Question | null,
  objectId: string,
  // Phase 9 W-16: how many of its abilities it can't use now. Then one
  // usable ability is not taken on a click: the menu shows them all.
  withheld = 0,
): ClickResult {
  const options = question?.onBoard.get(objectId) ?? [];
  if (!question || options.length === 0) return { kind: "select", objectId };
  // Spec 0042 (owner 2026-10-30): a click on a creature that is attacking
  // or blocking takes it back -- even when it could also block another.
  const back = options.find((o) => /^un(attack|block):/.test(o.actionId));
  if (back) return { kind: "answer", actionId: back.actionId };
  // AMENDMENT 12 (on your move) and §7.27 (inside Forge's context): the
  // click IS the choice when there is only one thing it could mean --
  // unless that one thing throws the card away (spec 0061, item 1: Forgotten
  // Cave with the land drop used was cycled by one click). Then its menu
  // opens, the play greyed with why, and nothing happens until a pick.
  if (options.length === 1 && withheld === 0 && !throwsAway(options[0]!)) {
    return { kind: "answer", actionId: options[0]!.actionId };
  }
  return { kind: "offer", objectId, options };
}
