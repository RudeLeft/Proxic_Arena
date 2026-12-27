// Spec 0132 -- one style for every page.
//
// F-0132-G: no button outside the game screen is left in the old styles.
// Every <button> in a page file (everything but battlefield/, the game
// screen, which keeps its own look) is one of the button family (`pa-btn`),
// or is one of the named controls below that is not a button kind at all (a
// tab, a choice, a fold, a whole-row opener...). The old button classes are
// gone from the page files and from the page stylesheets.
//
// F-0132-H is typeScale.test.ts. The card-title font's trim check (F-0132-B,
// scripts/check-card-title-font.py) went with Amendment 1: the full font is
// kept, so there is no trim to check.

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = fileURLToPath(new URL(".", import.meta.url));
const read = (path: string) => readFileSync(`${here}${path}`, "utf8");

/** Files outside battlefield/ that are not a page outside the game, and why. */
const NOT_A_PAGE: Record<string, string> = {
  "matchText.tsx": "the game screen's own words and its name search",
};

/** Every page file: .tsx under src/, src/shell/ and src/hall/, tests and the game screen left out. */
const PAGE_FILES = [
  ...readdirSync(here).filter((f) => f.endsWith(".tsx")),
  ...["shell", "hall"].flatMap((folder) =>
    readdirSync(`${here}${folder}`)
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => `${folder}/${f}`),
  ),
].filter((f) => !/\.test\.tsx$/.test(f) && !(f in NOT_A_PAGE));

/** The controls that are not a button kind, and why. */
const NOT_A_BUTTON_KIND: Record<string, string> = {
  "pa-chip-button": "a filter chip",
  "pa-choice": "one of a few to choose from (spec 0244)",
  "pa-report-card": "a chosen card, pressed to remove it",
  "pa-report-link": "a link inside a sentence",
  "pa-report-coin": "the game screen's report coin",
  "pa-icon-choice": "a picture to pick",
  "pa-avatar-choice": "a face to pick",
  "pa-emoji": "an emoji to add",
  "pa-react-pick": "a reaction to pick",
  "pa-reaction": "a reaction count, pressed to join it",
  "pa-chat-tool": "a chat line's toolbar: react, edit, delete (spec 0158)",
  "pa-note-button": "a notice's button (shared with the table; page look in app.css)",
  "pa-note-close": "a notice's close cross",
  "pa-menu-toggle": "the phone menu (best effort, UI-006)",
  "pa-library-fold": "a fold",
  "pa-voice-strip": "a fold: the Voice Chat box's faces strip (spec 0155)",
  "pa-voice-fewer": "a fold: the Voice Chat box's Show fewer (spec 0155)",
  "pa-reports-row": "a whole row that opens a report",
  "pa-deck-row": "a whole row that opens a deck (spec 0137)",
  "pa-admin-signin-line": "a whole row that opens a sign-in",
  "pa-admin-menu-item": "an item of the Admin Manage menu",
  "pa-admin-tab": "a section down the Admin page's side",
  "pa-zoom-step": "the card close-up's arrows",
  "pa-zoom-close": "the card close-up's close",
  "pa-window-close": "a window's boxed x (spec 0298)",
  "pa-card-art": "a card picture",
  "pa-db-mode-btn": "one of a filter's Any / All / None (spec 0274)",
  "pa-db-chip": "a filter's choice with its live count (spec 0274)",
  "pa-db-pip": "a mana colour to choose, with its live count (spec 0274)",
  "pa-db-tag-x": "a filter tag's x (spec 0274)",
  "pa-db-advanced": "a fold: Advanced filters (spec 0274)",
  "pa-db-picker-open": "opens a filter's long list (spec 0274)",
  "pa-db-suggestion": "a Card Name suggestion (spec 0274)",
  "pa-db-view": "Pictures or List (spec 0274)",
  "pa-db-round": "a result card's round + and magnifier (spec 0274)",
  "pa-db-heading": "a List heading that sorts (spec 0274)",
  "pa-db-row": "a whole List row that opens the card's printings (spec 0274)",
  "pa-db-printing": "a printing to pick (spec 0274)",
  "pa-builder-fold": "a folded bar: Sideboard, a side deck, Brought with the deck (spec 0275)",
  "pa-db-tab-name": "a deck tab (spec 0284)",
  "pa-db-tab-btn": "a deck tab's menu arrow and x (spec 0284)",
  "pa-db-tab-plus": "the deck tabs' gold + (spec 0284)",
  "pa-db-tab-all": "lists every open deck when the tabs do not fit (spec 0284)",
  "pa-builder-format-open": "opens the list of formats a deck can be built for (spec 0287)",
  "pa-db-menu-item": "a line of the deck tabs' menus (spec 0284)",
  "pa-db-heading-more": "a List heading's arrow: its filter (spec 0286)",
  "pa-builder-deck-name": "a whole row that opens a deck (spec 0298)",
  "pa-builder-deck-x": "a deck row's x: deletes it, asking first (spec 0298)",
  "pa-builder-line-btn": "a deck line's 28-pixel button, shown on pointing (spec 0275)",
  "pa-db-compare-out": "a picked card's x in the comparison bar (spec 0283)",
  "pa-db-step": "− or + beside a compared card's copies (spec 0283)",
  "pa-db-stats-mode": "the mana curve's Total / By type / By color (spec 0277)",
  "pa-print-tick": "a print window's tick: Main deck, Sideboard, Brought with the deck (spec 0279)",
  "pa-print-tile": "a pictured printing to pick for a card with no picture (spec 0279)",
};

