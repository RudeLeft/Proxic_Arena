import { describe, expect, it } from "vitest";
import { cancelWords } from "./cancelWords";

/**
 * Owner 2026-10-22 — Cancel says what it backs out of: the whole cast,
 * with any mana refunded, so nothing is spent.
 */
describe("what Cancel says", () => {
  it("names the spell and where it goes back to, or says nothing happens", () => {
    expect(
      cancelWords({ name: "Arc Trail", kind: "spell", from: "hand", copy: null, copies: null }),
    ).toEqual({
      word: "Cancel",
      of: "Arc Trail",
      sub: "It goes back to your hand. Nothing is spent.",
      act: { word: "Cancel", sub: "Back to your hand (Esc)" },
    });
    expect(
      cancelWords({
        name: "Faithless Looting",
        kind: "spell",
        from: "graveyard",
        copy: null,
        copies: null,
      }).sub,
    ).toBe("It goes back to your graveyard. Nothing is spent.");
    // Spec 0255: a zone too long for the button's line is said short there.
    expect(
      cancelWords({
        name: "Faithless Looting",
        kind: "spell",
        from: "graveyard",
        copy: null,
        copies: null,
      }).act.sub,
    ).toBe("Back where it was (Esc)");
    expect(
      cancelWords({ name: "Gingerbrute", kind: "ability", from: null, copy: null, copies: null })
        .sub,
    ).toBe("The ability is not used. Nothing is spent.");
    expect(cancelWords(null)).toEqual({
      word: "Cancel",
      sub: "Back out. Nothing is spent.",
      act: { word: "Cancel", sub: "Nothing is spent (Esc)" },
    });
  });
});
