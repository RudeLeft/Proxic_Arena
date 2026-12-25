// The card-size slider's sums -- spec 0285 (Phase 13 step 12, Decision 162,
// Canvas 85): how many cards stand in a row of the Deck Builder's Pictures
// view, eight to two, and where each one is. Kept apart from the page so the
// places can be checked without one.

/** The slider's ends and where it starts. */
export const MOST = 8;
export const FEWEST = 2;
export const USUAL = 5;

/** Between two cards, and at the column's sides (Canvas 77 q2 A). */
const GAP = 16;
const SIDE = 22;
/** The space under a card for its name, and above the first row. */
const CAPTION = 42;
const TOP = 14;

export interface Places {
  perRow: number;
  tileW: number;
  tileH: number;
  rowH: number;
  left: (i: number) => number;
  top: (i: number) => number;
  /** The height of [total] cards. */
  height: (total: number) => number;
}

/** Where the cards go in a column [width] wide: always from edge to edge. */
export function placesOf(perRow: number, width: number): Places {
  const tileW = Math.max(60, (width - 2 * SIDE - (perRow - 1) * GAP) / perRow);
  const tileH = (tileW * 680) / 488;
  const rowH = tileH + CAPTION;
  return {
    perRow,
    tileW,
    tileH,
    rowH,
    left: (i) => SIDE + (i % perRow) * (tileW + GAP),
    top: (i) => TOP + Math.floor(i / perRow) * rowH,
    height: (total) => TOP + Math.ceil(total / perRow) * rowH,
  };
}

/** The first card of the top row in sight, scrolled to [scrolled]. */
export const firstInSight = (places: Places, scrolled: number) =>
  Math.max(0, Math.round((scrolled - TOP) / places.rowH)) * places.perRow;

/** How far to scroll so that card's row is the top one, in a view [view] high. */
export const scrollTo = (places: Places, card: number, total: number, view: number) =>
  Math.max(0, Math.min(places.top(card) - TOP, places.height(total) - view));

const KEY = "proxic.deckBuilder.cardsInARow";

export function savedPerRow(): number {
  try {
    const saved = Number(window.localStorage.getItem(KEY));
    if (Number.isInteger(saved) && saved >= FEWEST && saved <= MOST) return saved;
  } catch {
    // A private window: the usual size.
  }
  return USUAL;
}

export function savePerRow(perRow: number) {
  try {
    window.localStorage.setItem(KEY, String(perRow));
  } catch {
    // A private window: the choice lasts until the page closes.
  }
}
