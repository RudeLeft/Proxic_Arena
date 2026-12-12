// @vitest-environment jsdom
// Spec 0171 -- Phase 12 Standard 2, the look of the game screen (Decisions
// 24-27, Canvas 6 A + Canvas 7): one named colour list, one colour one
// meaning, one window family, one button set, one keyboard ring, one number
// bubble, close drawn one way, corners from a short list. F-0171-A..G.

import { readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLOUR, colourCssName, colourStyleText, ensureColourStyles, rgbOf, tint } from "./colours";
import { THEIRS_BEAM } from "./Arrows";
import { SIGN_COLOUR } from "./PaySign";
import { SIZE_COLOUR } from "./sizeTicks";
import { CLOSE_PATH } from "./CloseMark";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const GAME = read("./game.css");
const BOARD = read("./battlefield.css");
const REPORT = read("../report.css");
const SHEETS = { "game.css": GAME, "battlefield.css": BOARD };
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n/g, "\n");

/** The declarations of the rule whose selector list is exactly [selector] (first match). */
function rule(css: string, selector: string): string {
  // A rule starts after a closing brace, not inside another rule's selector list.
  const text = `}\n${noComments(css)}`;
  const at = text.indexOf(`}\n${selector} {\n`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return text.slice(at + 1, text.indexOf("\n}\n", at + 1));
}

describe("F-0171-A the colour list", () => {
  it("names every colour once, as a six-digit colour, and writes each as --c-<name> and -rgb", () => {
    const names = Object.keys(COLOUR);
    expect(new Set(names).size).toBe(names.length);
    for (const [name, value] of Object.entries(COLOUR)) {
      expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
    }
    const block = colourStyleText();
    expect(block.startsWith(":root {")).toBe(true);
    expect(block).toContain("--c-gold-line: #d9b26a;");
    expect(block).toContain("--c-gold-line-rgb: 217 178 106;");
    expect(block).toContain("--c-slate-7: #11161d;");
    expect(colourCssName("gold82b")).toBe("gold-82b");
    expect(colourCssName("windowEdge")).toBe("window-edge");
  });

  it("writes the block once per document, and tint() gives a see-through colour", () => {
    ensureColourStyles();
    ensureColourStyles();
    expect(document.querySelectorAll("#proxic-colours")).toHaveLength(1);
    expect(tint(COLOUR.gold, 0.4)).toBe("rgba(242, 196, 106, 0.4)");
    expect(rgbOf("110 220 150")).toEqual([110, 220, 150]);
  });

  it("every --c- name the sheets use is in the list (the CI check holds loose colours)", () => {
    const known = new Set(Object.keys(COLOUR).map(colourCssName));
    for (const [sheet, css] of Object.entries({ ...SHEETS, "report.css": REPORT })) {
      for (const m of css.matchAll(/var\(--c-([a-z0-9-]+?)(-rgb)?\)/g)) {
        expect(known.has(m[1]!), `${sheet}: --c-${m[1]}`).toBe(true);
      }
    }
  });
});

describe("F-0171-B one colour, one meaning (Decisions 25 and 26)", () => {
  it("the meanings are the standard's colours", () => {
    expect(COLOUR.theirs).toBe("#ff4fb3");
    expect(COLOUR.theirsCore).toBe("#ffe3f3");
    expect(COLOUR.lose).toBe("#b8283c");
    expect(COLOUR.focus).toBe("#ffffff");
    expect(COLOUR.bubble).toBe("#e9eee8");
    expect(COLOUR.window).toBe("#121a17");
    expect(COLOUR.windowEdge).toBe("#3a4a42");
  });

  // Spec 0178 (Decisions 50-51): the word tags became state sigils -- the
  // attacking sigil's rim is orange, the blocking one's blue, tapped grey;
  // "Target" is the gold gem with a tick. No sigil rim is gold.
  it("the attacking sigil is orange, blocking blue, tapped grey; no sigil rim is gold", () => {
    expect(rule(BOARD, ".bf-rim-orange")).toContain("--rim: var(--c-attack);");
    expect(rule(BOARD, ".bf-rim-block")).toContain("--rim: var(--c-block);");
    expect(rule(BOARD, ".bf-rim-tapped")).toContain("--rim: var(--c-grey-62);");
    expect(BOARD).not.toMatch(/\.bf-state[\s,{-]/);
    expect(BOARD).not.toMatch(/--rim: var\(--c-gold/);
  });

  it("the other player's beam, strike and target pointer are magenta; nothing is periwinkle", () => {
    expect(THEIRS_BEAM.body).toBe(COLOUR.theirs);
    expect(THEIRS_BEAM.flow).toBe(COLOUR.theirsCore);
    expect(rule(BOARD, ".bf-tpointer-theirs")).toContain("--pointer: var(--c-theirs);");
    expect(Object.values(COLOUR)).not.toContain("#8f9cff");
  });

  it("something you lose is crimson; paying from the hand is not the block blue", () => {
    expect(rule(GAME, ".gs-act.gs-act-discard")).toContain("var(--c-lose)");
    expect(rule(GAME, ".gs-zone-empty")).toContain("var(--c-lose)");
    expect(SIGN_COLOUR.sacrifice).toBe(COLOUR.loseText);
    expect(SIGN_COLOUR.discard).toBe(COLOUR.loseText);
    expect(SIGN_COLOUR.hand).not.toBe(COLOUR.block);
    expect(rule(GAME, ".bf-pay-hand")).toContain("var(--c-pay-hand)");
  });

  it("damage and down numbers are orange; up is the gain green", () => {
    expect(SIZE_COLOUR.hit).toBe(COLOUR.attack);
    expect(SIZE_COLOUR.down).toBe(COLOUR.attack);
    expect(SIZE_COLOUR.up).toBe(COLOUR.gain);
  });

  it("hover never turns a control gold", () => {
    const text = noComments(GAME + BOARD);
    for (const m of text.matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/g)) {
      const sel = m[1]!.trim();
      // The gold buttons brighten their own gold; the act pill is gold already.
      if (/gs-win-btn|gs-act\b|gs-act:|gs-ab-play|bf-/.test(sel) && !/bf-split/.test(sel)) continue;
      expect(m[2], sel).not.toMatch(/--c-gold/);
    }
  });
});

describe("F-0171-C one window family (Decision 24)", () => {
  const members = [
    ".gs-win",
    ".gs-reveal",
    ".gs-status-list",
    ".gs-thisturn-list",
    ".gs-watching-list",
    ".gs-question",
    ".gs-popup",
    ".gs-inspect",
    ".gs-viewer",
    ".gs-dock-menu",
    ".gs-log-peek",
    ".gs-spectator-over",
  ];
  it("every game window takes the green window's frame from one rule", () => {
    const family = rule(GAME, members.join(",\n"));
    expect(family).toContain("background: var(--c-window);");
    expect(family).toContain("border: 1px solid var(--c-window-edge);");
    expect(family).toContain("border-radius: 12px;");
    expect(family).toContain("box-shadow: var(--gs-window-shadow);");
    expect(BOARD).toMatch(
      /--gs-window-shadow:\s*0 16px 44px rgb\(var\(--c-black-rgb\) \/ 70%\),\s*inset 0 0 0 1px rgb\(var\(--c-gold-line-rgb\) \/ 20%\);/,
    );
    // No member draws its own frame any more.
    for (const m of members) {
      const own = rule(GAME, m);
      expect(own, m).not.toMatch(/\n {2}(background|border|border-radius|box-shadow):/);
    }
    // On the game screen the Report dialog joins it.
    expect(REPORT).toContain(".gs-screen .pa-report,\n.gs-screen .pa-report-sent {");
  });

  it("one WHO line, gold, in questions and reports; titles in the card face at one size", () => {
    const who = rule(GAME, ".gs-win-from,\n.gs-reveal-by");
    expect(who).toContain("color: var(--c-gold-line);");
    // The report's own blue WHO rule is gone.
    expect(`}\n${noComments(GAME)}`).not.toContain("}\n.gs-reveal-by {");
    for (const t of [
      ".gs-win-title",
      ".gs-question-title",
      ".gs-inspect-name",
      ".gs-reveal-title",
    ]) {
      const r = rule(GAME, t);
      expect(r, t).toContain("font-family: var(--pa-card);");
      expect(r, t).toContain("font-size: var(--pa-size-xl);");
    }
  });
});

describe("F-0171-D one button set", () => {
  it("main, second (CLOSE is one) and one unavailable look; no page buttons in the game", () => {
    expect(rule(GAME, ".gs-win-btn-main")).toContain(
      "background: linear-gradient(180deg, var(--c-main-top), var(--c-main-bottom));",
    );
    expect(rule(GAME, ".gs-win-btn")).toContain("color: var(--c-gold-line);");
    const off = rule(GAME, ".gs-win-btn:disabled");
    expect(off).toContain("color: var(--c-off-ink);");
    expect(off).not.toContain("opacity");
    expect(GAME).not.toMatch(/\n\.gs-win-btn-quiet \{/);
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const f of readdirSync(dir).filter((n) => /\.tsx$/.test(n) && !/test|Dev/.test(n))) {
      expect(read(`./${f}`), f).not.toMatch(/className="pa-button/);
    }
    expect(read("./RevealTray.tsx")).toContain('className="gs-win-btn gs-reveal-close"');
  });
});

describe("F-0171-E one keyboard focus look", () => {
  it("a white ring with a dark halo on :focus-visible, and no other focus look", () => {
    const ring = rule(GAME, ".gs-screen :focus-visible");
    expect(ring).toContain("outline: 2px solid var(--c-focus);");
    expect(ring).toContain("box-shadow: 0 0 0 5px rgb(var(--c-focus-halo-rgb) / 70%);");
    for (const [sheet, css] of Object.entries(SHEETS)) {
      const text = noComments(css);
      for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const sel = m[1]!.trim();
        // The one exemption: a typing box's ring waits for the Tab key.
        if (/^\.gs-screen :|^html\[data-focus-by/.test(sel)) continue;
        expect(m[2], `${sheet}: ${sel}`).not.toContain("outline: none");
        if (!/:focus/.test(sel)) continue;
        // What a focused thing does besides its look (lift, order, show a sign) may stay.
        expect(m[2], sel).not.toMatch(/outline|box-shadow|border-color|background/);
      }
    }
  });
});

describe("F-0171-F common fixes", () => {
  it("one number bubble for every count", () => {
    const bubble = rule(
      BOARD,
      ".bf-pile,\n.bf-stack-many,\n.bf-marked-n b,\n.gs-ztray-many,\n.gs-cw-cnt,\n.gs-win-tile-many,\n.gs-win-tile-num,\n.gs-hand-num,\n.gs-known-n,\n.gs-report-n",
    );
    expect(bubble).toContain("background: var(--c-bubble);");
    expect(bubble).toContain("color: var(--c-bubble-ink);");
  });

  it("close is drawn one way: the cancel coin's ×, no × or ✕ letters on a close button", () => {
    expect(CLOSE_PATH).toBe("M7 7l10 10M17 7L7 17");
    for (const f of [
      "./GameChat.tsx",
      "./GameScreen.tsx",
      "../NoticeStack.tsx",
      "../ReportDialog.tsx",
    ]) {
      expect(read(f), f).not.toMatch(/>\s*[×✕]\s*<\/button>/);
      expect(read(f), f).toContain("<CloseMark />");
    }
  });

  it("corners from a short list: 2, 4, 8, 12 px, a pill, a circle, or a shape that grows with its thing", () => {
    for (const [sheet, css] of Object.entries(SHEETS)) {
      for (const m of noComments(css).matchAll(/border-radius:\s*([^;]+);/g)) {
        for (const px of m[1]!.matchAll(/(\d+)px/g)) {
          if (/var\(--card-h, \d+px\)/.test(m[1]!)) continue;
          expect(["2", "4", "8", "12", "999"], `${sheet}: ${m[1]}`).toContain(px[1]);
        }
      }
    }
  });

  it('the never-shipped "Inter" is named nowhere on the game screen', () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const f of readdirSync(dir).filter((n) => /\.(css|tsx?)$/.test(n) && !/test/.test(n))) {
      expect(read(`./${f}`), f).not.toMatch(/\bInter\s*[,;"')]/);
    }
  });
});
