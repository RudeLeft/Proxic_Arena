// The tray's grouping and words, and the close-up's
// printed power and toughness.

import { describe, expect, it } from "vitest";
import type { SnapshotCard } from "../../match/board";
import { groupCopies, zoneNotes } from "./zoneTray";

const card = (id: string, name: string, more: Partial<SnapshotCard> = {}) =>
  ({
    id,
    name,
    art: `art-${name}`,
    counters: [],
    power: null,
    toughness: null,
    ...more,
  }) as unknown as SnapshotCard;

describe("the graveyard and exile tray", () => {
  it("shows identical cards as one, in the order given", () => {
    const grouped = groupCopies([
      card("card:1", "Rift Bolt"),
      card("card:2", "Staggershock"),
      card("card:3", "Rift Bolt"),
    ]);
    expect(grouped.map((g) => [g.card.name, g.copies])).toEqual([
      ["Rift Bolt", 2],
      ["Staggershock", 1],
    ]);
  });

  it("keeps apart copies that differ: another picture, a counter, a reason in exile", () => {
    const grouped = groupCopies([
      card("card:1", "Mountain"),
      card("card:2", "Mountain", { art: "art-other-printing" }),
      card("card:3", "Rift Bolt", { counters: [{ name: "TIME", count: 1 }] }),
      card("card:4", "Rift Bolt"),
      card("card:5", "Mountain", { playable: true }),
    ]);
    expect(grouped.map((g) => g.copies)).toEqual([1, 1, 1, 1, 1]);
  });

  it("the copy a spell aims at stands on its own, whichever it is", () => {
    const bears = [card("card:1", "Grizzly Bears"), card("card:2", "Grizzly Bears")];
    for (const aimed of ["card:1", "card:2"])
      expect(groupCopies(bears, new Set([aimed])).map((g) => g.card.id)).toEqual([
        "card:1",
        "card:2",
      ]);
  });

  it("says why a card is in exile", () => {
    const lit = card("card:1", "Mountain", { exiledBy: "Light Up the Stage", playable: true });
    expect(zoneNotes(lit, "exile")).toEqual(["You may play it", "Exiled by Light Up the Stage"]);
    const suspended = card("card:2", "Rift Bolt", { counters: [{ name: "TIME", count: 1 }] });
    expect(zoneNotes(suspended, "exile")).toEqual(["A time counter"]);
    // In a graveyard, exile's words never show.
    expect(zoneNotes(lit, "graveyard")).toEqual([]);
  });
});
