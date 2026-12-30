// Every live count is what picking the choice returns
// (differential: the count is checked against the search the pick makes),
// from the Search's real opening settings and from 40 of the Windows
// searches, in printings (the List) and in cards (Pictures); and
// the either-face and word traps by name.

import { describe, expect, it } from "vitest";
import { searchFile, testIndex, windowsExpected } from "./testdata";
import { DEFAULT_CRITERIA, type Criteria, type Match } from "./types";

const index = testIndex();
const camel = (key: string) => key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
const BIT: Record<string, number> = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 };

function maskOf(p: number, kind: "colors" | "identity" | "produced"): number {
  const c = searchFile.printings.card[p]!;
  const cards = searchFile.cards;
  if (kind === "colors") return (cards.colors[c]! | (cards.backColors[c] ?? 0)) & 31;
  if (kind === "identity") return cards.identity[c]! & 31;
  return cards.produced[c]! & 63;
}

/** The searches the checks start from: the Search as it opens, then 40 of the Windows searches. */
const starts: [string, Criteria][] = [
  ["the Search as it opens", DEFAULT_CRITERIA],
  ...windowsExpected.searches.slice(0, 40).map((search, i): [string, Criteria] => {
    const q: Record<string, unknown> = { ...DEFAULT_CRITERIA };
    for (const [key, value] of Object.entries(search.criteria)) q[camel(key)] = value;
    return [`Windows search ${i + 1}`, q as unknown as Criteria];
  }),
];

type ListKey =
  | "cardTypes"
  | "supertypes"
  | "subtypes"
  | "keywords"
  | "manaFeatures"
  | "specialProperties"
  | "statusProperties";

/** A pick under Any measures the value alone; under All and None it is added to what is picked. */
function pick(q: Criteria, key: ListKey, mode: Match, value: string): Criteria {
  const picked = q[key];
  return { ...q, [key]: mode === "any" ? [value] : [...picked.filter((v) => v !== value), value] };
}

describe.each([
  ["printings", false],
  ["cards", true],
] as const)("every count is what picking it returns, in %s", (_, cards) => {
  const count = (q: Criteria) => index.results(q, cards).length;
  starts.forEach(([name, q]) => {
    it(name, () => {
      const context = index.context(q, cards);
      const vocabulary = index.vocabulary(q);
      expect(context.resultCount).toBe(index.results(q).length);
      expect(context.cardCount).toBe(index.results(q, true).length);

      const lists: [ListKey, Match, Record<string, number>][] = [
        ["cardTypes", q.cardTypeMode, context.cardTypeCounts],
        ["supertypes", q.supertypeMode, context.supertypeCounts],
        ["subtypes", q.subtypeMode, context.subtypeCounts],
        ["keywords", q.keywordMode, context.keywordCounts],
        ["manaFeatures", q.manaFeatureMode, context.manaFeatureCounts],
        ["specialProperties", q.specialPropertyMode, context.specialPropertyCounts],
        ["statusProperties", q.statusPropertyMode, context.statusPropertyCounts],
      ];
      for (const [key, mode, counts] of lists) {
        for (const [value, n] of Object.entries(counts))
          expect(n, `${key} ${value}`).toBe(count(pick(q, key, mode, value)));
      }
      // Every choice the lists offer has its count, zero included.
      expect(Object.keys(context.subtypeCounts)).toEqual(vocabulary.subtypes.map(([v]) => v));
      expect(Object.keys(context.keywordCounts)).toEqual(vocabulary.keywords.map(([v]) => v));

      for (const [layout, n] of Object.entries(context.layoutCounts)) {
        const layouts =
          q.layoutMode === "any" ? [layout] : [...q.layouts.filter((l) => l !== layout), layout];
        expect(n, `layout ${layout}`).toBe(count({ ...q, layouts }));
      }
      for (const format of ["commander", "vintage"]) {
        const inFormat = { ...q, fmt: format };
        const counts = index.context(inFormat, cards);
        for (const [key, n] of Object.entries(counts.formatCounts))
          expect(n, key).toBe(count({ ...q, fmt: key }));
        for (const status of ["playable", "banned", "restricted"] as const)
          expect(counts.formatStatusCounts[status], status).toBe(
            count({ ...inFormat, fmtStatus: status }),
          );
        for (const gameChangers of ["any", "none", "only"] as const)
          expect(counts.gameChangerCounts[gameChangers], gameChangers).toBe(
            count({ ...inFormat, gameChangers }),
          );
      }
      for (const [rarity, n] of Object.entries(context.rarityCounts))
        expect(n, rarity).toBe(count({ ...q, rarities: [rarity] }));
      for (const [type, n] of Object.entries(context.setTypeCounts))
        expect(n, type).toBe(count({ ...q, setTypes: [type] }));
      for (const [code, n] of Object.entries(context.setCounts))
        expect(n, code).toBe(count({ ...q, setCodes: [code] }));
      for (const [kind, n] of Object.entries(context.contentCounts))
        expect(n, kind).toBe(count({ ...q, contentTypes: [kind] }));
      for (const [game, n] of Object.entries(context.gameCounts)) {
        expect(n, game).toBe(count({ ...q, games: [game], paperOnly: false }));
      }
      for (const [year, n] of Object.entries(context.releaseYearCounts)) {
        expect(n, year).toBe(count({ ...q, releasedFrom: Number(year), releasedTo: Number(year) }));
      }
      expect(context.englishCount).toBe(count({ ...q, lang: "en" }));
      expect(context.allLanguageCount).toBe(count({ ...q, lang: "" }));
      expect(context.playableCount).toBe(count({ ...q, onlyPlayable: true }));

      // Colours: within also needs the colour itself (Colorless: no colour at all).
      const colourChecks: [
        keyof Criteria,
        Record<string, number>,
        "colors" | "identity" | "produced",
      ][] = [
        ["colors", context.colorCounts, q.colorScope === "colors" ? "colors" : "identity"],
        ["produces", context.producesCounts, "produced"],
      ];
      for (const [key, counts, kind] of colourChecks) {
        const mode = key === "colors" ? q.colorMode : q.producesMode;
        const picked = q[key] as string[];
        for (const [colour, n] of Object.entries(counts)) {
          const found = index.results({ ...q, [key]: [...new Set([...picked, colour])] });
          const has = (p: number) =>
            colour === "C" && kind !== "produced"
              ? maskOf(p, kind) === 0
              : (maskOf(p, kind) & BIT[colour]!) !== 0;
          expect(n, `${key} ${colour}`).toBe(
            (cards ? index.onePerCard(found) : found).filter((p) => mode !== "within" || has(p))
              .length,
          );
        }
      }

      for (const [colour, n] of Object.entries(context.pipCounts)) {
        const pips = q.pipMode === "any" ? [colour] : [...new Set([...q.pips, colour])];
        expect(n, `symbol ${colour}`).toBe(count({ ...q, pips }));
      }

      // A number filter's range finds every printing it counts, and both ends find one.
      const ranges = [
        ["power", "powerMin", "powerMax"],
        ["toughness", "toughnessMin", "toughnessMax"],
        ["loyalty", "loyaltyMin", "loyaltyMax"],
        ["defense", "defenseMin", "defenseMax"],
        ["cmc", "cmcMin", "cmcMax"],
      ] as const;
      for (const [field, min, max] of ranges) {
        const bounds = context.numericRanges[field];
        const relaxed = { ...q, [min]: null, [max]: null };
        if (bounds === null) {
          expect(context.numericApplicability[field], field).toBe(0);
          continue;
        }
        const [low, high] = bounds;
        const all = count({ ...relaxed, [min]: low, [max]: high });
        if (field === "cmc")
          expect(all, field).toBeGreaterThanOrEqual(context.numericApplicability.cmc);
        else expect(all, field).toBe(context.numericApplicability[field]);
        expect(count({ ...relaxed, [min]: low, [max]: low }), `${field} ${low}`).toBeGreaterThan(0);
        expect(count({ ...relaxed, [min]: high, [max]: high }), `${field} ${high}`).toBeGreaterThan(
          0,
        );
        expect(count({ ...relaxed, [min]: low - 1e-9, [max]: high + 1e-9 }), field).toBe(all);
      }
    });
  });
});

