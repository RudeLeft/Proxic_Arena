// The open deck's cards in Deck Depot: their sections, size and close-up
// (spec 0008), and the tokens the deck brought.

import { useState } from "react";
import {
  bandsOf,
  SIDEBOARD_BAND,
  type CardBand,
  type DeckDetail,
  type DeckEntryView,
} from "./decks";
import { CardZoom } from "../cards/CardZoom";
import { realName, realWords } from "../cards/cardNames";
import { CardPicture } from "../cards/cardPicture";

type CardSize = "small" | "medium" | "large";
const SIZES: { value: CardSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];
const SIZE_KEY = "proxic.depot.cardSize";

/**
 * The size this computer chose; Large when none, or when storage cannot be
 * read (spec 0145 (2); Medium before it).
 */
export function savedSize(): CardSize {
  try {
    const saved = window.localStorage.getItem(SIZE_KEY);
    return saved === "small" || saved === "medium" ? saved : "large";
  } catch {
    return "large";
  }
}

/** Spec 0137 (canvas 3) — creatures first, then spells, then lands. */
const SHOWN_ORDER = ["Creatures", "Spells", "Lands"];

/** The sections in the order the page shows them; any other band (not sorted yet) last. */
export function shownBands(entries: DeckEntryView[]): CardBand[] {
  const rank = (band: CardBand) => {
    // Spec 0215 -- the sideboard last, after anything not sorted yet.
    if (band.label === SIDEBOARD_BAND) return SHOWN_ORDER.length + 1;
    const at = SHOWN_ORDER.indexOf(band.label);
    return at === -1 ? SHOWN_ORDER.length : at;
  };
  return [...bandsOf(entries)].sort((a, b) => rank(a) - rank(b));
}

/** §2.87 and Amendment 10 — the cards, in sections as Forge sorted them; click one to zoom. */
export function CardsPanel({ detail, bands }: { detail: DeckDetail; bands: CardBand[] }) {
  const [size, setSize] = useState<CardSize>(savedSize);
  const [zoomed, setZoomed] = useState<number | null>(null);
  // The close-up steps through the deck in the order the sections show it.
  const order: DeckEntryView[] = bands.flatMap((band) => band.entries);

  const choose = (next: CardSize) => {
    setSize(next);
    try {
      window.localStorage.setItem(SIZE_KEY, next);
    } catch {
      // A private window: the choice lasts until the page closes.
    }
  };

  const close = () => {
    const at = zoomed;
    setZoomed(null);
    // Back to the card it was opened from, not the top of the page.
    if (at !== null) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>(`[data-zoom-index="${at}"]`)?.focus(),
      );
    }
  };

  return (
    <section className="pa-section pa-panel">
      <div className="pa-panel-head">
        <h2 className="pa-panel-title">Cards</h2>
        <div className="pa-panel-actions">
          <div className="pa-size-switch">
            {SIZES.map((option) => (
              <button
                key={option.value}
                type="button"
                className={`pa-choice${size === option.value ? " pa-choice-on" : ""}`}
                onClick={() => choose(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {bands.map((band) => (
        <div key={band.label}>
          <div className="pa-band-head">
            <span className="pa-band-title">{band.label}</span>
            <span className="pa-band-count">{band.count}</span>
          </div>
          {band.label === SIDEBOARD_BAND && (
            <p className="pa-band-note">
              Cards outside the game, for the cards in this deck that use them. Not part of the
              deck&apos;s count.
            </p>
          )}
          <div className="pa-card-grid" data-size={size}>
            {band.entries.map((entry) => {
              const index = order.indexOf(entry);
              return (
                <figure key={entry.lineNumber} className="pa-card">
                  <button
                    type="button"
                    className={`pa-card-art${entry.notPlayable ? " pa-card-art-not-playable" : ""}`}
                    data-zoom-index={index}
                    onClick={() => setZoomed(index)}
                  >
                    {entry.artUrl ? (
                      // Spec 0233 -- its words when the picture fails to load.
                      <CardPicture
                        src={entry.artUrl}
                        lazy
                        name={realName(entry.cardName)}
                        typeLine={entry.typeLine}
                        rulesText={entry.rulesText && realWords(entry.rulesText)}
                      />
                    ) : (
                      <span className="pa-card-noart">No Art</span>
                    )}
                  </button>
                  {/* The copy count on a gold-ringed coin over the corner
                      (spec 0137); outside the picture's clipped box. */}
                  <span className="pa-card-qty">{entry.quantity}</span>
                  {/* Spec 0265 (Decision 132 Q3 A) -- not on the picture: the name line's end, in red. */}
                  <figcaption>
                    {realName(entry.cardName)}
                    {entry.notPlayable && (
                      <span className="pa-card-not-playable">Not playable yet</span>
                    )}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
      ))}
      <TokensBand detail={detail} size={size} />
      {zoomed !== null && order[zoomed] && (
        <CardZoom cards={order} index={zoomed} onIndex={setZoomed} onClose={close} />
      )}
    </section>
  );
}

/**
 * Spec 0022 — the token pictures the deck brought: shown in play when a
 * token of that name arrives, never counted with the cards.
 */
function TokensBand({ detail, size }: { detail: DeckDetail; size: CardSize }) {
  const tokens = detail.tokens ?? [];
  if (tokens.length === 0) return null;
  return (
    <div>
      <div className="pa-band-head">
        <span className="pa-band-title">Tokens</span>
        <span className="pa-band-count">{tokens.length}</span>
      </div>
      <p className="pa-band-note">
        Pictures for tokens in play, not part of the deck. A token without one still plays.
      </p>
      <div className="pa-card-grid" data-size={size}>
        {tokens.map((token, index) => (
          <figure key={`${token.name}-${index}`} className="pa-card">
            <div className="pa-card-art pa-token-art">
              {token.artUrl ? (
                // Spec 0233 -- a token's name (Arena keeps no words for one) when its picture fails.
                <CardPicture src={token.artUrl} lazy name={token.name} typeLine="Token" />
              ) : (
                <span className="pa-card-noart">No art</span>
              )}
            </div>
            <figcaption>{token.name}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
