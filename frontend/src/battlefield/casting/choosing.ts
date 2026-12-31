// The owner's choice: the
// choosing look and the click / Done rules, in one place.
//
//   The look     One choosing look: soft gold glow = you can choose it (the
//                board's breath, unchanged); chosen = a gold edge and a faceted
//                GOLD GEM with its number (1, 2, 3 in the order chosen), and
//                "1 of 2" in the window. A second click on a chosen card takes
//                it back wherever the game holds the pick (costs, the cards a
//                window picks several of, discards, targets, tapped lands).
//   The answer   One pick needed: the click answers. Several or "up to": a gold
//                Done with the count, never sent at the count by itself (the
//                game asks for Done, "picks:done" / a cost's "cost:done"). One
//                "no": a "may" trigger's decline in its window, otherwise
//                Cancel on the act button only where backing out is legal (a
//                trigger that must happen has none: the game sends no cancel).
//   The waiter   The waiting player sees the card ringed; the picks
//                travel only on the question, which only the asker is sent, so
//                the gems are drawn from the question alone and never on their
//                screen.
//
// Pure: what is chosen, how many are needed, and what ends the question are
// the game's (the question's `arrange.targets`, `picking`, options); the page
// only draws them.

import { paysMana } from "./payPicks";
import { overlaps, type Rect } from "../windows/chatPlace";
import type { Snapshot } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { countWords } from "../../base/words";
import type { Question } from "../board/interaction";
import { T } from "../look/lookValues";

/** The answers that end a question needing several picks (worker CostPicks.DONE, MatchCostDecision). */
export function isDoneId(actionId: string): boolean {
  return actionId === "picks:done" || actionId === "cost:done";
}

/** No gems: one map, so "none" is never a new object. */
export const NO_GEMS: ReadonlyMap<string, number> = new Map();

/**
 * Each chosen object's gem number, 1 first, in the order chosen: a target
 * question's chosen targets, a pick question's picks, then [discards] (the
 * hand cards picked to discard to hand size, held by the page until sent).
 */
export function pickGems(
  decision: Decision | null | undefined,
  discards: readonly string[] = [],
): ReadonlyMap<string, number> {
  return gemNumbers([
    ...(decision?.kind === "chooseTargetsFor" ? (decision.arrange?.targets?.chosen ?? []) : []),
    // Lands tapped for mana are no numbered picks (their sign is TAP).
    ...(decision?.kind === "applyManaToCost"
      ? []
      : (decision?.picking?.picked.map((p) => p.objectId) ?? [])),
    ...discards,
  ]);
}

/** The gem numbers of [ids], already in the order chosen: 1 first, a repeat keeps its first number. */
export function gemNumbers(ids: readonly string[]): ReadonlyMap<string, number> {
  if (ids.length === 0) return NO_GEMS;
  const out = new Map<string, number>();
  for (const id of ids) if (!out.has(id)) out.set(id, out.size + 1);
  return out;
}

/** "1 of 2": how many are chosen of how many the question needs, or null for one pick. */
interface PickCount {
  n: number;
  of: number;
  /** A target window that allows fewer than the most ("up to 8"). */
  upTo?: true;
  /** What is counted, when it is not the cards themselves ("0 of 1 power"). */
  unit?: "power";
}

/** The game allows fewer targets than the most (its least below its most). */
function allowsFewer(t: { least?: number; most?: number }): boolean {
  return t.least !== undefined && t.most !== undefined && t.least < t.most;
}

export function pickCount(decision: Decision | null | undefined): PickCount | null {
  if (!decision) return null;
  const t = decision.arrange?.targets;
  if (decision.kind === "chooseTargetsFor" && t) {
    const of = t.chosen.length + Math.max(0, t.more);
    if (of <= 1) return null;
    return allowsFewer(t) ? { n: t.chosen.length, of, upTo: true } : { n: t.chosen.length, of };
  }
  const picking = decision.picking;
  if (picking?.power) return { ...picking.power, unit: "power" };
  if (picking?.most !== undefined && picking.most > 1) {
    return { n: picking.picked.length, of: picking.most };
  }
  return null;
}

