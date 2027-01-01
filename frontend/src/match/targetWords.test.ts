// The owner's choice: a target window says what it is for.
// The owner's choice: the words keep "target", "may" and each count;
// the instruction is "Choose ..."; the decline names the act, not its amount.
import { describe, expect, it } from "vitest";
import { costLine, readNoun, targetTitle, targetWords } from "./targetWords";

describe("target window words", () => {
  it("Boggart Shenanigans: the action, the card's words, what to click, and a way to decline", () => {
    const w = targetWords(
      "Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      "Boggart Shenanigans",
    )!;
    expect(w.title).toBe("Deal 1 damage");
    expect(w.said).toBe("Boggart Shenanigans may deal 1 damage to target player or planeswalker.");
    expect(w.hint).toBe("Choose a target player or planeswalker.");
    expect(w.decline).toBe("Don't deal damage");
  });

  it("a counted X in brackets stays out of what to click", () => {
    const w = targetWords(
      "Gempalm Incinerator may deal 3 damage to target creature (3 Goblins on the battlefield).",
      "Gempalm Incinerator",
    )!;
    expect(w.title).toBe("Deal 3 damage");
    expect(w.hint).toBe("Choose a target creature.");
  });

  it("a spell: no decline, any target", () => {
    const w = targetWords("Lightning Bolt deals 3 damage to any target.", "Lightning Bolt")!;
    expect(w.title).toBe("Deal 3 damage");
    expect(w.hint).toBe("Choose any target.");
    expect(w.decline).toBeNull();
  });

  it("the older 'Name: It deals' form reads as a sentence about the card", () => {
    const w = targetWords("Mogg Fanatic: It deals 1 damage to any target.", "Mogg Fanatic")!;
    expect(w.said).toBe("Mogg Fanatic deals 1 damage to any target.");
    expect(w.title).toBe("Deal 1 damage");
  });

  it("instructions and other subjects", () => {
    expect(
      targetWords("Doom Blade: Destroy target nonblack creature.", "Doom Blade"),
    ).toMatchObject({
      title: "Destroy target nonblack creature",
      hint: "Choose a target nonblack creature.",
    });
    expect(
      targetWords(
        "Target creature you control gets +2/+0 and gains trample until end of turn.",
        "Storm-Charged Slasher",
      ),
    ).toMatchObject({
      said: "Target creature you control gets +2/+0 and gains trample until end of turn.",
      hint: "Choose a target creature you control.",
    });
    expect(
      targetWords("Swords to Plowshares: Exile target creature.", "Swords to Plowshares")?.title,
    ).toBe("Exile target creature");
    expect(
      targetWords("Unsummon: Return target creature to its owner's hand.", "Unsummon")?.title,
    ).toBe("Return target creature");
  });

  it("Sting asks for the opponent, and Commit's title is not cut in the middle", () => {
    expect(
      targetWords(
        "Put a hone counter on Sting for each creature target opponent controls.",
        "Sting, Bilbo's Sword",
      ),
    ).toMatchObject({ title: "Choose an opponent", hint: "Choose an opponent." });
    expect(
      targetWords(
        "Commit: Put target spell or nonland permanent into its owner's library second from the top.",
        "Commit",
      )?.title,
    ).toBe("Put a spell or nonland permanent 2nd from the top");
  });

  it("a target used as a noun keeps it: Spellskite (owner walk-through 2026-11-21)", () => {
    const w = targetWords(
      "Spellskite: Change a target of target spell or ability to Spellskite.",
      "Spellskite",
    )!;
    // It read "Change a an of a spell or ability".
    expect(w.said).toBe("Change a target of target spell or ability to Spellskite.");
    expect(w.title ?? "").not.toMatch(/\ba an\b|\ban of\b/);
    // "target" is kept, as the card says it.
    expect(
      targetWords(
        "Act of Treason: Gain control of target creature until end of turn.",
        "Act of Treason",
      )!.said,
    ).toBe("Gain control of target creature until end of turn.");
  });

  it("Arc Trail's two parts each say their own amount", () => {
    const prompt = "Arc Trail deals 2 damage to any target and 1 damage to any other target.";
    const first = targetWords(prompt, "Arc Trail", { damage: 2 })!;
    expect(first.title).toBe("Deal 2 damage");
    expect(first.hint).toBe("Choose any target.");
    const second = targetWords(prompt, "Arc Trail", { damage: 1, other: true })!;
    expect(second.title).toBe("Deal 1 damage");
    expect(second.hint).toBe("Choose any other target.");
  });

  it("the cost that follows is its own line, not the sentence's", () => {
    const w = targetWords(
      "Wirewood Symbiote: Untap target creature. Next, you'll pay its cost: return an Elf you control to its owner's hand.",
      "Wirewood Symbiote",
    )!;
    expect(w.said).toBe("Untap target creature.");
    expect(
      costLine(
        "Wirewood Symbiote: Untap target creature. Next, you'll pay its cost: return an Elf.",
      ),
    ).toBe("Next, you'll pay its cost: return an Elf.");
  });

  it("an equip's title is its keyword and card", () => {
    expect(
      targetTitle({
        kind: "chooseTargetsFor",
        prompt: "Bonesplitter: Attach to target creature you control.",
        about: { name: "Bonesplitter", keyword: "Equip" },
      }),
    ).toBe("Equip Bonesplitter");
  });

  it("a verb in -es is an instruction too", () => {
    expect(targetWords("Magnetic Theft attaches target Equipment.", "Magnetic Theft")?.title).toBe(
      "Attach target Equipment",
    );
  });

  it("no words, or no target in them: nothing to add", () => {
    expect(targetWords(null, "X")).toBeNull();
    expect(targetWords("Draw a card.", "Opt")).toBeNull();
  });
});

