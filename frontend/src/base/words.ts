/**
 * The game's words as a player reads them: the one
 * number-word helper and the one mana-words helper every window, label
 * and note uses (docs/game/PLAYER_WORDS.md).
 *
 * The owner's rules (the owner's choice): every number
 * in our own words is a digit ("Draw 2 cards?", "Bob drew 7 cards", "3
 * triggers at once"); "a"/"an" stays for one thing, "once" and "twice"
 * stay ("3 times" from three), "first" to "tenth" stay words, zero reads
 * "no cards". A card's own printed text never comes through here and stays
 * as printed ("Draw two cards"). Words only: nothing here decides anything
 * about the game.
 */

/**
 * A count in our own words: "one" for one thing, where "a" or
 * "an" can't stand ("Choose up to one more target"; the digit 1 is only the
 * board's own figures), every other count in digits ("0", "2", "7", "12").
 */
export function numberWord(n: number): string {
  return n === 1 ? "one" : String(n);
}

/** First letter up: "Draw 2 cards", to begin a sentence or a title. */
export function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** First letter down, to go on inside a sentence: "draw 2 cards". */
export function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/**
 * The owner's choice: a change, signed, with the true
 * minus: "+3", "−4", "+0". The one copy (states, the close-up and the size floats
 * read it); a card's own words keep the game's hyphen.
 */
export function signed(n: number): string {
  return n < 0 ? `−${-n}` : `+${n}`;
}

/** {@link numberWord} at a sentence's start: "One", "7". */
export function capitalNumber(n: number): string {
  return capital(numberWord(n));
}

const ORDINALS = [
  "zeroth",
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
] as const;

/** "first" to "tenth" as words, then "11th", "12th", "21st"... */
export function ordinalWord(n: number): string {
  if (Number.isInteger(n) && n >= 0 && n <= 10) return ORDINALS[n]!;
  return ordinalNumber(n);
}

/**
 * A place in figures, for a standing ("1st", "2nd", "3rd", "11th", "23rd"):
 * Account's place in a ring, beside the Hall's "#1".
 */
export function ordinalNumber(n: number): string {
  const tens = Math.abs(n) % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? "th"
      : n % 10 === 1
        ? "st"
        : n % 10 === 2
          ? "nd"
          : n % 10 === 3
            ? "rd"
            : "th";
  return `${n}${suffix}`;
}

/** "once", "twice", then "3 times" ... "12 times". */
export function timesWord(n: number): string {
  if (n === 1) return "once";
  if (n === 2) return "twice";
  return `${numberWord(n)} times`;
}

const IRREGULAR: Record<string, string> = {
  Elf: "Elves",
  elf: "elves",
  Wolf: "Wolves",
  wolf: "wolves",
  Dwarf: "Dwarves",
  dwarf: "dwarves",
  Mouse: "Mice",
  mouse: "mice",
  Sheep: "Sheep",
  Fish: "Fish",
  energy: "energy",
  experience: "experience",
  mana: "mana",
  copy: "copies",
};

/** The plural of a noun: "card" "cards", "copy" "copies", "Elf" "Elves". */
export function plural(noun: string): string {
  for (const [one, many] of Object.entries(IRREGULAR)) {
    if (noun.endsWith(one)) return noun.slice(0, noun.length - one.length) + many;
  }
  if (/[^aeiou]y$/.test(noun)) return `${noun.slice(0, -1)}ies`;
  if (/(s|x|ch|sh)$/.test(noun)) return `${noun}es`;
  return `${noun}s`;
}

/** "2 cards", "one card", "12 cards", "no cards" (zero reads "no"). */
export function countWords(n: number, noun: string, many: string = plural(noun)): string {
  if (n === 0) return `no ${many}`;
  return `${numberWord(n)} ${n === 1 ? noun : many}`;
}

/** "1,234". */
export const thousands = (n: number): string => n.toLocaleString("en-US");

/** "1 card", "2 cards", "1,234 cards": a count on a page, in digits. */
export function counted(n: number, noun: string, many: string = plural(noun)): string {
  return `${thousands(n)} ${n === 1 ? noun : many}`;
}

/**
 * The owner's choice: every one of [n]: "both"
 * for two, "all 3" for more (a game value, in digits, as the canvas has it).
 */
export function allWord(n: number): string {
  return n === 2 ? "both" : `all ${n}`;
}

/** "a" or "an" before [word], by its sound where the letter misleads ("a one-shot", "an 8/8"). */
export function article(word: string): "a" | "an" {
  const w = word.trim().toLowerCase();
  if (w === "") return "a";
  if (/^(one|uni|use|eu)/.test(w)) return "a";
  if (/^\d/.test(w)) return /^(8|1[18](?!\d))/.test(w) ? "an" : "a";
  return /^([aeiou]|hour|heir|hon(est|or))/.test(w) ? "an" : "a";
}

/** "an Island", "a Forest". */
export function withArticle(word: string): string {
  return `${article(word)} ${word}`;
}

/** "a card", "an Island", "2 cards": one is "a" / "an", else {@link countWords}. */
export function someWords(n: number, noun: string, many: string = plural(noun)): string {
  return n === 1 ? withArticle(noun) : countWords(n, noun, many);
}

/** "A", "A and B", "A, B and C" ("" for none). */
export function andList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** Each name once, with how often it came: "Enduring Ideal, 3 times", "Ponder". */
export function eachOnce(names: readonly string[]): string[] {
  return [...new Set(names)].map((name) => {
    const n = names.filter((other) => other === name).length;
    return n === 1 ? name : `${name}, ${timesWord(n)}`;
  });
}