/**
 * The owner's choice: digits for progress -- "1 of 2". The owner's choice: an "up to" target window says "None chosen yet", then "2 chosen".
 */
export function countLine(count: PickCount): string {
  if (count.upTo) return count.n === 0 ? "None chosen yet" : `${count.n} chosen`;
  return `${count.n} of ${count.of}${count.unit ? ` ${count.unit}` : ""}`;
}

/** The game's Done answer on this question, when it offers one. */
export function doneOption(decision: Decision | null | undefined): DecisionOption | null {
  return decision?.options.find((o) => isDoneId(o.actionId)) ?? null;
}

/**
 * The owner's choice: several picks, all made: the game's
 * last question (Brainstorm's two put back, Treasure Cruise's five delved)
 * offers Done alone; a click on a picked card takes it back.
 */
export function allPicked(decision: Decision | null | undefined): boolean {
  return (
    (decision?.picking?.picked.length ?? 0) > 0 &&
    decision!.options.length > 0 &&
    decision!.options.every((o) => isDoneId(o.actionId))
  );
}

/**
 * A "may" trigger's one "no" (the owner's choice): its decline, while nothing is
 * chosen -- the target question's own cancel answer, which the game sends
 * only where backing out is legal. Null for anything else.
 */
export function declineOf(decision: Decision | null | undefined): string | null {
  const t = decision?.kind === "chooseTargetsFor" ? decision.arrange?.targets : null;
  return t?.may && t.cancel && t.chosen.length === 0 ? t.cancel : null;
}

/**
 * The window's gold Done (the owner's choice): the answer it sends (null = a pass,
 * which with enough chosen the game reads as "no more"), how many are chosen,
 * and what they are. Null when there is no Done: one pick needed, nothing
 * chosen yet where the minimum is above none, or a "may" whose one "no" is
 * its decline.
 */
export interface Done {
  actionId: string | null;
  n: number;
  noun: "target" | "card";
}

export function doneOf(decision: Decision | null | undefined): Done | null {
  if (!decision) return null;
  const offered = doneOption(decision);
  if (decision.kind === "chooseTargetsFor") {
    const t = decision.arrange?.targets;
    if (!t) return offered ? { actionId: offered.actionId, n: 0, noun: "target" } : null;
    if (offered) return { actionId: offered.actionId, n: t.chosen.length, noun: "target" };
    if (!t.enough) return null;
    // One "no": with nothing chosen, a "may" declines rather than going on with none.
    if (t.chosen.length === 0 && declineOf(decision)) return null;
    return { actionId: null, n: t.chosen.length, noun: "target" };
  }
  const n = decision.picking?.picked.length ?? 0;
  if (offered) return { actionId: offered.actionId, n, noun: "card" };
  // "Up to" picks a window holds, before the count: a pass with
  // some chosen goes on with them. A cost's pass backs out instead: no Done.
  // Nor a mana payment's (its picks are permanents tapped for it,
  // which a click takes back; its pass backs out of the spell).
  if (
    decision.picking &&
    n > 0 &&
    !decision.mandatory &&
    !decision.kind.startsWith("Cost") &&
    decision.kind !== "applyManaToCost"
  ) {
    return { actionId: null, n, noun: "card" };
  }
  return null;
}

/**
 * The owner's choice: a spell cast with no target, where the
 * game allows none: "Cast with no target", a plain button until a pick.
 */
export function noTargetCast(done: Done, decision: Decision): boolean {
  return done.n === 0 && done.noun === "target" && decision.about?.kind === "spell";
}

/** "Done with 2 targets", "Done with one card", "Done with no target". */
export function doneWords(done: Done): string {
  if (done.n === 0) return `Done with no ${done.noun}`;
  return `Done with ${done.n === 1 ? `one ${done.noun}` : countWords(done.n, done.noun)}`;
}

/**
 * Whether the act button may say Cancel (and Esc cancel) on this question,
 * given today's rule for it (`legacy`: a backing-out kind the rules let
 * pass). The owner's choice: on a target question only when the game sent its
 * cancel answer (never on a trigger that must happen), and never beside a
 * "may"'s own decline (one "no").
 */
