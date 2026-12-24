// Spec 0273 -- what the page and the search worker say to each other.

import type { Context, Criteria, Vocabulary } from "./types";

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
  | { type: "suggest"; id: number; text: string };

export interface PagePrinting {
  id: string;
  name: string;
  set: string;
  number: string;
  playable: boolean;
}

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
  | { type: "failed"; status: number };
