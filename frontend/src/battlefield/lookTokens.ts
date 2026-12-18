// Spec 0223 (Phase 12 Decision 95, S8 B; AGENTS UI-015) -- the look tokens for code
// that reads a style sheet's text (spec 0226 added spacing, corner radii, opacity, font
// weights, line heights and border widths).
//
// The battlefield's sheets name every shadow, time and easing curve from
// look-tokens.css (`var(--t-260)`, `var(--shadow-badge)` ...). A test that reads a
// sheet to check a number the spec fixed (260 ms, a 1.8 s breath, a gold glow)
// reads it through `withLookTokens`, which puts each token's value back in its
// place, so the test still checks the number and not the name.

import { readFileSync } from "node:fs";
import { join } from "node:path";

/** The token file's text. */
export function lookTokensText(): string {
  return readFileSync(join(__dirname, "look-tokens.css"), "utf8");
}

/** Every token the file names, with its value (whitespace as one space). */
export function lookTokens(): Map<string, string> {
  const text = lookTokensText().replace(/\/\*[\s\S]*?\*\//g, "");
  const out = new Map<string, string>();
  for (const m of text.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g))
    out.set(m[1]!, m[2]!.replace(/\s+/g, " ").trim());
  return out;
}

/** A sheet's text with each `var(--t-...)`, `var(--ease-...)`, `var(--shadow-...)`,
 * `var(--text-shadow-...)` and `var(--drop-...)` -- and since spec 0226 each
 * `var(--space-...)`, `var(--radius-...)`, `var(--o-...)`, `var(--weight-...)`,
 * `var(--lh-...)` and `var(--border-...)` -- replaced by its value. */
export function withLookTokens(css: string): string {
  const tokens = lookTokens();
  return css.replace(
    /var\((--(?:t|ease|shadow|text-shadow|drop|space|radius|o|weight|lh|border)-[\w-]+)\)/g,
    (_m, name: string) => {
      const value = tokens.get(name);
      if (value === undefined) throw new Error(`${name} is not in look-tokens.css`);
      return value;
    },
  );
}
