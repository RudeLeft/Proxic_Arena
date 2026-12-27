// Spec 0055 (owner 2026-11-06): a target window says what it is for.
// Spec 0172 (Decision 31): the words keep "target", "may" and each count;
// the instruction is "Choose ..."; the decline names the act, not its amount.
import { describe, expect, it } from "vitest";
import { costLine, targetTitle, targetWords } from "./matchText";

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

  it("Spec 0058 item 3: a counted X in brackets stays out of what to click", () => {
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

  it("a target used as a noun keeps it: Spellskite (owner walk-through 2026-11-21)", () => {
    const w = targetWords(
      "Spellskite: Change a target of target spell or ability to Spellskite.",
      "Spellskite",
    )!;
    // It read "Change a an of a spell or ability".
    expect(w.said).toBe("Change a target of target spell or ability to Spellskite.");
    expect(w.title ?? "").not.toMatch(/\ba an\b|\ban of\b/);
    // Spec 0172: "target" is kept, as the card says it.
    expect(
      targetWords(
        "Act of Treason: Gain control of target creature until end of turn.",
        "Act of Treason",
      )!.said,
    ).toBe("Gain control of target creature until end of turn.");
  });

  it("Spec 0172: Arc Trail's two parts each say their own amount", () => {
    const prompt = "Arc Trail deals 2 damage to any target and 1 damage to any other target.";
    const first = targetWords(prompt, "Arc Trail", { damage: 2 })!;
    expect(first.title).toBe("Deal 2 damage");
    expect(first.hint).toBe("Choose any target.");
    const second = targetWords(prompt, "Arc Trail", { damage: 1, other: true })!;
    expect(second.title).toBe("Deal 1 damage");
    expect(second.hint).toBe("Choose any other target.");
  });

  it("Spec 0172: the cost that follows is its own line, not the sentence's", () => {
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

  it("Spec 0172: an equip's title is its keyword and card", () => {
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
