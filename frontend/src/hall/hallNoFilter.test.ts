// The Hall's medallions never use a CSS filter. Linux WebKit draws a filter on
// each of the badge wall's medallions in software: with `filter: grayscale(1)
// brightness(0.55)` on the locked ones the Hall took 18-24 s to show and a
// reload stalled for good (CI run 47176190589, probe run 47195383367); with
// it off, 0.9 s. Windows browsers never showed it, so this test is the guard.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = ["./hallChips.css", "./hall.css"]
  .map((sheet) => readFileSync(new URL(sheet, import.meta.url), "utf-8"))
  .join("\n")
  .replace(/\/\*[\s\S]*?\*\//g, "");

/**
 * Every rule whose selector names a medallion, with its body: the wall's and
 * the leaderboard's medallions, and the tier sections' ring dots,
 * the mini medallions' tooltips and the wall's faces, drawn many at a time.
 */
function medalRules(): { selector: string; body: string }[] {
  const rules: { selector: string; body: string }[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = m[1]!.trim();
    if (/\.pa-hp-(medal|chip|tier-dot|tier-sec|face)\b/.test(selector)) {
      rules.push({ selector, body: m[2]! });
    }
  }
  return rules;
}

describe("the Hall's medallions and Linux WebKit", () => {
  it("finds the medallion rules (the test reads the real stylesheet)", () => {
    expect(medalRules().length).toBeGreaterThan(5);
    // The tier dot, the badge's tip and its face are among them.
    const selectors = medalRules().map((r) => r.selector);
    for (const piece of [".pa-hp-tier-dot", ".pa-hp-chip-tip", ".pa-hp-face"]) {
      expect(
        selectors.some((s) => s.includes(piece)),
        piece,
      ).toBe(true);
    }
  });

  it("no medallion rule uses a CSS filter or backdrop-filter", () => {
    const withFilter = medalRules()
      .filter((r) => /(^|[;\s])(backdrop-)?filter\s*:/.test(r.body))
      .map((r) => r.selector);
    expect(withFilter).toEqual([]);
  });

  it("a locked medallion is greyed by its ring colours", () => {
    const locked = medalRules().find((r) => r.selector === ".pa-hp-locked .pa-hp-medal");
    expect(locked?.body).toMatch(/--pa-ring:/);
    expect(locked?.body).toMatch(/--pa-ring-ink:/);
  });
});
