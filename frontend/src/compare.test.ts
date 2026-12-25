// Spec 0283 (Phase 13 step 10) -- the cards picked for comparing: seven at
// most, two printings of a card apart, and the deck's copies of each.

import { describe, expect, it } from "vitest";
import type { Shown } from "./BuilderDeckLines";
import { linesOf, toggled, type Compared } from "./compare";

const card = (id: string, set: string): Compared => ({
  id,
  line: { quantity: 1, cardName: "Mogg Fanatic", setCode: set, collectorNumber: "1" },
  typeLine: "Creature — Goblin",
  foldedRules: "",
});

describe("picking cards to compare", () => {
  it("keeps the order, holds two printings of one card, and refuses an eighth", () => {
    const seven = ["a", "b", "c", "d", "e", "f", "g"].map((id) => card(id, id));
    const picked = seven.reduce<Compared[]>((all, c) => toggled(all, c)!, []);
    expect(picked.map((c) => c.id)).toEqual(["a", "b", "c", "d", "e", "f", "g"]);
    expect(toggled(picked, card("h", "h"))).toBeNull();
    // Pressing a picked card again takes it out, also with seven picked.
    expect(toggled(picked, seven[2]!)!.map((c) => c.id)).toEqual(["a", "b", "d", "e", "f", "g"]);
  });

  it("finds the deck's copies by printing and board, also for a line that names no printing", () => {
    const line = (quantity: number, setCode: string | null, sideboard: boolean, id?: string) =>
      ({
        key: `${setCode}${sideboard}`,
        line: { quantity, cardName: "Mogg Fanatic", setCode, collectorNumber: "1", sideboard },
        card: id ? { printingId: id } : null,
        mark: null,
      }) as Shown;
    const deck = [
      line(2, null, false, "a"),
      line(1, "TPR", false, "b"),
      line(3, "EMA", true, "a"),
      line(1, "ATH", true),
    ];
    const copies = (c: Compared, side: boolean) =>
      linesOf(deck, c, side).map((s) => s.line.quantity);
    expect(copies(card("a", "EMA"), false)).toEqual([2]);
    expect(copies(card("a", "EMA"), true)).toEqual([3]);
    expect(copies(card("b", "TPR"), false)).toEqual([1]);
    expect(copies(card("b", "TPR"), true)).toEqual([]);
    // Added a moment ago, not checked yet: by its set and number.
    expect(copies(card("c", "ath"), true)).toEqual([1]);
  });
});
