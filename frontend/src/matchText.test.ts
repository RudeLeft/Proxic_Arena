// Spec 0109, item 5 (canvas "5", "The hint fixed") -- F-0109-B: the target
// hint names the whole kind of thing to click, not the words up to the
// first comma ("Choose a target non-Vampire." was screenshot 4's).

import { describe, expect, it } from "vitest";
import { readNoun, targetWords } from "./matchText";

const hint = (prompt: string, name: string | null = null) => targetWords(prompt, name)?.hint;

describe("F-0109-B · the target hint reads the whole target phrase", () => {
  it("a run of non- words: the noun, then what it isn't", () => {
    expect(hint("Destroy target non-Vampire, non-Werewolf, non-Zombie creature.")).toBe(
      "Choose a target creature that isn't a Vampire, Werewolf or Zombie.",
    );
    // The same run with "or", and one alone.
    expect(hint("Exile target non-Angel, non-Demon, or non-Dragon creature.")).toBe(
      "Choose a target creature that isn't an Angel, Demon or Dragon.",
    );
    expect(hint("Destroy target non-Human creature.")).toBe(
      "Choose a target creature that isn't a Human.",
    );
  });

  it('a list with "or" is read whole', () => {
    expect(hint("Destroy target artifact, enchantment, or land.")).toBe(
      "Choose a target artifact, enchantment, or land.",
    );
    expect(hint("Shock deals 2 damage to target creature or planeswalker.")).toBe(
      "Choose a target creature or planeswalker.",
    );
  });

  it("counts: two, up to one", () => {
    expect(hint("Tap two target creatures.")).toBe("Choose two target creatures.");
    expect(hint("Return up to one target creature to its owner's hand.")).toBe(
      "Choose up to one target creature.",
    );
    expect(hint("Return up to one target non-Vampire, non-Zombie creature.")).toBe(
      "Choose up to one target creature that isn't a Vampire or Zombie.",
    );
  });

  // The worker's own sentences for these cards, with the least and the most targets it sends.
  it.each([
    [
      "Destroy any number of target creatures.",
      { least: 0, most: 12 },
      "Choose any number of target creatures.",
    ],
    [
      "Return X target creatures to their owners' hands.",
      { least: 3, most: 3 },
      "Choose X target creatures.",
    ],
    ["Destroy X target artifacts.", { least: 0, most: 6 }, "Choose X target artifacts."],
    [
      "Distribute two +1/+1 counters among one or two target creatures.",
      { least: 1, most: 2 },
      "Choose one or two target creatures.",
    ],
    [
      "Aerial Volley deals 3 damage divided as you choose among one, two, or three target creatures with flying.",
      { least: 1, most: 3 },
      "Choose one, two, or three target creatures.",
    ],
    [
      "One or more target creatures become red until end of turn.",
      { least: 1, most: 5 },
      "Choose one or more target creatures.",
    ],
    [
      "Up to one other target creature you control gains flying.",
      { least: 0, most: 1 },
      "Choose up to one other target creature you control.",
    ],
    [
      "Untap two other target permanents.",
      { least: 2, most: 2 },
      "Choose two other target permanents.",
    ],
    [
      "Return up to X target cards to your hand.",
      { least: 0, most: 4 },
      "Choose up to X target cards.",
    ],
    ["Destroy six target creatures.", { least: 6, most: 6 }, "Choose six target creatures."],
    [
      "Exile any number of target creature and/or planeswalker cards from graveyards.",
      { least: 0, most: 9 },
      "Choose any number of target creature and/or planeswalker cards.",
    ],
    [
      "Up to two target creatures each get +1/+0 until end of turn.",
      { least: 0, most: 2 },
      "Choose up to two target creatures.",
    ],
  ])("the count is the card's own: %s", (prompt, counts, said) => {
    expect(targetWords(prompt, null, counts)?.hint).toBe(said);
  });

  it("a sentence with two targets: each window asks for its own", () => {
    const prompt =
      "Chandra, Pyromaster deals 1 damage to target player or planeswalker and 1 damage to up to one target creature.";
    expect(targetWords(prompt, null, { least: 1, most: 1 })?.hint).toBe(
      "Choose a target player or planeswalker.",
    );
    expect(targetWords(prompt, null, { least: 0, most: 1 })?.hint).toBe(
      "Choose up to one target creature.",
    );
  });

  it("a comma that is not a list still ends the phrase", () => {
    expect(hint("Tap target creature, then draw a card.")).toBe("Choose a target creature.");
    expect(hint("Target creature gets +2/+2 until end of turn.")).toBe("Choose a target creature.");
  });

  it("words that can't be read as a kind: a highlighted card", () => {
    expect(hint("Destroy target non-Vampire, its controller draws a card.")).toBe(
      "Choose a highlighted card.",
    );
    expect(readNoun("non-Vampire.", true)).toBeNull();
  });

  it("the short window's line says Choose", () => {
    expect(
      targetWords("Destroy target non-Vampire, non-Werewolf, non-Zombie creature.", null)?.choose,
    ).toBe("Choose a target creature that isn't a Vampire, Werewolf or Zombie.");
  });
});
