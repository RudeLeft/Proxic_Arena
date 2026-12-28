// Spec 0255 (Phase 12 Decision 122, AGENTS UI-020) -- the act button is one
// box that never grows: each of its two lines is ONE line, and the game's
// own words are never cut with "…". This module knows how wide a line is,
// so the words can choose a shorter form where the long one would not fit
// (and the test can check them all).
//
// The button's words are drawn in the app's two faces (spec 0288), both sent
// with the app, so they are the same letters on every computer: Beleren for a
// button's heading, Inter for whose move it is and the short line.
//
// The widths below are each letter's advance in thousandths of the letter
// size, read with the canvas's measureText in Chrome from assets/fonts
// (card-title, inter-400, inter-600). A letter not in the list counts as a "W".

/** The letters measured, in the order of the width lists (the printable ASCII, then five more). */
const LETTERS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...[0x2026, 0x00b7, 0x2019, 0x2013, 0x2014].map((code) => String.fromCharCode(code)),
];

// prettier-ignore
const WIDTHS = {
  inter: [281,288,466,633,642,982,644,300,365,365,501,662,288,460,288,360,631,407,610,618,646,593,620,566,619,620,288,302,662,662,662,511,966,690,654,730,722,601,590,746,743,269,571,672,565,903,753,765,639,765,644,642,646,744,690,985,682,679,629,365,360,365,471,456,323,562,612,571,612,583,370,613,591,242,242,549,242,876,591,600,612,612,376,528,327,591,562,818,546,562,552,426,333,426,662,864,288,261,500,1000],
  inter600: [252,321,523,644,650,1004,663,326,373,373,540,673,319,465,319,379,660,423,623,636,666,612,640,576,640,640,319,329,673,673,673,543,999,728,659,737,722,605,588,749,746,277,580,703,565,922,759,769,645,773,652,650,660,736,728,1020,720,713,652,373,379,373,481,469,351,574,624,583,624,591,389,625,612,262,262,569,262,900,612,609,624,624,397,549,353,612,587,839,569,588,566,455,359,455,673,956,319,294,500,1000],
  card: [240,296,405,620,453,860,630,215,347,347,265,620,276,523,276,414,620,450,524,495,569,524,588,494,596,588,276,276,620,620,620,536,780,639,601,592,697,543,490,689,705,350,355,660,505,840,675,718,590,718,635,509,550,645,600,900,648,600,527,347,355,347,620,500,400,511,590,492,585,510,370,500,595,295,295,551,295,836,596,566,590,580,425,405,375,590,510,740,545,510,458,347,300,347,620,870,276,276,671,831],
} as const;

/**
 * The room for the words, in px: the 216 px box less its 1 px edges, its
 * padding (5 left, 6 right), the 46 px coin and the 8 px gap after it
 * (game.css `.gs-act, .gs-waiting`; the test reads it from there).
 */
export const ACT_ROOM = 149;

/** Spare room for a browser's own rounding of the letters. */
const SPARE = 1.02;

/**
 * The act button's lines: `heading` a button's words (`.gs-act-word`,
 * `.gs-waiting-word`: Beleren, 16 px); `name` whose move it is
 * (`.gs-waiting-name`: Inter 600, 16 px); `line` the short line under either
 * (`.gs-act-sub`, `.gs-waiting-sub`: Inter, 12 px).
 */
export type ActFace = "heading" | "name" | "line";

const FACES = {
  heading: [16, WIDTHS.card],
  name: [16, WIDTHS.inter600],
  line: [12, WIDTHS.inter],
} as const;

const W = LETTERS.indexOf("W");

/** How wide [text] is on the act button in [face] (px). */
export function actWidth(text: string, face: ActFace): number {
  const [size, widths] = FACES[face];
  let sum = 0;
  for (const letter of text) {
    const at = LETTERS.indexOf(letter);
    sum += widths[at < 0 ? W : at]!;
  }
  return (size * SPARE * sum) / 1000;
}

/** Does [text] fit on one line of the act button? */
export function fitsAct(text: string, face: ActFace): boolean {
  return actWidth(text, face) <= ACT_ROOM;
}

/** The first of [lines] that fits on one line in [face]; the last when none does. */
export function fitted(face: ActFace, ...lines: [string, ...string[]]): string {
  return lines.find((line) => fitsAct(line, face)) ?? lines[lines.length - 1]!;
}
