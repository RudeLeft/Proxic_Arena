// Spec 0286 -- the List's columns: choosing, moving, a filter's tag, and what
// each heading's filter keeps.

import { describe, expect, it } from "vitest";
import { filterWords, moved, notShown, STARTING, ticked } from "./listColumns";
import type { PagePrinting } from "../search/types";
import { countValues, passing, type HeadingFilters } from "../search/columns";

const names = (columns: { column: string }[]) => columns.map((c) => c.column);

const card = (over: Partial<PagePrinting>): PagePrinting => ({
  id: "1",
  name: "Séance Goblin",
  set: "m19",
  setName: "Core Set 2019",
  number: "1",
  year: "2018",
  playable: true,
  manaCost: "{1}{R}",
  typeLine: "Creature — Goblin",
  foldedRules: "haste trample",
  cmc: 2,
  colors: "R",
  keywords: ["Haste", "Trample"],
  power: "2",
  toughness: "1",
  rarity: "common",
  layout: "normal",
  ...over,
});

describe("spec 0286: the List's columns", () => {
  it("ticks a column on at the end and off again, never the Name", () => {
    const more = ticked(STARTING, "set");
    expect(names(more)).toEqual(["cost", "name", "type", "power", "toughness", "rarity", "set"]);
    expect(names(ticked(more, "power"))).not.toContain("power");
    expect(ticked(more, "name")).toBe(more);
    expect(notShown(STARTING)).toEqual(["set", "year", "ability", "cmc", "colors", "rules"]);
  });

  it("puts a dragged column in the place it is dropped on, either way", () => {
    const right = moved(STARTING, "cost", "rarity");
    expect(names(right)).toEqual(["name", "type", "power", "toughness", "rarity", "cost"]);
    const left = moved(STARTING, "rarity", "type");
    expect(names(left)).toEqual(["cost", "name", "rarity", "type", "power", "toughness"]);
  });

  it("says a filter in its tag", () => {
    expect(filterWords("cmc", { kind: "numbers", min: null, max: 3 })).toBe(
      "Mana Value: 3 or less",
    );
    expect(filterWords("power", { kind: "numbers", min: 2, max: 4 })).toBe("Power: 2 to 4");
    expect(filterWords("rarity", { kind: "values", values: ["rare", "mythic"] })).toBe(
      "Rarity: Rare, Mythic",
    );
    expect(filterWords("name", { kind: "text", text: "gob " })).toBe('Name: "gob"');
  });
});

describe("spec 0286: a heading's filter", () => {
  const keeps = (filters: HeadingFilters, over: Partial<PagePrinting> = {}) =>
    passing(filters)(card(over));

  it("reads words without case or accents", () => {
    expect(keeps({ name: { kind: "text", text: "SEANCE" } })).toBe(true);
    expect(keeps({ type: { kind: "text", text: "elf" } })).toBe(false);
    expect(keeps({ rules: { kind: "text", text: "Trample" } })).toBe(true);
  });

  it("finds Rules Text words typed as the card shows them, as the Rules Text filter does", () => {
    // The file's text: sentence marks as spaces, accents kept (server CardText.kt).
    const rules = (text: string, foldedRules: string) =>
      keeps({ rules: { kind: "text", text } }, { foldedRules });
    expect(rules("Haste, trample", "haste trample")).toBe(true);
    expect(rules("Draw a card.", "when this creature enters draw a card")).toBe(true);
    expect(rules("{T}: Add", "{t} add {g}")).toBe(true);
    expect(rules("Séance", "return a card named séance")).toBe(true);
    expect(rules("your opponent’s", "your opponent's turn")).toBe(true);
    expect(rules("discard a card.", "draw a card")).toBe(false);
  });

  it("reads numbers as Search does: a printed * or +1 is none", () => {
    const small: HeadingFilters = { power: { kind: "numbers", min: null, max: 3 } };
    expect(keeps(small)).toBe(true);
    expect(keeps(small, { power: "4" })).toBe(false);
    for (const power of ["*", "+1", null]) expect(keeps(small, { power })).toBe(false);
    expect(keeps({ year: { kind: "numbers", min: 2018, max: 2018 } })).toBe(true);
  });

  it("keeps a card with any ticked ability, and only what every heading keeps", () => {
    const haste: HeadingFilters = { ability: { kind: "values", values: ["Haste", "Flying"] } };
    expect(keeps(haste)).toBe(true);
    expect(keeps(haste, { keywords: [] })).toBe(false);
    expect(keeps({ ...haste, rarity: { kind: "values", values: ["rare"] } })).toBe(false);
  });

  it("offers each value with its count, rarity from common to mythic, none last", () => {
    const rows = ["mythic", "common", null, "rare", "common"].map((rarity) => card({ rarity }));
    expect(countValues(rows, "rarity").map((v) => [v.value, v.count])).toEqual([
      ["common", 2],
      ["rare", 1],
      ["mythic", 1],
      ["", 1],
    ]);
  });
});