/** "A", "A or B", "A, B or C". */
export function orList(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}`;
}

// --- The five colours: ONE table for every page and the game --------

/** The five colours' mana letters, in WUBRG order. */
export const WUBRG = ["W", "U", "B", "R", "G"] as const;
export type ColourLetter = (typeof WUBRG)[number];
/** The five colours' words, in the same order. */
export const COLOUR_WORDS = ["white", "blue", "black", "red", "green"] as const;
type ColourWord = (typeof COLOUR_WORDS)[number];
/** The pages' names of the colours and of no colour ("R" "Red", "C" "Colorless"). */
export const COLOUR_NAMES: Record<string, string> = {
  ...Object.fromEntries(WUBRG.map((letter, i) => [letter, capital(COLOUR_WORDS[i]!)])),
  C: "Colorless",
};

/** A colour's word from its mana letter ("R" "red"); undefined for any other letter. */
export function colourWord(letter: string): ColourWord | undefined {
  return COLOUR_WORDS[WUBRG.indexOf(letter as ColourLetter)];
}

/** A colour's mana letter from its word, in any case ("Red" "R"); undefined for any other word. */
export function colourLetter(word: string): ColourLetter | undefined {
  return WUBRG[COLOUR_WORDS.indexOf(word.trim().toLowerCase() as ColourWord)];
}

// --- Mana, in words (hover notes) ------------------------------------------------

const OTHER_MANA_WORDS: Record<string, string> = { C: "colorless", S: "snow" };

/**
 * One mana symbol's words, without its braces: "R" "red", "2" "2 generic",
 * "W/U" "white or blue", "G/P" "green Phyrexian", "2/W" "2 generic or
 * white", "X" "X", "T" "tap", "Q" "untap", "E" "energy". Unknown ones are
 * said as they are.
 */
export function symbolWords(symbol: string): string {
  const s = symbol.replace(/[{}]/g, "").toUpperCase();
  if (/^\d+$/.test(s)) return `${numberWord(Number(s))} generic`;
  if (s === "T") return "tap";
  if (s === "Q") return "untap";
  if (s === "E") return "energy";
  if (s === "X" || s === "Y" || s === "Z") return s;
  if (s === "CHAOS") return "chaos";
  const word = colourWord(s) ?? OTHER_MANA_WORDS[s];
  if (word) return word;
  const parts = s.split("/");
  if (parts.length === 2) {
    const [a, b] = parts as [string, string];
    if (b === "P") return `${symbolWords(a)} Phyrexian`;
    return `${symbolWords(a)} or ${symbolWords(b)}`;
  }
  if (parts.length === 3 && parts[2] === "P") {
    return `${symbolWords(parts[0]!)} or ${symbolWords(parts[1]!)} Phyrexian`;
  }
  return s;
}

/** (page2) card text in pieces: plain words, and runs of mana symbols to draw. */
export function manaTextParts(text: string): { shown: string; mana: boolean }[] {
  const pieces: { shown: string; mana: boolean }[] = [];
  let at = 0;
  for (const m of text.matchAll(/((?:\{[^}]+\})+)/g)) {
    if (m.index > at) pieces.push({ shown: text.slice(at, m.index), mana: false });
    pieces.push({ shown: m[0], mana: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) pieces.push({ shown: text.slice(at), mana: false });
  return pieces;
}

/**
 * (page2) a symbol as the pictures name it ("WU", "2W", "RP",
 * "WUP", "R", "1") back in the game's notation, without braces ("W/U",
 * "2/W", "R/P", "W/U/P"), for {@link symbolWords}.
 */
export function pictureSymbol(symbol: string): string {
  const s = symbol.replace(/[{}]/g, "").toUpperCase();
  if (s.includes("/") || /^\d+$/.test(s) || s.length < 2 || s === "CHAOS") return s;
  return s.split("").join("/");
}

/**
 * The owner's choice: a length of time in a small space, one way
 * everywhere: "29 min", "1 hour", "17 hours".
 */
export function shortTime(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours === 1 ? "1 hour" : `${hours} hours`;
}

/** The joining words: small in a title unless they come first or last. */
const JOINING = new Set("a an the and or of in on at to for with from by".split(" "));

/**
 * The owner's choice: [text] with its main words capitalized, for a
 * title or a button: "Choose a Creature", "Keep This Hand?". A whole sentence
 * (it ends with a full stop) stays as it is, and so do a card's printed words
 * ("Target creature gets -2/-2 until end of turn"), quoted words, mana
 * symbols and [names]. [starts], [ends]: false when words stand before or after it.
 */
export function mainWords(
  text: string,
  names: readonly string[] = [],
  starts = true,
  ends = true,
): string {
  if (/\.\s*$|^Target [a-z]/.test(text)) return text;
  const kept = [
    /"[^"]*"|“[^”]*”|\{[^}]*\}/.source,
    ...names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  ].join("|");
  const last = ends ? text.replace(/\W+$/, "").length : Infinity;
  let first = starts;
  return text.replace(
    new RegExp(`(?<![\\w'])(?:(?:${kept})(?!\\w)|[A-Za-z][\\w']*)`, "g"),
    (word, at: number) => {
      const joins =
        JOINING.has(word) && !first && !/:\s*$/.test(text.slice(0, at)) && at + word.length < last;
      first = false;
      if (joins || names.includes(word) || !/^[a-z]/.test(word)) return word;
      return word[0]!.toUpperCase() + word.slice(1);
    },
  );
}
