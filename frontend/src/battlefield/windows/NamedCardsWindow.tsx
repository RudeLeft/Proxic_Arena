// A short list of cards to choose from, each a card the game makes.

import { ManaText } from "../card/ManaCost";
import { Tray } from "./GameWindow";
import type { Common } from "./questionParts";
import { NamedCard } from "./windowParts";

/**
 * What a click on a card does, from the game (`arrange.named.does`): the window's title and its
 * line. Null: the effect does something else with it, and the card asking says what.
 */
const DOES: Record<string, { title: string; says: string }> = {
  cast: { title: "Choose a card to cast", says: "You cast a copy of it for free." },
  mayCast: { title: "Choose a card to cast", says: "You may cast a copy of it for free." },
  mayPay: {
    title: "Choose a card to cast",
    says: "You may cast a copy of it. You still pay its cost.",
  },
  hand: { title: "Choose a card", says: "It goes to your hand." },
  battlefield: { title: "Choose a card", says: "It enters the battlefield." },
};
const PLAIN = { title: "Choose a card", says: null };

/**
 * The owner's choice: The Duke of Midrange, Garth One-Eye, a spellbook: the cards side by side
 * with their pictures, not bare names. Pointing at one shows it large (PointedCard); a click
 * chooses it.
 */
export function NamedCardsWindow(props: Common) {
  const { decision, board, busy, onAnswer } = props;
  const named = decision.arrange!.named!;
  const { title, says } = DOES[named.does ?? ""] ?? PLAIN;
  const small = decision.options.length > 4;
  return (
    <Tray
      geometry={props.geometry}
      from={decision.about?.name ?? board.stack[0]?.name ?? "Your spell"}
      title={title}
      titleClass="gs-question-title"
      kind={decision.kind}
      actions={null}
    >
      {says && (
        <p className="gs-win-prompt">
          <ManaText text={says} />
        </p>
      )}
      <ul className="gs-win-tiles gs-win-list">
        {decision.options.map((option) => {
          const name = option.label ?? "";
          const card = named.cards.find((c) => c.name === name) ?? { name };
          return (
            <li key={option.actionId}>
              <button
                type="button"
                className={`gs-option gs-win-tile${small ? " gs-win-tile-small" : ""}`}
                disabled={busy}
                data-card-name={name}
                data-card-types={card.types}
                data-card-text={card.text}
                onClick={() => onAnswer(option.actionId)}
              >
                <NamedCard {...card} />
              </button>
            </li>
          );
        })}
      </ul>
    </Tray>
  );
}
