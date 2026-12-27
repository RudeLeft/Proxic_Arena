// Spec 0302 A2 -- a card search that cannot start, or cannot answer, says so
// to the page instead of leaving it waiting.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchClient } from "./client";
import type { WorkerAnswer, WorkerAsk } from "./protocol";
import { DEFAULT_CRITERIA } from "./types";

/** The worker, answering only what a test makes it. */
class FakeWorker {
  static made: FakeWorker;
  asked: WorkerAsk[] = [];
  onmessage: ((event: { data: WorkerAnswer }) => void) | null = null;
  onerror: ((event: unknown) => void) | null = null;
  onmessageerror: ((event: unknown) => void) | null = null;
  constructor() {
    FakeWorker.made = this;
  }
  postMessage(ask: WorkerAsk) {
    this.asked.push(ask);
  }
  answers(data: WorkerAnswer) {
    this.onmessage?.({ data });
  }
}

const READY: WorkerAnswer = {
  type: "ready",
  list: null,
  printings: 1,
  formats: [],
  bytes: 1,
  timings: { address: 0, download: 0, parse: 0, build: 0 },
};
/** What [promise] came to, or "waiting" when it is still out. */
const cameTo = (promise: Promise<unknown>) =>
  Promise.race([
    promise.catch(() => "failed"),
    new Promise((resolve) => setTimeout(() => resolve("waiting"), 20)),
  ]);

beforeEach(() => vi.stubGlobal("Worker", FakeWorker));
afterEach(() => vi.unstubAllGlobals());

describe("a card search that cannot start", () => {
  it.each(["onerror", "onmessageerror"] as const)(
    "has failed on the worker's %s",
    async (event) => {
      const opened = new SearchClient().opened();
      FakeWorker.made[event]?.({});
      expect(await cameTo(opened)).toBe("failed");
    },
  );
});

describe("a card search that cannot answer", () => {
  /** The client's next ask, answered "failed". */
  async function failing(ask: (client: SearchClient) => Promise<unknown>) {
    const client = new SearchClient();
    FakeWorker.made.answers(READY);
    const answer = ask(client);
    await vi.waitFor(() => expect(FakeWorker.made.asked.length).toBe(2));
    const { id } = FakeWorker.made.asked[1] as { id: number };
    FakeWorker.made.answers({ type: "failed", status: 0, id });
    return cameTo(answer);
  }

  it("fails a search and its results, never as none found", async () => {
    expect(await failing((c) => c.search(DEFAULT_CRITERIA))).toBe("failed");
    expect(await failing((c) => c.results(DEFAULT_CRITERIA, true, null, {}))).toBe("failed");
  });

  it("has no names, values or rows to offer", async () => {
    expect(await failing((c) => c.suggest("isl"))).toEqual([]);
    expect(await failing((c) => c.values(DEFAULT_CRITERIA, {}, "set"))).toEqual([]);
    expect(await failing((c) => c.rows(1, 0, 60))).toEqual([]);
  });

  it("still drops a search that a newer one replaced", async () => {
    const client = new SearchClient();
    FakeWorker.made.answers(READY);
    const older = client.search(DEFAULT_CRITERIA);
    await vi.waitFor(() => expect(FakeWorker.made.asked.length).toBe(2));
    void client.search(DEFAULT_CRITERIA);
    expect(await cameTo(older)).toBeNull();
  });
});
