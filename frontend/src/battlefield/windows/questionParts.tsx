// The everyday questions, in the game window's frame (GameWindow.tsx): the pieces they are built
// from.
//
// Table: the answer is a click on the table (a target, paying mana, a
//       sacrifice): a bubble beside the card asking -- what to click, what
//       is still owed, Cancel.
// Bubble or tray: choices the table cannot show: a bubble for up to six short ones;
//       the tray for more, or when they are cards, with a search box when
//       a list of words is long (never over cards); colours as the mana symbols.
// "List choices": every option in the tray, grouped by its card.
//
// The class names the scripted games read (`gs-question-title`, list
// buttons `gs-option`, a "Pass" button) are kept on purpose.

import type { ReactNode } from "react";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { costLine } from "../../match/targetWords";
import { PICTURE_XS, type PictureSize } from "../../ui/pictureSizes";
import { type Anchor, WindowButton } from "./GameWindow";
import type { Question } from "../board/interaction";
import type { Geometry } from "../board/layoutTypes";
import { ManaText } from "../card/ManaCost";
import { BigCard, cardNote, cardOf } from "./windowParts";
import { countLine, doneOf, doneWords, noTargetCast, pickCount } from "../casting/choosing";
import {
  chosenTargets,
  affordLine,
  evenlyLine,
  earlierWords,
  optionWords,
  perTargetLine,
} from "./questionWords";

/**
 * The owner's choice: a mode the rules leave out now, in its
 * place among the others: greyed, not a button, and why ("No spell to counter").
 */
export function CantMode({ text, why, tick }: { text: string; why: string; tick: boolean }) {
  return (
    <li>
      <div className="gs-mode gs-mode-cant">
        {tick && <span className="gs-mode-tick" />}
        <span className="gs-mode-words">
          <ManaText text={text} />
          {why && (
            <small className="gs-mode-why">
              <ManaText text={why} />
            </small>
          )}
        </span>
      </div>
    </li>
  );
}

/** The offered options with the modes left out set in their places. */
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

export function OptionButton({
  option,
  name,
  card = null,
  busy,
  onAnswer,
}: {
  option: DecisionOption;
  name: string | null;
  /** The card it belongs to: its name note is on the choice (Tab shows it), beside the row. */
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
 * The owner's choice: Done, once enough targets are
 * chosen: go on with them. A pass, which with enough chosen the game
 * reads as "no more"; backing out is the act button and Esc.
 * The owner's choice: every question needing several picks: the gold
 * Done with the count ("Done with 2 targets", "Done with 2 cards"),
 * sending the game's own Done when it waits for one at the count.
 */
export function DoneButton({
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
  // Nothing picked yet: "Cast with no target", plain.
  const none = noTargetCast(done, decision);
  return (
    <WindowButton
      look={none ? "second" : "main"}
      className="gs-targets-done"
      data-done={done.actionId ?? "pass"}
      disabled={busy}
      onClick={() => onAnswer(done.actionId)}
    >
      {/* "Done with 2 targets", no " · ". */}
      {none ? "Cast with no target" : doneWords(done)}
    </WindowButton>
  );
}

/**
 * The owner's choice: "1 of 2" in the window, each chosen one by its
 * gem; and "Chosen so far: ..." for targets.
 */
export function ChosenLine({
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
  const evenly = evenlyLine(decision, board);
  if (evenly)
    return (
      <p className="gs-win-prompt gs-targets-chosen">
        <ManaText text={evenly} />
      </p>
    );
  if (chosen.length === 0 && !count) return null;
  return (
    <>
      {count && (
        <p className="gs-win-prompt gs-pick-count" data-pick-count={countLine(count)}>
          {count.unit && (
            <span className="gs-power-bar">
              <i style={{ width: `${Math.min(1, Math.max(0, count.n / count.of)) * 100}%` }} />
            </span>
          )}
          {countLine(count)}
        </p>
      )}
      {chosen.length > 0 && (
        <p className="gs-win-prompt gs-targets-chosen">
          Chosen so far:
          {chosen.map((t, i) => (
            <span key={i} className="gs-targets-chosen-one">
              <ManaText text={t} />
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/**
 * "Pass", or what backing out undoes ("Cancel Lightning Bolt"). Esc presses it (the owner's choice: the owner, 2026-12-26: every window's "no"), but a "Done" is not a "no".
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
  /** A class the scripted games read (the old bar's `gs-pass`). */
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
      <ManaText text={word} />
    </WindowButton>
  );
}

export interface Common {
  decision: Decision;
  question: Question;
  board: Snapshot;
  geometry: Geometry;
  /** What the window points at and keeps clear (GameWindow `Anchor`). */
  anchor: Anchor;
  busy: boolean;
  notice: string | null;
  /** The question's heading ("Choose a target", "Playing for Alice": a name, never a seat). */
  heading: string;
  /** The pass button's words, or null when there is no "no". */
  passWord: string | null;
  artUrl: (art: string) => string;
  onAnswer: (actionId: string | null) => void;
  /** A player's medallion and name, by seat (the report windows' own). */
  whoOf?: (seat: number | null, size?: PictureSize) => { name: string; face: ReactNode } | null;
  /** The owner's choice: open a card's close-up (the window's small picture). */
  onInspect?: ((id: string) => void) | null;
}

/**
 * (option A) an "each player" sacrifice: the window
 * opens with what each player asked before you sacrificed, in the standard
 * report style (RevealTray's medallion, "WHO · CARD", the sentence, the
 * pictures), then your own question. The cards are in a graveyard now
 * (public); their pictures are the board's own (by id), else their names.
 */
export function EarlierLines({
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

/** The owner's choice: "Next, you'll pay its cost: ..." on its own line. */
export function CostLine({ decision }: { decision: Decision }) {
  const line = decision.kind === "chooseTargetsFor" ? costLine(decision.prompt) : null;
  // And what each target after the first costs.
  const each = perTargetLine(decision);
  const afford = affordLine(decision);
  return (
    <>
      {line && (
        <p className="gs-win-prompt gs-cost-next">
          <ManaText text={line} />
        </p>
      )}
      {afford && (
        <p className="gs-win-prompt gs-cost-each">
          <ManaText text={afford} />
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
