// Spec 0273 -- the page's side of the search: starts the worker, and asks it
// for searches. Each answer belongs to the newest search asked: an older one
// still on its way is dropped, so the counts on screen are never a pick behind.

import type {
  Answer,
  CardFacts,
  PagePrinting,
  Ready,
  Sort,
  WorkerAnswer,
  WorkerAsk,
} from "./protocol";
import type { ColumnKey, HeadingFilters, ValueCount } from "./columns";
import type { Context, Criteria } from "./types";

export type { Answer, CardFacts, PagePrinting, Ready, Sort };

/** The status of a search a newer one replaced. */
const REPLACED = -1;

/** A search that went wrong is an error, never "none found". */
function refuseFailed(answer: WorkerAnswer): void {
  if (answer.type === "failed" && answer.status !== REPLACED)
    throw new Error("the card search could not answer");
}

export class SearchClient {
  private readonly worker: Worker;
  private nextId = 0;
  private newestSearch = 0;
  private ready: Promise<Ready>;
  private readonly waiting = new Map<number, (answer: WorkerAnswer) => void>();

  /** Spec 0274 -- the card file arriving: bytes so far and in all. */
  onProgress: ((received: number, total: number) => void) | null = null;

  constructor() {
    this.worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    this.ready = new Promise<Ready>((resolve, reject) => {
      // Its script did not load, or it stopped before it was ready.
      this.worker.onerror = this.worker.onmessageerror = () =>
        reject(new Error("the card search could not be started"));
      this.worker.onmessage = (event: MessageEvent<WorkerAnswer>) => {
        const answer = event.data;
        if (answer.type === "ready") resolve(answer);
        else if (answer.type === "failed" && answer.id === undefined)
          reject(new Error(`the card search could not be loaded (${answer.status})`));
        else if (answer.type === "progress") this.onProgress?.(answer.received, answer.total);
        else if (answer.id !== undefined) {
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
        resolve({ type: "failed", status: REPLACED });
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
    refuseFailed(answer);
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

  /** Spec 0298 -- every filter's count at its widest: nothing picked, every language and kind. */
  async widest(): Promise<Context | null> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "widest", id });
    return answer.type === "widest" ? answer.context : null;
  }

  /** Spec 0292 -- how many cards, or printings, each of [criteria] finds. */
  async counts(criteria: Criteria[], cards: boolean): Promise<number[]> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "counts", id, criteria, cards });
    return answer.type === "counts" ? answer.counts : criteria.map(() => 0);
  }

  /**
   * Spec 0274 -- a Search: its results held in the worker, one per card or
   * every printing, in a List heading's order when [sort] names one. Answers
   * the id to read rows under, how many there are with the headings' [filters]
   * (spec 0286), and without.
   */
  async results(
    criteria: Criteria,
    cards: boolean,
    sort: Sort | null,
    filters: HeadingFilters,
  ): Promise<{ id: number; total: number; of: number }> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "results", id, criteria, cards, sort, filters });
    refuseFailed(answer);
    return answer.type === "results"
      ? { id, total: answer.total, of: answer.of }
      : { id, total: 0, of: 0 };
  }

  /** Spec 0286 -- what [column]'s filter can tick among what [criteria] find. */
  async values(
    criteria: Criteria,
    filters: HeadingFilters,
    column: ColumnKey,
  ): Promise<ValueCount[]> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "values", id, criteria, filters, column });
    return answer.type === "values" ? answer.values : [];
  }

  /** Rows [offset] to [offset + limit] of the results held under [results]. */
  async rows(results: number, offset: number, limit: number): Promise<PagePrinting[]> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "rows", id, results, offset, limit });
    return answer.type === "rows" ? answer.rows : [];
  }

  /** Spec 0277 -- each name's card file facts, for the deck stats (null: not in the file). */
  async facts(names: string[]): Promise<(CardFacts | null)[]> {
    await this.ready;
    const id = ++this.nextId;
    const answer = await this.ask(id, { type: "facts", id, names });
    return answer.type === "facts" ? answer.facts : names.map(() => null);
  }

  private ask(id: number, ask: WorkerAsk): Promise<WorkerAnswer> {
    return new Promise<WorkerAnswer>((resolve) => {
      this.waiting.set(id, resolve);
      this.send(ask);
    });
  }

  close(): void {
    this.worker.terminate();
  }
}
