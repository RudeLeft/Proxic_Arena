// The words and sizes the question windows share: titles, hints, and which window fits.

import type { Snapshot, SnapshotCard, StackEntry } from "../../match/board";
import type { Decision, DecisionEarlier, DecisionOption, NotNowRow } from "../../match/decision";
import { entryCard } from "../casting/theirCast";
import { hintFor } from "../../match/questionWords";
import { targetWords } from "../../match/targetWords";
import { andList, article, capital, colourLetter, numberWord, timesWord } from "../../base/words";
import { cardOf } from "./windowParts";
import { labelOf } from "./noLabel";
import { type Named, type Speaker, targetSaid, targetText } from "../board/stackRead";
import { withoutReminder } from "../card/abilities";
import { allPicked, doneOf, mustChoose } from "../casting/choosing";

/** At most this many short choices in a bubble; more go to the tray. */
export const BUBBLE_MOST = 6;
/** A choice longer than this is not "short". */
const SHORT = 60;
/** A longer list of words than this gets a search box. */
export const SEARCH_FROM = 12;

/** The hint without "Cancel (or Esc) backs out": Cancel is a button here. */
export function plainHint(kind: string, count: number, mandatory = false): string {
  return hintFor(kind, count, mandatory)
    .replace(/\s*Cancel \(or Esc\)[^.]*\./, "")
    .trim();
}

/** An option's words without its card's name in front ("Faithless Looting — "). */
export function optionWords(option: DecisionOption, name: string | null, kind = "option"): string {
  // Spec 0267 item 18 -- a row leaves out a bracketed reminder.
  return withoutReminder(withoutName(labelOf(option, kind), name));
}

/** A choice's words without its card's name before them (spec 0264: a greyed row's too). */
export function withoutName(label: string, name: string | null): string {
  if (!name) return label;
  // The worker joins a name and its words with " · " (Amendment 13); an
  // older one with " — ".
  for (const sep of [" · ", " — "]) {
    if (label.startsWith(`${name}${sep}`)) return label.slice(name.length + sep.length);
  }
  return label;
}

/** The mana symbol a colour choice stands for, or null. */
export function colourSymbol(label: string | null): string | null {
  const word = (label ?? "").trim().toLowerCase();
  if (word === "colorless" || word === "colourless") return "C";
  return colourLetter(word) ?? null;
}

/** Whether W-02 puts these choices in a bubble (else the tray). */
export function fitsBubble(options: readonly DecisionOption[], board: Snapshot): boolean {
  return (
    options.length <= BUBBLE_MOST &&
    options.every((o) => (o.label ?? "").length <= SHORT && !cardOf(board, o.objectId))
  );
}

/**
 * The card a question is about: the one the game gives by its id, else by its
 * name (on the stack, then where everybody sees it), or, when it gives neither
 * ("Choose a mode for Fiery Confluence."), the card its words name. Never a
 * card of that name in your hand: yours is another card (spec 0248).
 */
export function sourceOf(board: Snapshot, decision: Decision): SnapshotCard | null {
  // Spec 0203 (Decision 72) -- a tax's window shows its (first) source, by id.
  const source = decision.about?.source;
  if (source) return cardOf(board, source);
  const name = decision.about?.name ?? null;
  // Spec 0042: the card being cast first -- a second Sinew Sliver's
  // payment showed the first one, already on the battlefield.
  const cast = board.casting.find((c) => !name || c.name === name);
  if (cast) return cast;
  const itself = cardOf(board, decision.about?.card);
  if (itself) return itself;
  const onStack = (entry: StackEntry) =>
    cardOf(board, entry.source) ??
    entryCard(entry, entry.source ?? entry.id, entry.controller ?? board.seat);
  if (name) {
    const entry = board.stack.find((s) => s.name === name);
    if (entry) return onStack(entry);
    const seen = [...board.battlefield, ...board.graveyard, ...board.exile];
    return seen.find((c) => c.name === name) ?? null;
  }
  const prompt = decision.prompt ?? "";
  // Phase 9 group 3 (2026-11-01): a spell on the stack the words name
  // first -- a search's words list the library, and the first card name
  // in them ("Sensei's Divining Top") was shown as the card asking.
  // An optional cost is asked about a card still in your hand, never the stack's.
  const named =
    decision.kind === "chooseOptionalCosts"
      ? undefined
      : board.stack.find((s) => s.name && prompt.includes(s.name));
  if (named) return onStack(named);
  return (
    [...board.hand, ...board.battlefield]
      .filter((c) => c.name && prompt.includes(c.name))
      .sort((a, b) => b.name.length - a.name.length)[0] ?? null
  );
}

