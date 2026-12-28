// Spec 0017 — the type scale is the only way to size text (F-0017-A).
//
// Every `font-size` in the app's stylesheets is one of the scale's
// steps (styles.css), and every typeface is one of the shared ones.
// The only sizes allowed outside the scale are text drawn ON a card,
// which grows with the card (`--card-h`): it is part of the measured
// board, and spec 0017 leaves it alone.

import { readFileSync } from "node:fs";
import { withLookTokens } from "../battlefield/look/lookTokens";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { APP_SHEETS, sheetParts } from "./test-css";

// Spec 0171 (Phase 12 Standard 2 item 6) -- the board's own sheet too: the
// 11px count and the never-shipped "Inter" got in because it was not read.
const SHEETS = [
  "styles.css",
  "shell/base.css",
  ...APP_SHEETS,
  "hall/hallChips.css",
  "hall/hall.css",
  "report/report.css",
  "admin/adminReports.css",
  ...sheetParts("battlefield/game.css"),
  ...sheetParts("battlefield/board/battlefield.css"),
];
// Spec 0288 (Decision 165): eight sizes on the screen, two faces, three weights. The rail is
// drawn 1.2 times on a 1080-high screen: its two own steps are 12 and 48 there.
const STEPS = ["xs", "md", "base", "lg", "xl", "2xl", "rail", "life", "result"];

// Spec 0226: a battlefield sheet names its weights and line heights from look-tokens.css;
// read with the values put back, a `font:` shorthand says what it said.
const read = (path: string) =>
  withLookTokens(readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), "utf8"));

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
  `^([0-9]{3} )?(var\\(--pa-size-(${STEPS.join("|")})\\)|calc\\(var\\(--card-h\\) \\* [0-9.]+\\))( ?/ ?[0-9.]+)? var\\(--pa-(text|card)(, inherit)?\\)$`,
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
    // Nothing under 12px on the screen (owner T1): 0.75rem, and 0.625rem on the rail.
    expect(root).toMatch(/--pa-size-rail: 0\.625rem;/);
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
          !/^var\(--pa-(text|card)\b/.test(value) &&
          value !== '"Proxic Card Title"' &&
          value !== '"Inter"',
      );
      // Only styles.css itself names the faces, in their variables (and the
      // shipped faces' own @font-face rules: the card title, spec 0032, and
      // Inter, spec 0288).
      expect(typed, `hand-typed typeface in ${sheet}`).toEqual([]);
    });

    it(`${sheet}: Regular, Semibold and the life totals' Bold are the only weights`, () => {
      const css = read(sheet).replace(/@font-face \{[^}]*\}/g, "");
      const off = values(css, "font-weight").filter(
        ({ value }) => !["400", "600", "normal", "inherit"].includes(value),
      );
      const life = /\.gs-life \{[^}]*\}/.exec(css)?.[0] ?? "";
      expect(
        off.filter(({ value }) => !(value === "700" && life.includes("font-weight: 700"))),
      ).toEqual([]);
    });

    it(`${sheet}: capitals are the 12px labels, spaced one way`, () => {
      const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, "");
      for (const [rule] of css.matchAll(/[^{}]*\{[^{}]*text-transform: uppercase;[^{}]*\}/g)) {
        expect(rule).toMatch(/--pa-size-xs/);
        expect(rule).toMatch(/letter-spacing: var\(--pa-track-label\);/);
      }
    });
  }
});
