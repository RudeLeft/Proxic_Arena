// A card's close-up in the Deck Depot — spec 0008 (owner 2026-10-24).
//
// Click a card and it opens large: the close-up (?size=full, the same
// check as the grid's copy), its name and how many copies. ← / → step
// through the deck in the order the bands show it; Esc, the close button
// or a click outside closes it. A card that turns over has Turn over,
// which shows the face Forge names as its back.

import { useEffect, useRef, useState } from "react";
import { CloseMark } from "./battlefield/CloseMark";
import { usePictureFailed } from "./battlefield/artFailures";
import { isRebalanced, REBALANCED_LINE, realName, realWords } from "./cardNames";
import { CardWords } from "./cardPicture";
import { SharpCard, closeUpOf, fetchAhead } from "./closeUp";
import type { DeckEntryView } from "./decks";

export function CardZoom({
  cards,
  index,
  onIndex,
  onClose,
  meta,
  turnOf,
}: {
  cards: DeckEntryView[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** Spec 0274 -- the Deck Builder's results say where a printing is from, not how many copies. */
  meta?: (card: DeckEntryView, index: number) => string;
  /** Spec 0292 -- how far a card starts turned (degrees: a split card lies on its side); with it comes Rotate. */
  turnOf?: (index: number) => number;
}) {
  const card = cards[index]!;
  const [turned, setTurned] = useState(false);
  const [rotated, setRotated] = useState(0);
  const dialog = useRef<HTMLDivElement | null>(null);

  const step = (by: number) => {
    setTurned(false);
    setRotated(0);
    onIndex((index + by + cards.length) % cards.length);
  };

  useEffect(() => {
    dialog.current?.focus();
    // The page behind stays where it is while the close-up is open.
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);

  // Spec 0015 — the cards either side, so a step is sharp at once.
  useEffect(() => {
    const around = [
      cards[(index + 1) % cards.length],
      cards[(index - 1 + cards.length) % cards.length],
    ];
    fetchAhead(around.flatMap((near) => (near?.artUrl ? [closeUpOf(near.artUrl)] : [])));
  }, [cards, index]);

  const back = turned && card.backArtUrl;
  const turn = (turnOf?.(index) ?? 0) + rotated;
  const art = back ? card.backArtUrl : card.artUrl;
  // Spec 0245 -- MTG Arena's rebalanced version: the real name, and a line that says so.
  const name = realName(back ? (card.backFaceName ?? card.cardName) : card.cardName);
  // Spec 0233 -- a picture that would not load: the card's words, all of them.
  // The back face's words are not kept, so a turned card says its name.
  // Spec 0274: a printing's picture from Arena's copy is not in the record.
  const [brokenArt, setBrokenArt] = useState<string | null>(null);
  const failed = usePictureFailed(art) || brokenArt === art;

  return (
    <div
      className="pa-zoom-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="pa-zoom"
        tabIndex={-1}
        ref={dialog}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
          } else if (event.key === "ArrowLeft") {
            step(-1);
          } else if (event.key === "ArrowRight") {
            step(1);
          } else if (event.key === "Tab") {
            // Focus stays in the close-up while it is open.
            const stops = [...(dialog.current?.querySelectorAll<HTMLElement>("button") ?? [])];
            const first = stops[0];
            const last = stops[stops.length - 1];
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <button type="button" className="pa-zoom-close" onClick={onClose} title="Close">
          {/* Spec 0267 item 7 (B-10): the game's close mark, as every page's. */}
          <CloseMark />
        </button>
        <div className="pa-zoom-stage">
          <button
            type="button"
            className="pa-zoom-step"
            onClick={() => step(-1)}
            title="Previous card"
          >
            <svg width="24" height="24" viewBox="0 0 22 22">
              <path d="M14 4 7 11l7 7" />
            </svg>
          </button>
          <div
            className="pa-zoom-card"
            style={{
              transform: turn
                ? `rotate(${turn}deg)${turn % 180 === 90 ? " scale(0.7165)" : ""}`
                : undefined,
            }}
          >
            {art && failed ? (
              <span className="pa-zoom-art pa-zoom-words">
                <CardWords
                  name={name}
                  typeLine={back ? null : card.typeLine}
                  rulesText={back ? null : card.rulesText && realWords(card.rulesText)}
                  fit={false}
                />
              </span>
            ) : art ? (
              // The grid's copy shows at once (it is cached); the close-up
              // takes its place once it is whole (spec 0015).
              <span className="pa-zoom-art">
                <SharpCard low={art} high={closeUpOf(art)} onFailed={() => setBrokenArt(art)} />
              </span>
            ) : (
              <span className="pa-zoom-art pa-zoom-noart">{name}</span>
            )}
          </div>
          <button type="button" className="pa-zoom-step" onClick={() => step(1)} title="Next card">
            <svg width="24" height="24" viewBox="0 0 22 22">
              <path d="m8 4 7 7-7 7" />
            </svg>
          </button>
        </div>
        <div className="pa-zoom-caption">
          <span className="pa-zoom-name">{name}</span>
          {isRebalanced(card.cardName) && (
            <span className="pa-zoom-rebalanced">{REBALANCED_LINE}</span>
          )}
          <span className="pa-zoom-meta">
            {meta
              ? meta(card, index)
              : `${card.quantity} ${card.quantity === 1 ? "copy" : "copies"} · ${index + 1} of ${cards.length}`}
          </span>
          {card.backArtUrl && (
            <button
              type="button"
              className={`pa-btn pa-btn-second pa-zoom-turn${turned ? " pa-zoom-turn-on" : ""}`}
              onClick={() => setTurned(!turned)}
            >
              Turn Over
            </button>
          )}
          {turnOf && (
            <button
              type="button"
              className="pa-btn pa-btn-second pa-zoom-turn"
              onClick={() => setRotated((rotated + 90) % 360)}
            >
              Rotate
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
