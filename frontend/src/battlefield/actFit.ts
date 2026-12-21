// Spec 0255 (Phase 12 Decision 122, AGENTS UI-020) -- the act button is one
// box that never grows: each of its two lines is ONE line, and the game's
// own words are never cut with "…". This module knows how wide a line is in
// the widest letters a player may get, so the words can choose a shorter
// form where the long one would not fit (and the test can check them all).
//
// The button's words are drawn in two faces:
//   - the card face ("Proxic Card Title", bundled: the same letters on every
//     computer) for a button's heading, in capitals -- measured exactly;
//   - the system's text face ("Segoe UI") for whose move it is and the short
//     line. Windows has Segoe; CI's Linux (and some players' computers) fall
//     back to a wider face. So a line must fit with 20% spare over Segoe, and
//     in Verdana (wider than the Linux fallback, DejaVu Sans) with none.
//
// The widths below are each letter's advance in thousandths of the letter
// size, read with the canvas's measureText in Playwright's Chromium on
// Windows (Segoe UI and Verdana installed; the card face from
// assets/fonts/card-title.woff2). A letter not in the list counts as a "W".

/** The letters measured, in the order of the width lists (the printable ASCII, then five more). */
const LETTERS = [
  ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)),
  ...[0x2026, 0x00b7, 0x2019, 0x2013, 0x2014].map((code) => String.fromCharCode(code)),
];

// prettier-ignore
const WIDTHS = {
  segoe: [274,284,392,591,539,818,800,230,302,302,417,684,217,400,217,390,539,539,539,539,539,539,539,539,539,539,217,217,684,684,684,448,955,645,573,619,701,506,488,686,710,266,357,580,471,898,748,754,560,754,598,531,524,687,621,934,590,553,570,302,379,302,684,415,268,509,588,462,589,523,313,589,566,242,242,497,242,861,566,586,588,589,348,424,339,566,479,723,459,484,452,302,239,302,684,733,217,229,500,1000],
  segoe600: [275,304,438,591,555,840,715,258,332,332,434,694,241,402,241,414,555,402,555,555,576,555,558,536,555,558,241,241,694,694,694,444,955,671,604,621,717,518,502,697,735,292,396,611,489,924,767,756,584,756,623,544,552,703,642,966,619,577,587,332,405,332,694,415,289,522,603,470,603,531,345,603,582,261,261,525,261,886,583,597,603,603,370,431,361,583,507,756,501,508,464,332,278,332,694,813,241,256,500,1000],
  verdana: [352,394,459,818,636,1076,727,269,454,454,636,818,364,454,364,454,636,636,636,636,636,636,636,636,636,636,454,454,818,818,818,545,1000,684,686,698,771,632,575,775,751,421,455,693,557,843,748,787,603,787,695,684,616,732,684,989,685,615,685,454,454,454,818,636,636,601,623,521,623,596,352,623,633,274,344,592,274,973,633,607,623,623,427,521,394,633,592,818,592,592,525,635,454,635,818,818,364,269,636,1000],
  verdanaBold: [342,402,587,867,711,1272,862,332,543,543,711,867,361,480,361,689,711,711,711,711,711,711,711,711,711,711,402,402,867,867,867,617,964,776,762,724,830,683,650,811,837,546,555,771,637,948,847,850,733,850,782,710,682,812,764,1128,764,737,692,543,689,543,867,711,711,668,699,588,699,664,422,699,712,342,403,671,342,1058,712,687,699,699,497,593,456,712,650,979,669,651,597,711,543,711,867,1049,361,332,711,1000],
  card: [240,296,405,620,453,860,630,215,347,347,265,620,276,523,276,414,620,450,524,495,569,524,588,494,596,588,276,276,620,620,620,536,780,639,601,592,697,543,490,689,705,350,355,660,505,840,675,718,590,718,635,509,550,645,600,900,648,600,527,347,355,347,620,500,400,511,590,492,585,510,370,500,595,295,295,551,295,836,596,566,590,580,425,405,375,590,510,740,545,510,458,347,300,347,620,870,276,276,671,831],
} as const;

/**
 * The room for the words, in px: the 216 px box less its 1 px edges, its
 * padding (5 left, 6 right), the 46 px coin and the 8 px gap after it
 * (game.css `.gs-act, .gs-waiting`; the test reads it from there).
 */
export const ACT_ROOM = 149;

/** Spare width over Segoe UI for a wider system face (CI's Linux). */
const SPARE = 1.2;

/**
 * The act button's lines: `heading` a button's capitals (`.gs-act-word`,
 * `.gs-waiting-word`: the card face, 14 px, 0.06em apart); `name` whose move
 * it is (`.gs-waiting-name`: Segoe UI 600, 16 px); `line` the short line
 * under either (`.gs-act-sub`, `.gs-waiting-sub`: Segoe UI, 12 px).
 */
export type ActFace = "heading" | "name" | "line";

const W = LETTERS.indexOf("W");

function advance(text: string, widths: readonly number[]): number {
  let sum = 0;
  for (const letter of text) {
    const at = LETTERS.indexOf(letter);
    sum += widths[at < 0 ? W : at]!;
  }
  return sum / 1000;
}

/** How wide [text] is on the act button in [face], in the widest letters it may get (px). */
export function actWidth(text: string, face: ActFace): number {
  if (face === "heading") {
    const caps = text.toUpperCase();
    return 14 * (advance(caps, WIDTHS.card) + 0.06 * [...caps].length);
  }
  const [size, plain, wide] =
    face === "name"
      ? [16, WIDTHS.segoe600, WIDTHS.verdanaBold]
      : [12, WIDTHS.segoe, WIDTHS.verdana];
  return Math.max(size * SPARE * advance(text, plain), size * advance(text, wide));
}

/** Does [text] fit on one line of the act button? */
export function fitsAct(text: string, face: ActFace): boolean {
  return actWidth(text, face) <= ACT_ROOM;
}

/** The first of [lines] that fits on one line in [face]; the last when none does. */
export function fitted(face: ActFace, ...lines: [string, ...string[]]): string {
  return lines.find((line) => fitsAct(line, face)) ?? lines[lines.length - 1]!;
}
