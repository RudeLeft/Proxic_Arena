// The everyday questions — PHASE_09 group 2 (W-01, W-02, W-03; owner
// 2026-10-30), in the W-00 frame (GameWindow.tsx).
//
// W-01  the answer is a click on the table (a target, paying mana, a
//       sacrifice): a bubble beside the card asking -- what to click, what
//       is still owed, Cancel.
// W-02  choices the table cannot show: a bubble for up to six short ones;
//       the tray for more, or when they are cards, with a search box when
//       a list of words is long (spec 0251: never over cards); colours as the mana symbols.
// W-03  "List choices": every option in the tray, grouped by its card.
//
// The class names the scripted games read (`gs-question-title`, list
// buttons `gs-option`, a "Pass" button) are kept on purpose.

import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Snapshot, SnapshotCard, StackEntry } from "../../match/board";
import type { Decision, DecisionEarlier, DecisionOption, NotNowRow } from "../../match/decision";
import { entryCard } from "../casting/theirCast";
import { hintFor, promptOf } from "../../match/questionWords";
import { costLine, targetWords } from "../../match/targetWords";
import { PICTURE_XS, type PictureSize } from "../../ui/pictureSizes";
import {
  andList,
  article,
  capital,
  colourLetter,
  countWords,
  numberWord,
  timesWord,
} from "../../base/words";
import { Bubble, Tray, WindowButton, type Anchor } from "./GameWindow";
import type { Question } from "../board/interaction";
import type { Geometry } from "../board/layoutTypes";
import { ManaText, symbolUrl } from "../card/ManaCost";
import { payMarks, type PayTone } from "../casting/payPicks";
import { PaySign, SIGN_COLOUR } from "../casting/PaySign";
import { PickGem } from "../casting/PickGem";
import { noteAttrs } from "../sigils/ControlNote";
import { BigCard, Picture, cardNote, cardOf } from "./windowParts";
import { NO_LABEL, labelOf } from "./noLabel";
import { targetSaid, targetText, type Named, type Speaker } from "../board/stackRead";
import { withoutReminder } from "../card/abilities";
import {
  allPicked,
  countLine,
  declineOf,
  doneOf,
  doneWords,
  noTargetCast,
  mustChoose,
  pickCount,
  pickGems,
  targetTakeBack,
  type TargetTray,
} from "../casting/choosing";
import { Titled } from "./Titled";

// Spec 0222 (F-WIN-23) -- written once in windowParts.tsx; kept importable from here.
export { BigCard, NO_LABEL, Picture, cardNote };

