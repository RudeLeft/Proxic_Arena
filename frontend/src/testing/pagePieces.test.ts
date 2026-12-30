// @vitest-environment jsdom

// The page fixes of 2026-12-04: the pieces that are plain
// functions or plain CSS. The pages themselves are drawn in
// hallSections.test.tsx (1), depotPage.test.tsx (2-6), accountPage.test.tsx (7)
// and adminSections.test.tsx (9-11).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { savedSize } from "../depot/DeckCards";
import { rowLine } from "../depot/DepotLibrary";
import { seasonFacts } from "../hall/seasonFacts";
import { ordinalNumber, ordinalWord } from "../base/words";

const css = readFileSync(join(__dirname, "..", "hall/hallChips.css"), "utf-8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);

/** Every rule's selectors (one per comma) whose body shows or hides the chip's tip. */
function tipRules(): { selector: string; body: string }[] {
  const found: { selector: string; body: string }[] = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const selector of m[1]!.split(",").map((s) => s.trim())) {
      if (selector.endsWith(".pa-hp-chip-tip") && /display:/.test(m[2]!)) {
        found.push({ selector, body: m[2]!.trim() });
      }
    }
  }
  return found;
}

describe("the Deck Depot's card size", () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("is Large when this computer has not chosen", () => {
    window.localStorage.clear();
    expect(savedSize()).toBe("large");
  });

  it("a saved pick on this computer still wins", () => {
    for (const size of ["small", "medium", "large"] as const) {
      window.localStorage.setItem("proxic.depot.cardSize", size);
      expect(savedSize()).toBe(size);
    }
    window.localStorage.setItem("proxic.depot.cardSize", "huge");
    expect(savedSize()).toBe("large");
  });

  it("is Large when storage cannot be read", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(savedSize()).toBe("large");
  });
});

describe("a library row's line", () => {
  it("yours: the card count only", () => {
    expect(rowLine({ totalCards: 60, ownerDisplayName: "RudeLeft" }, true)).toBe("60 cards");
    const commanders = ["Tymna the Weaver", "Thrasios, Triton Hero"];
    expect(rowLine({ totalCards: 100, ownerDisplayName: "RudeLeft", commanders }, true)).toBe(
      "100 cards · led by Tymna the Weaver and Thrasios, Triton Hero",
    );
  });
  it("shared with you: the count first, then whose", () => {
    expect(rowLine({ totalCards: 60, ownerDisplayName: "RudeLeft" }, false)).toBe(
      "60 cards · shared by RudeLeft",
    );
  });
});

describe("the season's facts and its places", () => {
  const row = (userId: string, rank: number, rating: number) => ({
    userId,
    rank,
    move: null,
    rating,
    change: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    form: "",
    badges: [{ key: "first-win" }],
    deck: null,
  });

  it("places in figures: 1st, 2nd, 3rd, 4th, 11th to 13th, 21st, 22nd, 23rd, 101st", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinalNumber)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "101st",
      "111th",
    ]);
    // The words version is unchanged.
    expect([3, 11, 22].map(ordinalWord)).toEqual(["third", "11th", "22nd"]);
  });

  it("counts the ranked rows, and the points to the lowest place above", () => {
    const board = [row("a", 1, 1140), row("b", 2, 1096), row("c", 2, 1096), row("me", 4, 1073)];
    const facts = seasonFacts({ board, qualifying: [], badges: [] }, "me");
    expect(facts).toMatchObject({
      kind: "ranked",
      place: 4,
      of: 4,
      rating: 1073,
      behind: { points: 23, place: 2 },
      held: [{ key: "first-win" }],
    });
    expect(seasonFacts({ board, qualifying: [], badges: [] }, "a")).toMatchObject({
      behind: null,
    });
  });
});

describe("a leaderboard badge's tip", () => {
  it("shows on hover and on keyboard focus, never on plain :focus", () => {
    const shown = tipRules()
      .filter((r) => /display:\s*block/.test(r.body))
      .map((r) => r.selector);
    expect(shown).toEqual([
      ".pa-hp-chip:hover .pa-hp-chip-tip",
      ".pa-hp-chip:focus-visible .pa-hp-chip-tip",
    ]);
  });

  it("while the mouse is over the row, only the badge under it shows its tip", () => {
    const hidden = tipRules()
      .filter((r) => /display:\s*none/.test(r.body))
      .map((r) => r.selector);
    expect(hidden).toContain(".pa-hp-badges:hover .pa-hp-chip:not(:hover) .pa-hp-chip-tip");
  });
});