// ("The hint fixed") the target
// hint names the whole kind of thing to click, not the words up to the
// first comma ("Choose a target non-Vampire." was screenshot 4's).
const hint = (prompt: string, name: string | null = null) => targetWords(prompt, name)?.hint;

describe("the target hint reads the whole target phrase", () => {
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

  it("the target ends where the card says what happens next", () => {
    const hint = (words: string, card: string) => targetWords(words, card)!.hint;
    expect(hint("Counter target spell unless its controller pays {3}.", "Mana Leak")).toBe(
      "Choose a target spell.",
    );
    const fight = "Target creature you control fights another target creature.";
    expect(hint(fight, "Pit Fight")).toBe("Choose a target creature you control.");
    const second = { least: 1, most: 1, other: true };
    expect(targetWords(fight, "Pit Fight", second)!.hint).toBe("Choose another target creature.");
    expect(hint("Destroy target creature if it's white.", "Slay")).toBe(
      "Choose a target creature.",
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
      targetWords("Destroy target non-Vampire, non-Werewolf, non-Zombie creature.", null)?.hint,
    ).toBe("Choose a target creature that isn't a Vampire, Werewolf or Zombie.");
  });
});

describe("target titles are whole sentences", () => {
  const title = (name: string, words: string, targets: object = {}) =>
    targetTitle({
      kind: "chooseTargetsFor",
      prompt: `${name}: ${words}`,
      about: { name },
      arrange: { targets: { least: 1, most: 1, ...targets } },
    } as never);

  it.each([
    [
      "Spellskite",
      "Change a target of target spell or ability to Spellskite.",
      "Choose a spell or ability",
    ],
    ["Mindslaver", "You control target player during that player's next turn.", "Choose a player"],
  ])("%s", (name, words, want) => {
    expect(title(name, words)).toBe(want);
  });

  it("HULK SMASH!: each of its 2 creatures by what it does", () => {
    const words =
      "Target creature you control deals damage equal to its power to target creature an opponent controls.";
    expect(title("HULK SMASH!", words)).toBe("Choose a creature you control");
    expect(title("HULK SMASH!", words, { earlier: 1 })).toBe("Choose the creature it damages");
  });

  it("a copy's new target, and what it targets now", () => {
    const w = targetWords(
      "New target for the copy of Make Disappear (now targeting Shock). Pass to keep it.",
      "Make Disappear",
    )!;
    expect(w.title).toBe("New target for the copy");
    expect(w.said).toBe("It targets Shock now. Pass to keep it.");
  });
});
