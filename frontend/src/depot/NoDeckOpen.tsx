// What Deck Depot shows where the open deck goes while none is open.

import deckDefault from "../assets/deck-default.webp";
import { BuildNewDeck } from "./DepotLibrary";

/** Spec 0137 — no decks at all. */
export function EmptyLibrary() {
  return (
    <section className="pa-section pa-panel pa-depot-empty">
      <h2 className="pa-name pa-name-lg">Your Library Is Empty</h2>
      <p className="pa-depot-empty-lead">Build your first deck and put it in Deck Depot.</p>
      <BuildNewDeck />
    </section>
  );
}

/**
 * Spec 0137 — before any deck is clicked. Spec 0140 (4, 5): the owner's deck
 * picture (a 320 px WebP drawn at 160 px, requested only here, never
 * preloaded), not the first deck's icon; no line under the title. A failed
 * open still says why.
 */
export function PickADeck({ failed }: { failed: boolean }) {
  return (
    <section className="pa-section pa-panel pa-depot-empty">
      {!failed && (
        <img
          className="pa-depot-pick-picture"
          src={deckDefault}
          width={160}
          height={160}
          alt=""
          decoding="async"
          data-testid="deck-default-picture"
        />
      )}
      <h2 className="pa-name pa-name-lg">
        {failed ? "That Deck Could Not Be Opened" : "Choose a Deck from Your Library"}
      </h2>
      {failed && (
        <p className="pa-depot-empty-lead pa-open-failed">
          It may have been deleted, or the server did not answer. Pick it again to try once more.
        </p>
      )}
    </section>
  );
}
