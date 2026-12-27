// Spec 0273 -- the Windows Deck Builder's text and type-line rules, as its
// search reads them (Proxic_Deck_Builder mtgdb/database/semantics.py; ported,
// ISO-002). The server folds the stored side the same way (cards/CardText.kt,
// checked against the Windows importer by CardRowTest); these fold what is
// typed, and read the type lines and costs the search file carries.

/** Python's str.casefold for the letters card text holds: whole-string upper (ß to SS), then each letter lower. */
export function caseFold(text: string): string {
  let out = "";
  for (const c of text.toUpperCase()) out += c.toLowerCase();
  return out;
}

const FOLD_LETTERS: Record<string, string> = {
  æ: "ae",
  œ: "oe",
  ø: "o",
  ð: "d",
  þ: "th",
  đ: "d",
  ł: "l",
};

function isAscii(text: string): boolean {
  for (let i = 0; i < text.length; i += 1) if (text.charCodeAt(i) > 127) return false;
  return true;
}

/** A name as typed on any keyboard: "Éowyn" and "eowyn", "Æther Vial" and "aether vial" fold alike. */
export function foldSearchText(value: string): string {
  if (isAscii(value)) return value.toLowerCase();
  const stripped = value.normalize("NFKD").replace(/\p{Mn}/gu, "");
  let out = "";
  for (const c of caseFold(stripped)) out += FOLD_LETTERS[c] ?? c;
  return out;
}

const RULES_PUNCTUATION: Record<string, string> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201a": "'",
  "\u201b": "'",
  "`": "'",
  "\u00b4": "'",
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
  "\u00a0": " ",
};

/** Python's str.split() whitespace (which includes four control characters). */
const PY_SPACE =
  // eslint-disable-next-line no-control-regex -- Python splits on them, so the port does
  /[\t\n\u000b\u000c\r\u001c-\u001f \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/;

/** Words split as Python's str.split() splits them. */
export function pySplit(text: string): string[] {
  return text.split(PY_SPACE).filter((word) => word !== "");
}

/** Typed rules text, folded as the stored copy is: smart punctuation, sentence marks and spacing, case. */
export function normalizeRulesText(value: string): string {
  let plain = "";
  for (const c of value) plain += RULES_PUNCTUATION[c] ?? c;
  return caseFold(pySplit(plain.replace(/[.,;:!?]+/g, " ")).join(" "));
}

/** The key a type-line word or a catalog value is compared by. */
export function typeKey(value: string): string {
  return caseFold(value.replaceAll("\u2019", "'").replaceAll("\u2018", "'"));
}

const FACE_SPLIT = /\s*\/\/\s*/;

/** (type and supertype words, subtype text) for one face: the dash, en dash or spaced hyphen splits them. */
function splitTypeLine(line: string): [string, string] {
  const face = line.split(FACE_SPLIT)[0] ?? "";
  const match = /\s+(?:—|–|-)\s+/.exec(face);
  if (!match) return [face.trim(), ""];
  return [face.slice(0, match.index).trim(), face.slice(match.index + match[0].length).trim()];
}

/** Every face's (left, right) parts. */
export function typeLineFaces(typeLine: string): [string, string][] {
  return typeLine
    .split(FACE_SPLIT)
    .map((fragment) => fragment.trim())
    .filter((fragment) => fragment !== "")
    .map(splitTypeLine);
}

/** The left-side words and the subtype text of one face; old "Summon X" reads as "Creature — X". */
export function semanticFaceParts(left: string, right: string): [string[], string] {
  const words = pySplit(left);
  if (!right && words.length > 0 && typeKey(words[0]!) === "summon") {
    return [["Creature"], words.slice(1).join(" ").trim()];
  }
  return [words, right.trim()];
}

/** Every face's left-side word keys and normalized subtype text. */
export function typeLineSearchParts(typeLine: string): { left: string[][]; subtypes: string[] } {
  const left: string[][] = [];
  const subtypes: string[] = [];
  for (const [l, r] of typeLineFaces(typeLine)) {
    const [words, subtype] = semanticFaceParts(l, r);
    const keys = words.map(typeKey).filter((key) => key !== "");
    if (keys.length > 0) left.push(keys);
    const normalized = pySplit(typeKey(subtype)).join(" ");
    if (normalized) subtypes.push(normalized);
  }
  return { left, subtypes };
}

/** W U B R G C as bits 1, 2, 4, 8, 16, 32 (the list's colour masks). */
export const COLOR_BITS: Record<string, number> = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 };

/** Every face's cost as one string: a split card's already holds both halves. */
export function combinedManaCost(front: string, back: string): string {
  if (front && back) return `${front} // ${back}`;
  return front || back;
}

/** Each physical mana symbol's colours (W U B R G C bits): a hybrid is one symbol of two colours. */
export function symbolColors(manaCost: string): number[] {
  const out: number[] = [];
  for (const match of manaCost.matchAll(/\{([^}]+)\}/g)) {
    let mask = 0;
    for (const part of match[1]!.toUpperCase().split("/")) mask |= COLOR_BITS[part] ?? 0;
    out.push(mask);
  }
  return out;
}

/** The Minimum box's threshold: empty, below one or not a number all mean colour presence alone. */
export function pipThreshold(minimum: number | null): number {
  if (minimum === null || !Number.isFinite(minimum)) return 1;
  return Math.max(1, Math.trunc(minimum));
}

/** A stat the search reads as a number: only digits, "." and "-" ("+1" and "*" are not). */
export function globNumeric(value: string | null): boolean {
  return value !== null && value !== "" && !/[^0-9.-]/.test(value);
}

/** SQLite's CAST(x AS REAL) of such a stat: its longest leading number, else 0. */
export function castReal(value: string): number {
  const match = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(value.trim());
  return match ? Number(match[0]) : 0;
}

/** SQLite's CAST(x AS INTEGER) of a collector number: its leading integer, else 0. */
export function castInteger(value: string): number {
  const match = /^\s*[-+]?\d+/.exec(value);
  return match ? Number(match[0]) : 0;
}

/** SQLite's LIKE / COLLATE NOCASE fold: A-Z only. */
export function asciiLower(text: string): string {
  return text.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

/** `name COLLATE NOCASE` / SQLite BINARY order. */
export function binary(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Python's sorted(key=str.casefold). */
export function byCaseFold(a: string, b: string): number {
  return binary(caseFold(a), caseFold(b));
}

export function sortedUnique(values: readonly string[]): string[] {
  return [...new Set(values)].sort(binary);
}

export function clean(values: readonly string[]): string[] {
  return values.map((value) => value.trim()).filter((value) => value !== "");
}
