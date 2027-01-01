// Many copies of one trigger, answered once
// ("answer once for all the copies").
//
// Seven Goblins die with Boggart Shenanigans out: seven copies of one
// trigger. The worker no longer asks their order (they are copies) and
// tells each target question which copy it is ("2 of 7"). This is what the
// page then answers for the player BECAUSE THE PLAYER SAID SO -- a target
// chosen for every copy, "Yes to all 7" (one window for all the
// copies, no tick box) -- and the plain words a yes/no question is put in. Pure: no React, no socket; the game screen keeps the
// state and sends the answers.

import type { StackEntry } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";

/** What the player chose to answer once for a batch of copies. */
export interface Copies {
  /** The card the copies come from, as the question names it. */
  name: string;
  /** The target chosen for every copy (unless "Choose each one"): its object id ("player:2", "card:N"). */
  target: string | null;
  /** "Yes to all": how many more yes questions to answer for the player. */
  yesLeft: number;
  /**
   * "Skip all": how many more "pay?" questions to answer no;
   * "No to both" / "No to all 3": how many more trigger questions.
   */
  noLeft: number;
  /**
   * The stack objects "Yes to all" / "No to all" was said
   * about. Nothing else is answered by it: not the same card's other trigger
   * (Dire Undercurrents has two), and not the same trigger later, when one of
   * these never asked (countered, or its target gone).
   */
  on?: readonly string[];
  /** The owner's choice: "Don't ...": every copy's target question declined. */
  decline?: boolean;
  /** "Choose each one" on a yes or no: each of [on] is asked alone. */
  alone?: boolean;
}

/** The yes/no questions (askYesNo in the worker: its options carry the roles "yes" and "no"). */
const CONFIRM_KINDS = new Set([
  "confirmTrigger",
  "confirmAction",
  "confirmPayment",
  "confirmReplacementEffect",
  "confirmStaticApplication",
  // Mages' Contest's "top the bid?" is a yes/no.
  "confirmBidAction",
  // An extra cost paid once or not at all (Casualty).
  "chooseNumberForKeywordCost",
]);

/**
 * The "no" of a yes/no question whose only answer
 * is "do it" (a "Pay the cost" with no "no" beside it): a pass. The window hands
 * this id back; the screen sends the pass.
 */
export const PASS_ANSWER = "__pass__";

/** A target question for one of several copies of a trigger. */
export function isCopyTarget(decision: Decision): boolean {
  return (
    decision.kind === "chooseTargetsFor" &&
    decision.about?.kind === "trigger" &&
    (decision.about.copies ?? 0) > 1
  );
}

/**
 * The yes and the no of a yes/no question, when it is one.
 * Told by the roles the worker gives them, never by a
 * label's first word.
 */
export function yesNo(decision: Decision): { yes: DecisionOption; no: DecisionOption } | null {
  if (!CONFIRM_KINDS.has(decision.kind)) return null;
  const yes = decision.options.find((o) => o.role === "yes");
  const no = decision.options.find((o) => o.role === "no");
  if (yes && no) return { yes, no };
  // One "do it" answer and a pass ("Exile it?" asked as a cost).
  const only = decision.options.length === 1 ? decision.options[0] : undefined;
  if (only && only.role === "yes" && !decision.mandatory) {
    return { yes: only, no: { actionId: PASS_ANSWER, label: "Don't pay" } as DecisionOption };
  }
  return null;
}

/**
 * The owner's choice: a trigger's words without the note the
 * engine appends ("[Zone Changer: Goblin Token (155)]", "[Number Attackers:
 * [Raffine, Scheming Seer, Grizzly Bears]]"): the trailing bracket whose
 * brackets balance and which starts with a label. The worker now cuts it
 * where the words are made (PlainWords.withoutNote); this stays as a second
 * guard, the same rule, so a list inside the note no longer beats it (the
 * old pattern stopped at the first "]"). A card's own brackets stay.
 */
