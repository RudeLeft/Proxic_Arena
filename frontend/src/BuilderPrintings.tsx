// The printings window -- spec 0274 (Phase 13 step 5, Decision 150 Q5 B,
// Canvas 77): a click on a result opens a window in the middle of the page.
// Left, the picked printing big (Deck Depot's close-up size and look) with
// Flip and Rotate, its set, year, number and artist, and Add 1 to the deck.
// Right, every printing, six a row, newest first, each with its picture,
// set, year, number and artist; a click picks it. A printing with no picture
// is greyed and marked "No picture", and a click on it says so (Decision 141
// Q1). At first the picked printing is the one a quick add would take.

import { useEffect, useRef, useState } from "react";
import { CloseMark } from "./battlefield/CloseMark";
import {
  firstPick,
  lineOf,
  pictureOf,
  printingFacts,
  printingsOf,
  startTurn,
  type CardPrintings,
  type WindowPrinting,
} from "./printingPick";
import { CardPicture, CardWords } from "./cardPicture";
import { LoadFailed } from "./LoadState";
import { SharpCard } from "./closeUp";
import type { WorkingLine } from "./workingDecks";

/** Decision 141 Q1's words; check-wording.py has a colon where the paper had a dash. */
export const NO_PICTURE_WORDS = "No picture: pick one that has one";

export function BuilderPrintings({
  name,
  typeLine,
  foldedRules,
  wanted,
  action = "Add 1 to the deck",
  onAdd,
  onClose,
}: {
  name: string;
  typeLine: string;
  foldedRules: string;
  /** The printing a List row named; null for the quick add's. */
  wanted: string | null;
  /** Spec 0275 -- the button under the picked printing: Change printing's "Use this printing". */
  action?: string;
  onAdd: (line: WorkingLine) => void;
  onClose: () => void;
}) {
  const [card, setCard] = useState<CardPrintings | null>(null);
  const [failed, setFailed] = useState(false);
  const [picked, setPicked] = useState<WindowPrinting | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [turn, setTurn] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [broken, setBroken] = useState<string | null>(null);
  const window = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let current = true;
    void printingsOf(name).then((found) => {
      if (!current) return;
      setFailed(found === null);
      setCard(found);
      setPicked(found ? firstPick(found.printings, wanted) : null);
    });
    return () => {
      current = false;
    };
  }, [name, wanted, attempt]);

  useEffect(() => window.current?.focus(), []);

  const pick = (printing: WindowPrinting) => {
    if (!printing.hasPicture) {
      setSaid(NO_PICTURE_WORDS);
      return;
    }
    setSaid(null);
    setFlipped(false);
    setTurn(0);
    setPicked(printing);
  };

  const count = card?.printings.length ?? 0;
  const face = flipped && picked?.backFace ? 1 : 0;
  // A Kamigawa flip card flips by turning upside down; a split card or a battle starts sideways.
  const turned =
    startTurn(picked?.layout ?? null, typeLine, foldedRules) +
    turn +
    (flipped && picked?.layout === "flip" ? 180 : 0);
  const sideways = turned % 180 === 90;
  const canFlip = Boolean(picked && (picked.backFace || picked.layout === "flip"));

  return (
    <div
      className="pa-db-veil"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pa-db-window"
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
          <h2 className="pa-db-window-title">{card?.name ?? name}</h2>
          {card && (
            <span className="pa-db-window-count">
              {count === 1 ? "1 printing" : `${count} printings`} · newest first
            </span>
          )}
          {said && <span className="pa-db-window-said">{said}</span>}
          <button
            type="button"
            className="pa-zoom-close pa-db-window-close"
            title="Close"
            onClick={onClose}
          >
            <CloseMark />
          </button>
        </div>
        {failed && (
          <LoadFailed
            text="The printings could not be loaded."
            onRetry={() => setAttempt((n) => n + 1)}
          />
        )}
        {!card && !failed && <p className="pa-db-window-empty">Loading the printings...</p>}
        {card && picked && (
          <div className="pa-db-window-body">
            <div className="pa-db-picked">
              <div className="pa-db-picked-card">
                <span
                  className={`pa-zoom-art pa-db-picked-art${broken === `${picked.id}-${face}` ? " pa-zoom-words" : ""}`}
                  style={{
                    transform: turned
                      ? `rotate(${turned}deg)${sideways ? " scale(0.7165)" : ""}`
                      : undefined,
                  }}
                >
                  {broken === `${picked.id}-${face}` ? (
                    <CardWords name={name} typeLine={typeLine} fit={false} />
                  ) : (
                    <SharpCard
                      key={`${picked.id}-${face}`}
                      low={pictureOf(picked.id, false, face)}
                      high={pictureOf(picked.id, true, face)}
                      onFailed={() => setBroken(`${picked.id}-${face}`)}
                    />
                  )}
                </span>
              </div>
              <p className="pa-db-picked-facts">
                {printingFacts(picked)} · No. {picked.number} · {picked.artist}
              </p>
              <div className="pa-db-picked-buttons">
                <button
                  type="button"
                  className="pa-btn pa-btn-main pa-db-picked-add"
                  onClick={() => onAdd(lineOf(card.name, picked))}
                >
                  {action}
                </button>
                {canFlip && (
                  <button type="button" className="pa-btn" onClick={() => setFlipped(!flipped)}>
                    Flip
                  </button>
                )}
                <button type="button" className="pa-btn" onClick={() => setTurn((turn + 90) % 360)}>
                  Rotate
                </button>
              </div>
            </div>
            <div className="pa-db-printings">
              {card.printings.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pa-db-printing${p.id === picked.id ? " pa-db-on" : ""}${p.hasPicture ? "" : " pa-db-no-picture"}`}
                  onClick={() => pick(p)}
                >
                  <span className="pa-db-printing-art">
                    {p.hasPicture ? (
                      <CardPicture
                        src={pictureOf(p.id, false)}
                        lazy
                        name={card.name}
                        typeLine={typeLine}
                      />
                    ) : (
                      <span className="pa-db-printing-none">No picture</span>
                    )}
                    {p.id === picked.id && <span className="pa-db-picked-mark">Picked</span>}
                  </span>
                  <span className="pa-db-printing-facts">
                    <b>{p.setName ?? p.set.toUpperCase()}</b>
                    {[p.released?.slice(0, 4), `No. ${p.number}`].filter(Boolean).join(" · ")}
                    <br />
                    {p.artist}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
