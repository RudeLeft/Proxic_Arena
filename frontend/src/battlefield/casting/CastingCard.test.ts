// Spec 0042 — the spell being cast: its cost as it is paid, its colour.

import { describe, expect, it } from "vitest";
import type { Decision } from "../../match/decision";
import { optionalCostTitle } from "../../match/questionWords";
import { clickOn, type Question } from "../board/interaction";
import { costPips, emberColour, stillOwing } from "./CastingCard";

describe("the cost under the card being cast", () => {
  it("reads Forge's own still owing", () => {
    expect(stillOwing(["Plains — still owing {2}{W}", null])).toEqual(["2", "W"]);
    expect(stillOwing(["Choose a target"])).toBeNull();
  });

  it("lights each symbol once paid; generic mana one pip per point (spec 0058, item 6)", () => {
    const g = (paid: boolean) => ({ symbol: "1", paid, generic: true });
    expect(costPips("{2}{W}", null)).toEqual([g(false), g(false), { symbol: "W", paid: false }]);
    expect(costPips("{2}{W}", ["1", "W"])).toEqual([
      g(true),
      g(false),
      { symbol: "W", paid: false },
    ]);
    expect(costPips("{2}{W}", ["2"])).toEqual([g(false), g(false), { symbol: "W", paid: true }]);
    expect(costPips("{2}{W}", [])).toEqual([g(true), g(true), { symbol: "W", paid: true }]);
  });
});

describe("the sparks' colour", () => {
  it("is the card's one colour, gold for several or none", () => {
    expect(emberColour("{R}")).toBe("#ff7a3d"); // spec 0171: one name with the attack glow's #ff7a3d
    expect(emberColour("{1}{W}{W}")).toBe("#f2e6b0"); // spec 0171: one name with #f2e6b0
    expect(emberColour("{W}{U}")).toBe("#f2c46a"); // spec 0171: COLOUR.gold
    expect(emberColour(null)).toBe("#f2c46a"); // spec 0171: COLOUR.gold
  });
});

describe("an optional cost asked as itself", () => {
  it("names a single cost, and says so for several", () => {
    const one = {
      options: [{ label: "Bargain – Sacrifice an artifact, enchantment or token" }],
    } as unknown as Decision;
    expect(optionalCostTitle(one)).toBe("Bargain?");
    const two = {
      options: [{ label: "Kicker – {2}" }, { label: "Buyback – {3}" }],
    } as unknown as Decision;
    expect(optionalCostTitle(two)).toBe("Pay optional costs?");
  });
});

describe("a click on an attacker or blocker", () => {
  it("takes it back, even when it could also block another", () => {
    const options = [
      { actionId: "blocker:card:4", label: "Sinew Sliver", objectId: "card:4", payable: true },
      {
        actionId: "unblock:card:4",
        label: "Stop blocking — Sinew Sliver",
        objectId: "card:4",
        payable: true,
      },
    ];
    const question = {
      context: "choose",
      onBoard: new Map([["card:4", options]]),
      listed: [],
      canPass: true,
    } as unknown as Question;
    expect(clickOn(question, "card:4")).toEqual({ kind: "answer", actionId: "unblock:card:4" });
  });
});

// Spec 0068's F-0068-A (always the middle of the screen) is superseded by
// spec 0110: the card waits at the stack's next slot, big. Its geometry is
// proven in stepAside.test.ts (F-0110-A).