export function withoutNote(words: string): string {
  let s = words.trimEnd();
  while (s.endsWith("]")) {
    let depth = 0;
    let open = -1;
    for (let i = s.length - 1; i >= 0; i--) {
      if (s[i] === "]") depth++;
      else if (s[i] === "[" && --depth === 0) {
        open = i;
        break;
      }
    }
    if (open < 0 || !/^\[[A-Z][A-Za-z' ]*: /.test(s.slice(open))) break;
    s = s.slice(0, open).trimEnd();
  }
  return s.length === words.trimEnd().length ? words : s;
}

/**
 * The words copies share: Forge's description without its cause ("...
 * [Zone Changer: Goblin Token (155)]") and without its card numbers
 * ("Goblin Arsonist (65)"), so copies of one card's trigger, or of other
 * copies of that card, read the same.
 */
const copyWords = (words: string) => withoutNote(words).replace(/\s*\(\d+\)/g, "");

/**
 * Two stack objects that read the same: triggers of one
 * player, of the same card, with the same words and the same targets.
 */
export function sameTrigger(a: StackEntry, b: StackEntry): boolean {
  return (
    a.kind === "trigger" &&
    b.kind === "trigger" &&
    a.controller === b.controller &&
    a.name === b.name &&
    a.rebalanced === b.rebalanced &&
    copyWords(a.description) === copyWords(b.description) &&
    JSON.stringify(a.targets) === JSON.stringify(b.targets)
  );
}

/**
 * The copies of the trigger now resolving that are on the stack, this one
 * first: triggers of the same player and card (or other copies of it) with
 * the same words and the same targets (sameTrigger) -- only what caused each
 * is allowed to differ. Something else may resolve between two of them; it
 * is asked on its own (`Copies.on`).
 */
export function copiesOf(stack: readonly StackEntry[], name: string): StackEntry[] {
  const top = stack.find((s) => s.kind === "trigger" && s.name === name);
  return top ? stack.filter((s) => sameTrigger(top, s)) : [];
}

/** How many there are: what "Yes to all N" counts; one player's only. */
export function copiesOnStack(stack: readonly StackEntry[], name: string): number {
  return copiesOf(stack, name).length;
}

/**
 * The answer the page gives for the player, or null to ask them: the same
 * target again (chosen once for all the copies), or yes again ("Yes to all"). Only
 * for the same card's copies, and only while the remembered target is
 * still one of the choices -- otherwise the player is asked.
 */
export function autoAnswer(
  decision: Decision,
  copies: Copies | null,
  stack: readonly StackEntry[] = [],
): string | null {
  if (!copies || decision.about?.name !== copies.name) return null;
  if (isCopyTarget(decision) && (decision.about.copy ?? 1) > 1) {
    // The owner's choice: "Don't ..." declined them all.
    if (copies.decline) return decision.arrange?.targets?.cancel ?? null;
    // The target chosen for every copy; a copy that can't take it is asked on its own.
    if (copies.target !== null) {
      return decision.options.find((o) => o.objectId === copies.target)?.actionId ?? null;
    }
    return null;
  }
  // A yes or no asked by something else is the player's to answer.
  if (copies.on) {
    const asking = stack.find((s) => s.kind === "trigger" && s.name === copies.name);
    if (!asking || !copies.on.includes(asking.id)) return null;
  }
  if (decision.kind === "confirmTrigger" && copies.yesLeft > 0) {
    return yesNo(decision)?.yes.actionId ?? null;
  }
  // "No to both" / "No to all 3".
  if (decision.kind === "confirmTrigger" && copies.noLeft > 0) {
    return yesNo(decision)?.no.actionId ?? null;
  }
  if (decision.kind === "confirmPayment" && copies.noLeft > 0) {
    return yesNo(decision)?.no.actionId ?? null;
  }
  return null;
}

/**
 * Whether a target question can speak for every copy: the first copy's, for one target.
 * A trigger with several is asked one copy at a time.
 */
export function speaksForAll(decision: Decision): boolean {
  return (
    isCopyTarget(decision) &&
    (decision.about?.copy ?? 1) === 1 &&
    (decision.arrange?.targets?.most ?? 1) <= 1
  );
}

/** After the page answered for the player: one fewer yes (or "Skip all" no) to give. */
export function afterAuto(decision: Decision, copies: Copies): Copies {
  if (decision.kind === "confirmTrigger") {
    return copies.yesLeft > 0
      ? { ...copies, yesLeft: copies.yesLeft - 1 }
      : { ...copies, noLeft: copies.noLeft - 1 };
  }
  if (decision.kind === "confirmPayment") return { ...copies, noLeft: copies.noLeft - 1 };
  return copies;
}

/**
 * Whether a question ends what the player chose: a different card's
 * trigger, or a new batch starting (copy 1 of a target question).
 */
export function endsCopies(decision: Decision, copies: Copies | null): boolean {
  if (!copies) return false;
  if (isCopyTarget(decision)) {
    return decision.about?.name !== copies.name || decision.about.copy === 1;
  }
  if (CONFIRM_KINDS.has(decision.kind)) return decision.about?.name !== copies.name;
  return false;
}

/**
 * The ability's own words, from an order question's label: "Blood Artist —
 * Whenever Blood Artist or another creature dies, ... [Zone Changer: X]"
 * becomes "Whenever Blood Artist or another creature dies, ...".
 */
export function abilityWords(label: string, name: string): string {
  let words = withoutNote(label).trim();
  if (words.startsWith(name)) words = words.slice(name.length).replace(/^\s*[—·]\s*/, "");
  // A cost ("{0} ·", or "{0} —" from an older worker) before the words.
  words = words.replace(/^\{[^}]*\}(?:\{[^}]*\})*\s*[—·]\s*/, "");
  return words;
}

/**
 * What a stack object does, as a player reads it: Forge's
 * description without the card's name in front, its card numbers or the
 * cause in brackets ("Ajani's Pridemate (65) - Whenever you gain life,
 * put a +1/+1 counter on Ajani's Pridemate." reads "Whenever you gain
 * life, put a +1/+1 counter on Ajani's Pridemate.").
 */
export function stackWords(description: string, name: string): string {
  const plain = description.replace(/\s*\(\d+\)/g, "");
  return (
    abilityWords(plain, name)
      // A trigger's words follow its card's name after "->".
      .replace(/^\s*(?:->|[-–—])\s*/, "")
      .trim() || plain
  );
}

/** One card in the order tray: an ability, and its copies. */
interface OrderGroup {
  key: string;
  options: DecisionOption[];
}

/**
 * The order question's options as the tray shows them: copies of one
 * ability (the same card's, or other copies of that card's -- the same
 * words without their cause) are one card, "×7",
 * so seven Boggart Shenanigans triggers beside a Goblin Arsonist's are two
 * cards to put in order, not eight.
 */
export function orderGroups(options: readonly DecisionOption[]): OrderGroup[] {
  const groups = new Map<string, OrderGroup>();
  for (const option of options) {
    const key = copyWords(option.label ?? option.actionId);
    const group = groups.get(key) ?? { key, options: [] };
    group.options.push(option);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * The order the tray opens with, so Done is one click: damage
 * first, then the rest, "you may pay" last (Forge's order within each).
 */
export function sensibleOrder(groups: readonly OrderGroup[]): OrderGroup[] {
  const rank = (g: OrderGroup) => {
    const words = (g.options[0]?.label ?? "").toLowerCase();
    if (/may pay/.test(words)) return 2;
    if (/damage/.test(words)) return 0;
    return 1;
  };
  return groups
    .map((g, i) => ({ g, i }))
    .sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i)
    .map(({ g }) => g);
}

/** The order clicked, every copy of a card together, the rest after. */
export function orderOf(
  groups: readonly OrderGroup[],
  picked: readonly string[],
): DecisionOption[] {
  const first = picked.map((key) => groups.find((g) => g.key === key)!);
  const rest = groups.filter((g) => !picked.includes(g.key));
  return [...first, ...rest].flatMap((g) => g.options);
}
