// @vitest-environment jsdom

// Spec 0277 (Phase 13 step 7, Decision 153) -- the deck stats' numbers equal
// the Windows app's: its tests of mtgdb/deck/analysis.py
// (Proxic_Deck_Builder/tests/test_deck_architecture.py: the double-faced
// statistics, the probability guards and main()'s domain deck;
// test_review_fixes_cluster5.py: the shared land-odds formula) over the same
// lists, then Canvas 79's Rakdos Goblins, and the window as a player reads it.

import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BuilderStats, type StatLine } from "./BuilderStats";
import {
  analyzeDeck,
  cardDrawOdds,
  classifyType,
  curveBreakdown,
  frontFace,
  hyperAtLeast,
  hyperBetween,
  isLand,
  landChances,
  openingLandStats,
  shuffled,
  statCardOf,
  type StatCard,
} from "./deckStats";

/** The Windows tests' _card: a two-mana green creature unless told otherwise. */
function card(
  name: string,
  quantity: number,
  extra: Partial<Omit<StatCard, "name" | "quantity">> = {},
): StatCard {
  return {
    name,
    quantity,
    typeLine: "Creature",
    manaCost: "{1}{G}",
    cmc: 2,
    identity: ["G"],
    produced: [],
    ...extra,
  };
}

const comb = (n: number, k: number): number => (k === 0 ? 1 : (comb(n, k - 1) * (n - k + 1)) / k);
const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 12);

describe("F-0277-A the Windows app's analysis tests, ported", () => {
  it("a card is classified by the face it is played from, not both faces", () => {
    const deck = [
      card("Growing Rites of Itlimoc", 4, {
        cmc: 3,
        manaCost: "{2}{G}",
        typeLine: "Legendary Enchantment // Legendary Land",
      }),
      card("Kazandu Mammoth", 4, {
        cmc: 3,
        manaCost: "{2}{G}",
        typeLine: "Creature — Elephant // Land",
      }),
      card("Westvale Abbey", 4, {
        cmc: 0,
        manaCost: "",
        identity: [],
        produced: ["C"],
        typeLine: "Land // Legendary Creature — Demon",
      }),
      card("Forest", 8, {
        cmc: 0,
        manaCost: "",
        identity: [],
        produced: ["G"],
        typeLine: "Basic Land — Forest",
      }),
    ];
    const a = analyzeDeck(deck);
    const { buckets } = curveBreakdown(deck, "type");
    expect(frontFace("Sorcery // Land")).toBe("Sorcery");
    expect(frontFace("Basic Land — Forest")).toBe("Basic Land — Forest");
    expect(frontFace(null)).toBe("");
    expect(isLand({ typeLine: "Sorcery // Land" })).toBe(false);
    expect(isLand({ typeLine: "Land // Artifact Creature" })).toBe(true);
    expect(a.types).toEqual({ Lands: 12, Creatures: 4, Enchantments: 4 });
    expect(a.curve[3]).toBe(8);
    expect([a.total, a.lands]).toEqual([20, 12]);
    expect(a.averageManaValue).toBe(3);
    expect(buckets[3]).toEqual({
      Creatures: 4,
      Instants: 0,
      Sorceries: 0,
      Artifacts: 0,
      Enchantments: 4,
      Planeswalkers: 0,
      Battles: 0,
      Other: 0,
    });
  });

  it("every probability call returns a number instead of failing", () => {
    expect(hyperAtLeast(60, 4, 1, 3)).toBe(0);
    expect(hyperAtLeast(60, 4, 7, 9)).toBe(0);
    expect(hyperBetween(60, 4, 7, -2, 1)).toBe(hyperBetween(60, 4, 7, 0, 1));
    expect(hyperBetween(60, 4, 7, 3, 99)).toBe(hyperBetween(60, 4, 7, 3, 4));
    close(hyperAtLeast(60, 4, 7, 1), 1 - comb(56, 7) / comb(60, 7));
  });

  // main(): two printings of Hybrid Spell (3 + 3), ten Test Forests, and two Mana Rocks moved from the sideboard.
  const domain = [
    card("Hybrid Spell", 3, { manaCost: "{W/U}{2/G}", identity: ["W", "U"] }),
    card("Hybrid Spell", 3, { manaCost: "{W/U}{2/G}", identity: ["W", "U"] }),
    card("Test Forest", 10, {
      typeLine: "Basic Land — Forest",
      cmc: 0,
      manaCost: "",
      identity: ["G"],
      produced: ["G"],
    }),
    card("Mana Rock", 2, {
      typeLine: "Artifact",
      cmc: 3,
      manaCost: "{3}",
      identity: [],
      produced: ["W", "U"],
    }),
  ];

  it("the domain deck: totals, symbols and sources, the curve and its breakdowns", () => {
    const a = analyzeDeck(domain);
    expect(a.total).toBe(18);
    expect(a.curve[2]).toBe(6);
    expect(a.curve[3]).toBe(2);
    expect(a.pips).toEqual({ W: 6, U: 6, B: 0, R: 0, G: 6 });
    expect(a.sources).toEqual({ W: 2, U: 2, B: 0, R: 0, G: 10 });
    expect(a.manaSourceCards).toBe(12);
    const byType = curveBreakdown(domain, "type");
    const byColor = curveBreakdown(domain, "color");
    expect(byType.labels[0]).toBe("Creatures");
    expect(byType.buckets[2]!.Creatures).toBe(6);
    expect(byType.buckets[3]!.Artifacts).toBe(2);
    expect(byColor.labels.at(-1)).toBe("Colorless");
    expect(byColor.buckets[3]!.Colorless).toBe(2);
    expect(openingLandStats(domain).slice(0, 3)).toEqual([18, 10, 70 / 18]);
    expect(shuffled(domain).slice(0, 7)).toHaveLength(7);
    expect(a.averageManaValue).toBe(18 / 8);
  });

  it("the probability calculations keep their exact formulas", () => {
    close(hyperAtLeast(60, 4, 7), 1 - comb(56, 7) / comb(60, 7));
    const between = [2, 3, 4].reduce((s, k) => s + comb(10, k) * comb(8, 7 - k), 0) / comb(18, 7);
    close(hyperBetween(18, 10, 7, 2, 4), between);
    close(openingLandStats(domain)[3], hyperBetween(18, 10, 7, 2, 4));
    close(hyperBetween(18, 10, 7, 3, 3), (comb(10, 3) * comb(8, 4)) / comb(18, 7));
    expect(hyperAtLeast(0, 4, 7)).toBe(0);
  });

  it("a card's draw odds count every printing in the main deck", () => {
    const odds = cardDrawOdds(domain, "Hybrid Spell");
    expect([odds.deckSize, odds.copies]).toEqual([18, 6]);
    close(odds.opening, hyperAtLeast(18, 6, 7));
    close(odds.turn3, hyperAtLeast(18, 6, 9));
    close(odds.turn6, hyperAtLeast(18, 6, 12));
  });

  it("the one-pass analysis and opening_land_stats report the same land odds", () => {
    const deck = [
      card("Forest", 17, { typeLine: "Basic Land — Forest", cmc: 0 }),
      card("Bolt", 23, { typeLine: "Instant", cmc: 1 }),
    ];
    const a = analyzeDeck(deck);
    const [, , average, chance] = openingLandStats(deck);
    expect(a.landAverage).toBe(average);
    expect(a.landChance).toBe(chance);
    expect(average).toBeGreaterThan(0);
    expect(chance).toBeGreaterThan(0);
  });

  it("types fall back to Other, and a shuffle holds every copy once", () => {
    expect(classifyType("Kindred Tribal — Goblin")).toBe("Other");
    const pool = shuffled(domain);
    expect(pool).toHaveLength(18);
    expect(pool.filter((c) => c.name === "Hybrid Spell")).toHaveLength(6);
  });
});

