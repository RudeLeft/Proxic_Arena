/// <reference lib="webworker" />
// Spec 0273 -- the search's background worker: it downloads the search file
// (GET /api/cards/search names the current one; the browser keeps it until
// the next card list update), builds the index, and answers every search,
// count and suggestion off the page's thread. A search that a newer one
// replaces before it starts is never run: only the latest is answered.

import { SearchIndex } from "./engine";
import { SEARCH_FILE_FORMAT, type SearchFile } from "./types";
import type { WorkerAnswer, WorkerAsk } from "./protocol";

declare const self: DedicatedWorkerGlobalScope;

let index: SearchIndex | null = null;
let latest: Extract<WorkerAsk, { type: "search" }> | null = null;
let scheduled = false;

function post(answer: WorkerAnswer): void {
  self.postMessage(answer);
}

async function open(): Promise<void> {
  const started = performance.now();
  try {
    const where = await fetch("/api/cards/search", { credentials: "same-origin" });
    if (!where.ok) {
      post({ type: "failed", status: where.status });
      return;
    }
    const { file: address, bytes } = (await where.json()) as { file: string; bytes: number };
    const asked = performance.now();
    const response = await fetch(address, { credentials: "same-origin" });
    if (!response.ok) {
      post({ type: "failed", status: response.status });
      return;
    }
    const text = await response.text();
    const downloaded = performance.now();
    const file = JSON.parse(text) as SearchFile;
    if (file.format !== SEARCH_FILE_FORMAT) {
      post({ type: "failed", status: 0 });
      return;
    }
    const parsed = performance.now();
    index = new SearchIndex(file);
    const built = performance.now();
    post({
      type: "ready",
      list: file.list,
      printings: index.n,
      bytes,
      timings: {
        address: asked - started,
        download: downloaded - asked,
        parse: parsed - downloaded,
        build: built - parsed,
      },
    });
  } catch {
    post({ type: "failed", status: 0 });
  }
}

function answerLatest(): void {
  scheduled = false;
  const ask = latest;
  latest = null;
  if (ask === null || index === null) return;
  const started = performance.now();
  const context = index.context(ask.criteria);
  const vocabulary = index.vocabulary(ask.criteria);
  const results = index.results(ask.criteria, ask.cards);
  const page: ReturnType<SearchIndex["printing"]>[] = [];
  for (let k = ask.offset; k < Math.min(results.length, ask.offset + ask.limit); k += 1)
    page.push(index.printing(results[k]!));
  post({
    type: "answer",
    id: ask.id,
    context,
    vocabulary,
    total: results.length,
    page,
    ms: performance.now() - started,
  });
}

self.onmessage = (event: MessageEvent<WorkerAsk>) => {
  const ask = event.data;
  if (ask.type === "open") {
    void open();
  } else if (ask.type === "search") {
    latest = ask;
    // Answer after the messages already waiting are read, so only the newest search runs.
    if (!scheduled) {
      scheduled = true;
      setTimeout(answerLatest, 0);
    }
  } else if (ask.type === "suggest" && index !== null) {
    post({ type: "suggestions", id: ask.id, names: index.suggestions(ask.text) });
  }
};
