// Spec 0273 -- what the page and the search worker say to each other.
// Spec 0274 adds the download's progress and the Deck Builder page's results:
// held in the worker after Search, and read a stretch at a time as the page
// scrolls (only what is on screen is drawn).

import type { ColumnKey, HeadingFilters, ValueCount } from "./columns";
import type { CardFacts, PagePrinting } from "./engine";
import type { Context, Criteria, Vocabulary } from "./types";

export type { CardFacts, PagePrinting };

export interface Sort {
  column: ColumnKey;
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
  /** Spec 0298 -- every filter's count with nothing picked, in every language and kind. */
  | { type: "widest"; id: number }
  /** Spec 0292 -- how many cards, or printings, each of these searches finds. */
  | { type: "counts"; id: number; criteria: Criteria[]; cards: boolean }
  | {
      type: "results";
      id: number;
      criteria: Criteria;
      cards: boolean;
      sort: Sort | null;
      /** Spec 0286 -- the headings' filters, over what the criteria find. */
      filters: HeadingFilters;
    }
  /** Spec 0286 -- what a heading's filter can tick, with the other headings' filters on. */
  | { type: "values"; id: number; criteria: Criteria; filters: HeadingFilters; column: ColumnKey }
  | { type: "rows"; id: number; results: number; offset: number; limit: number }
  /** Spec 0277 -- the deck stats: each name's facts from the card file. */
  | { type: "facts"; id: number; names: string[] };

export interface Ready {
  type: "ready";
  list: string | null;
  printings: number;
  /** Spec 0287 -- [key, name] of every format, for a deck's own. */
  formats: [string, string][];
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
  | { type: "counts"; id: number; counts: number[] }
  | { type: "widest"; id: number; context: Context }
  /** The card file could not be loaded; with an [id], that ask could not be worked out. */
  | { type: "failed"; status: number; id?: number }
  /** The card file arriving: bytes so far, of [total] (the gzipped size, as the server sends it). */
  | { type: "progress"; received: number; total: number }
  /** A Search's results are held under its [id] (a newer Search replaces them). */
  /** [of]: how many there are without the headings' filters. */
  | { type: "results"; id: number; total: number; of: number }
  | { type: "values"; id: number; values: ValueCount[] }
  | { type: "rows"; id: number; rows: PagePrinting[] }
  | { type: "facts"; id: number; facts: (CardFacts | null)[] };