/**
 * Spec 0205 (Gate 9 G9-B2-D04) -- "Choose a type" lists its types A to Z (the
 * game sends them in its own order). Only the order: every option is kept,
 * by its own words and answer (UI-002). Any other question keeps the game's order.
 */
export function sortedChoices(
  decision: Pick<Decision, "kind">,
  listed: readonly DecisionOption[],
): readonly DecisionOption[] {
  if (decision.kind !== "chooseSomeType") return listed;
  return [...listed].sort((a, b) =>
    (a.label ?? "").localeCompare(b.label ?? "", "en", { sensitivity: "base" }),
  );
}

/** At most this long, every choice is a chip in a row ("X = 3"). */
export const CHIP = 12;

/** The width of plain choices in columns (game.css .gs-win-grid): no more than three, about six to a column. */
export function gridWidth(count: number): number {
  return Math.min(3, Math.ceil(count / 6)) * 266 - 6;
}

interface ListGroup {
  card: SnapshotCard | null;
  count: number;
  options: DecisionOption[];
  /** Spec 0264 item 1 -- what the card can't do now, greyed with why, in its place. */
  notNow: NotNowRow[];
}

/**
 * "List choices" by card. Copies of one card offering the same choices
 * (five untapped Mountains) are one picture, "x5", answered with the first.
 * Spec 0264 item 1: a card's greyed choices (the game's `notNow`) stand under
 * its offered ones, and a card with only greyed ones (a foretold Saw It Coming
 * with nothing to counter) still has its group.
 */
export function listGroups(
  options: readonly DecisionOption[],
  board: Snapshot,
  notNow: Readonly<Record<string, NotNowRow[]>> = {},
): ListGroup[] {
  const byCard = new Map<string, Omit<ListGroup, "count">>();
  for (const o of options) {
    const card = cardOf(board, o.objectId);
    const key = card ? card.id : "other";
    const group = byCard.get(key) ?? { card, options: [], notNow: [] };
    group.options.push(o);
    byCard.set(key, group);
  }
  for (const [objectId, rows] of Object.entries(notNow)) {
    const card = cardOf(board, objectId);
    if (!card || rows.length === 0) continue;
    const group = byCard.get(card.id) ?? { card, options: [], notNow: [] };
    group.notNow.push(...rows);
    byCard.set(card.id, group);
  }
  const merged = new Map<string, ListGroup>();
  for (const [id, group] of byCard) {
    const card = group.card;
    const key = card
      ? JSON.stringify([
          card.name,
          ...group.options.map((o) => optionWords(o, card.name)),
          ...group.notNow.map((row) => `${row.label}|${row.why}`),
        ])
      : id;
    const same = merged.get(key);
    if (same) same.count += 1;
    else merged.set(key, { ...group, count: 1 });
  }
  return [...merged.values()];
}

/**
 * Spec 0042: the card being cast is already big in the middle. Spec 0044:
 * so is the hand card an optional cost is asked about.
 */
export function beingCast(board: Snapshot, decision: Decision, card: SnapshotCard): boolean {
  return (
    board.casting.some((c) => c.id === card.id) ||
    (decision.kind === "chooseOptionalCosts" && board.hand.some((c) => c.id === card.id))
  );
}

/**
 * Spec 0061, item 5 -- paying for an ability, the window says what for:
 * "Pay {R} to cycle Forgotten Cave" (the game's words after the mana still
 * due). Null for anything else: a spell's payment stays "Pay the mana".
 */
export function payTitle(decision: Decision): string | null {
  if (decision.kind !== "applyManaToCost") return null;
  // Spec 0203 (Decision 73) -- paying for an "unless" is a question: "Pay
  // {2} for Giant Growth?" ("Pay {1}?" when it is no one card).
  if (decision.about?.cancel === "decline") {
    const owing = decision.owing ? ` ${decision.owing}` : "";
    return decision.about.unless ? `Pay${owing} for ${decision.about.unless}?` : `Pay${owing}?`;
  }
  const pay = decision.about?.pay;
  if (!pay) return null;
  return decision.owing ? `Pay ${decision.owing} ${pay}` : `Pay ${pay}`;
}

/** Spec 0061, item 5 -- the line under that title ("Then Forgotten Cave goes to your graveyard…"). */
export function payLine(decision: Decision): string | null {
  return decision.kind === "applyManaToCost" && decision.about?.pay
    ? (decision.about.then ?? null)
    : null;
}

/**
 * Phase 9 Amendment 17 -- a target question's title once something is
 * chosen: how many more may be ("Choose up to one more target", spec 0113
 * W1-009: the count in words).
 */
