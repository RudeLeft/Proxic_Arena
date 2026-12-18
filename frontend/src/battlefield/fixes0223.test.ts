// Spec 0223 (Phase 12 Decision 95, S8 B; AGENTS UI-015) -- the look tidied with nothing
// visible changing: every shadow, time and easing curve in the battlefield's sheets named
// once in look-tokens.css, and the line icons drawn in several places written once.
// The gate is `node ci/check-look-tokens.mjs` (CI's checks job); the proof that nothing
// changed on screen is the spec's before/after pictures. These hold the pieces the code uses.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lookTokens, lookTokensText, withLookTokens } from "./lookTokens";
import { EYE_PATH, POISON_DROP_PATH } from "./iconPaths";

const sheet = (name: string) => readFileSync(join(__dirname, name), "utf8");
const SHEETS = ["battlefield.css", "game.css"];

describe("F-0223-A · the sheets read the one list", () => {
  it("the list is imported once, and every name each sheet uses is in it", () => {
    const tokens = lookTokens();
    // Spec 0225 (fix 5): battlefield.css only, so its block ships once (F-0225-E).
    expect(sheet("battlefield.css")).toContain('@import "./look-tokens.css";');
    expect(sheet("game.css")).not.toContain('@import "./look-tokens.css";');
    for (const name of SHEETS) {
      const css = sheet(name);
      const used = [...css.matchAll(/var\((--(?:t|ease|shadow|text-shadow|drop)-[\w-]+)\)/g)];
      expect(used.length, name).toBeGreaterThan(100);
      for (const m of used) expect(tokens.has(m[1]!), `${name}: ${m[1]}`).toBe(true);
    }
  });

  it("one value, one name; a time is its own number of milliseconds", () => {
    const tokens = lookTokens();
    // Spec 0226: within a family -- its spacing, radius and border names may share a value
    // (an 8px gap and an 8px corner are two meanings); spec 0223's own names never do.
    const values = [...tokens]
      .filter(([name]) => !/^--(?:space|radius|o|weight|lh|border)-/.test(name))
      .map(([, value]) => value);
    expect(new Set(values).size).toBe(values.length);
    for (const [name, value] of tokens) {
      const t = /^--t-(\d+)$/.exec(name);
      if (t) expect(value).toBe(`${t[1]}ms`);
    }
    // The window family's shadow (spec 0171) lives in the list too.
    expect(lookTokensText()).toContain("--gs-window-shadow:");
  });

  it("read with the values in place, a sheet says what it said: the stack slide is 260 ms", () => {
    const css = withLookTokens(sheet("battlefield.css"));
    expect(css).not.toMatch(/var\(--(?:t|ease|shadow|text-shadow|drop)-/);
    expect(css).toContain("calc(260ms * var(--pa-pace, 1))");
    expect(() => withLookTokens("a { box-shadow: var(--shadow-nobody); }")).toThrow(/not in/);
  });
});

describe("F-0223-B · each shared line icon written once", () => {
  it("the eye and the poison drop paths appear only in iconPaths.ts", () => {
    const code = readdirSync(__dirname).filter(
      (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== "iconPaths.ts",
    );
    const users = { eye: [] as string[], drop: [] as string[] };
    for (const f of code) {
      const text = readFileSync(join(__dirname, f), "utf8");
      expect(text, f).not.toContain(EYE_PATH);
      expect(text, f).not.toContain(POISON_DROP_PATH);
      if (text.includes("EYE_PATH")) users.eye.push(f);
      if (text.includes("POISON_DROP_PATH")) users.drop.push(f);
    }
    expect(users.eye.sort()).toEqual(["GameScreen.tsx", "GameWindow.tsx"]);
    expect(users.drop.sort()).toEqual(["Board.tsx", "PoisonBadge.tsx"]);
  });
});
