// Spec 0290 -- the capitals standard's main words, from what a player reads.
import { describe, expect, it } from "vitest";
import { mainWords } from "../base/words";

describe("a title or a button in main words", () => {
  it.each([
    ["Choose a creature", "Choose a Creature"],
    ["Keep this hand?", "Keep This Hand?"],
    ["Put them back in order", "Put Them Back in Order"],
    ["Keep it on", "Keep It On"],
    ["Don't pay", "Don't Pay"],
    ["Pay {r} for Mana Leak?", "Pay {r} for Mana Leak?"],
    ["Choose a face-down card", "Choose a Face-Down Card"],
    ["Bob: in effect for you", "Bob: In Effect for You"],
    // A card's printed words stay as printed.
    ["Target creature gets -2/-2", "Target creature gets -2/-2"],
    // A whole sentence is read, not named.
    ["Put them on the bottom of your library.", "Put them on the bottom of your library."],
    ['Name it "the best of all"', 'Name It "the best of all"'],
  ])("%s", (said, shown) => expect(mainWords(said)).toBe(shown));

  it("a player's or a card's name stays as it is written", () => {
    expect(mainWords("Look at pat's hand", ["pat"])).toBe("Look at pat's Hand");
    expect(mainWords("Give it to big mike?", ["big mike"])).toBe("Give It to big mike?");
  });

  it("words that carry on from others keep a joining word small", () => {
    expect(mainWords("of your cards", [], false)).toBe("of Your Cards");
  });
});