// Canvas 79's example deck: 60 real cards, the card file's facts (masks W 1, U 2, B 4, R 8, G 16, C 32).
const RAKDOS: [string, number, string, number, string, number, number][] = [
  ["Goblin Bushwhacker", 4, "{R}", 1, "Creature — Goblin Warrior", 8, 0],
  ["Goblin Guide", 4, "{R}", 1, "Creature — Goblin Scout", 8, 0],
  ["Mogg Fanatic", 4, "{R}", 1, "Creature — Goblin", 8, 0],
  ["Goblin Chieftain", 4, "{1}{R}{R}", 3, "Creature — Goblin", 8, 0],
  ["Goblin Warchief", 4, "{1}{R}{R}", 3, "Creature — Goblin Warrior", 8, 0],
  ["Goblin Ringleader", 4, "{3}{R}", 4, "Creature — Goblin", 8, 0],
  ["Krenko, Mob Boss", 2, "{2}{R}{R}", 4, "Legendary Creature — Goblin Warrior", 8, 0],
  ["Lightning Bolt", 4, "{R}", 1, "Instant", 8, 0],
  ["Thoughtseize", 4, "{B}", 1, "Sorcery", 4, 0],
  ["Terminate", 2, "{B}{R}", 2, "Instant", 12, 0],
  ["Kolaghan's Command", 2, "{1}{B}{R}", 3, "Instant", 12, 0],
  ["Fell the Profane // Fell Mire", 2, "{2}{B}{B}", 4, "Instant // Land", 4, 4],
  ["Blood Crypt", 4, "", 0, "Land — Swamp Mountain", 12, 12],
  ["Dragonskull Summit", 4, "", 0, "Land", 12, 12],
  ["Mountain", 10, "", 0, "Basic Land — Mountain", 8, 8],
  ["Swamp", 2, "", 0, "Basic Land — Swamp", 4, 4],
];
const rakdos: StatLine[] = RAKDOS.map(
  ([name, quantity, manaCost, cmc, typeLine, identity, produced]) => ({
    card: statCardOf(name, quantity, { typeLine, manaCost, cmc, identity, produced }, null),
    printingId: null,
  }),
);
const rakdosCards = rakdos.map((l) => l.card);

