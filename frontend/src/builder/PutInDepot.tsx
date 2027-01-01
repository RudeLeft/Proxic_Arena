// Put in Deck Depot's window, for a deck that came from there.

import { useState } from "react";
import { Link } from "react-router";
import { useKeepsTyping } from "../ui/useKeepsTyping";
import { BuilderWindow } from "./BuilderWindow";
import { Problem } from "./BuilderDeckLines";
import type { PutOutcome, WorkingDeck } from "./workingDecks";
import { counted } from "../base/words";

/** The server's answer to Put in Deck Depot, and whether the cards it took differ from Deck Depot's. */
export type Sent = PutOutcome & { cardsChanged?: boolean };

/**
 * The owner's choice: Put in Deck Depot for a deck that came from Deck Depot:
 * a window in the middle of the page with the two choices side by side and
 * the note on the record under them.
 */
export function PutChoice({
  deck,
  checking,
  done,
  onCancel,
  onClose,
  onSend,
}: {
  deck: WorkingDeck;
  checking: boolean;
  done: string | null;
  onCancel: () => void;
  /** Closes it, keeping what the check said under the button. */
  onClose: () => void;
  onSend: (update: boolean, name: string | null) => Promise<Sent>;
}) {
  const origin = deck.origin!;
  const depotName = origin.displayName;
  const [update, setUpdate] = useState(true);
  const [name, setName] = useState(`${depotName} 2`);
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const typing = useKeepsTyping(!result && name !== `${depotName} 2`, "Name", onCancel);
  const record = `${origin.wins}-${origin.losses}`;
  const cardsChanged = deck.changed > 0;

  const go = async () => {
    setProblem(null);
    const outcome = await onSend(update, update ? null : name);
    if (outcome.kind === "put") {
      setResult(
        update
          ? outcome.cardsChanged
            ? `${outcome.displayName} is updated in Deck Depot. Its record starts again at 0-0. Rooms that have it picked now have the new list.`
            : `${outcome.displayName} is updated in Deck Depot. Its record stays.`
          : `${outcome.displayName} is in Deck Depot, beside ${depotName}.`,
      );
    } else if (outcome.kind === "taken") {
      setName(outcome.suggestion);
      setProblem(`${outcome.message} "${outcome.suggestion}" is free.`);
    } else if (outcome.kind === "refused") {
      onClose();
    } else {
      setProblem(outcome.message);
    }
  };

  return (
    <BuilderWindow
      title={`Put ${depotName} in Deck Depot`}
      look="pa-builder-choice"
      asks
      onClose={checking ? undefined : typing.escape}
    >
      {done && result ? (
        <>
          <p className="pa-builder-choice-sub">{result}</p>
          <div className="pa-btn-row">
            <button type="button" className="pa-btn" onClick={onCancel}>
              Cancel
            </button>
            <Link className="pa-btn pa-btn-main" to={`/decks?deck=${done}`}>
              Open in Deck Depot
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="pa-builder-choice-sub">
            {depotName} is already in Deck Depot.{" "}
            {cardsChanged
              ? `${counted(deck.changed, "card")} changed since it was put there.`
              : "Its cards are the same as when it was put there."}
          </p>
          <div className="pa-builder-choices">
            <label className={`pa-builder-pick${update ? " pa-builder-picked" : ""}`}>
              <input type="radio" name="put" checked={update} onChange={() => setUpdate(true)} />
              <strong>Update &quot;{depotName}&quot;</strong>
              <span>
                The same deck in Deck Depot, with the new cards. Keeps its name, icon and who it is
                shared with.
              </span>
            </label>
            <label className={`pa-builder-pick${update ? "" : " pa-builder-picked"}`}>
              <input type="radio" name="put" checked={!update} onChange={() => setUpdate(false)} />
              <strong>Add As a New Deck</strong>
              <span>A second deck beside {depotName}, which keeps its cards and its record.</span>
              <input
                className="pa-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onFocus={() => setUpdate(false)}
              />
            </label>
          </div>
          {update && (
            <p className="pa-builder-note">
              {cardsChanged
                ? `Updating ${depotName} changes the deck itself. Its record (${record}) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.`
                : `The cards are the same, so updating ${depotName} keeps its record (${record}).`}
            </p>
          )}
          {problem && <Problem>{problem}</Problem>}
          {checking ? (
            <p className="pa-builder-checking">
              Checking {update ? depotName : name} (about 3 seconds)…
            </p>
          ) : (
            <div className="pa-btn-row">
              <button type="button" className="pa-btn" onClick={onCancel}>
                Cancel
              </button>
              <button type="button" className="pa-btn pa-btn-main" onClick={() => void go()}>
                {update ? `Update ${depotName}` : "Add As a New Deck"}
              </button>
            </div>
          )}
        </>
      )}
      {typing.question}
    </BuilderWindow>
  );
}