export function targetsTitle(decision: Decision, heading: string): string {
  const t = decision.arrange?.targets;
  if (decision.kind !== "chooseTargetsFor" || !t || t.chosen.length === 0) return heading;
  // Spec 0177 -- the count reached (Electrolyze at "2 of 2"): the title says
  // it is ready, never "Choose a target" again; Done stays lit.
  if (t.more <= 0) {
    if (!t.enough) return heading;
    const n = t.chosen.length;
    return `${capital(numberWord(n))} target${n === 1 ? "" : "s"} chosen`;
  }
  return `Choose up to ${numberWord(t.more)} more target${t.more === 1 ? "" : "s"}`;
}

/**
 * Amendment 17 -- what is chosen so far, or nothing. Spec 0267 item 5
 * (Decision 138 Q4 B): each target as the Next label names it, with whose it
 * is ("RudeLeft's Grizzly Bears", "your Benalish Hero", "you"), one per line
 * under "Chosen so far:" (the owner: "a clear list and easier to read").
 */
export function chosenTargets(decision: Decision, board: Snapshot): string[] {
  const chosen = decision.arrange?.targets?.chosen ?? [];
  if (decision.kind !== "chooseTargetsFor") return [];
  const speaker: Speaker = {
    viewerSeat: board.seat,
    viewerName: null,
    nameOf: (seat) => board.players.find((p) => p.seat === seat)?.name ?? null,
  };
  const find = (id: string): Named | null => {
    const entry = board.stack.find((s) => s.id === id);
    if (entry) return { name: entry.name, seat: entry.controller ?? undefined };
    const card = cardOf(board, id);
    if (!card) return null;
    return { name: card.faceDown && !card.known ? "a face-down card" : card.name, seat: card.seat };
  };
  return chosen.map((id) =>
    targetText(
      targetSaid(
        id.startsWith("player:") ? { player: Number(id.slice(7)) } : { object: id },
        find,
        speaker,
      ),
    ),
  );
}

/**
 * Spec 0267 item 5 (Decision 138 Q4 B) -- what each target after the first
 * costs, from the game: "Each target after the first costs 1 more mana."
 * (Fireball), "… costs {W}{U} more." (Officious Interrogation); null for a
 * spell whose targets cost nothing more.
 */
export function perTargetLine(decision: Decision): string | null {
  const cost = decision.kind === "chooseTargetsFor" ? decision.arrange?.targets?.perTarget : null;
  if (!cost) return null;
  const plain = /^\{(\d+)\}$/.exec(cost);
  return plain
    ? `Each target after the first costs ${plain[1]} more mana.`
    : `Each target after the first costs ${cost} more.`;
}

/**
 * Spec 0175 -- a Done that is a pass stands in for the window's "Pass": one way
 * to go on. Spec 0267 item 19 (Decision 139 Q2 B): so does the Done of picks
 * all made (a pass there sends the same).
 */
export function passUnlessDone(decision: Decision, word: string | null): string | null {
  return doneOf(decision)?.actionId === null || allPicked(decision) ? null : word;
}

/**
 * Spec 0112 -- "Sacrificed Abattoir Ghoul and Makeshift Mauler." under the
 * "RUDELEFT · BARTER IN BLOOD" line (spec 0172, Decision 30: WHO · CARD
 * once, the sentence without them).
 */
export function earlierWords(row: DecisionEarlier): string {
  return `Sacrificed ${andList(row.cards.map((c) => c.name))}.`;
}

/**
 * Spec 0109, item 5 -- a target question gets the short window (title and
 * "Choose a target creature ..." only) when it is for the asked player's own
 * spell and that spell's big card is on screen: the snapshot's `casting`
 * entry, this seat's, the spell the question is about (PROTO-006: from the
 * board and the decision, never from the words). Spec 0172 (Decision 31):
 * a mode of a modal spell too (Abrade: the big card shows its modes), in
 * the choice window as in the table's (Counterspell), and an equip (its
 * title "Equip Bonesplitter" says it all). A trigger or another ability of
 * a battlefield card keeps its sentence: it has no big card.
 */
export function shortTargetWindow(decision: Decision, board: Snapshot): boolean {
  if (decision.kind !== "chooseTargetsFor" || decision.actedForSeat !== board.seat) return false;
  if (decision.about?.keyword) return true;
  if (decision.about?.kind !== "spell") return false;
  const name = decision.about.name;
  return board.casting.some((c) => c.seat === board.seat && c.name === name);
}

/** Spec 0172 -- the target words of a question, with this part's own facts from the game. */
export function wordsOf(decision: Decision, name: string | null) {
  return decision.kind === "chooseTargetsFor"
    ? targetWords(decision.prompt, name, decision.arrange?.targets ?? null)
    : null;
}