describe("F-0277-B Rakdos Goblins (Canvas 79) gives the canvas's numbers", () => {
  it("types, curve, average, colors, lands and Krenko's odds", () => {
    const a = analyzeDeck(rakdosCards);
    expect(a.types).toEqual({ Creatures: 26, Instants: 10, Sorceries: 4, Lands: 20 });
    expect(a.curve.slice(0, 5)).toEqual([0, 20, 2, 10, 8]);
    expect(a.averageManaValue.toFixed(2)).toBe("2.15");
    expect([a.pips.R, a.sources.R, a.pips.B, a.sources.B]).toEqual([44, 18, 12, 12]);
    expect(a.manaSourceCards).toBe(22);
    expect(a.landAverage.toFixed(1)).toBe("2.3");
    expect((100 * a.landChance).toFixed(1)).toBe("71.7");
    const chances = landChances(60, 20);
    expect((100 * (chances[0]! + chances[1]!)).toFixed(1)).toBe("24.7");
    const krenko = cardDrawOdds(rakdosCards, "Krenko, Mob Boss");
    expect([krenko.opening, krenko.turn3, krenko.turn6].map((p) => (100 * p).toFixed(1))).toEqual([
      "22.1",
      "28.0",
      "36.3",
    ]);
  });
});

describe("F-0277-C the window, as a player reads it", () => {
  const open = () =>
    render(<BuilderStats name="Rakdos Goblins" lines={rakdos} onClose={() => {}} />);
  const section = (title: string) => screen.getByText(title).closest("section")!;

  it("shows the top line, types, the light color, the curve under each switch and the land odds", () => {
    open();
    expect(screen.getByText("Rakdos Goblins: Deck Stats")).toBeTruthy();
    expect(document.querySelector(".pa-db-stats-big")!.textContent).toBe(
      "60cards2.15average mana value20lands",
    );
    const types = section("Card Types");
    expect([...types.querySelectorAll(".pa-db-stats-type")].map((r) => r.textContent)).toEqual([
      "Creatures2643%",
      "Instants1017%",
      "Sorceries47%",
      "Lands2033%",
    ]);
    expect(types.textContent).toContain(
      "Fell the Profane // Fell Mire counts as an instant: a double-faced card counts by its front face.",
    );
    const mana = section("Mana Symbols and Sources");
    const rows = [...mana.querySelectorAll("tbody tr")].map((r) => r.textContent);
    expect(rows).toEqual(["Black1212", "Red4418!"]);
    expect(mana.textContent).toContain(
      "22 cards make mana. Red is light: fewer cards make it than half its symbols.",
    );
    const curve = section("Mana Curve");
    const labels = () =>
      [...curve.querySelectorAll(".pa-db-chart-slot b")].map((b) => b.textContent);
    expect(labels()).toEqual(["0", "20", "2", "10", "8", "0", "0", "0"]);
    fireEvent.click(within(curve).getByText("By Type"));
    expect(curve.querySelector(".pa-db-stats-legend")!.textContent).toBe(
      "Creatures 26Instants 10Sorceries 4",
    );
    fireEvent.click(within(curve).getByText("By Color"));
    expect(curve.querySelector(".pa-db-stats-legend")!.textContent).toBe(
      "Black 6Red 30Multicolor 4",
    );
    expect(labels()).toEqual(["0", "20", "2", "10", "8", "0", "0", "0"]);
    expect(curve.textContent).toContain("Average Mana Value 2.15 · the 20 lands are not counted.");
    const lands = section("Lands in the Opening Hand");
    expect(lands.textContent).toContain("2.3lands on average");
    expect(lands.textContent).toContain("71.7%chance of 2 to 4");
    expect(lands.textContent).toContain("0 or 1 land: 24.7% · 5 or more: 3.6%.");
    const krenko = screen.getByText("Krenko, Mob Boss").closest("tr")!;
    expect(krenko.textContent).toBe("Krenko, Mob Boss222.1%28.0%36.3%");
    expect(screen.getByText("Fell the Profane").closest("tr")).toBeTruthy();
  });

  it("the sample hand: seven, eight with Draw a card, seven with New hand, Back to stats", () => {
    open();
    fireEvent.click(screen.getByText("Show a Sample Hand"));
    expect(screen.getByText("Rakdos Goblins: Sample Hand")).toBeTruthy();
    const hand = () => document.querySelectorAll(".pa-db-hand-card");
    expect(hand()).toHaveLength(7);
    const names = new Set(RAKDOS.map((r) => r[0]));
    for (const c of hand()) expect(names.has(c.querySelector("b")!.textContent)).toBe(true);
    fireEvent.click(screen.getByText("Draw a Card"));
    expect(hand()).toHaveLength(8);
    fireEvent.click(screen.getByText("New Hand"));
    expect(hand()).toHaveLength(7);
    fireEvent.click(screen.getByText("Back to Stats"));
    expect(screen.getByText("Rakdos Goblins: Deck Stats")).toBeTruthy();
  });
});
