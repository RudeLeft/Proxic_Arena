// Cards a player may look at.

import type { DecisionOption } from "../../match/decision";
import { promptOf } from "../../match/questionWords";
import { Tray } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { PickGem } from "../casting/PickGem";
import { BigCard, cardNote } from "./windowParts";
import { costHint } from "./questionWords";
import { type Common, OptionButton, PassButton } from "./questionParts";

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
