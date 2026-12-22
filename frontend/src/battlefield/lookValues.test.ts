// Spec 0235 (Phase 12 Decision 99; AGENTS UI-015) -- the looks written in the code are the
// look list's names: lookValues.ts mirrors look-tokens.css, value for value, and the code
// hands the browser exactly what it handed it before the names.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLOUR, tint } from "./colours";
import { lookTokens } from "./lookTokens";
import { DROP, EASE, O, SHADOW, SPACE, T, TEXT_SHADOW } from "./lookValues";
import { MOVE_EASING, SETTLE_EASING, cubicBezier, curveOf } from "./motion";

const FAMILIES = [
  ["t", T],
  ["ease", EASE],
  ["shadow", SHADOW],
  ["text-shadow", TEXT_SHADOW],
  ["drop", DROP],
  ["o", O],
  ["space", SPACE],
] as const;

const camel = (s: string) => s.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
/** colours.css's colours by name, as the browser gets them. */
const colourByCss = new Map(
  [
    ...readFileSync(fileURLToPath(new URL("./colours.css", import.meta.url)), "utf8").matchAll(
      /--c-([a-z0-9-]+): (#[0-9a-f]{6});/g,
    ),
  ].map((m) => [m[1]!, m[2]!]),
);
const colour = (css: string): string => {
  const value = colourByCss.get(css);
  if (value === undefined) throw new Error(`--c-${css} is not a COLOUR`);
  return value;
};
/** A list value as the browser gets it from the code: colours resolved as the code writes them. */
function resolved(value: string): string {
  return value
    .replace(/rgb\(var\(--c-([\w-]+)-rgb\)\s*\/\s*([\d.]+)%\)/g, (_m, c: string, p: string) =>
      tint(colour(c), +(Number(p) / 100).toFixed(5)),
    )
    .replace(/var\(--c-([\w-]+)\)/g, (_m, c: string) => colour(c));
}

describe("F-0235-A · the mirror is the list (spec 0235)", () => {
  const tokens = lookTokens();

  it("every mirrored name is in look-tokens.css with the same value, and every list name is mirrored", () => {
    const wrong: string[] = [];
    let compared = 0;
    for (const [prefix, object] of FAMILIES) {
      const entries = Object.entries(object) as [string, string | number][];
      const keys = new Set(entries.map(([k]) => k));
      for (const [key, value] of entries) {
        const name = `--${prefix}-${prefix === "t" || prefix === "o" || prefix === "space" ? key : key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/(\d+)/g, "-$1")}`;
        const css = tokens.get(name);
        if (css === undefined) {
          wrong.push(`${name} (from the mirror) is not in the list`);
          continue;
        }
        const want =
          prefix === "t" || prefix === "space"
            ? parseFloat(css)
            : prefix === "o"
              ? Number(css)
              : resolved(css);
        if (value !== want) wrong.push(`${name}: the mirror says ${value}, the list ${want}`);
        compared += 1;
      }
      for (const name of tokens.keys()) {
        const m = new RegExp(`^--${prefix}-(.+)$`).exec(name);
        if (!m || (prefix === "t" && !/^\d+$/.test(m[1]!))) continue;
        const key = prefix === "t" || prefix === "o" || prefix === "space" ? m[1]! : camel(m[1]!);
        if (!keys.has(key)) wrong.push(`${name} is not mirrored`);
      }
    }
    expect(wrong).toEqual([]);
    expect(compared).toBeGreaterThan(300);
  });

  it("the code's values are the strings it wrote before the names", () => {
    expect(T[450]).toBe(450);
    expect(O[85]).toBe(0.85);
    expect(SPACE.n5).toBe(-5);
    expect(SPACE["n2-5"]).toBe(-2.5);
    expect(MOVE_EASING).toBe("cubic-bezier(0.4, 0, 0.2, 1)");
    expect(SETTLE_EASING).toBe("cubic-bezier(0.2, 0.7, 0.2, 1)");
    expect(SHADOW.badge).toBe(`0 1px 3px ${tint(COLOUR.black, 0.667)}`);
    expect(SHADOW.zoneZonePlayable).toBe(
      `0 0 0 1.75px ${COLOUR.gold}, 0 0 16.8px ${tint(COLOUR.gold, 0.56)}, inset 0 0 11.2px ${tint(COLOUR.gold81b, 0.25)}`,
    );
    expect(SHADOW.fanSwell).toBe(
      `0 0 0 1px ${tint(COLOUR.gold, 0.38)}, 0 0 7px ${tint(COLOUR.gold, 0.3)}`,
    );
    expect(DROP.flipGlow).toBe(`drop-shadow(0px 0px 14px ${tint(COLOUR.gold, 0.9)})`);
    expect(DROP.poisonClosed).toBe(`drop-shadow(0 0 14px ${tint(COLOUR.green83, 0.9)})`);
  });

  it("curveOf reads a named curve or a keyword as the numbers it replaced", () => {
    const pairs: [(p: number) => number, (p: number) => number][] = [
      [curveOf(EASE.glide), cubicBezier(0.4, 0, 0.2, 1)],
      [curveOf(EASE.pull), cubicBezier(0.6, 0, 0.9, 0.5)],
      [curveOf(EASE.decelerate), cubicBezier(0, 0, 0.2, 1)],
      [curveOf("ease-out"), cubicBezier(0, 0, 0.58, 1)],
    ];
    for (const [a, b] of pairs) for (let p = 0; p <= 1; p += 0.05) expect(a(p)).toBe(b(p));
    expect(() => curveOf("bouncy")).toThrow();
  });

  it("no battlefield code types a curve: only the list's mirror holds one", () => {
    const here = __dirname;
    const typed: string[] = [];
    for (const f of readdirSync(here)) {
      if (!/\.tsx?$/.test(f) || /\.test\.tsx?$|^lookValues\.ts$|^Dev\w*Page\.tsx$/.test(f))
        continue;
      const text = readFileSync(join(here, f), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
      if (/["'`](?:cubic-bezier|steps)\(/.test(text) || /cubicBezier\(\s*[\d.]/.test(text))
        typed.push(f);
    }
    // motion.ts defines cubicBezier(p1x, ...) itself: its parameters are names, not numbers.
    expect(typed).toEqual([]);
  });
});
