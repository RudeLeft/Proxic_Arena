// A question answered on the table: what to click, and the pass.

import { promptOf } from "../../match/questionWords";
import { Bubble, WindowButton } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { Picture } from "./windowParts";
import { declineOf } from "../casting/choosing";
import {
  beingCast,
  costHint,
  headingSays,
  saidOnce,
  passUnlessDone,
  payLine,
  shortTargetWindow,
  sourceOf,
  wordsOf,
} from "./questionWords";
import {
  ChosenLine,
  type Common,
  CostLine,
  DoneButton,
  EarlierLines,
  OptionButton,
  PassButton,
} from "./questionParts";

/**
 * The answer is a click on the table: a bubble beside the card
 * asking, saying what to click; the few choices the table cannot show
 * ("All attack", "Use floating {R}") as buttons in it.
 */
export function TableQuestionWindow(props: Common) {
  const { decision, question, board, busy, artUrl, onAnswer } = props;
  const source = sourceOf(board, decision);
  // When the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const title = props.heading;
  // A target window says what the card will do, and what to choose.
  const words = wordsOf(decision, name);
  // (option A) beside your own spell's big
  // card the card says what it does: the window says only what to do.
  const short = words !== null && shortTargetWindow(decision, board);
  const said = saidOnce(words?.said ?? promptOf(decision), title);
  const hint = headingSays(words, title)
    ? ""
    : saidOnce(words?.hint ?? costHint(decision, board), title, said);
  // In a game of 3 or 4 the players stand at the right: where to click is said.
  const players =
    !!board.around &&
    question.onBoard.size > 0 &&
    [...question.onBoard.keys()].every((id) => id.startsWith("player:"));
  // The owner's choice: one "no": a "may" trigger's decline, named for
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
        // The owner's choice: an "unless" has no corner picture: the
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
              <ManaText text={decline.word} />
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
      {!short && said && (
        <p className="gs-win-prompt gs-question-prompt decision-prompt">
          <ManaText text={said} />
        </p>
      )}
      <CostLine decision={decision} />
      {payLine(decision) && (
        <p className="gs-win-prompt gs-pay-then">
          <ManaText text={payLine(decision) ?? ""} />
        </p>
      )}
      <ChosenLine decision={decision} board={board} />
      {/* No paragraph at all when the kind has no hint. */}
      {players && <p className="gs-win-prompt">Choose a player at the right.</p>}
      {hint && !players && (
        <p className={`gs-win-prompt${short ? " gs-target-short" : ""}`}>
          <ManaText text={hint} />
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
