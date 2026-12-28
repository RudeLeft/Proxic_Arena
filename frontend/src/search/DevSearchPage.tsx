// /dev/search -- the card search's measuring page: opens the card search the way
// the Deck Builder page does (worker, search file, index), then makes a
// fixed run of picks and times each one until every count is back.
// Results on screen and on `window.__search` for tools/measure/search.spec.ts.
//
//   ?inPage=1   also builds the index on the page's own thread, so the
//               measuring spec can read the memory it holds (a worker's
//               memory is not visible to it).
//
// Not linked from anywhere, administrators only, and labelled: not a game.

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { SearchClient } from "./client";
import { SearchIndex } from "./engine";
import { DEFAULT_CRITERIA, type Criteria, type SearchFile } from "./types";

interface Pick {
  label: string;
  /** Page to answer: from asking to every count back. */
  ms: number;
  /** Of which the worker's own work. */
  workerMs: number;
  results: number;
}

interface Measured {
  printings: number;
  bytes: number;
  timings: Record<string, number>;
  /** From the page's start (navigation) to the filters' first counts. */
  readyFromStart: number;
  /** From this page asking to the filters' first counts. */
  readyFromOpen: number;
  picks: Pick[];
  inPage?: { buildMs: number };
  error?: string;
}

declare global {
  interface Window {
    __search?: Measured;
    __searchIndex?: SearchIndex;
  }
}

/** A deck builder's run of picks, each on top of the last (then a few taken back). */
const PICKS: [string, (q: Criteria) => Criteria][] = [
  ["Colour: Green", (q) => ({ ...q, colors: ["G"] })],
  ["Card type: Creature", (q) => ({ ...q, cardTypes: ["Creature"] })],
  ["Subtype: Elf", (q) => ({ ...q, subtypes: ["Elf"] })],
  ["Mana value 1 to 3", (q) => ({ ...q, cmcMin: 1, cmcMax: 3 })],
  ["Rarity: rare", (q) => ({ ...q, rarities: ["rare"] })],
  ["Rules text: draw", (q) => ({ ...q, text: ["draw"] })],
  ["Card name: elf", (q) => ({ ...q, name: "elf" })],
  ["Mechanic: Flying, None", (q) => ({ ...q, keywords: ["Flying"], keywordMode: "none" })],
  ["Mana symbols: G, at least 2", (q) => ({ ...q, pips: ["G"], pipMin: 2 })],
  ["Only cards Arena can play", (q) => ({ ...q, onlyPlayable: true })],
  ["All languages", (q) => ({ ...q, lang: "" })],
  ["Take back the name", (q) => ({ ...q, name: "" })],
  ["Take back the rules text", (q) => ({ ...q, text: [] })],
  ["Colours: Green or Black (within)", (q) => ({ ...q, colors: ["G", "B"] })],
  ["Released 2010 to 2020", (q) => ({ ...q, releasedFrom: 2010, releasedTo: 2020 })],
  ["Clear every filter", () => DEFAULT_CRITERIA],
  ["Card type: Instant", (q) => ({ ...q, cardTypes: ["Instant"] })],
  ["Rules text: counter target spell", (q) => ({ ...q, text: ['"counter target spell"'] })],
];

export default function DevSearchPage() {
  const [params] = useSearchParams();
  const inPage = params.get("inPage") === "1";
  const [measured, setMeasured] = useState<Measured | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const client = new SearchClient();
    const run = async () => {
      const opened = performance.now();
      const ready = await client.opened();
      const first = await client.search(DEFAULT_CRITERIA);
      if (first === null || cancelled) return;
      const readyAt = performance.now();
      const picks: Pick[] = [];
      let q = DEFAULT_CRITERIA;
      for (const [label, change] of PICKS) {
        q = change(q);
        const asked = performance.now();
        const answer = await client.search(q);
        if (answer === null || cancelled) return;
        picks.push({
          label,
          ms: performance.now() - asked,
          workerMs: answer.ms,
          results: answer.total,
        });
      }
      const result: Measured = {
        printings: ready.printings,
        bytes: ready.bytes,
        timings: ready.timings,
        readyFromStart: readyAt,
        readyFromOpen: readyAt - opened,
        picks,
      };
      if (inPage) {
        const where = (await (await fetch("/api/cards/search")).json()) as { file: string };
        const file = (await (await fetch(where.file)).json()) as SearchFile;
        const started = performance.now();
        window.__searchIndex = new SearchIndex(file);
        result.inPage = { buildMs: performance.now() - started };
      }
      window.__search = result;
      setMeasured(result);
    };
    run().catch((e: unknown) => {
      const message = e instanceof Error ? e.message : String(e);
      window.__search = {
        printings: 0,
        bytes: 0,
        timings: {},
        readyFromStart: 0,
        readyFromOpen: 0,
        picks: [],
        error: message,
      };
      setError(message);
    });
    return () => {
      cancelled = true;
      client.close();
    };
  }, [inPage]);

  const ms = (n: number) => `${n.toFixed(1)} ms`;
  return (
    <main style={{ padding: 24, fontFamily: "monospace" }}>
      <h1>Card search: measuring page (not a game)</h1>
      {error && <p>Could not open the card search: {error}</p>}
      {!measured && !error && <p>Opening the card search…</p>}
      {measured && (
        <>
          <p>
            {measured.printings} printings, file {(measured.bytes / 1024).toFixed(0)} KB. Filters
            ready {ms(measured.readyFromStart)} after the page started ({ms(measured.readyFromOpen)}{" "}
            after asking).
          </p>
          <p>
            Asking {ms(measured.timings.address ?? 0)}, download{" "}
            {ms(measured.timings.download ?? 0)}, reading {ms(measured.timings.parse ?? 0)}, index{" "}
            {ms(measured.timings.build ?? 0)}.
          </p>
          <table>
            <tbody>
              {measured.picks.map((pick) => (
                <tr key={pick.label}>
                  <td>{pick.label}</td>
                  <td>{ms(pick.ms)}</td>
                  <td>(worker {ms(pick.workerMs)})</td>
                  <td>{pick.results} printings</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}