/** At most this many short choices in a bubble; more go to the tray. */
export const BUBBLE_MOST = 6;
/** A choice longer than this is not "short". */
const SHORT = 60;
/** A longer list of words than this gets a search box. */
const SEARCH_FROM = 12;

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
function withoutName(label: string, name: string | null): string {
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
const CHIP = 12;

/** The width of plain choices in columns (game.css .gs-win-grid): no more than three, about six to a column. */
function gridWidth(count: number): number {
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
 * Spec 0258 item 2 (Decision 125) -- a mode the rules leave out now, in its
 * place among the others: greyed, not a button, and why ("No spell to counter").
 */
export function CantMode({ text, why, tick }: { text: string; why: string; tick: boolean }) {
  return (
    <li>
      <div className="gs-mode gs-mode-cant">
        {tick && <span className="gs-mode-tick" />}
        <span className="gs-mode-words">
          <ManaText text={text} />
          {why && <small className="gs-mode-why">{why}</small>}
        </span>
      </div>
    </li>
  );
}

/** Spec 0258 item 2 -- the offered options with the modes left out set in their places. */
export function withCantModes<T>(
  offered: readonly T[],
  decision: Pick<Decision, "arrange">,
  row: (cant: { text: string; why: string }, key: string) => T,
): T[] {
  const cant = decision.arrange?.modes?.cant ?? [];
  if (cant.length === 0) return [...offered];
  const out: T[] = [];
  offered.forEach((o, i) => {
    cant.filter((c) => c.at === i).forEach((c, j) => out.push(row(c, `cant:${i}:${j}`)));
    out.push(o);
  });
  cant.filter((c) => c.at >= offered.length).forEach((c, j) => out.push(row(c, `cant:end:${j}`)));
  return out;
}

function OptionButton({
  option,
  name,
  card = null,
  busy,
  onAnswer,
}: {
  option: DecisionOption;
  name: string | null;
  /** Spec 0264 item 5d -- the card it belongs to: its name note is on the choice (Tab shows it), beside the row. */
  card?: SnapshotCard | null;
  busy: boolean;
  onAnswer: (actionId: string) => void;
}) {
  return (
    <li>
      <button
        type="button"
        className={`gs-option gs-win-option${option.payable ? "" : " gs-option-unpayable"}`}
        disabled={busy}
        {...cardNote(card)}
        onClick={() => onAnswer(option.actionId)}
      >
        <ManaText text={optionWords(option, name)} />
        {!option.payable && <span className="gs-option-note"> (not enough mana right now)</span>}
      </button>
    </li>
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
 * Amendment 17 (owner: option B) -- Done, once enough targets are
 * chosen: go on with them. A pass, which with enough chosen the game
 * reads as "no more"; backing out is the act button and Esc.
 * Spec 0175 (Decision 37) -- every question needing several picks: the gold
 * Done with the count ("Done with 2 targets", "Done with 2 cards"),
 * sending the game's own Done when it waits for one at the count.
 */
function DoneButton({
  decision,
  busy,
  onAnswer,
}: {
  decision: Decision;
  busy: boolean;
  onAnswer: (actionId: string | null) => void;
}) {
  const done = doneOf(decision);
  if (!done) return null;
  // Spec 0266 item 3 -- nothing picked yet: "Cast with no target", plain.
  const none = noTargetCast(done, decision);
  return (
    <WindowButton
      look={none ? "second" : "main"}
      className="gs-targets-done"
      data-done={done.actionId ?? "pass"}
      disabled={busy}
      onClick={() => onAnswer(done.actionId)}
    >
      {/* Spec 0113 (W1-025): "Done with 2 targets", no " · ". */}
      {none ? "Cast with no target" : doneWords(done)}
    </WindowButton>
  );
}

/**
 * Spec 0175 (Decision 36) -- "1 of 2" in the window, each chosen one by its
 * gem; and Amendment 17's "Chosen so far: ..." for targets.
 */
function ChosenLine({
  decision,
  board,
  named = true,
}: {
  decision: Decision;
  board: Snapshot;
  named?: boolean;
}) {
  const chosen = named ? chosenTargets(decision, board) : [];
  const count = pickCount(decision);
  if (chosen.length === 0 && !count) return null;
  return (
    <>
      {count && (
        <p className="gs-win-prompt gs-pick-count" data-pick-count={countLine(count)}>
          {countLine(count)}
        </p>
      )}
      {chosen.length > 0 && (
        <p className="gs-win-prompt gs-targets-chosen">
          Chosen so far:
          {chosen.map((t, i) => (
            <span key={i} className="gs-targets-chosen-one">
              {t}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/**
 * Spec 0175 -- a Done that is a pass stands in for the window's "Pass": one way
 * to go on. Spec 0267 item 19 (Decision 139 Q2 B): so does the Done of picks
 * all made (a pass there sends the same).
 */
function passUnlessDone(decision: Decision, word: string | null): string | null {
  return doneOf(decision)?.actionId === null || allPicked(decision) ? null : word;
}

/**
 * "Pass", or what backing out undoes ("Cancel Lightning Bolt"). Esc presses it (Decision 41;
 * the owner, 2026-12-26: every window's "no"), but a "Done" is not a "no".
 */
export function PassButton({
  word,
  busy,
  onPass,
  className = "",
  escape = true,
}: {
  word: string | null;
  busy: boolean;
  onPass: () => void;
  /** A class the scripted games read (spec 0222: the old bar's `gs-pass`). */
  className?: string;
  /** False beside the window's own decline, which is Esc's: a window marks one button. */
  escape?: boolean;
}) {
  if (!word) return null;
  return (
    <WindowButton
      look="second"
      className={className}
      data-key={escape && word !== "Done" ? "esc" : undefined}
      disabled={busy}
      onClick={onPass}
    >
      {word}
    </WindowButton>
  );
}

export interface Common {
  decision: Decision;
  question: Question;
  board: Snapshot;
  geometry: Geometry;
  /** Spec 0173 -- what the window points at and keeps clear (GameWindow `Anchor`). */
  anchor: Anchor;
  busy: boolean;
  notice: string | null;
  /** The question's heading ("Choose a target", "Playing for Alice" -- spec 0102: a name, never a seat). */
  heading: string;
  /** The pass button's words, or null when there is no "no". */
  passWord: string | null;
  artUrl: (art: string) => string;
  onAnswer: (actionId: string | null) => void;
  /** Spec 0112 -- a player's medallion and name, by seat (the report windows' own). */
  whoOf?: (seat: number | null, size?: PictureSize) => { name: string; face: ReactNode } | null;
  /** Spec 0172 (Decision 31) -- open a card's close-up (the window's small picture). */
  onInspect?: ((id: string) => void) | null;
}

/**
 * Spec 0112 -- "Sacrificed Abattoir Ghoul and Makeshift Mauler." under the
 * "RUDELEFT · BARTER IN BLOOD" line (spec 0172, Decision 30: WHO · CARD
 * once, the sentence without them).
 */
function earlierWords(row: DecisionEarlier): string {
  return `Sacrificed ${andList(row.cards.map((c) => c.name))}.`;
}

/**
 * Spec 0112 (canvas "10", option A) -- an "each player" sacrifice: the window
 * opens with what each player asked before you sacrificed, in the standard
 * report style (RevealTray's medallion, "WHO · CARD", the sentence, the
 * pictures), then your own question. The cards are in a graveyard now
 * (public); their pictures are the board's own (by id), else their names.
 */
function EarlierLines({
  decision,
  board,
  source,
  artUrl,
  whoOf,
}: {
  decision: Decision;
  board: Snapshot;
  source: string | null;
  artUrl: (art: string) => string;
  whoOf?: Common["whoOf"];
}) {
  const rows = decision.earlier ?? [];
  if (rows.length === 0) return null;
  return (
    <div className="gs-earlier">
      {rows.map((row) => {
        const who = whoOf?.(row.seat, PICTURE_XS) ?? null;
        const name =
          board.players.find((p) => p.seat === row.seat)?.name ?? who?.name ?? "A player";
        return (
          <div key={row.seat} className="gs-earlier-row" data-earlier-seat={row.seat}>
            <div className="gs-reveal-who">
              {who?.face}
              <div>
                <span className="gs-reveal-by">{source ? `${name} · ${source}` : name}</span>
                <p className="gs-reveal-said gs-earlier-said">{earlierWords(row)}</p>
              </div>
            </div>
            <ul className="gs-earlier-cards">
              {row.cards.map((c) => {
                const card = cardOf(board, c.id);
                return (
                  <li key={c.id} className="gs-earlier-card" data-earlier-id={c.id}>
                    {card ? <BigCard card={card} artUrl={artUrl} small named /> : null}
                    <span className="gs-reveal-name">{c.name}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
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
function shortTargetWindow(decision: Decision, board: Snapshot): boolean {
  if (decision.kind !== "chooseTargetsFor" || decision.actedForSeat !== board.seat) return false;
  if (decision.about?.keyword) return true;
  if (decision.about?.kind !== "spell") return false;
  const name = decision.about.name;
  return board.casting.some((c) => c.seat === board.seat && c.name === name);
}

/** Spec 0172 -- the target words of a question, with this part's own facts from the game. */
function wordsOf(decision: Decision, name: string | null) {
  return decision.kind === "chooseTargetsFor"
    ? targetWords(decision.prompt, name, decision.arrange?.targets ?? null)
    : null;
}

/**
 * Spec 0266 item 3 (Decision 134 Q3) -- a line is said once: the heading
 * already names what to choose ("Choose a creature card"), so "Choose a target
 * creature card." is not said again under it.
 */
function headingSays(words: { noun: string | null } | null, heading: string): boolean {
  return !!words?.noun && heading === `Choose ${article(words.noun)} ${words.noun}`;
}

/**
 * The kind's hint; none under a cost named whole, whose own line says what to
 * do (spec 0243), nor once every pick is made (spec 0267 item 19: "Choose them
 * one at a time." was for a step already done).
 */
function costHint(decision: Decision): string {
  return decision.about?.title || allPicked(decision)
    ? ""
    : plainHint(decision.kind, decision.options.length, mustChoose(decision));
}

/** Spec 0172 (Decision 31) -- "Next, you'll pay its cost: ..." on its own line. */
function CostLine({ decision }: { decision: Decision }) {
  const line = decision.kind === "chooseTargetsFor" ? costLine(decision.prompt) : null;
  // Spec 0267 item 5 -- and what each target after the first costs.
  const each = perTargetLine(decision);
  return (
    <>
      {line && (
        <p className="gs-win-prompt gs-cost-next">
          <ManaText text={line} />
        </p>
      )}
      {each && (
        <p className="gs-win-prompt gs-cost-each">
          <ManaText text={each} />
        </p>
      )}
    </>
  );
}

/**
 * W-01 — the answer is a click on the table: a bubble beside the card
 * asking, saying what to click; the few choices the table cannot show
 * ("All attack", "Use floating {R}") as buttons in it.
 */
export function TableQuestionWindow(props: Common) {
  const { decision, question, board, busy, artUrl, onAnswer } = props;
  const source = sourceOf(board, decision);
  // Amendment 20: when the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const title = props.heading;
  // Spec 0055: a target window says what the card will do, and what to choose.
  const words = wordsOf(decision, name);
  // Spec 0109, item 5 (canvas "5", option A) -- beside your own spell's big
  // card the card says what it does: the window says only what to do.
  const short = words !== null && shortTargetWindow(decision, board);
  // Spec 0175 (Decision 37) -- one "no": a "may" trigger's decline, named for
  // the effect, only where the game lets it be declined (`may` and `cancel`).
  const declineId = declineOf(decision);
  const decline = declineId
    ? { word: words?.decline ?? `Don't use ${name ?? "it"}`, id: declineId }
    : null;
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={name ?? "Your answer"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      picture={
        // Spec 0203 (Decision 73) -- an "unless" has no corner picture: the
        // window points at the asking spell's stack card.
        source && decision.about?.cancel !== "decline" && !beingCast(board, decision, source) ? (
          <Picture card={source} artUrl={artUrl} onInspect={props.onInspect ?? null} />
        ) : null
      }
      lead={
        <EarlierLines
          decision={decision}
          board={board}
          source={name}
          artUrl={artUrl}
          whoOf={props.whoOf}
        />
      }
      actions={
        <>
          <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
          {decline && (
            <WindowButton
              decline
              data-key="esc"
              disabled={busy}
              onClick={() => onAnswer(decline.id)}
            >
              {decline.word}
            </WindowButton>
          )}
          <PassButton
            word={passUnlessDone(decision, props.passWord)}
            busy={busy}
            onPass={() => onAnswer(null)}
            escape={!decline}
          />
        </>
      }
    >
      {!short && (words?.said ?? promptOf(decision)) && (
        <p className="gs-win-prompt gs-question-prompt decision-prompt">
          <ManaText text={words?.said ?? promptOf(decision) ?? ""} />
        </p>
      )}
      <CostLine decision={decision} />
      {payLine(decision) && (
        <p className="gs-win-prompt gs-pay-then">
          <ManaText text={payLine(decision) ?? ""} />
        </p>
      )}
      <ChosenLine decision={decision} board={board} />
      {/* Spec 0169 Amendment 1: no paragraph at all when the kind has no hint. */}
      {!headingSays(words, title) &&
        ((short ? words.choose : words?.hint) ?? costHint(decision)) && (
          <p className={`gs-win-prompt${short ? " gs-target-short" : ""}`}>
            <ManaText text={(short ? words.choose : words?.hint) ?? costHint(decision)} />
          </p>
        )}
      {question.listed.length > 0 && (
        <ul className="gs-win-list">
          {question.listed.map((o) => (
            <OptionButton key={o.actionId} option={o} name={name} busy={busy} onAnswer={onAnswer} />
          ))}
        </ul>
      )}
    </Bubble>
  );
}

/**
 * Spec 0071, item 3 -- a card picked so far in a window that picks several
 * one at a time (Escape's five from the graveyard, Delve, "up to two" from
 * a search): it stays where it was, dimmed, with the corner sign of what
 * will happen to it; clicking it takes it back (its take-back answer).
 */
export function PickedTile({
  card,
  answer,
  tone,
  artUrl,
  small,
  named,
  busy,
  onAnswer,
  gem,
}: {
  card: SnapshotCard;
  /** What a click on it sends: its take-back. */
  answer: string;
  /** What will happen to it, for its corner sign; a chosen target has only its gem (spec 0256). */
  tone?: PayTone | undefined;
  artUrl: (art: string) => string;
  small?: boolean;
  /** The name under the picture, as the tray's other tiles have. */
  named?: boolean;
  busy: boolean;
  onAnswer: (actionId: string) => void;
  /** Spec 0175 (Decision 36) -- its gold gem number, in the order chosen. */
  gem?: number | undefined;
}) {
  return (
    <button
      type="button"
      className={`gs-option gs-win-tile gs-win-tile-picked gs-win-tile-pressed${small ? " gs-win-tile-small" : ""}`}
      disabled={busy}
      data-tile-of={card.id}
      data-picked={tone}
      style={tone && { ["--bf-pay" as string]: SIGN_COLOUR[tone] }}
      onClick={() => onAnswer(answer)}
      {...(named ? {} : cardNote(card))}
    >
      <BigCard card={card} artUrl={artUrl} small={small ?? false} named />
      {tone && <PaySign tone={tone} />}
      {gem !== undefined && <PickGem n={gem} />}
      {named && <span className="gs-win-tile-name">{card.name}</span>}
    </button>
  );
}

/**
 * Spec 0071, item 3 -- a window's cards with the picks so far put back among
 * them: the options in the game's order, each picked card just before the
 * first option that comes after it on the board (so a pick stays where it
 * was, and one taken back is offered there again).
 */
function withPicked<T>(
  options: readonly T[],
  idOf: (option: T) => string | null,
  picked: readonly string[],
  boardOrder: readonly string[],
): ({ option: T; picked?: undefined } | { option?: undefined; picked: string })[] {
  const at = (id: string | null) => (id ? boardOrder.indexOf(id) : -1);
  const left = picked
    .filter((id) => !options.some((o) => idOf(o) === id))
    .sort((a, b) => at(a) - at(b));
  const out: ({ option: T; picked?: undefined } | { option?: undefined; picked: string })[] = [];
  for (const option of options) {
    const here = at(idOf(option));
    while (left.length > 0 && here >= 0 && at(left[0]!) >= 0 && at(left[0]!) < here) {
      out.push({ picked: left.shift()! });
    }
    out.push({ option });
  }
  for (const id of left) out.push({ picked: id });
  return out;
}

/**
 * W-02 — choices the table cannot show: the bubble for a few short ones
 * (colours as mana symbols), the tray for more or for cards, with a search
 * box over a long list of words.
 */
export function ChoiceWindow(props: Common & { tray?: TargetTray }) {
  const { decision, question, board, busy, artUrl, onAnswer, tray } = props;
  const [query, setQuery] = useState("");
  const source = sourceOf(board, decision);
  // Amendment 20: when the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const title = props.heading;
  const choices = useMemo(
    () => sortedChoices(decision, question.listed),
    [decision, question.listed],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? choices.filter((o) => (o.label ?? "").toLowerCase().includes(q)) : choices;
  }, [choices, query]);
  // Spec 0055: a target list says what the card will do, and what to choose.
  const words = wordsOf(decision, name);
  // Spec 0172 (Decision 31) -- beside your own spell's big card (Counterspell),
  // the choice window drops the card's sentence too.
  const short = words !== null && shortTargetWindow(decision, board);
  // The game's hint ("not cast, nothing paid"), and the table as the
  // other way to answer when it can.
  // Spec 0266 item 3 -- said once: not again under a heading that says it,
  // nor under the short window's own "Choose ..." line.
  const told = headingSays(words, title);
  const rest = [
    // W-17: the coin words belong to a coin call alone.
    decision.kind === "chooseBinary" &&
    decision.arrange?.binary &&
    decision.arrange.binary !== "HeadsOrTails"
      ? ""
      : words
        ? ""
        : costHint(decision),
    question.onBoard.size > 0 ? "Or choose a highlighted card or player on the battlefield." : "",
  ]
    .filter(Boolean)
    .join(" ");
  const hint = [told ? null : words?.hint, rest].filter(Boolean).join(" ");
  // The tray's prompt already says the short window's "Choose ...".
  const trayHint = short ? rest : hint;
  const pass = (
    <>
      <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
      <PassButton
        word={passUnlessDone(decision, props.passWord)}
        busy={busy}
        onPass={() => onAnswer(null)}
      />
    </>
  );
  const colours = choices.length > 0 && choices.every((o) => colourSymbol(o.label) !== null);
  const chips = choices.every((o) => (o.label ?? NO_LABEL).length <= CHIP);
  const chipList = (list: readonly DecisionOption[]) => (
    <ul className="gs-win-list gs-win-chips">
      {list.map((o) => (
        <li key={o.actionId}>
          <button
            type="button"
            className="gs-option gs-win-chip"
            disabled={busy}
            onClick={() => onAnswer(o.actionId)}
          >
            <Titled>
              <ManaText text={labelOf(o, decision.kind)} />
            </Titled>
          </button>
        </li>
      ))}
    </ul>
  );

  // Spec 0175 -- picks held in a tray wait for Done there (the picked tiles
  // stay, a click takes one back), even with nothing left to choose.
  // Spec 0183: not a mana payment's picks (lands tapped for it, on the table).
  const holding =
    !!tray || (decision.kind !== "applyManaToCost" && (decision.picking?.picked.length ?? 0) > 0);
  if (fitsBubble(choices, board) && !holding) {
    return (
      <Bubble
        anchor={props.anchor}
        geometry={props.geometry}
        from={name ?? "Choose"}
        title={title}
        titleClass="gs-question-title"
        kind={decision.kind}
        picture={
          source && !beingCast(board, decision, source) ? (
            <Picture card={source} artUrl={artUrl} onInspect={props.onInspect ?? null} />
          ) : null
        }
        actions={pass}
      >
        {!short && (words?.said ?? promptOf(decision)) && (
          <p className="gs-win-prompt gs-question-prompt decision-prompt">
            <ManaText text={words?.said ?? promptOf(decision) ?? ""} />
          </p>
        )}
        <CostLine decision={decision} />
        {colours ? (
          <ul className="gs-win-list gs-win-colours">
            {choices.map((o) => {
              const symbol = colourSymbol(o.label)!;
              return (
                <li key={o.actionId}>
                  <button
                    type="button"
                    className="gs-option gs-win-colour"
                    disabled={busy}
                    {...noteAttrs(o.label ?? symbol)}
                    onClick={() => onAnswer(o.actionId)}
                  >
                    <img src={symbolUrl(symbol)} alt="" />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : chips ? (
          chipList(choices)
        ) : (
          <ul className="gs-win-list">
            {withCantModes(
              choices.map((o) => (
                <OptionButton
                  key={o.actionId}
                  option={o}
                  name={name}
                  busy={busy}
                  onAnswer={onAnswer}
                />
              )),
              decision,
              (c, key) => (
                <CantMode key={key} text={c.text} why={c.why} tick={false} />
              ),
            )}
          </ul>
        )}
        {hint && (
          <p className="gs-win-prompt">
            <ManaText text={hint} />
          </p>
        )}
      </Bubble>
    );
  }

  const cards = choices.every((o) => cardOf(board, o.objectId));
  // Spec 0071, item 3 -- the picks so far stay in the window, signed.
  const marks = payMarks(decision);
  const boardOrder = [...board.battlefield, ...board.hand, ...board.graveyard, ...board.exile].map(
    (c) => c.id,
  );
  const tiles: {
    option?: DecisionOption | undefined;
    picked?: string | undefined;
    shut?: string;
  }[] = tray
    ? tray.cards.map((id) => {
        if (targetTakeBack(decision, [id])) return { picked: id };
        const option = shown.find((o) => o.objectId === id);
        return option ? { option } : { shut: id };
      })
    : withPicked(shown, (o) => o.objectId, [...marks.keys()], boardOrder);
  const gems = pickGems(decision);
  // Many cards (Escape's graveyard of eleven): smaller cards, as the search
  // tray's, and they scroll under the title and question, which stay put.
  const smallTiles = tiles.length > 4;
  const scrollTiles = tiles.length > 8;
  return (
    <Tray
      geometry={props.geometry}
      from={name ?? capital(countWords(choices.length, "choice"))}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      // Spec 0172 (Decision 31) -- beside your own spell's big card, only what to choose.
      prompt={short ? (told ? null : words.choose) : promptOf(decision)}
      actions={pass}
    >
      {!cards && choices.length > SEARCH_FROM && (
        <input
          className="gs-win-search"
          type="search"
          placeholder={`Search ${choices.length} choices…`}
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      )}
      {cards ? (
        <ul
          ref={(list) => {
            if (list && tray) list.scrollTop = tray.scroll;
          }}
          onScroll={(event) => {
            if (tray) tray.scroll = event.currentTarget.scrollTop;
          }}
          className={`gs-win-tiles gs-win-list${tray ? " gs-win-target-tray" : ""}${scrollTiles ? " gs-win-tiles-scroll" : ""}`}
          data-scrolls={scrollTiles ? "" : undefined}
        >
          {tiles.map((t) => {
            if (t.picked !== undefined) {
              const card = cardOf(board, t.picked);
              const mark = marks.get(t.picked);
              const answer = mark?.actionId ?? targetTakeBack(decision, [t.picked]);
              if (!card || !answer) return null;
              return (
                <li key={answer}>
                  <PickedTile
                    card={card}
                    answer={answer}
                    tone={mark?.tone}
                    artUrl={artUrl}
                    small={smallTiles}
                    busy={busy}
                    onAnswer={onAnswer}
                    gem={gems.get(t.picked)}
                  />
                </li>
              );
            }
            const o = t.option;
            const card = cardOf(board, o?.objectId ?? t.shut);
            return (
              <li key={o?.actionId ?? t.shut}>
                <button
                  type="button"
                  className={`gs-option gs-win-tile${smallTiles ? " gs-win-tile-small" : ""}`}
                  disabled={busy || !o}
                  data-tile-of={card?.id}
                  onClick={() => o && onAnswer(o.actionId)}
                  {...cardNote(card)}
                >
                  <BigCard card={card} artUrl={artUrl} small={smallTiles} named />
                </button>
              </li>
            );
          })}
        </ul>
      ) : chips ? (
        chipList(shown)
      ) : (
        // Spec 0251 -- a long list scrolls under its title and search box.
        <div className={choices.length > SEARCH_FROM ? "gs-win-tiles-scroll" : undefined}>
          <ul className="gs-win-list gs-win-grid" style={{ maxWidth: gridWidth(shown.length) }}>
            {shown.map((o) => (
              <OptionButton
                key={o.actionId}
                option={o}
                name={name}
                busy={busy}
                onAnswer={onAnswer}
              />
            ))}
          </ul>
        </div>
      )}
      {/* Spec 0256 item 20 -- the cards wear their gems: naming them again added a line and moved them. */}
      <ChosenLine decision={decision} board={board} named={!tray} />
      {trayHint && (
        <p className="gs-win-prompt">
          <ManaText text={trayHint} />
        </p>
      )}
    </Tray>
  );
}

/**
 * W-03 — "List choices": every option of the question, grouped by its card
 * with the card's picture, in plain words; those that cannot be paid now
 * dimmed with the reason.
 */
export function ListTray(props: Common & { onClose: () => void }) {
  const { decision, board, busy, artUrl, onAnswer } = props;
  // Amendment 17: the target question's own cancel is the Cancel button, not a choice.
  const options = useMemo(
    () => decision.options.filter((o) => o.actionId !== props.question.cancel),
    [decision, props.question.cancel],
  );
  const groups = useMemo(
    () => listGroups(options, board, decision.notNow),
    [options, board, decision.notNow],
  );
  const title =
    decision.kind === "chooseSpellAbilityToPlay" ? "Everything you can do" : props.heading;
  return (
    <Tray
      geometry={props.geometry}
      from={capital(countWords(options.length, "choice"))}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      prompt={promptOf(decision)}
      onClose={props.onClose}
      actions={
        <>
          <DoneButton decision={decision} busy={busy} onAnswer={onAnswer} />
          {/* Amendment 17: a target question's own cancel, else a pass. */}
          <PassButton
            word={props.passWord}
            busy={busy}
            onPass={() => onAnswer(props.question.cancel ?? null)}
          />
        </>
      }
    >
      {!decision.prompt && decision.kind === "chooseSpellAbilityToPlay" && (
        <p className="gs-win-prompt">Dimmed ones can't be paid for right now.</p>
      )}
      {/* Spec 0258 item 8 -- a hint that is the game's question is not said twice. */}
      {decision.kind !== "chooseSpellAbilityToPlay" &&
        costHint(decision) !== promptOf(decision) && (
          <p className="gs-win-prompt">
            <ManaText text={costHint(decision)} />
          </p>
        )}
      <div className="gs-win-groups">
        {groups.map(({ card, count, options, notNow }) => (
          <div className="gs-win-group" key={card?.id ?? "other"}>
            {card && (
              <span className="gs-win-group-card">
                <BigCard card={card} artUrl={artUrl} small />
                {count > 1 && <span className="gs-win-tile-many">×{count}</span>}
              </span>
            )}
            <ul className="gs-win-list">
              {options.map((o) => (
                <OptionButton
                  key={o.actionId}
                  option={o}
                  name={card?.name ?? null}
                  card={card}
                  busy={busy}
                  onAnswer={onAnswer}
                />
              ))}
              {notNow.map((row) => (
                <li key={`${row.label}|${row.why}`}>
                  <div className="gs-option gs-win-option gs-win-option-no">
                    <ManaText text={withoutReminder(withoutName(row.label, card?.name ?? null))} />
                    <span className="gs-option-note"> ({row.why})</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Tray>
  );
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

/**
 * W-11 (Amendment 14, owner 2026-11-03: option A) -- one number, on a dial:
 * the number large with − and +, "None" and "Most you can pay", the cost
 * as it changes, and one button that answers. A number that can't be paid
 * now stays choosable and says so (the rules decide, as before).
 */
export function NumberWindow(props: Common) {
  const { decision, board, busy, onAnswer } = props;
  const layout = decision.arrange!.number!;
  const values = layout.values;
  const source = sourceOf(board, decision);
  // Amendment 20: when the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const me = board.players.find((p) => p.seat === board.seat);
  const energy = me?.counters.find((c) => c.name.toLowerCase() === "energy")?.count ?? null;
  const words = dialWords(decision, name, energy);
  const payable = (i: number) => decision.options[i]?.payable !== false;
  let most = -1;
  values.forEach((_, i) => {
    if (payable(i)) most = i;
  });
  // Starts at the most that can be paid (a kicker: none; a bid, spec 0201:
  // 0, as a bid has no "most you can pay"; an extra cost, spec 0204: none,
  // what can always be afforded; spec 0266 item 2, Decision 134 Q2: X, at its
  // least); when nothing can be paid, at the least.
  const bid = layout.counts === "bid";
  const fromNone =
    decision.kind === "chooseNumberForKeywordCost" ||
    decision.kind === "announceRequirements" ||
    bid ||
    layout.counts === "extra";
  const [at, setAt] = useState(() => (fromNone ? 0 : Math.max(0, most)));
  const option = decision.options[at];
  const n = values[at] ?? 0;
  const cost = option?.cost ?? null;
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={name ?? "Your spell"}
      title={words.title}
      titleClass="gs-question-title"
      kind={decision.kind}
      actions={
        <>
          <WindowButton
            look="main"
            className="gs-dial-go"
            disabled={busy || !option}
            onClick={() => option && onAnswer(option.actionId)}
          >
            {words.button(n)}
          </WindowButton>
          {words.back && props.question.canPass ? (
            <WindowButton
              look="second"
              data-key="esc"
              disabled={busy}
              onClick={() => onAnswer(null)}
            >
              {words.back}
            </WindowButton>
          ) : (
            <PassButton word={props.passWord} busy={busy} onPass={() => onAnswer(null)} />
          )}
        </>
      }
    >
      {words.says && (
        <p className="gs-win-prompt gs-question-prompt decision-prompt">
          <ManaText text={words.says} />
        </p>
      )}
      <div className="gs-dial">
        <WindowButton
          className="gs-dial-step"
          disabled={busy || at <= 0}
          onClick={() => setAt(at - 1)}
        >
          −
        </WindowButton>
        <b className="gs-dial-n">{n}</b>
        <WindowButton
          className="gs-dial-step"
          disabled={busy || at >= values.length - 1}
          onClick={() => setAt(at + 1)}
        >
          +
        </WindowButton>
      </div>
      {words.have && <p className="gs-win-prompt gs-dial-have">{words.have}</p>}
      <div className="gs-dial-quick">
        <button type="button" className="gs-win-chip-btn" disabled={busy} onClick={() => setAt(0)}>
          {values[0] === 0 ? "None" : `Least: ${values[0]}`}
        </button>
        {most >= 0 && layout.canMake !== null && !bid && (
          <button
            type="button"
            className="gs-win-chip-btn"
            disabled={busy}
            onClick={() => setAt(most)}
          >
            Most You Can Pay: {values[most]}
          </button>
        )}
      </div>
      {(cost || !payable(at)) && (
        <p className="gs-win-prompt gs-dial-cost">
          {/* Spec 0113 (W1-031): one sentence, no " · ". */}
          {cost && (
            <>
              {/* Spec 0258 item 10 -- "Cost:" and the symbols for the number picked ("Cost: 6 W"). */}
              Cost: <ManaText text={cost} />
            </>
          )}
          {!payable(at) && (
            <span className="gs-dial-over">
              {cost ? ", which is more than you can pay now" : "More than you can pay now"}
            </span>
          )}
        </p>
      )}
    </Bubble>
  );
}

/**
 * W-12 (Amendment 16, owner 2026-11-04: option A) -- naming a card, beside
 * the card asking: its own words, and a search for any card's name, each
 * result with its cost and type. The cards on the table it may name glow
 * there: a click names one (GameScreen). The answer is always one of the
 * game's own results.
 */
export function NameWindow(
  props: Common & {
    onSearch: (query: string) => void;
    /** A card clicked on the table, being looked up to answer with. */
    naming: string | null;
  },
) {
  const { decision, board, busy, onAnswer, onSearch } = props;
  // Spec 0222 (F-WIN-05) -- with no name layout from the game, the question's
  // own heading and words (it was the old question bar's search box).
  const layout = decision.arrange?.name ?? {
    title: props.heading,
    says: promptOf(decision),
    objects: [],
  };
  const source = sourceOf(board, decision);
  // Amendment 20: when the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const [query, setQuery] = useState("");
  // The server trims and caps what it searches for; compare like with like.
  const asked = query.trim().slice(0, 64);
  useEffect(() => {
    if (!asked) return undefined;
    // Wait for a pause in typing rather than searching every key.
    const timer = window.setTimeout(() => onSearch(asked), 200);
    return () => window.clearTimeout(timer);
  }, [asked, onSearch]);
  const results = decision.results?.query === asked ? decision.results : null;
  return (
    <Bubble
      anchor={props.anchor}
      geometry={props.geometry}
      from={name ?? "Your spell"}
      title={layout.title}
      titleClass="gs-question-title"
      kind={decision.kind}
      actions={null}
    >
      {layout.says && (
        <p className="gs-win-prompt gs-question-prompt decision-prompt">
          <ManaText text={layout.says} />
        </p>
      )}
      {layout.objects.length > 0 && (
        <p className="gs-win-prompt">
          Choose a card on the battlefield, or search for any other name.
        </p>
      )}
      <input
        className="gs-win-search gs-name-search"
        type="search"
        placeholder="Type any card's name"
        autoComplete="off"
        autoFocus
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {/* Spec 0097, item 6 -- a name the card won't take, in red, here where
          the window asks again (never a grey notice). */}
      {decision.refused && <p className="gs-win-prompt gs-name-refused">{decision.refused}</p>}
      {props.naming && <p className="gs-win-prompt">Naming {props.naming}…</p>}
      {asked && !results && <p className="gs-win-prompt">Searching…</p>}
      {results && results.total === 0 && <p className="gs-win-prompt">No card has that name.</p>}
      {results && results.options.length > 0 && (
        <ul className="gs-name-results">
          {results.options.map((option) => (
            <li key={option.actionId}>
              <button
                type="button"
                className="gs-name-result"
                disabled={busy}
                onClick={() => onAnswer(option.actionId)}
              >
                <span className="gs-name-result-name">{option.label ?? "This Name"}</span>
                {option.cost && (
                  <span className="gs-name-result-cost">
                    <ManaText text={option.cost} />
                  </span>
                )}
                {option.types && <span className="gs-name-result-types">{option.types}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {results && results.total > results.options.length && (
        <p className="gs-win-prompt">
          Showing {results.options.length} of {results.total.toLocaleString("en")}. Type more to
          narrow it down.
        </p>
      )}
    </Bubble>
  );
}

/**
 * Spec 0222 (Phase 12 Decision 95 S9, F-WIN-05) -- cards you are looking at
 * that no tray is made for (they were the old question bar's): the standard
 * tray, each card as a card -- a card the question is about clicked to
 * choose it, one already chosen with its gem, one only shown at full
 * strength -- and the question's other choices as buttons.
 */
export function LookingWindow(props: Common) {
  const { decision, question, board, busy, artUrl, onAnswer } = props;
  const name = decision.about?.name ?? board.stack[0]?.name ?? null;
  const byCard = new Map<string, DecisionOption>();
  for (const o of decision.options) if (o.objectId) byCard.set(o.objectId, o);
  const shown = new Set(decision.looking.map((card) => card.id));
  const choosing = decision.looking.some((card) => byCard.has(card.id));
  const rest = decision.options.filter((o) => !o.objectId || !shown.has(o.objectId));
  const small = decision.looking.length > 4;
  const hint = costHint(decision);
  return (
    <Tray
      geometry={props.geometry}
      from={name ?? "Your answer"}
      title={props.heading}
      titleClass="gs-question-title"
      kind={decision.kind}
      prompt={promptOf(decision)}
      actions={
        // `gs-pass`: the class the scripted games' catch-alls click, as they
        // clicked the old bar's Done here.
        <PassButton
          word={question.canPass ? "Done" : null}
          busy={busy}
          onPass={() => onAnswer(null)}
          className="gs-pass"
        />
      }
    >
      <ul className="gs-win-tiles gs-win-list">
        {decision.looking.map((card) => {
          const pick = byCard.get(card.id);
          const chosen = choosing && !pick;
          return (
            <li key={card.id}>
              <button
                type="button"
                className={`gs-option gs-win-tile${small ? " gs-win-tile-small" : ""}${pick || chosen ? "" : " gs-win-tile-shown"}`}
                disabled={busy || !pick}
                data-object-id={card.id}
                data-choosable={pick ? "true" : undefined}
                onClick={() => pick && onAnswer(pick.actionId)}
                {...cardNote(card)}
              >
                <BigCard card={card} artUrl={artUrl} small={small} named />
                {/* Spec 0178 (Standard 6 item 8): the gem with a tick, no word. */}
                {chosen && <PickGem />}
              </button>
            </li>
          );
        })}
      </ul>
      {rest.length > 0 && (
        <ul className="gs-win-list">
          {rest.map((o) => (
            <OptionButton key={o.actionId} option={o} name={name} busy={busy} onAnswer={onAnswer} />
          ))}
        </ul>
      )}
      {hint && (
        <p className="gs-win-prompt">
          <ManaText text={hint} />
        </p>
      )}
    </Tray>
  );
}
