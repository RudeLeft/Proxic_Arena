// Spec 0274 -- the Deck Builder page's logic: the default printing a card gets
// added without choosing (Decision 141 Q2), the printings window's first pick,
// and List sorted by a heading as the Windows app's table sorts
// (mtgdb/search/results.py table_sort_key), on the test card file.

import { rarityRank } from "../search/columns";
import { describe, expect, it } from "vitest";
import { defaultPrinting, firstPick, lineOf, startTurn, type WindowPrinting } from "./printingPick";
import { searchFile, testIndex } from "../search/testdata";
import { DEFAULT_CRITERIA } from "../search/types";

const printing = (more: Partial<WindowPrinting>): WindowPrinting => ({
  id: "x",
  set: "m10",
  setName: "Magic 2010",
  number: "1",
  released: "2009-07-17",
  artist: "Someone",
  lang: "en",
  paper: true,
  hasPicture: true,
  backFace: false,
  layout: "normal",
  ...more,
});

// Mogg Fanatic's kind of list, newest first as the server sends it.
const mogg = [
  printing({ id: "mtgo-promo", set: "prm", number: "36036", released: "2021-01-01", paper: false }),
  printing({
    id: "no-picture",
    set: "pmei",
    number: "1",
    released: "2020-06-01",
    hasPicture: false,
  }),
  printing({ id: "japanese", set: "plst", number: "DD1-44", released: "2019-12-01", lang: "ja" }),
  printing({ id: "the-list", set: "plst", number: "DD1-45", released: "2019-12-01" }),
  printing({ id: "ema", set: "ema", number: "138", released: "2016-06-10" }),
  printing({ id: "undated", set: "zzz", number: "1", released: null }),
];

describe("spec 0274: the default printing (Decision 141 Q2)", () => {
  it("is the newest English paper printing that has a picture", () => {
    // Not the online-only one, not the one with no picture, not the Japanese one.
    expect(defaultPrinting(mogg)?.id).toBe("the-list");
  });

  it("takes another language only when no English printing will do, and none without a picture", () => {
    expect(defaultPrinting(mogg.filter((p) => p.lang !== "en" || !p.hasPicture))?.id).toBe(
      "japanese",
    );
    expect(defaultPrinting([mogg[1]!])).toBeNull();
  });

  it("on the same day, by set then number; a printing with no date last", () => {
    const sameDay = [
      printing({ id: "b2", set: "bbb", number: "2" }),
      printing({ id: "a9", set: "aaa", number: "9" }),
      printing({ id: "a10", set: "aaa", number: "10" }),
    ];
    // The server's ORDER BY set_code, collector_number: text order, "10" before "9".
    expect(defaultPrinting(sameDay)?.id).toBe("a10");
    expect(defaultPrinting([printing({ id: "old", released: null }), mogg[4]!])?.id).toBe("ema");
  });

  it("makes a deck line of one copy, its set in capitals", () => {
    expect(lineOf("Mogg Fanatic", mogg[3]!)).toEqual({
      quantity: 1,
      cardName: "Mogg Fanatic",
      setCode: "PLST",
      collectorNumber: "DD1-45",
    });
  });
});

describe("spec 0274: the printings window's first pick (Decision 150 Q5 B)", () => {
  it("is the printing a List row named, else the quick add's, else the newest", () => {
    expect(firstPick(mogg, "ema")?.id).toBe("ema");
    expect(firstPick(mogg, null)?.id).toBe("the-list");
    expect(firstPick(mogg, "gone")?.id).toBe("the-list");
    expect(firstPick([mogg[1]!], null)?.id).toBe("no-picture");
    expect(firstPick([], null)).toBeNull();
  });

  it("starts a split card and a battle sideways, an aftermath card and the rest upright", () => {
    expect(startTurn("split", "Instant // Instant", "Fire deals 2 damage.")).toBe(90);
    expect(
      startTurn(
        "split",
        "Sorcery // Sorcery",
        "Aftermath (Cast this spell only from your graveyard.)",
      ),
    ).toBe(0);
    expect(startTurn("transform", "Battle — Siege", "")).toBe(90);
    expect(startTurn("normal", "Creature — Goblin", "")).toBe(0);
  });
});

describe("spec 0274: List sorted by a heading (Windows table_sort_key)", () => {
  const index = testIndex();
  const all = index.results(DEFAULT_CRITERIA);
  const names = (rows: Int32Array) => [...rows].map((p) => index.printing(p).name);
  const fold = (s: string) => s.toLowerCase();

  it("by Name, then the other way round", () => {
    const up = names(index.sorted(all, "name", false));
    expect(up.map(fold)).toEqual([...up.map(fold)].sort());
    expect(names(index.sorted(all, "name", true)).map(fold)).toEqual([...up.map(fold)].reverse());
  });

  it("by Cost: mana value, then name", () => {
    const rows = [...index.sorted(all, "cost", false)];
    const cmc = (p: number) => searchFile.cards.cmc[searchFile.printings.card[p]!]!;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1]!;
      const b = rows[i]!;
      expect(
        cmc(a) < cmc(b) ||
          (cmc(a) === cmc(b) && fold(index.printing(a).name) <= fold(index.printing(b).name)),
      ).toBe(true);
    }
  });

  it("by Power: numbers first, in order; then the rest (a *, none) by their words", () => {
    const rows = [...index.sorted(all, "power", false)].map((p) => index.printing(p).power);
    const firstWord = rows.findIndex((v) => v === null || Number.isNaN(Number(v)));
    const numbers = rows.slice(0, firstWord).map(Number);
    expect(numbers.length).toBeGreaterThan(10);
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(rows.slice(firstWord).every((v) => v === null || Number.isNaN(Number(v)))).toBe(true);
  });

  it("keeps equal rows in the results' own order, either way round (Python's stable sort)", () => {
    const up = [...index.sorted(all, "rarity", false)];
    const down = [...index.sorted(all, "rarity", true)];
    const sameKey = (p: number) => `${index.printing(p).rarity}|${fold(index.printing(p).name)}`;
    const key = sameKey(up[0]!);
    const order = (list: number[]) => list.filter((p) => sameKey(p) === key);
    expect(order(down)).toEqual(order(up));
    // Spec 0286: from common to mythic, not by the alphabet.
    const ranks = up.map((p) => rarityRank(index.printing(p).rarity));
    expect(ranks).toEqual([...ranks].sort((x, y) => x - y));
  });
});
