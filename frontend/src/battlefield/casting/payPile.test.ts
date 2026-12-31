// 1 click on a pile of lands pays what is missing, only when nothing else could pay.

import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { nextOfPile, pileToPay } from "./payPile";

const option = (actionId: string, objectId: string | null) => ({ actionId, objectId, label: "" });
const land = (id: string) => ({ id, seat: 1, kind: "land" });
const islands = ["card:1", "card:2", "card:3"];
const board = {
  seat: 1,
  battlefield: [...islands, "card:9"].map(land).concat([{ id: "card:20", seat: 1, kind: "other" }]),
} as unknown as Snapshot;
const paying = (...options: ReturnType<typeof option>[]) =>
  ({ kind: "applyManaToCost", options }) as unknown as Decision;
const mana = (id: string) => option(`mana:${id}`, id);

describe("paying with a pile of lands", () => {
  it("pays with each land of the pile in turn", () => {
    const pile = pileToPay(paying(...islands.map(mana)), islands, board)!;
    expect(pile).not.toBeNull();
    const after = paying(option("unpick:card:1", "card:1"), mana("card:2"), mana("card:3"));
    expect(nextOfPile(after, pile)?.actionId).toBe("mana:card:2");
  });

  it("pays with 1 when another land, floating mana or life could pay", () => {
    for (const other of [
      mana("card:9"),
      option("mana:pool:U", null),
      option("mana:life:phyrexian", null),
    ]) {
      expect(pileToPay(paying(...islands.map(mana), other), islands, board)).toBeNull();
    }
  });

  it("pays with 1 for a single land, and for a pile of anything but lands", () => {
    expect(pileToPay(paying(mana("card:1")), ["card:1"], board)).toBeNull();
    const treasures = ["card:20", "card:20b"];
    expect(pileToPay(paying(...treasures.map(mana)), treasures, board)).toBeNull();
  });

  it("stops at any other question", () => {
    const color = { ...paying(mana("card:2")), kind: "chooseManaAbility" } as Decision;
    expect(nextOfPile(color, new Set(islands))).toBeNull();
    expect(nextOfPile(paying(), new Set(islands))).toBeNull();
  });
});
