// Spec 0274 (Phase 13 step 5, Decision 150 Q5 B) -- a card's printings for
// the Deck Builder's printings window, and which one is picked.
//
// UI-free. GET /api/cards/printings names every printing of a card, newest
// first (server cards/CardLookup.kt). The printing a card gets when added
// without choosing (the result's + and the window's first pick) is the
// newest English paper printing that has a picture (Decision 141 Q2): the
// same order as the server's own default (deck/BuilderCards.kt
// defaultPrinting).

import { apiFetch } from "./auth";
import type { WorkingLine } from "./workingDecks";

export interface WindowPrinting {
  id: string;
  set: string;
  setName: string | null;
  number: string;
  released: string | null;
  artist: string;
  lang: string;
  paper: boolean;
  /** Scryfall gives it a picture (Decision 141: a printing without one is greyed). */
  hasPicture: boolean;
  /** Its second face has its own picture: Flip shows it. */
  backFace: boolean;
  layout: string | null;
}

export interface CardPrintings {
  name: string;
  /** Newest first. */
  printings: WindowPrinting[];
}

/** Every printing of the card named exactly [name]; null when none or the server did not answer. */
export async function printingsOf(
  name: string,
  fetchFn: typeof fetch = fetch,
): Promise<CardPrintings | null> {
  try {
    const response = await apiFetch(
      `/api/cards/printings?name=${encodeURIComponent(name)}`,
      {},
      fetchFn,
    );
    return response.ok ? ((await response.json()) as CardPrintings) : null;
  } catch {
    return null;
  }
}

const binary = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Decision 141 Q2 -- the newest English paper printing that has a picture
 * (English first, then newest, then set and number); null when no paper
 * printing has a picture.
 */
export function defaultPrinting(printings: readonly WindowPrinting[]): WindowPrinting | null {
  const usable = printings.filter((p) => p.paper && p.hasPicture);
  usable.sort(
    (a, b) =>
      Number(b.lang === "en") - Number(a.lang === "en") ||
      // Newest first; a printing with no date last.
      binary(b.released ?? "", a.released ?? "") ||
      binary(a.set, b.set) ||
      binary(a.number, b.number),
  );
  return usable[0] ?? null;
}

/**
 * The window's first pick: the printing a List row named, else the one a
 * quick add would take, else the newest.
 */
export function firstPick(
  printings: readonly WindowPrinting[],
  wanted: string | null,
): WindowPrinting | null {
  return (
    printings.find((p) => p.id === wanted) ?? defaultPrinting(printings) ?? printings[0] ?? null
  );
}

/** The deck line one copy of [printing] makes. */
export function lineOf(name: string, printing: WindowPrinting): WorkingLine {
  return {
    quantity: 1,
    cardName: name,
    setCode: printing.set.toUpperCase(),
    collectorNumber: printing.number,
  };
}

/** "Eternal Masters · 2016 · No. 138": where a printing is from. */
export function printingFacts(printing: WindowPrinting): string {
  return [printing.setName ?? printing.set.toUpperCase(), printing.released?.slice(0, 4)]
    .filter(Boolean)
    .join(" · ");
}

/**
 * How far a card's picture starts turned (degrees): a split card and a battle
 * are printed sideways, so they turn by themselves; an aftermath card's halves
 * read both ways, so it stays upright.
 */
export function startTurn(layout: string | null, typeLine: string, rules: string): number {
  if (layout === "split" && !/\baftermath\b/i.test(rules)) return 90;
  if (/\bBattle\b/.test(typeLine)) return 90;
  return 0;
}

/** A printing's picture: its table copy, or its close-up ([full]), of face [face]. */
export function pictureOf(id: string, full: boolean, face = 0): string {
  const query = [face > 0 ? `face=${face}` : "", full ? "size=full" : ""].filter(Boolean).join("&");
  return `/api/card-pictures/${id}${query ? `?${query}` : ""}`;
}
