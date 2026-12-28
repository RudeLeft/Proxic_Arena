// Spec 0273 -- the same results and the same counts as the Windows Deck
// Builder, for the 258 searches its own code answered over the test cards
// (testdata/windows-expected.json.gz; scripts/upkeep/search-windows-expected.py says
// how it was made). Each search is checked whole: the printings found and
// their order, every live count, every number range and every word list.

import { describe, expect, it } from "vitest";
import { castInteger } from "./semantics";
import { searchFile, sliceIds, testIndex, windowsExpected } from "./testdata";
import { DEFAULT_CRITERIA, type Context, type Criteria } from "./types";

const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

function criteriaOf(windows: Record<string, unknown>): Criteria {
  const out: Record<string, unknown> = { ...DEFAULT_CRITERIA };
  for (const [key, value] of Object.entries(windows)) {
    const name = camel(key);
    if (key === "status_properties" && (value as string[]).includes("game_changer")) {
      // Spec 0287: a filter of its own in Arena.
      out.gameChangers = windows.status_property_mode === "none" ? "none" : "only";
      continue;
    }
    if (!(name in DEFAULT_CRITERIA)) throw new Error(`no Arena filter for ${key}`);
    out[name] =
      typeof DEFAULT_CRITERIA[name as keyof Criteria] === "string" && Array.isArray(value)
        ? value[0]
        : value;
  }
  return out as unknown as Criteria;
}

const index = testIndex();
const printingOf = new Map(searchFile.printings.id.map((id, p) => [id, p]));
const nameOf = (p: number) => searchFile.cards.name[searchFile.printings.card[p]!]!;
const asciiLower = (s: string) => s.replace(/[A-Z]/g, (c) => c.toLowerCase());

/**
 * Printings the Windows app reads a number into that Arena's filter does not
 * ("+1" power): Windows counted them for the number range only, so a range it
 * reported could hold printings that picking it did not return. Arena counts
 * what picking returns (spec 0273 As built).
 */
const signedStats = new Set(
  searchFile.printings.card
    .map((c, p) => [c, p] as const)
    .filter(([c]) =>
      [
        searchFile.cards.power,
        searchFile.cards.toughness,
        searchFile.cards.loyalty,
        searchFile.cards.defense,
        searchFile.cards.backPower,
        searchFile.cards.backToughness,
        searchFile.cards.backLoyalty,
        searchFile.cards.backDefense,
      ].some((column) => /^\s*\+/.test(column[c] ?? "")),
    )
    .map(([, p]) => p),
);

function nonZero(counts: Record<string, number>, skip: string[] = []): Record<string, number> {
  return Object.fromEntries(
    Object.entries(counts).filter(([key, n]) => n > 0 && !skip.includes(key)),
  );
}

describe("the same as the Windows Deck Builder", () => {
  it("was made from the same test cards", () => {
    expect(windowsExpected.searches.length).toBe(258);
    expect(new Set(sliceIds)).toEqual(new Set(searchFile.printings.id));
  });

  windowsExpected.searches.forEach((search, i) => {
    it(`search ${i + 1}: ${search.name ?? JSON.stringify(search.criteria).slice(0, 120)}`, () => {
      const q = criteriaOf(search.criteria);
      const expectedPrintings = search.printings.map((position) =>
        printingOf.get(sliceIds[position]!)!,
      );
      const found = [...index.results(q)];
      expect(found.length).toBe(search.count);
      expect(new Set(found)).toEqual(new Set(expectedPrintings));
      // The order: Windows sorts by name (or, for one set, by number) and leaves ties unordered.
      const singleSet = q.setCodes !== null && new Set(q.setCodes).size === 1;
      const orderKey = (p: number) => {
        if (!singleSet) return asciiLower(nameOf(p));
        const number = searchFile.printings.number[p]!;
        return `${String(castInteger(number) + 1e9).padStart(12, "0")} ${number}`;
      };
      expect(found.map(orderKey)).toEqual(expectedPrintings.map(orderKey));

      const vocabulary = index.vocabulary(q);
      const expectedVocabulary = windowsExpected.vocabularies[search.vocabulary]!;
      for (const [key, value] of Object.entries(expectedVocabulary)) {
        if (key === "formats") {
          // The same formats, in Arena's order: the well-known ones first.
          expect(new Set(vocabulary.formats.map(([f]) => f))).toEqual(new Set(value as string[]));
          continue;
        }
        expect(vocabulary[camel(key) as keyof typeof vocabulary], key).toEqual(value);
      }

      const context = index.context(q);
      // The live counts are the page's totals, with no results worked out (worker.ts).
      expect(context.resultCount).toBe(found.length);
      expect(context.cardCount).toBe(index.results(q, true).length);
      for (const [key, value] of Object.entries(search.context)) {
        const name = camel(key) as keyof Context;
        if (key === "release_years") continue; // the years of release_year_counts
        if (key === "status_property_counts") {
          if (q.gameChangers !== "any") continue; // counted with Game Changers picked, as Windows has them there
          expect(nonZero(context[name] as Record<string, number>), key).toEqual(
            nonZero(value as Record<string, number>, ["game_changer"]),
          );
        } else if (key.endsWith("_counts")) {
          expect(nonZero(context[name] as Record<string, number>), key).toEqual(value);
        } else if (key === "numeric_applicability") {
          const windows = value as Record<string, number>;
          for (const [field, n] of Object.entries(windows)) {
            const arena =
              context.numericApplicability[field as keyof Context["numericApplicability"]];
            if (field === "cmc") expect(arena, field).toBe(n);
            else {
              expect(arena, field).toBeLessThanOrEqual(n);
              expect(n - arena, field).toBeLessThanOrEqual(signedStats.size);
            }
          }
        } else {
          expect(context[name], key).toEqual(value);
        }
      }
    });
  });
});
