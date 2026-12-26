// Comparing printings side by side -- spec 0283 (Phase 13 step 10, Decision
// 160, Canvas 83). The bar along the bottom of Results holds the picked cards
// (Q2 A); Compare opens the window: two to four cards in one row, five to
// seven in two, each as big as fits, never scrolled (Q3 A). Under each card,
// the copies in the main deck and the sideboard with − and + (Q4 A). Spec
// 0292: the bar can add the picked cards too, 1 of each.

import { useEffect, useRef, useState } from "react";
import { CloseMark } from "./battlefield/CloseMark";
import type { Shown } from "./BuilderDeckLines";
import { CardPicture } from "./cardPicture";
import { COMPARE_FULL, COMPARE_MAX, COMPARE_MIN, linesOf, type Compared } from "./compare";
import { canFlip, PrintingArt, type Faces } from "./PrintingArt";
import { pictureOf, printingsOf } from "./printingPick";

export function CompareBar({
  picked,
  refused,
  onAdd,
  onTakeOut,
  onCompare,
  onClear,
}: {
  picked: readonly Compared[];
  /** How often an eighth card was refused since the picks last changed. */
  refused: number;
  /** Adds 1 of each to the deck, or to its sideboard. */
  onAdd: (sideboard: boolean) => void;
  onTakeOut: (card: Compared) => void;
  onCompare: () => void;
  onClear: () => void;
}) {
  if (picked.length === 0) return null;
  const count = `${picked.length} of ${COMPARE_MAX}`;
  return (
    <div
      // A new key for each refusal: the pulse plays again.
      key={refused}
      className={`pa-db-compare-bar${refused ? " pa-db-compare-full" : ""}`}
    >
      {picked.map((c) => (
        <span key={c.id} className="pa-db-compare-pick">
          <CardPicture src={pictureOf(c.id, false)} name={c.line.cardName} typeLine={c.typeLine} />
          <button
            type="button"
            className="pa-db-compare-out"
            title="Take out"
            onClick={() => onTakeOut(c)}
          >
            <CloseMark />
          </button>
        </span>
      ))}
      <span className="pa-db-compare-count">
        {refused ? COMPARE_FULL : picked.length < COMPARE_MIN ? `${count}: pick one more` : count}
      </span>
      <span className="pa-db-compare-buttons">
        <button type="button" className="pa-btn pa-btn-sm" onClick={() => onAdd(false)}>
          Add 1 of Each
        </button>
        <button
          type="button"
          className="pa-btn pa-btn-sm pa-btn-main"
          disabled={picked.length < COMPARE_MIN}
          onClick={onCompare}
        >
          Compare
        </button>
        <button type="button" className="pa-btn pa-btn-sm" onClick={() => onAdd(true)}>
          To Sideboard
        </button>
        <button type="button" className="pa-btn pa-btn-sm" onClick={onClear}>
          Clear
        </button>
      </span>
    </div>
  );
}

export function BuilderCompare({
  cards,
  deck,
  onStep,
  onClose,
}: {
  cards: readonly Compared[];
  /** The open deck's lines (none while no deck is open). */
  deck: readonly Shown[];
  onStep: (card: Compared, sideboard: boolean, by: 1 | -1) => void;
  onClose: () => void;
}) {
  const window = useRef<HTMLDivElement | null>(null);
  useEffect(() => window.current?.focus(), []);
  return (
    <div
      className="pa-db-veil"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pa-db-window pa-db-compare"
        tabIndex={-1}
        ref={window}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <div className="pa-db-window-head">
          <h2 className="pa-db-window-title">Comparing {cards.length} Cards</h2>
          <button
            type="button"
            className="pa-zoom-close pa-db-window-close"
            title="Close"
            onClick={onClose}
          >
            <CloseMark />
          </button>
        </div>
        <div className={`pa-db-compare-cards${cards.length > 4 ? " pa-db-compare-two-rows" : ""}`}>
          {cards.map((c) => (
            <ComparedCard key={c.id} card={c} deck={deck} onStep={onStep} />
          ))}
        </div>
      </div>
    </div>
  );
}

function ComparedCard({
  card,
  deck,
  onStep,
}: {
  card: Compared;
  deck: readonly Shown[];
  onStep: (card: Compared, sideboard: boolean, by: 1 | -1) => void;
}) {
  const { cardName } = card.line;
  const [faces, setFaces] = useState<Faces | null>(null);
  const [flipped, setFlipped] = useState(false);
  useEffect(() => {
    let current = true;
    void printingsOf(cardName).then((found) => {
      if (current) setFaces(found?.printings.find((p) => p.id === card.id) ?? null);
    });
    return () => {
      current = false;
    };
  }, [cardName, card.id]);
  return (
    <div className="pa-db-compared">
      <div className="pa-db-compared-card">
        <PrintingArt
          id={card.id}
          faces={faces}
          name={cardName}
          typeLine={card.typeLine}
          foldedRules={card.foldedRules}
          flipped={flipped}
          className="pa-db-compared-art"
        />
        {canFlip(faces) && (
          <button
            type="button"
            className="pa-btn pa-btn-sm pa-db-compared-flip"
            onClick={() => setFlipped(!flipped)}
          >
            Flip
          </button>
        )}
      </div>
      <div className="pa-db-compared-boards">
        {[false, true].map((sideboard) => {
          const copies = linesOf(deck, card, sideboard).reduce((n, s) => n + s.line.quantity, 0);
          return (
            <span key={String(sideboard)} className="pa-db-compared-board">
              {sideboard ? "Side" : "Main"}
              <span className="pa-db-stepper">
                <button
                  type="button"
                  className="pa-db-step"
                  disabled={copies === 0}
                  onClick={() => onStep(card, sideboard, -1)}
                >
                  −
                </button>
                <b>{copies}</b>
                <button
                  type="button"
                  className="pa-db-step"
                  onClick={() => onStep(card, sideboard, 1)}
                >
                  +
                </button>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
