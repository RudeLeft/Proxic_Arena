// Spec 0302 -- the search worker over the test card file, asked as the page
// asks it.

import { beforeAll, describe, expect, it, vi } from "vitest";
import type { WorkerAnswer, WorkerAsk } from "./protocol";
import { searchFile } from "./testdata";
import { DEFAULT_CRITERIA } from "./types";

const answers: WorkerAnswer[] = [];
const scope = {
  onmessage: null as ((event: { data: WorkerAsk }) => void) | null,
  postMessage: (answer: WorkerAnswer) => answers.push(answer),
};

/** The worker's answer to [ask]. */
async function answerTo(ask: Exclude<WorkerAsk, { type: "open" }>): Promise<WorkerAnswer> {
  scope.onmessage!({ data: ask });
  return vi.waitFor(() => {
    const answer = answers.find((a) => "id" in a && a.id === ask.id);
    if (!answer) throw new Error("no answer yet");
    return answer;
  });
}

beforeAll(async () => {
  vi.stubGlobal("self", scope);
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve(
      new Response(
        JSON.stringify(
          url === "/api/cards/search" ? { file: "/file", bytes: 1, unpacked: 1 } : searchFile,
        ),
      ),
    ),
  );
  await import("./worker");
  scope.onmessage!({ data: { type: "open" } });
  await vi.waitFor(() => expect(answers.at(-1)!.type).toBe("ready"), 10_000);
});

describe("a search", () => {
  it("has the same total with and without a page, in cards and in printings", async () => {
    let id = 100;
    for (const cards of [true, false]) {
      const ask = { type: "search", criteria: DEFAULT_CRITERIA, cards, offset: 0 } as const;
      const counted = await answerTo({ ...ask, id: ++id, limit: 0 });
      const page = await answerTo({ ...ask, id: ++id, limit: 5 });
      const results = await answerTo({
        type: "results",
        id: ++id,
        criteria: DEFAULT_CRITERIA,
        cards,
        sort: null,
        filters: {},
      });
      if (counted.type !== "answer" || page.type !== "answer" || results.type !== "results")
        throw new Error("not answered");
      expect(counted.page).toEqual([]);
      expect(page.page.length).toBe(5);
      expect([counted.total, page.total]).toEqual([results.total, results.total]);
    }
  });

  it("keeps what a heading's filter keeps, and its values leave that heading out", async () => {
    const filters = { rarity: { kind: "values" as const, values: ["rare"] } };
    const kept = await answerTo({
      type: "results",
      id: 200,
      criteria: DEFAULT_CRITERIA,
      filters,
      cards: false,
      sort: null,
    });
    const values = await answerTo({
      type: "values",
      id: 201,
      criteria: DEFAULT_CRITERIA,
      filters,
      column: "rarity",
    });
    if (kept.type !== "results" || values.type !== "values") throw new Error("not answered");
    expect(kept.total).toBeLessThan(kept.of);
    expect(values.values.find((v) => v.value === "rare")!.count).toBe(kept.total);
    expect(values.values.reduce((sum, v) => sum + v.count, 0)).toBe(kept.of);
  });
});

describe("an ask the worker cannot work out", () => {
  const broken = { ...DEFAULT_CRITERIA, cardTypes: null as unknown as string[] };

  it("is answered as failed, and the next one is answered", async () => {
    expect(await answerTo({ type: "counts", id: 1, criteria: [broken], cards: true })).toEqual({
      type: "failed",
      status: 0,
      id: 1,
    });
    expect(
      await answerTo({ type: "counts", id: 2, criteria: [DEFAULT_CRITERIA], cards: true }),
    ).toMatchObject({ type: "counts" });
  });

  it("is so for a search, which waits for the newest", async () => {
    const ask = {
      type: "search",
      id: 3,
      criteria: broken,
      cards: true,
      offset: 0,
      limit: 0,
    } as const;
    expect(await answerTo(ask)).toMatchObject({ type: "failed", id: 3 });
  });
});
