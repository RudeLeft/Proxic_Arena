// A question answered by typing a card's name.

import { useEffect, useState } from "react";
import { promptOf } from "../../match/questionWords";
import { Bubble } from "./GameWindow";
import { ManaText } from "../card/ManaCost";
import { sourceOf } from "./questionWords";
import type { Common } from "./questionParts";

/**
 * The owner's choice: naming a card, beside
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
  // With no name layout from the game, the question's
  // own heading and words (it was the old question bar's search box).
  const layout = decision.arrange?.name ?? {
    title: props.heading,
    says: promptOf(decision),
    objects: [],
  };
  const source = sourceOf(board, decision);
  // When the question doesn't say, the card resolving on the stack.
  const name = decision.about?.name ?? source?.name ?? board.stack[0]?.name ?? null;
  const [query, setQuery] = useState("");
  // The server trims and caps what it searches for; compare like with like.
  const asked = query.trim().slice(0, 64);
  const results = decision.results?.query === asked ? decision.results : null;
  // Asked again when its results are gone: the game sends the whole question again without them.
  const missing = asked !== "" && !results;
  useEffect(() => {
    if (!missing) return undefined;
    // Wait for a pause in typing rather than searching every key.
    const timer = window.setTimeout(() => onSearch(asked), 200);
    return () => window.clearTimeout(timer);
  }, [asked, missing, onSearch]);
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
      {/* A name the card won't take, in red, here where
          the window asks again (never a grey notice). */}
      {decision.refused && (
        <p className="gs-win-prompt gs-name-refused">
          <ManaText text={decision.refused} />
        </p>
      )}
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
                // The owner's choice: pointing at a name shows its card beside the window (PointedCard).
                data-card-name={option.label ?? undefined}
                data-card-types={option.types ?? undefined}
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
