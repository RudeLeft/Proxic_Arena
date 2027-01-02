// The owner's choice (AGENTS UI-020): the act button is one
// box that never grows: each of its two lines is ONE line, and the game's
// own words are never cut with "…". This module knows how wide a line is,
// so the words can choose a shorter form where the long one would not fit
// (and the test can check them all).
//
// The button's words are drawn in the app's two faces, both sent
// with the app, so they are the same letters on every computer: Beleren for a
// button's heading, the reading font for whose move it is and the short line.
//
// The widths below are each letter's advance in thousandths of the letter
// size: card-title's read with the canvas's measureText in Chrome, the reading font's from
// its files (source-serif-400 and -600) at the 102.2% that styles.css draws it. A letter not in the list counts as a "W".

/** The letters measured, in the order of the width lists (the printable ASCII, then five more). */
const LETTERS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...[0x2026, 0x00b7, 0x2019, 0x2013, 0x2014].map((code) => String.fromCharCode(code)),
];

// prettier-ignore
const WIDTHS = {
  reading: [240,295,381,537,523,935,741,186,362,362,462,545,308,324,308,344,530,530,530,530,530,530,530,530,530,530,308,308,545,545,545,424,852,711,659,665,745,640,614,725,823,382,387,710,624,944,774,743,623,743,692,545,637,763,712,1013,679,669,587,337,344,337,545,524,409,542,618,520,611,537,372,556,641,326,300,591,326,958,645,582,622,599,455,465,355,626,566,830,567,573,490,362,296,362,545,842,308,226,524,831],
  reading600: [232,321,424,556,544,947,749,212,383,383,461,556,311,338,311,369,550,550,550,550,550,550,550,550,550,550,311,311,556,556,556,439,884,713,673,665,748,636,613,725,816,392,400,727,620,940,765,745,638,745,709,561,653,764,708,1025,684,668,593,356,369,356,556,539,409,555,631,529,622,543,377,570,650,333,313,613,335,963,652,592,634,611,474,475,367,639,571,843,582,582,496,365,308,365,556,865,311,234,539,845],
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
 * (`.gs-waiting-name`: the reading font, 600, 16 px); `line` the short line under either
 * (`.gs-act-sub`, `.gs-waiting-sub`: the reading font, 12 px).
 */
export type ActFace = "heading" | "name" | "line";

const FACES = {
  heading: [16, WIDTHS.card],
  name: [16, WIDTHS.reading600],
  line: [12, WIDTHS.reading],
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
