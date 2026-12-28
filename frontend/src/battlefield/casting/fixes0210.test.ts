// Spec 0210 -- a land, mana rock or mana creature tapped to pay mana never
// wears the numbered gem. The mark itself says it was a mana payment, so the
// held marks (PAY_HOLD_MS) keep the fact after the question is gone.
//
// F-0210-A  payMarks flags the mana payment's picks, and since spec 0210b
//           (Decision 84) Convoke, Improvise and Waterbend's; never a cost pick's.
// F-0210-B  the flag survives withPick (the card just clicked), and withoutPick.

import { describe, expect, it } from "vitest";
import type { Decision } from "../../match/decision";
import { NO_MARKS, payMarks, paysMana, withPick, withoutPick } from "./payPicks";

const picking = {
  word: "TAP",
  tone: "tap",
  lean: false,
  picked: [{ objectId: "card:4", actionId: "unpick:card:4", label: "Mountain" }],
};
const asked = (kind: string) => ({ kind, picking }) as unknown as Decision;

describe("F-0210-A · the payment's picks are flagged", () => {
  it("applyManaToCost: flagged", () => {
    const decision = asked("applyManaToCost");
    expect(paysMana(decision)).toBe(true);
    expect(payMarks(decision).get("card:4")?.mana).toBe(true);
  });

  it("spec 0210b (Decision 84): Convoke, Improvise and Waterbend picks: flagged", () => {
    const decision = asked("chooseCardsForConvokeOrImprovise");
    expect(paysMana(decision)).toBe(true);
    expect(payMarks(decision).get("card:4")?.mana).toBe(true);
  });

  it("cost picks (sacrifice, discard, tap an untapped creature): not flagged", () => {
    for (const kind of ["CostSacrifice", "CostDiscard", "CostTapType"]) {
      expect(paysMana(asked(kind))).toBe(false);
      expect(payMarks(asked(kind)).get("card:4")?.mana).toBe(false);
    }
    expect(paysMana(null)).toBe(false);
  });
});

describe("F-0210-B · the flag survives withPick", () => {
  it("the card just clicked carries the answered question's flag", () => {
    const decision = asked("applyManaToCost");
    const held = withPick(payMarks(decision), picking, "card:5", paysMana(decision));
    expect(held.get("card:4")?.mana).toBe(true);
    expect(held.get("card:5")?.mana).toBe(true);
    expect(withoutPick(held, "card:4").get("card:5")?.mana).toBe(true);
  });

  it("a non-mana pick stays unflagged", () => {
    const held = withPick(NO_MARKS, picking, "card:5", false);
    expect(held.get("card:5")?.mana).toBe(false);
  });
});
