// The owner's choice (AGENTS UI-015): the look tidied with nothing
// visible changing: every shadow, time and easing curve in the battlefield's sheets named
// once in look-tokens.css, and the line icons drawn in several places written once.
// The gate is `node ci/look/check-look-tokens.mjs` (CI's checks job); the proof that nothing
// changed on screen is the spec's before/after pictures. These hold the pieces the code uses.

import { describe, expect, it } from "vitest";
import { lookTokens, lookTokensText, withLookTokens } from "./lookTokens";
import { EYE_PATH, POISON_DROP_PATH } from "./iconPaths";
import { gameFiles, gameText } from "../../testing/gameFiles";

const sheet = (name: string) => gameText(name);
const SHEETS = ["battlefield.css", "game.css"];

describe("the sheets read the one list", () => {
  it("the list is imported once, and every name each sheet uses is in it", () => {
    const tokens = lookTokens();
    // battlefield.css only, so its block ships once.
    expect(sheet("battlefield.css")).toMatch(/@import "[./]+look\/look-tokens\.css";/);
    expect(sheet("game.css")).not.toMatch(/@import "[./]+look\/look-tokens\.css";/);
    for (const name of SHEETS) {
      const css = sheet(name);
      const used = [...css.matchAll(/var\((--(?:t|ease|shadow|text-shadow|drop)-[\w-]+)\)/g)];
      expect(used.length, name).toBeGreaterThan(100);
      for (const m of used) expect(tokens.has(m[1]!), `${name}: ${m[1]}`).toBe(true);
    }
  });

  it("one value, one name; a time is its own number of milliseconds", () => {
    const tokens = lookTokens();
    // Within a family -- its spacing, radius and border names may share a value
    // (an 8px gap and an 8px corner are two meanings); shadow, time and curve names
    // never do.
    const values = [...tokens]
      .filter(([name]) => !/^--(?:space|radius|o|weight|lh|border)-/.test(name))
      .map(([, value]) => value);
    expect(new Set(values).size).toBe(values.length);
    for (const [name, value] of tokens) {
      const t = /^--t-(\d+)$/.exec(name);
      if (t) expect(value).toBe(`${t[1]}ms`);
    }
    // The window family's shadow lives in the list too.
    expect(lookTokensText()).toContain("--gs-window-shadow:");
  });

  it("read with the values in place, a sheet says what it said: the stack slide is 260 ms", () => {
    const css = withLookTokens(sheet("battlefield.css"));
    expect(css).not.toMatch(/var\(--(?:t|ease|shadow|text-shadow|drop)-/);
    expect(css).toContain("calc(260ms * var(--pa-pace, 1))");
    expect(() => withLookTokens("a { box-shadow: var(--shadow-nobody); }")).toThrow(/not in/);
  });
});

describe("each shared line icon written once", () => {
  it("the eye and the poison drop paths appear only in iconPaths.ts", () => {
    const code = gameFiles().filter(({ name }) => name !== "iconPaths.ts");
    const users = { eye: [] as string[], drop: [] as string[] };
    for (const { name: f, text } of code) {
      expect(text, f).not.toContain(EYE_PATH);
      expect(text, f).not.toContain(POISON_DROP_PATH);
      if (text.includes("EYE_PATH")) users.eye.push(f);
      if (text.includes("POISON_DROP_PATH")) users.drop.push(f);
    }
    expect(users.eye.sort()).toEqual(["GameWindow.tsx", "Spectating.tsx"]);
    expect(users.drop.sort()).toEqual(["plateMarks.tsx", "poison.tsx"]);
  });
});
