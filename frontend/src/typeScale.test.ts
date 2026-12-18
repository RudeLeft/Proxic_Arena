// Spec 0017 — the type scale is the only way to size text (F-0017-A).
//
// Every `font-size` in the app's stylesheets is one of the scale's
// steps (styles.css), and every typeface is one of the shared ones.
// The only sizes allowed outside the scale are text drawn ON a card,
// which grows with the card (`--card-h`): it is part of the measured
// board, and spec 0017 leaves it alone.

import { readFileSync } from "node:fs";
import { withLookTokens } from "./battlefield/lookTokens";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Spec 0171 (Phase 12 Standard 2 item 6) -- the board's own sheet too: the
// 11px count and the never-shipped "Inter" got in because it was not read.
const SHEETS = [
  "styles.css",
  "shell/base.css",
  "shell/app.css",
  "report.css",
  "battlefield/game.css",
  "battlefield/battlefield.css",
];
// Spec 0132 added two steps the shared page style needs (canvas 0, section
// B): "panel" (21px, a panel's title) and "title" (34px, a page's title).
const STEPS = ["xs", "sm", "md", "base", "lg", "xl", "panel", "2xl", "title", "result"];

// Spec 0226: a battlefield sheet names its weights and line heights from look-tokens.css;
// read with the values put back, a `font:` shorthand says what it said.
const read = (path: string) =>
  withLookTokens(readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"));

/**
 * Every value a declaration of [property] has in [css], with its line. Spec
 * 0171: a value written over several lines (prettier splits a long `font:`)
 * counts too, its spaces closed up; comments are not declarations.
 */
function values(css: string, property: string): { line: number; value: string }[] {
  const found: { line: number; value: string }[] = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const re = new RegExp(`(^|[\\s;{])${property}:\\s*([^;{}]+);`, "g");
  for (const match of text.matchAll(re)) {
    const line = text.slice(0, match.index + match[1]!.length).split("\n").length;
    found.push({ line, value: match[2]!.replace(/\s+/g, " ").trim() });
  }
  return found;
}

const onTheScale = new RegExp(`^var\\(--pa-size-(${STEPS.join("|")})\\)$`);
const onACard = /^calc\(var\(--card-h\) \* [0-9.]+\)$/;
// Spec 0103, item 6 (owner 2026-11-17, Q7 A) -- "Bigger text": a step on the
// scale, times the switch's one factor (1, or 1.25 when it is on).
const scaledStep = new RegExp(
  `^calc\\(var\\(--pa-size-(${STEPS.join("|")})\\) \\* var\\(--bf-text-scale, 1\\)\\)$`,
);

// Spec 0171 -- a `font:` shorthand: [weight] size[/line-height] face, the size
// a step or a card multiple, the face one of the shared ones (a page sheet's
// `, inherit` fallback allowed).
const shorthandOk = new RegExp(
  `^([0-9]{3} )?(var\\(--pa-size-(${STEPS.join("|")})\\)|calc\\(var\\(--card-h\\) \\* [0-9.]+\\))( ?/ ?[0-9.]+)? var\\(--pa-(display|text|mono|card)(, inherit)?\\)$`,
);
// Spec 0171 -- battlefield.css's sizes that follow what they sit in: text on
// a card times "Bigger text" (spec 0103), the P/T's own 1em times it, and the
// figure inside a mana symbol (0.6 of the symbol).
const RELATIVE = new Set([
  "calc(1em * var(--bf-text-scale, 1))",
  "0.6em",
  "calc(var(--card-h) * 0.098 * var(--bf-text-scale, 1))",
]);

describe("the type scale", () => {
  it("defines every step in rem, so the browser's own text size is followed", () => {
    const root = read("styles.css");
    for (const step of STEPS) {
      expect(root, step).toMatch(new RegExp(`--pa-size-${step}: [0-9.]+rem;`));
    }
    // Nothing under 12px (owner T1): the smallest step is 0.75rem.
    expect(root).toMatch(/--pa-size-xs: 0\.75rem;/);
  });

  for (const sheet of SHEETS) {
    it(`${sheet}: every text size is a step on the scale`, () => {
      const off = values(read(sheet), "font-size").filter(
        ({ value }) =>
          !onTheScale.test(value) &&
          !onACard.test(value) &&
          !scaledStep.test(value) &&
          !RELATIVE.has(value),
      );
      expect(off, `sizes off the scale in ${sheet}`).toEqual([]);
      // The `font:` shorthand sizes text too, and names a face (spec 0171: both
      // from the shared ones -- a step or a card multiple, and a --pa- face).
      const shorthand = values(read(sheet), "font").filter(
        ({ value }) => value !== "inherit" && !shorthandOk.test(value),
      );
      expect(shorthand, `font shorthand off the scale in ${sheet}`).toEqual([]);
    });

    it(`${sheet}: every typeface is one of the shared ones`, () => {
      const typed = values(read(sheet), "font-family").filter(
        ({ value }) =>
          value !== "inherit" &&
          !/^var\(--pa-(display|text|mono|card)\b/.test(value) &&
          value !== '"Proxic Card Title"' &&
          value !== '"Barlow Condensed"',
      );
      // Only styles.css itself names the faces, in their variables (and the
      // shipped faces' own @font-face rules: the card title, spec 0032, and
      // the display face, owner 2026-11-04).
      expect(typed, `hand-typed typeface in ${sheet}`).toEqual([]);
    });
  }
});
