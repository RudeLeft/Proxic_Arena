/// <reference lib="webworker" />
// Spec 0273 -- the search's background worker: it downloads the search file
// (GET /api/cards/search names the current one; the browser keeps it until
// the next card list update), builds the index, and answers every search,
// count and suggestion off the page's thread. A search that a newer one
// replaces before it starts is never run: only the latest is answered.

import { CONTENT_KEYS } from "./choices";
import { SearchIndex } from "./engine";
import { DEFAULT_CRITERIA, SEARCH_FILE_FORMAT, type PagePrinting, type SearchFile } from "./types";
import { countValues, passing } from "./columns";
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
    const {
      file: address,
      bytes,
      unpacked,
    } = (await where.json()) as { file: string; bytes: number; unpacked: number };
    const asked = performance.now();
    const response = await fetch(address, { credentials: "same-origin" });
    if (!response.ok || !response.body) {
      post({ type: "failed", status: response.status });
      return;
    }
    const text = await readAll(response.body, (arrived) =>
      // Spec 0274 -- how much has arrived, in the gzipped bytes the page names.
      post({
        type: "progress",
        received: unpacked > 0 ? Math.round((arrived / unpacked) * bytes) : 0,
        total: bytes,
      }),
    );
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
      formats: index.formats,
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

/** The file's text, telling [arrived] the bytes read so far (at most every 100 ms). */
async function readAll(
  body: ReadableStream<Uint8Array>,
  arrived: (bytes: number) => void,
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const parts: string[] = [];
  let read = 0;
  let told = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    read += value.byteLength;
    parts.push(decoder.decode(value, { stream: true }));
    const now = performance.now();
    if (now - told >= 100) {
      told = now;
      arrived(read);
    }
  }
  parts.push(decoder.decode());
  return parts.join("");
}

/** Spec 0274 -- the last Search's results, read a stretch at a time. */
let held: { id: number; results: Int32Array } | null = null;

/** Answers [ask] by [work]; one that goes wrong is answered as failed, so nothing waits for ever. */
function answering(ask: WorkerAsk, work: () => void): void {
  try {
    work();
  } catch {
    post({ type: "failed", status: 0, ...("id" in ask ? { id: ask.id } : {}) });
  }
}

function answerLatest(): void {
  scheduled = false;
  const ask = latest;
  latest = null;
  if (ask !== null) answering(ask, () => search(ask));
}

function search(ask: Extract<WorkerAsk, { type: "search" }>): void {
  if (index === null) return;
  const started = performance.now();
  const context = index.context(ask.criteria, ask.cards);
  const vocabulary = index.vocabulary(ask.criteria);
  const page: PagePrinting[] = [];
  if (ask.limit > 0) {
    const results = index.results(ask.criteria, ask.cards);
    for (let k = ask.offset; k < Math.min(results.length, ask.offset + ask.limit); k += 1)
      page.push(index.printing(results[k]!));
  }
  post({
    type: "answer",
    id: ask.id,
    context,
    vocabulary,
    total: ask.cards ? context.cardCount : context.resultCount,
    page,
    ms: performance.now() - started,
  });
}

self.onmessage = (event: MessageEvent<WorkerAsk>) => {
  answering(event.data, () => answer(event.data));
};

function answer(ask: WorkerAsk): void {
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
  } else if (ask.type === "widest" && index !== null) {
    const everything = { ...DEFAULT_CRITERIA, lang: "", contentTypes: [...CONTENT_KEYS] };
    post({ type: "widest", id: ask.id, context: index.context(everything) });
  } else if (ask.type === "counts" && index !== null) {
    const counts = ask.criteria.map((q) => index!.count(q, ask.cards));
    post({ type: "counts", id: ask.id, counts });
  } else if (ask.type === "results" && index !== null) {
    const all = index.results(ask.criteria, ask.cards);
    let found = all;
    if (Object.keys(ask.filters).length > 0) {
      // By printing, then one per card: a card shows by the printing that passes.
      const printings = ask.cards ? index.results(ask.criteria) : all;
      const keeps = passing(ask.filters);
      found = printings.filter((p) => keeps(index!.printing(p)));
      if (ask.cards) found = index.onePerCard(found);
    }
    const results = ask.sort ? index.sorted(found, ask.sort.column, ask.sort.descending) : found;
    held = { id: ask.id, results };
    post({ type: "results", id: ask.id, total: results.length, of: all.length });
  } else if (ask.type === "values" && index !== null) {
    const rows: PagePrinting[] = [];
    const keeps = passing(ask.filters, ask.column);
    for (const p of index.results(ask.criteria)) {
      const row = index.printing(p);
      if (keeps(row)) rows.push(row);
    }
    post({ type: "values", id: ask.id, values: countValues(rows, ask.column) });
  } else if (ask.type === "rows" && index !== null) {
    const rows: PagePrinting[] = [];
    if (held?.id === ask.results)
      for (let k = ask.offset; k < Math.min(held.results.length, ask.offset + ask.limit); k += 1)
        rows.push(index.printing(held.results[k]!));
    post({ type: "rows", id: ask.id, rows });
  } else if (ask.type === "facts" && index !== null) {
    post({ type: "facts", id: ask.id, facts: index.facts(ask.names) });
  }
}