export function actCancel(decision: Decision | null | undefined, legacy: boolean): boolean {
  if (!legacy || !decision) return false;
  if (decision.kind !== "chooseTargetsFor") return true;
  const t = decision.arrange?.targets;
  if (!t) return true;
  return t.cancel !== null && declineOf(decision) === null;
}

// The owner's choice: Cancel at a spell's first "Choose one".

/**
 * The game marks a spell's first "Choose one" (`about.cancel` "cast") when
 * its "no" cancels the spell: Abrade goes back to the hand, nothing spent.
 * Only the caster's own first pick of a spell or ability cast from their
 * move; never a trigger, an opponent's pick or a "choose up to" pick.
 */
export function cancelsCast(decision: Decision | null | undefined): boolean {
  return decision?.kind === "chooseModeForAbility" && decision.about?.cancel === "cast";
}

/**
 * Whether the window must be answered with a choice (no Pass, no "you may
 * pass" hint): the game's `mandatory`, or a "no" that is the act button's
 * Cancel and not a pass.
 */
export function mustChoose(decision: Decision): boolean {
  return decision.mandatory || cancelsCast(decision);
}

/**
 * The owner's choice: a second click on a chosen target takes it back: the game's
 * take-back answer for the first of [ids] (a pile's cards) that is a chosen
 * target, or null. The answers come from the question (`targets.back`).
 */
export function targetTakeBack(
  decision: Decision | null | undefined,
  ids: readonly string[],
): string | null {
  const t = decision?.kind === "chooseTargetsFor" ? decision.arrange?.targets : null;
  if (!t?.back) return null;
  for (const id of ids) {
    const at = t.chosen.indexOf(id);
    if (at >= 0 && t.back[at]) return t.back[at];
  }
  return null;
}

/**
 * The cards of a target question whose targets are in a
 * graveyard or exile, kept from its first pick to its Done: a chosen card, and
 * one that can't be chosen with it, keep their places in the window. The page
 * asks again for each pick, so this is held above the window.
 */
export interface TargetTray {
  cards: readonly string[];
  /** How far down a long window is scrolled. */
  scroll: number;
}

export const NO_TRAY: TargetTray = { cards: [], scroll: 0 };

/** The tray for this question, given the last one's; no cards: the question is answered elsewhere. */
export function targetTray(
  last: TargetTray,
  decision: Decision,
  question: Pick<Question, "listed" | "onBoard">,
  board: Pick<Snapshot, "graveyard" | "exile">,
): TargetTray {
  const chosen = decision.kind === "chooseTargetsFor" ? decision.arrange?.targets?.chosen : null;
  if (!chosen) return NO_TRAY;
  const held = chosen.length > 0 ? last : NO_TRAY;
  const piled = new Set([...board.graveyard, ...board.exile].map((c) => c.id));
  const listed = question.listed.map((o) => o.objectId ?? "");
  if (held.cards.length === 0 && (onTheTable(question) || !listed.every((id) => piled.has(id)))) {
    return NO_TRAY;
  }
  const cards = new Set([...held.cards, ...listed, ...chosen].filter((id) => piled.has(id)));
  return { cards: [...cards], scroll: held.scroll };
}

/** All but a few choices are on the table: a bubble asks, and the table is the answer. */
export function onTheTable(question: Pick<Question, "listed" | "onBoard">): boolean {
  return question.listed.length <= 3 && question.onBoard.size > 0;
}

/**
 * The owner's choice: a click that chooses nothing while the game is asking for a
 * choice: the card shakes, then says why. Not on your move (a click there
 * selects, and a card that can't be played says why in its own panel), not
 * on a stack card (its close-up opens), and not on a card the question offers.
 */
export function isWrongClick(
  decision: Decision | null | undefined,
  offered: ReadonlyMap<string, unknown> | undefined,
  objectId: string,
): boolean {
  if (!decision || decision.kind === "chooseSpellAbilityToPlay") return false;
  if (objectId.startsWith("stack:")) return false;
  return !offered?.has(objectId);
}

