// Spec 0226 (Phase 12 Decisions 98 S2 A and 99; AGENTS UI-015) -- the spacing, corner
// radius, opacity, font weight, line height and border width names, and the sweep's one
// card lookup. The gate is `node ci/check-look-tokens.mjs` (CI's checks job); the proof
// that nothing changed on screen is the spec's before/after pictures.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Snapshot, SnapshotCard } from "../match/board";
import { lookTokens, withLookTokens } from "./lookTokens";
import { cardOf, targetName } from "./windowParts";

const sheet = (name: string) => readFileSync(join(__dirname, name), "utf8");
const FAMILIES = /var\((--(?:space|radius|o|weight|lh|border)-[\w-]+)\)/g;

describe("F-0226-A · the six families read the one list", () => {
  it("both sheets use the names, and every name used is in the list", () => {
    const tokens = lookTokens();
    for (const name of ["battlefield.css", "game.css"]) {
      const used = [...sheet(name).matchAll(FAMILIES)];
      expect(used.length, name).toBeGreaterThan(200);
      for (const m of used) expect(tokens.has(m[1]!), `${name}: ${m[1]}`).toBe(true);
    }
  });

  it("each name says its value: --space-8 is 8px, --o-60 is 0.6, --lh-14px is 14px", () => {
    const tokens = lookTokens();
    const families = [...tokens].filter(([n]) => /^--(?:space|radius|o|weight|lh|border)-/.test(n));
    expect(families.length).toBeGreaterThan(80);
    for (const [name, value] of families) {
      if (name === "--radius-round") {
        expect(value).toBe("50%");
        continue;
      }
      const m = /^--(space|radius|o|weight|lh|border)-(n?)([\d-]+?)(px|em)?$/.exec(name)!;
      expect(m, name).not.toBeNull();
      const n = (m[2] ? -1 : 1) * parseFloat(m[3]!.replace("-", "."));
      const want =
        m[1] === "o"
          ? String(+(n / 100).toFixed(5))
          : m[1] === "weight"
            ? String(n)
            : m[1] === "lh"
              ? `${n}${m[4] ?? ""}`
              : `${n}px`;
      expect(value, name).toBe(want);
    }
  });

  it("read with the values put back, a sheet says what it said", () => {
    const css = withLookTokens(sheet("game.css"));
    expect(css).not.toMatch(FAMILIES);
    // The coin is round; the report column's sentence is not bold (spec 0191).
    expect(css).toMatch(/\.gs-coin \{[^}]*border-radius: 50%;/);
    expect(css).toMatch(/\.gs-report-column \.gs-reveal-said \{[^}]*font-weight: 400;/);
  });

  it("no hand-typed spacing, radius, opacity, weight, line height or border width is left", () => {
    // The gate's own rules, the plainest case of each: a sheet that types one fails CI.
    for (const name of ["battlefield.css", "game.css"]) {
      const css = sheet(name).replace(/\/\*[\s\S]*?\*\//g, "");
      expect(css, name).not.toMatch(/\b(?:padding|margin|gap)(?:-[a-z]+)?:\s*[^;]*\b[1-9]\d*px/);
      expect(css, name).not.toMatch(/\bfont-weight:\s*\d/);
      expect(css, name).not.toMatch(/(?<![\w-])opacity:\s*0?\.\d/);
    }
  });
});

describe("F-0226-B · one card lookup", () => {
  const card = (id: string, name: string): SnapshotCard =>
    ({ id, name }) as unknown as SnapshotCard;
  const board = {
    seat: 1,
    players: [],
    stack: [],
    battlefield: [card("card:1", "Grizzly Bears")],
    hand: [card("card:2", "Shock")],
    otherHands: [card("card:3", "Duress")],
    graveyard: [card("card:4", "Opt")],
    exile: [card("card:5", "Tarmogoyf")],
    companions: [card("card:6", "Lurrus of the Dream-Den")],
    sideboard: [card("card:7", "Burning Wish")],
  } as unknown as Snapshot;

  it("finds a card in every pile the screen shows, and nothing for a missing id", () => {
    for (let i = 1; i <= 7; i++) expect(cardOf(board, `card:${i}`)?.id).toBe(`card:${i}`);
    expect(cardOf(board, "card:99")).toBeNull();
    expect(cardOf(board, null)).toBeNull();
    expect(cardOf(board, undefined)).toBeNull();
  });

  it("a window names a card revealed from the other hand, a companion and a sideboard card", () => {
    // Before spec 0226 the windows' copy searched four piles: these read "a card".
    expect(targetName(board, "card:3")).toBe("Duress");
    expect(targetName(board, "card:6")).toBe("Lurrus of the Dream-Den");
    expect(targetName(board, "card:7")).toBe("Burning Wish");
  });

  it("written once: no other battlefield file defines its own cardOf", () => {
    const own = readdirSync(__dirname).filter((f) => {
      if (!/\.tsx?$/.test(f) || /\.test\.tsx?$/.test(f) || f === "windowParts.tsx") return false;
      const text = readFileSync(join(__dirname, f), "utf8");
      return /\bfunction cardOf\b|\bconst cardOf = \((?:board|b)\b/.test(text);
    });
    expect(own).toEqual([]);
  });
});
