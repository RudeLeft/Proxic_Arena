// Spec 0273 -- the search's test files, read once for every search test:
// the file the server makes from the test cards (server CardSearchTest keeps
// it the same), and what the Windows Deck Builder's own code answered for
// 220 searches over the same cards (scripts/search-windows-expected.py).

import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { SearchIndex } from "./engine";
import type { SearchFile } from "./types";

function gz<T>(path: URL): T {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8")) as T;
}

export const searchFile = gz<SearchFile>(
  new URL("./testdata/search-file.json.gz", import.meta.url),
);

let built: SearchIndex | null = null;

/** One index for every test (the engine keeps no state between searches but its caches). */
export function testIndex(): SearchIndex {
  built ??= new SearchIndex(searchFile);
  return built;
}

export interface WindowsSearch {
  name?: string;
  criteria: Record<string, unknown>;
  printings: number[];
  count: number;
  context: Record<string, unknown>;
  vocabulary: number;
}

export interface WindowsExpected {
  madeBy: string;
  cards: string;
  defaults: Record<string, unknown>;
  vocabularies: Record<string, unknown>[];
  searches: WindowsSearch[];
}

export const windowsExpected = gz<WindowsExpected>(
  new URL("./testdata/windows-expected.json.gz", import.meta.url),
);

/** The test cards' Scryfall ids, by their place in the slice the Windows script read. */
export const sliceIds: string[] = gz<{ id: string }[]>(
  new URL("../../../server/src/test/resources/cards/default-cards-slice.json.gz", import.meta.url),
).map((card) => card.id);
