// The player's working decks as rows, and the deck column with no tab open.

import { useRef, useState } from "react";
import { Ask } from "../ui/Ask";
import { CloseMark } from "../battlefield/windows/CloseMark";
import { LoadFailed } from "../ui/LoadState";
import { Problem } from "./BuilderDeckLines";
import type { WorkingSummary } from "./workingDecks";
import { counted } from "../base/words";

/** Spec 0284 -- the player's decks as rows: a click opens one, its x asks, then deletes it. */
export function DeckRows({
  decks,
  onOpen,
  onDelete,
}: {
  decks: WorkingSummary[];
  onOpen: (id: string) => void;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState<string | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  // The x that asked last: it has the keyboard again after Keep Deck.
  const [asked, setAsked] = useState<string | null>(null);
  const back = useRef<HTMLButtonElement | null>(null);
  return (
    <>
      {deleteFailed && (
        <div className="pa-builder-problem">
          <Problem>That deck could not be deleted. Try again.</Problem>
        </div>
      )}
      <ul className="pa-builder-decks">
        {decks.map((deck) => (
          <li key={deck.workingDeckId}>
            {asking === deck.workingDeckId ? (
              <Ask
                ask={`Delete ${deck.displayName}?`}
                why="This can't be undone. A deck in Deck Depot stays."
                no="Keep Deck"
                yes="Delete Deck"
                back={back}
                onNo={() => setAsking(null)}
                onYes={() => {
                  setAsking(null);
                  void onDelete(deck.workingDeckId).then((gone) => setDeleteFailed(!gone));
                }}
              />
            ) : (
              <>
                <button
                  type="button"
                  className="pa-builder-deck-name"
                  title={deck.displayName}
                  onClick={() => onOpen(deck.workingDeckId)}
                >
                  <span>{deck.displayName}</span>
                  <i>{counted(deck.cards, "card")}</i>
                </button>
                <button
                  type="button"
                  className="pa-builder-deck-x"
                  title="Delete Deck"
                  ref={asked === deck.workingDeckId ? back : undefined}
                  onClick={() => {
                    setAsking(deck.workingDeckId);
                    setAsked(deck.workingDeckId);
                  }}
                >
                  <CloseMark />
                </button>
              </>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** With no tab open: the player's decks, in the deck column. */
export function DeckList({
  decks,
  failed,
  onOpen,
  onRetry,
  onNew,
  onFromList,
  onDelete,
}: {
  decks: WorkingSummary[] | null;
  failed: boolean;
  onOpen: (id: string) => void;
  onRetry: () => Promise<void>;
  onNew: () => void;
  /** Spec 0278 -- From a list (Decision 154 Q1 C): the window that makes a deck from a pasted list or a .txt file. */
  onFromList: () => void;
  onDelete: (id: string) => Promise<boolean>;
}) {
  return (
    <section className="pa-section pa-panel pa-builder-list">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Your Decks</h2>
        <span className="pa-builder-list-buttons">
          <button type="button" className="pa-btn pa-btn-sm" onClick={onFromList}>
            From a List
          </button>
          <button type="button" className="pa-btn pa-btn-main pa-btn-sm" onClick={onNew}>
            New Deck
          </button>
        </span>
      </div>
      {failed && <LoadFailed text="Your decks could not be loaded." onRetry={onRetry} />}
      {decks && (
        <p className="pa-builder-empty">
          {decks.length > 0 ? "Open a deck, or make a new one." : "Make a new deck to begin."}
        </p>
      )}
      <DeckRows decks={decks ?? []} onOpen={onOpen} onDelete={onDelete} />
    </section>
  );
}
