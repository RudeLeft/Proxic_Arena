// Spec 0273 -- what the page and the search worker say to each other.
// Spec 0274 adds the download's progress and the Deck Builder page's results:
// held in the worker after Search, and read a stretch at a time as the page
// scrolls (only what is on screen is drawn).

import type { CardFacts, PagePrinting, SortColumn } from "./engine";
import type { Context, Criteria, Vocabulary } from "./types";

export type { CardFacts, PagePrinting, SortColumn };

export interface Sort {
  column: SortColumn;
  descending: boolean;
}

export type WorkerAsk =
  | { type: "open" }
  | {
      type: "search";
      id: number;
      criteria: Criteria;
      cards: boolean;
      offset: number;
      limit: number;
    }
  | { type: "suggest"; id: number; text: string }
  | { type: "results"; id: number; criteria: Criteria; cards: boolean; sort: Sort | null }
  | { type: "rows"; id: number; results: number; offset: number; limit: number }
  /** Spec 0277 -- the deck stats: each name's facts from the card file. */
  | { type: "facts"; id: number; names: string[] };

export interface Ready {
  type: "ready";
  list: string | null;
  printings: number;
  bytes: number;
  /** Milliseconds: asking where the file is, downloading it, reading it, building the index. */
  timings: { address: number; download: number; parse: number; build: number };
}

export interface Answer {
  type: "answer";
  id: number;
  context: Context;
  vocabulary: Vocabulary;
  total: number;
  page: PagePrinting[];
  /** Milliseconds the worker took. */
  ms: number;
}

export type WorkerAnswer =
  | Ready
  | Answer
  | { type: "suggestions"; id: number; names: string[] }
  | { type: "failed"; status: number }
  /** The card file arriving: bytes so far, of [total] (the gzipped size, as the server sends it). */
  | { type: "progress"; received: number; total: number }
  /** A Search's results are held under its [id] (a newer Search replaces them). */
  | { type: "results"; id: number; total: number }
  | { type: "rows"; id: number; rows: PagePrinting[] }
  | { type: "facts"; id: number; facts: (CardFacts | null)[] };