/**
 * Spec 0266 item 3 (Decision 134 Q3) -- a line is said once: the heading
 * already names what to choose ("Choose a creature card"), so "Choose a target
 * creature card." is not said again under it.
 */
export function headingSays(words: { noun: string | null } | null, heading: string): boolean {
  return !!words?.noun && heading === `Choose ${article(words.noun)} ${words.noun}`;
}

/**
 * The kind's hint; none under a cost named whole, whose own line says what to
 * do (spec 0243), nor once every pick is made (spec 0267 item 19: "Choose them
 * one at a time." was for a step already done).
 */
export function costHint(decision: Decision): string {
  return decision.about?.title || allPicked(decision)
    ? ""
    : plainHint(decision.kind, decision.options.length, mustChoose(decision));
}

/** W-11 -- the questions whose answer is one number, when the game sent the dial's layout. */
export const NUMBER_KINDS = new Set([
  "announceRequirements",
  "chooseNumberForKeywordCost",
  "chooseNumber",
]);

/** W-11 -- the dial's words for one question (Amendment 14's table). */
export function dialWords(
  decision: Decision,
  name: string | null,
  energy: number | null,
): {
  title: string;
  says: string;
  button: (n: number) => string;
  /** Spec 0258 item 10 -- under the dial: "You have 7 mana". */
  have?: string | null;
  /** Spec 0258 item 10 -- the second button, a spell's X: "Back to your hand" (Esc too). */
  back?: string | null;
} {
  const layout = decision.arrange?.number;
  const card = name ?? "it";
  const said = layout?.says ? `${layout.says} ` : "";
  const make = layout?.canMake != null ? `You can make ${numberWord(layout.canMake)} mana.` : "";
  if (decision.kind === "announceRequirements" && layout?.counts === "bid") {
    // Spec 0201 (Decision 71, Canvas 26 A) -- Pain's Reward's starting bid:
    // already cast and resolving, so no "Cast" and no X; the card's own words.
    return {
      title: "Your starting bid",
      says: said.trim(),
      button: (n) => `Bid ${n} life`,
    };
  }
  if (decision.kind === "announceRequirements" && layout?.counts === "extra") {
    // Spec 0204 (Decision 73, Canvas 28 A) -- an optional extra cost paid
    // any number of times (Taste of Paradise): not an X. At 0 a spell is
    // cast as it is; an ability (an Adversary's "you may pay") pays nothing.
    const spell = decision.about?.kind !== "ability";
    return {
      title: "Pay the extra cost how many times?",
      says: said.trim(),
      button: (n) => (n === 0 ? (spell ? `Cast ${card}` : "Don't pay") : `Pay it ${timesWord(n)}`),
    };
  }
  if (decision.kind === "announceRequirements") {
    // Spec 0258 item 10 (Decision 125, owner's version) -- the card's words
    // alone; the mana you have under the dial; a spell backs out to the hand.
    const spell = decision.about?.kind !== "ability";
    return {
      title: "Choose X",
      says: said.trim(),
      button: (n) => (spell ? `Cast ${card} with X = ${n}` : `X = ${n}`),
      have: layout?.canMake != null ? `You have ${layout.canMake} mana` : null,
      back: spell ? "Back to your hand" : null,
    };
  }
  if (decision.kind === "chooseNumberForKeywordCost") {
    const keyword = layout?.keyword ?? "";
    const kicks = /multikicker/i.test(keyword);
    const each = layout?.each ? `Each time costs ${layout.each} more. ` : "";
    return {
      title: kicks
        ? "Kick it how many times?"
        : /replicate/i.test(keyword)
          ? "Copy it how many times?"
          : "Pay it how many times?",
      says: `${each}${said}${make}`.trim(),
      button: (n) =>
        n === 0
          ? kicks
            ? "Cast it unkicked"
            : "None"
          : `${kicks ? "Kick it" : "Pay it"} ${timesWord(n)}`,
    };
  }
  if (layout?.counts === "votes") {
    // Spec 0243 (Decision 106, S7 A) -- two or more extra votes (Ballot Brokers).
    return {
      title: decision.prompt ?? "How many extra votes?",
      says: said.trim(),
      button: (n) =>
        n === 0
          ? "No extra vote"
          : n === 1
            ? "Vote again"
            : n === 2
              ? "Vote twice more"
              : `Vote ${n} more times`,
    };
  }
  const energyAsked = /energy/i.test(decision.prompt ?? "");
  return {
    title: energyAsked ? "Pay how much energy?" : "Choose a number",
    says: `${said}${energyAsked && energy !== null ? `You have ${numberWord(energy)} energy.` : ""}`.trim(),
    button: (n) => (energyAsked ? `Pay ${numberWord(n)} energy` : `Choose ${n}`),
  };
}