/**
 * The owner's choice: the game's reason at the card; when the game gave none,
 * the words for whose move it is: the other player's ([theirMove]: nothing is
 * asked of you, the waiting line says "Bob's move") "Wait for your turn to
 * act", your own "This card can't do anything right now". The one source of the
 * words for the wrong-click note and the nothing-to-do note (NothingNote).
 */
export function nothingWords(
  decision: Decision | null | undefined,
  objectId: string,
  theirMove: boolean,
): string {
  return decision?.unavailable[objectId] ?? (theirMove ? WAIT_YOUR_TURN : NOTHING_NOW);
}

/**
 * The owner's choice: a wrong click's words: only while the game asks you
 * something, so always your own move.
 */
export function wrongWords(decision: Decision | null | undefined, objectId: string): string {
  if (paysMana(decision) && decision?.about?.name && !decision.unavailable[objectId])
    return `This card can't pay for ${decision.about.name}`;
  return nothingWords(decision, objectId, false);
}

/** "3 more mana": what the cheapest way to play it lacks; else that the colors are not there. */
export function missingWords(options: readonly DecisionOption[]): string {
  const least = Math.min(...options.map((o) => o.missing ?? Infinity));
  return Number.isFinite(least) ? `${least} more mana` : "Not enough mana right now";
}

/** The owner's choice: no reason from the game, on your own move. */
export const NOTHING_NOW = "This card can't do anything right now";
/** The owner's choice: no reason from the game, on the other player's move. */
export const WAIT_YOUR_TURN = "Wait for your turn to act";

/** The owner's choice: how long a wrong click's note stays: about three seconds. */
export const WRONG_NOTE_MS = T[3600]; // not paced: a wait

/**
 * The owner's choice: the window button a key presses: Enter the gold (main)
 * button when lit, Esc the decline or Start over (marked `data-key="esc"`).
 * Only in a window (`.gs-win`), never one being peeked through, and only
 * when exactly one is there (two would be a guess). Only the
 * question's own window: never the away or pause window (`.gs-away-win`),
 * whose gold button is "End the game. You win."
 */
export function keyButton(root: ParentNode, key: "Enter" | "Escape"): HTMLButtonElement | null {
  const own = ".gs-win:not(.gs-win-peek):not(.gs-away-win)";
  const sel =
    key === "Enter"
      ? `${own} .gs-win-btn-main:not(:disabled)`
      : `${own} button[data-key="esc"]:not(:disabled)`;
  const found = [...root.querySelectorAll<HTMLButtonElement>(sel)];
  return found.length === 1 ? found[0]! : null;
}

/**
 * Where a wrong click's note goes: never
 * over the card it is about, never over a gem (the card's own or a
 * neighbour's). Tried in turn: above the card, below it, to its right, to
 * its left (each kept inside [bounds]); then above every gem it would
 * cross. Returns the note's top left.
 */
export function notePlace(
  card: Rect,
  note: { w: number; h: number },
  avoid: readonly Rect[],
  bounds: Rect,
  gap = 10,
): { x: number; y: number } {
  const clamp = (x: number, y: number) => ({
    x: Math.min(Math.max(x, bounds.x + 4), bounds.x + bounds.w - note.w - 4),
    y: Math.min(Math.max(y, bounds.y + 4), bounds.y + bounds.h - note.h - 4),
  });
  const cx = card.x + card.w / 2 - note.w / 2;
  const cy = card.y + card.h / 2 - note.h / 2;
  const tries = [
    clamp(cx, card.y - gap - note.h),
    clamp(cx, card.y + card.h + gap),
    clamp(card.x + card.w + gap, cy),
    clamp(card.x - gap - note.w, cy),
  ];
  const clear = (p: { x: number; y: number }) => {
    const r = { ...p, ...note };
    return !overlaps(r, card) && !avoid.some((a) => overlaps(r, a));
  };
  const found = tries.find(clear);
  if (found) return found;
  // Above everything it would cross: the card and the gems in its column.
  const x = tries[0]!.x;
  const column = [card, ...avoid].filter((a) => a.x < x + note.w && x < a.x + a.w);
  const top = Math.min(...column.map((a) => a.y));
  return { x, y: top - gap - note.h };
}
