// Spec 0273 -- the page's side of the search: starts the worker, and asks it
// for searches. Each answer belongs to the newest search asked: an older one
// still on its way is dropped, so the counts on screen are never a pick behind.

import type { Answer, PagePrinting, Ready, WorkerAnswer, WorkerAsk } from "./protocol";
import type { Criteria } from "./types";

export type { Answer, PagePrinting, Ready };

export class SearchClient {
  private readonly worker: Worker;
  private nextId = 0;
  private newestSearch = 0;
  private ready: Promise<Ready>;
  private readonly waiting = new Map<number, (answer: WorkerAnswer) => void>();

  constructor() {
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.ready = new Promise<Ready>((resolve, reject) => {
      this.worker.onmessage = (event: MessageEvent<WorkerAnswer>) => {
        const answer = event.data;
        if (answer.type === "ready") resolve(answer);
        else if (answer.type === "failed")
          reject(new Error(`the card search could not be loaded (${answer.status})`));
        else {
          this.waiting.get(answer.id)?.(answer);
          this.waiting.delete(answer.id);
        }
      };
    });
    this.send({ type: "open" });
  }

  private send(ask: WorkerAsk): void {
    this.worker.postMessage(ask);
  }

  /** Resolves when the filters can answer. */
  opened(): Promise<Ready> {
    return this.ready;
  }

  /** The counts, word lists and one page of results; null when a newer search replaced it. */
  async search(
    criteria: Criteria,
    options: { cards?: boolean; offset?: number; limit?: number } = {},
  ): Promise<Answer | null> {
    await this.ready;
    const id = ++this.nextId;
    this.newestSearch = id;
    // A search the worker skips for a newer one is answered by that one, so drop older waits now.
    for (const [waitingId, resolve] of this.waiting) {
      if (waitingId < id && this.isSearch.has(waitingId)) {
        resolve({ type: "failed", status: -1 });
        this.waiting.delete(waitingId);
      }
    }
    this.isSearch.add(id);
    const answer = await new Promise<WorkerAnswer>((resolve) => {
      this.waiting.set(id, resolve);
      this.send({
        type: "search",
        id,
        criteria,
        cards: options.cards ?? false,
        offset: options.offset ?? 0,
        limit: options.limit ?? 100,
      });
    });
    this.isSearch.delete(id);
    return answer.type === "answer" && id === this.newestSearch ? answer : null;
  }

  private readonly isSearch = new Set<number>();

  /** Card Name suggestions for what is typed. */
  async suggest(text: string): Promise<string[]> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await new Promise<WorkerAnswer>((resolve) => {
      this.waiting.set(id, resolve);
      this.send({ type: "suggest", id, text });
    });
    return answer.type === "suggestions" ? answer.names : [];
  }

  close(): void {
    this.worker.terminate();
  }
}
