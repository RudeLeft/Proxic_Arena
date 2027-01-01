// The words of combat's buttons, and of the pass.

import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { askedTitle, headingFor, shortAsk } from "../../match/questionWords";
import { cancelLine, cancelWords } from "../../match/cancelWords";
import { acrossPlayer } from "../board/around";
import type { Question } from "../board/interaction";
import { cancelsCast } from "./choosing";
import { type ActWords, owned, totalPower, unblockedPower } from "../plate/stops";
import { fitted } from "../plate/actFit";

/**
 * The owner's choice: the combat act button's colour:
 * attack orange while choosing attackers, block blue while choosing blockers.
 */
export function combatTone(kind: string): "gs-act-attack" | "gs-act-block" {
  return kind === "declareAttackers" ? "gs-act-attack" : "gs-act-block";
}

/**
 * A window's "no": Pass where the rules allow one; none on your move (the
 * act button passes) or when the rules give no "no". Backing out
 * of a target or a payment is the act button and Esc, not
 * the window -- except in "List choices", which the act
 * button steps aside for.
 */
export function passWordFor(
  decision: Decision,
  question: Question,
  inList: boolean,
): string | null {
  if (question.context === "priority" || !question.canPass) return null;
  // An optional cost's "no" casts the spell without it.
  if (decision.kind === "chooseOptionalCosts") return "No";
  // A No that costs something says what.
  const life = /\(or you lose (\d+) life/.exec(decision.prompt ?? "");
  if (life) return `Lose ${life[1]} life`;
  if (/^Discard a card to draw one\?/i.test(decision.prompt ?? "")) return "Don't discard";
  // "Tap a creature to pay less?" is answered No.
  if (askedTitle(decision)?.title.endsWith("?")) return "No";
  if (!cancelKind(decision)) return "Pass";
  return inList ? cancelLine(cancelWords(decision.about)) : null;
}

/**
 * Questions whose "no" backs out of what was started -- a target, a
 * payment, which ability, a cost's counters (the hints say "cancel"). The
 * act button reads Cancel for them, and Esc does the same.
 */
const CANCEL_KINDS = new Set([
  "chooseTargetsFor",
  "getAbilityToPlay",
  "applyManaToCost",
  "chooseManaAbility",
  "CostPutCounter",
  "CostRemoveCounter",
  "CostTapType",
  "CostSacrifice",
  "CostDiscard",
  "CostExile",
  "CostReturn",
  "CostReveal",
  "CostExert",
  "CostBehold",
  "CostCollectEvidence",
  "CostBlight",
  "CostEnlist",
  "CostForage",
  "CostGainLife",
  "CostPutCardToLib",
  "CostUntapType",
  "CostRemoveAnyCounter",
  "CostExiledMoveToGrave",
  "CostUnattach",
  "CostExileFromStack",
  "chooseBlockTarget",
]);

/** A backing-out kind, or a spell's first "Choose one" that cancels it. */
export function cancelKind(decision: Decision): boolean {
  return CANCEL_KINDS.has(decision.kind) || cancelsCast(decision);
}

export interface CombatButton {
  kind: string;
  word: string;
  sub: string;
  /** Its hover note's line. */
  note: string;
  /** "All attack": select every creature that can attack. */
  onAll: (() => void) | null;
  /** How many are selected and not yet pointed: the button waits. */
  marked: number;
  canPass: boolean;
  notice: string | null;
}

/** The button that selects every creature that can attack. */
export const ATTACK_ALL_WORDS = "Attack with Everything";

/**
 * The combat button while some are selected and not
 * yet pointed. The short line; the note says Esc takes them back.
 */
export function markedWords(marked: number, kind: string): ActWords {
  const verb = kind === "declareAttackers" ? "attack" : "block";
  return {
    word: `${marked} chosen`,
    sub: `Choose what to ${verb}`,
    note: `Choose what they ${verb}. Esc takes them back.`,
  };
}

/**
 * The owner's choice: "Your move" while a
 * window holds your choice: under it what the window asks ([heading], its
 * title), or a short general form where that is too long for the line.
 */
export function yourMoveWords(heading: string, kind: string): { sub: string; note: string } {
  const asked = /[.!?]$/.test(heading) ? heading : `${heading}.`;
  const short = shortAsk(heading);
  return {
    sub: fitted("line", heading, ...(short ? [short] : []), headingFor(kind), "Make a choice"),
    note: `${asked} Choose in the window.`,
  };
}

/**
 * Your own spell's countdown on the act
 * button: the word keeps the ring's number ("Resolves in 3"); the line
 * under it in words.
 */
export function resolveWords(name: string | null, countdown: number): ActWords {
  return {
    word: `Resolves in ${countdown}`,
    sub: "Click to resolve now",
    note: `${name ? owned("Your ", name) : "Yours"}. Choose it to resolve it now.`,
  };
}

/**
 * What the combat button says (the owner's choice): what
 * pressing it does, and how many are in -- "No attacks", then "Attack (2)"
 * as creatures are clicked; the same for blocks.
 */
export function combatWords(
  kind: string,
  board: Snapshot,
  mySeat: number,
  /** There is one thing to attack: a creature clicked attacks it. */
  oneTarget = false,
  /** The creature that must attack, while none does. */
  must: string | null = null,
): ActWords {
  if (kind === "declareAttackers") {
    const attacking = board.battlefield.filter((c) => c.attacking && c.seat === mySeat);
    // And their total power. How to change it, in the note.
    return attacking.length > 0
      ? {
          word: `Attack with ${attacking.length}`,
          sub: `${totalPower(attacking)} power`,
          note: "Choose more, or click one to take it back.",
        }
      : must
        ? {
            word: "Must Attack",
            sub: fitted("line", must, "Choose attackers"),
            note: `${must} must attack this combat.`,
          }
        : {
            word: "No Attacks",
            sub: "Choose attackers",
            note: oneTarget
              ? board.around
                ? `Choose a creature and it attacks ${acrossPlayer(board)?.name}. Turn the table to attack someone else.`
                : "Choose a creature and it attacks."
              : "Choose attackers, then what they attack.",
          };
  }
  const n = board.battlefield.filter((c) => c.blocking && c.seat === mySeat).length;
  const through = unblockedPower(board, mySeat);
  const change = "Choose more, or click a blocker to take it back.";
  return n > 0
    ? through === null
      ? { word: `Block with ${n}`, sub: "Choose more", note: change }
      : {
          word: `Block with ${n}`,
          sub: fitted("line", `${through} power gets through`, `${through} power`),
          note: `${through} power still gets through. ${change}`,
        }
    : {
        word: "No Blocks",
        sub: "Choose blockers",
        note: "Choose blockers, then what they block.",
      };
}
