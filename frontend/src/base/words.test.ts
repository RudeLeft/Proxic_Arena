import { describe, expect, it } from "vitest";
import {
  andList,
  article,
  capitalNumber,
  countWords,
  eachOnce,
  numberWord,
  ordinalWord,
  plural,
  someWords,
  symbolWords,
  timesWord,
  withArticle,
} from "./words";

describe("a list of names", () => {
  it("names each once, with how often it came", () => {
    const names = ["Enduring Ideal", "Ponder", "Enduring Ideal", "Enduring Ideal"];
    expect(eachOnce(names)).toEqual(["Enduring Ideal, 3 times", "Ponder"]);
  });
});

// The page's one number-word helper and one mana-words helper.
describe("numbers in sentences", () => {
  it('says every count in digits, "one" for one thing', () => {
    expect(numberWord(0)).toBe("0");
    expect(numberWord(1)).toBe("one");
    expect(numberWord(7)).toBe("7");
    expect(numberWord(10)).toBe("10");
    expect(numberWord(11)).toBe("11");
    expect(numberWord(-3)).toBe("-3");
    expect(capitalNumber(3)).toBe("3");
    expect(ordinalWord(2)).toBe("second");
    expect(ordinalWord(12)).toBe("12th");
    expect(ordinalWord(21)).toBe("21st");
    expect(timesWord(1)).toBe("once");
    expect(timesWord(2)).toBe("twice");
    expect(timesWord(3)).toBe("3 times");
  });

  it("counts a noun, with a or an for one", () => {
    expect(countWords(2, "card")).toBe("2 cards");
    expect(countWords(1, "card")).toBe("one card");
    expect(countWords(0, "card")).toBe("no cards");
    expect(countWords(12, "Goblin token")).toBe("12 Goblin tokens");
    expect(countWords(3, "copy")).toBe("3 copies");
    expect(someWords(1, "Island")).toBe("an Island");
    expect(someWords(1, "card")).toBe("a card");
    expect(withArticle("Elf Warrior token")).toBe("an Elf Warrior token");
    expect(article("one-eyed giant")).toBe("a");
    expect(article("8/8")).toBe("an");
    expect(article("11/11")).toBe("an");
    expect(article("110/110")).toBe("a");
    expect(article("hourglass counter")).toBe("an");
    expect(article("Urza's Saga")).toBe("an");
    expect(article("urn")).toBe("an");
    expect(article("Unicorn")).toBe("a");
    expect(plural("Elf")).toBe("Elves");
    expect(andList(["Ann", "Cal"])).toBe("Ann and Cal");
    expect(andList(["A", "B", "C"])).toBe("A, B and C");
  });
});

describe("mana in words", () => {
  it("says each symbol in words", () => {
    expect(symbolWords("R")).toBe("red");
    expect(symbolWords("{2}")).toBe("2 generic");
    expect(symbolWords("W/U")).toBe("white or blue");
    expect(symbolWords("G/P")).toBe("green Phyrexian");
    expect(symbolWords("C")).toBe("colorless");
    expect(symbolWords("T")).toBe("tap");
  });
});