describe("the traps the Windows search keeps", () => {
  const names = (q: Partial<Criteria>) =>
    [...index.results({ ...DEFAULT_CRITERIA, ...q })].map((p) => index.printing(p).name);
  const cards = searchFile.cards;

  it("finds a name typed without its accents or ligature", () => {
    expect(names({ name: "eowyn" })).toEqual(names({ name: "ÉOWYN" }));
    expect(names({ name: "eowyn" }).length).toBeGreaterThan(0);
    expect(names({ name: "anduril" })).toContain("Andúril, Flame of the West");
  });

  it("finds a two-faced card by its back face's stats, colours and cost", () => {
    const c = cards.name.findIndex(
      (_, i) =>
        cards.backPower[i] !== null &&
        /^\d+$/.test(cards.backPower[i]!) &&
        cards.power[i] === null &&
        cards.kind[i] === "card",
    );
    expect(c).toBeGreaterThanOrEqual(0);
    const power = Number(cards.backPower[c]);
    expect(names({ powerMin: power, powerMax: power, lang: "" })).toContain(cards.name[c]);
  });

  it('reads "Urza" as a subtype of its own, never part of "Urza\'s"', () => {
    const urza = new Set(
      names({ subtypes: ["Urza"], contentTypes: ["card", "token", "emblem", "art"], lang: "" }),
    );
    expect(urza.size).toBeGreaterThan(0);
    for (const name of urza) expect(name).not.toMatch(/Urza's/);
  });

  it("counts a hybrid symbol once toward the Minimum", () => {
    const c = cards.manaCost.findIndex((cost) => cost === "{W/U}{W/U}");
    if (c >= 0) {
      expect(names({ pips: ["W", "U"], pipMin: 2, lang: "" })).toContain(cards.name[c]);
      expect(names({ pips: ["W", "U"], pipMin: 3, lang: "" })).not.toContain(cards.name[c]);
    }
  });

  it("only cards Arena can play, when asked", () => {
    const playable = names({ onlyPlayable: true, lang: "" });
    expect(new Set(playable)).toEqual(
      new Set([
        "Andúril, Flame of the West",
        "Akki Lavarunner // Tok-Tok, Volcano Born",
        "Azorius Charm",
      ]),
    );
  });

  it("suggests names that start with what is typed first", () => {
    const suggested = index.suggestions("azo");
    expect(suggested[0]).toBe("Azorius Charm");
    expect(index.suggestions("")).toEqual([]);
  });
});
