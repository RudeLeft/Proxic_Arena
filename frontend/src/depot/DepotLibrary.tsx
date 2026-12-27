// Deck Depot's library: its groups of decks, each row opening one, and Build a
// New Deck.

import { useState } from "react";
import { useNavigate } from "react-router";
import type { DeckSummary } from "./decks";
import { DeckIcon, iconOf } from "./deckIcons";
import { ColorPips } from "./ColorPips";
import { PICTURE_M } from "../ui/pictureSizes";
import { newWorkingDeck } from "../builder/workingDecks";
import { counted } from "../base/words";

/**
 * A row's one line. Spec 0145 (4, 5): the card count first; one of yours says
 * only that ("60 cards": who it is shared with is on the deck's own page), one
 * shared with you adds whose it is ("60 cards · shared by Ash").
 */
export function rowLine(
  deck: Pick<DeckSummary, "totalCards" | "ownerDisplayName">,
  owned: boolean,
): string {
  const cards = counted(deck.totalCards, "card");
  return owned ? cards : `${cards} · shared by ${deck.ownerDisplayName}`;
}

/**
 * One group of the library — My decks or Shared with me, never merged
 * (§4.59, §4.60). Spec 0137: the whole row is the button that opens the
 * deck; nothing else is in the list.
 */
export function DeckGroup({
  title,
  decks,
  count,
  empty,
  owned,
  openId,
  onOpen,
}: {
  title: string;
  decks: DeckSummary[];
  /** The group's whole count, however many "Find a deck" leaves. */
  count: number | null;
  empty: string;
  owned: boolean;
  openId: string | null;
  onOpen: (deckId: string) => void;
}) {
  return (
    <section className="pa-deck-group">
      <h3 className="pa-group">
        {title}
        {count !== null && <span className="pa-group-n">{count}</span>}
      </h3>
      {decks.length === 0 && <p className="pa-deck-group-empty">{empty}</p>}
      <ul className="pa-decks">
        {decks.map((deck) => {
          const open = deck.deckId === openId;
          return (
            <li key={deck.deckId}>
              <button
                type="button"
                className={`pa-deck-row${open ? " pa-deck-row-open" : ""}`}
                onClick={() => onOpen(deck.deckId)}
              >
                {/* Spec 0012 — the deck's icon, its owner's choice or the suggestion. */}
                <DeckIcon name={iconOf(deck)} size={PICTURE_M} />
                <span className="pa-deck-text">
                  <span className="pa-name pa-deck-name">{deck.displayName}</span>
                  <span className="pa-deck-meta">{rowLine(deck, owned)}</span>
                </span>
                <ColorPips colors={deck.colors} size={18} />
                <span className="pa-deck-chev">›</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Spec 0291 (Canvas 91, Decision 168) — decks are made in the Deck Builder:
 * the one gold button opens it with a new, empty deck. First in the library,
 * and all an empty library has to press.
 */
export function BuildNewDeck() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const build = async () => {
    setBusy(true);
    setFailed(false);
    const made = await newWorkingDeck();
    if (made) return void navigate(`/deck-builder?deck=${made.workingDeckId}`);
    setBusy(false);
    setFailed(true);
  };
  return (
    <div className="pa-depot-build">
      <button
        type="button"
        className="pa-btn pa-btn-main"
        disabled={busy}
        onClick={() => void build()}
      >
        Build a New Deck
      </button>
      {failed && (
        <p className="pa-deck-delete-failed">A new deck could not be started. Try again.</p>
      )}
    </div>
  );
}
