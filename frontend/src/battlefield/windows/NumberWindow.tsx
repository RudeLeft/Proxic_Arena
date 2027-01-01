// A question answered by a number.

import { useState } from "react";
import { Bubble, WindowButton } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { dialWords, sourceOf } from "./questionWords";
import { type Common, PassButton } from "./questionParts";

/**
 * The owner's choice: one number, on a dial:
 * the number large with − and +, "None" and "Most you can pay", the cost
 * as it changes, and one button that answers. A number that can't be paid
 * now stays choosable and says so (the rules decide, as before).
 */
export function NumberWindow(props: Common) {
  const { decision, board, busy, onAnswer } = props;
  const layout = decision.arrange!.number!;
  const values = layout.values;
  const source = sourceOf(board, decision);
  // When the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const me = board.players.find((p) => p.seat === board.seat);
  const energy = me?.counters.find((c) => c.name.toLowerCase() === "energy")?.count ?? null;
  const words = dialWords(decision, name, energy);
  const payable = (i: number) => decision.options[i]?.payable !== false;
  let most = -1;
  values.forEach((_, i) => {
    if (payable(i)) most = i;
  });
  // Starts at the most that can be paid (a kicker: none; a bid, 0, as a bid has no "most you can pay"; an extra cost, none,
  // what can always be afforded; the owner's choice: X, at its
  // least); when nothing can be paid, at the least.
  const bid = layout.counts === "bid";
  const fromNone =
    decision.kind === "chooseNumberForKeywordCost" ||
    decision.kind === "announceRequirements" ||
    bid ||
    layout.counts === "extra";
  const [at, setAt] = useState(() => (fromNone ? 0 : Math.max(0, most)));
  // 0 with a button of its own is not on the dial.
  const least = words.none ? 1 : 0;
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
          {words.none && (
            <WindowButton
              look="second"
              data-key="esc"
              disabled={busy}
              onClick={() => onAnswer(decision.options[0]!.actionId)}
            >
              {words.none}
            </WindowButton>
          )}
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
          disabled={busy || at <= least}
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
      {words.have && (
        <p className="gs-win-prompt gs-dial-have">
          <ManaText text={words.have} />
        </p>
      )}
      <div className="gs-dial-quick">
        {!words.none && (
          <button
            type="button"
            className="gs-win-chip-btn"
            disabled={busy}
            onClick={() => setAt(0)}
          >
            {values[0] === 0 ? "None" : `Least: ${values[0]}`}
          </button>
        )}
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
          {/* One sentence, no " · ". */}
          {cost && (
            <>
              {/* "Cost:" and the symbols for the number picked ("Cost: 6 W"). */}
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