/** Each <button ...> opening tag in [source], whole (braces and strings respected). */
function buttonTags(source: string): string[] {
  const tags: string[] = [];
  let at = source.indexOf("<button");
  while (at !== -1) {
    let depth = 0;
    let quote: string | null = null;
    let end = at + 1;
    for (; end < source.length; end++) {
      const ch = source[end]!;
      if (quote) {
        if (ch === quote) quote = null;
        continue;
      }
      if (ch === '"' || ch === "`") quote = ch;
      else if (ch === "{") depth++;
      else if (ch === "}") depth--;
      else if (ch === ">" && depth === 0) break;
    }
    tags.push(source.slice(at, end + 1));
    at = source.indexOf("<button", end);
  }
  return tags;
}

describe("spec 0132: one button family outside the game screen (F-0132-G)", () => {
  it("finds the page files and their buttons", () => {
    expect(PAGE_FILES).toContain("LoginPage.tsx");
    expect(PAGE_FILES).toContain("shell/Shell.tsx");
    expect(PAGE_FILES.some((f) => f.startsWith("battlefield/"))).toBe(false);
    const all = PAGE_FILES.flatMap((f) => buttonTags(read(f)));
    expect(all.length).toBeGreaterThan(80);
  });

  for (const file of PAGE_FILES) {
    it(`${file}: every button is the family's, or a named control`, () => {
      const off = buttonTags(read(file)).filter((tag) => {
        if (/\bpa-btn\b/.test(tag)) return false;
        return !Object.keys(NOT_A_BUTTON_KIND).some((name) =>
          new RegExp(`\\b${name}\\b`).test(tag),
        );
      });
      expect(off, `buttons in the old styles in ${file}`).toEqual([]);
    });

    it(`${file}: no old button class`, () => {
      const lines = read(file).split("\n");
      const old = lines.filter(
        (line) =>
          /\bpa-(small-button|button|report-(quiet|send|danger))\b/.test(line) &&
          // The chat's buttons when it is drawn inside the game screen.
          !(file === "LobbyChat.tsx" && /look === "game"/.test(line)),
      );
      expect(old, `old button classes in ${file}`).toEqual([]);
    });
  }

  it("the page stylesheets have no old button styles left", () => {
    for (const sheet of [
      "shell/base.css",
      "shell/app.css",
      "hall/hall.css",
      "report.css",
      "adminReports.css",
    ]) {
      const css = read(sheet);
      for (const gone of [
        "pa-small-button",
        "pa-button-warn",
        "pa-button-wide",
        "pa-button-accept",
        "pa-button-close",
        "pa-button-ask",
        "pa-button-brassline",
        "pa-button-row",
        "pa-report-quiet",
        "pa-report-send",
        "pa-report-danger",
      ]) {
        expect(css, `${gone} in ${sheet}`).not.toMatch(new RegExp(`\\.${gone}\\b`));
      }
    }
  });

  it("the family has its five kinds and two sizes", () => {
    const base = read("shell/base.css");
    for (const kind of [
      "pa-btn",
      "pa-btn-main",
      "pa-btn-second",
      "pa-btn-quiet",
      "pa-btn-danger",
    ]) {
      expect(base).toMatch(new RegExp(`\\.${kind} \\{`));
    }
    expect(base).toMatch(/\.pa-btn \{[^}]*min-height: 40px;/);
    expect(base).toMatch(/\.pa-btn-sm \{[^}]*min-height: 32px;/);
    // Spec 0234 (Decision 102 S2 A): the game's 8 px corners, by the look list's name.
    expect(base).toMatch(/\.pa-btn \{[^}]*border-radius: var\(--radius-8\);/);
    // Spec 0288: the gold button and the menu name things (Beleren); the other
    // buttons are Inter Semibold, in normal letters.
    expect(base).toMatch(/\.pa-btn \{[^}]*font-family: var\(--pa-text\);[^}]*font-weight: 600;/);
    expect(base).not.toMatch(/\.pa-btn \{[^}]*text-transform/);
    expect(base).toMatch(/\.pa-btn-main \{[^}]*font-family: var\(--pa-card\);/);
    expect(base).toMatch(/\.pa-tab \{[^}]*font-family: var\(--pa-card\);/);
  });
});

describe("spec 0132: the shared pieces", () => {
  const base = read("shell/base.css");
  it("notices start with a symbol drawn in CSS: x, ! and a tick (review #17)", () => {
    expect(base).toMatch(/\.pa-notice-bad \.pa-notice-mark::before \{\s*content: "\\00d7";/);
    expect(base).toMatch(/\.pa-notice-mark::before \{\s*content: "!";/);
    expect(base).toMatch(/\.pa-notice-ok \.pa-notice-mark::before \{\s*content: "\\2713";/);
  });

  it("page and panel titles are in the card-title face with a fixed line height", () => {
    for (const piece of ["pa-page-title", "pa-panel-title"]) {
      const rule = new RegExp(`\\.${piece} \\{([^}]*)\\}`).exec(base)?.[1] ?? "";
      expect(rule, piece).toMatch(/font-family: var\(--pa-card\);/);
      expect(rule, piece).toMatch(/line-height: var\(--lh-1-1\);/);
    }
    expect(base).toMatch(/\.pa-page-title \{[^}]*font-size: var\(--pa-size-2xl\);/);
    expect(base).toMatch(/\.pa-panel-title \{[^}]*font-size: var\(--pa-size-xl\);/);
    expect(read("battlefield/look-tokens.css")).toMatch(/--lh-1-1: 1\.1;/);
  });

  it("the card-title font is swapped in, never preloaded (P11-E14)", () => {
    const styles = read("styles.css");
    const face = /@font-face \{[^}]*"Proxic Card Title"[^}]*\}/.exec(styles)?.[0] ?? "";
    expect(face).toMatch(/font-display: swap;/);
    const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
    expect(html).not.toMatch(/card-title/);
  });
});
