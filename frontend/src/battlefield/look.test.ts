// @vitest-environment jsdom
// Spec 0171 -- Phase 12 Standard 2, the look of the game screen (Decisions
// 24-27, Canvas 6 A + Canvas 7): one named colour list, one colour one
// meaning, one window family, one button set, one keyboard ring, one number
// bubble, close drawn one way, corners from a short list. F-0171-A..G.

import { readdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { COLOUR, rgbOf, tint } from "./colours";
import { THEIRS_BEAM } from "./Arrows";
import { SIGN_COLOUR } from "./PaySign";
import { SIZE_COLOUR } from "./sizeTicks";
import { CLOSE_PATH } from "./CloseMark";
import { withLookTokens } from "./lookTokens";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
// Spec 0223: the sheets name their shadows and times from look-tokens.css; read with the values in place.
const GAME = withLookTokens(read("./game.css"));
const BOARD = withLookTokens(read("./battlefield.css"));
const TOKENS = read("./look-tokens.css");
const REPORT = read("../report/report.css") + read("../admin/adminReports.css");
const LIST_CSS = read("./colours.css");
/** The names colours.css writes (`--c-<name>`, without `-rgb`). */
const LIST_NAMES = new Set([...LIST_CSS.matchAll(/--c-([a-z0-9-]+): #/g)].map((m) => m[1]!));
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
    // colours.css, written from the list (ci/check-colours.mjs --write-css; the check fails a stale one).
    expect(LIST_CSS).toContain(":root {");
    expect(LIST_CSS).toContain("--c-gold-line: #d9b26a;");
    expect(LIST_CSS).toContain("--c-gold-line-rgb: 217 178 106;");
    expect(LIST_CSS).toContain("--c-slate-7: #11161d;");
    expect(LIST_CSS).toContain("--c-gold-82b: #");
    expect(LIST_CSS).toContain("--c-window-edge: #");
    expect(LIST_NAMES.size).toBe(names.length);
  });

  it("tint() gives a see-through colour", () => {
    expect(tint(COLOUR.gold, 0.4)).toBe("rgba(242, 196, 106, 0.4)");
    expect(rgbOf("110 220 150")).toEqual([110, 220, 150]);
  });

  // Spec 0262 (Decision 128, C-02): colours.ts's header rule -- palette colours a player cannot tell
  // apart (CIE76 under 3) share one name. The family-and-lightness names (`slate7`, `gold82b`); a name
  // for a job (`artifactFrame`, `manaLightU`) and the meanings stand on their own.
  it("no two palette names are within a CIE76 difference of 3", () => {
    const lab = (hex: string): number[] => {
      const [r, g, b] = rgbOf(hex).map((v) => {
        const c = v / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
      const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
      const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
      const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
      return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
    };
    const names = Object.keys(COLOUR) as (keyof typeof COLOUR)[];
    const palette = names.slice(names.indexOf("black")).filter((n) => /^[a-z]+\d+[a-z]?$/.test(n));
    const twins: string[] = [];
    palette.forEach((a, i) => {
      for (const b of palette.slice(i + 1)) {
        const [p, q] = [lab(COLOUR[a]), lab(COLOUR[b])];
        const d = Math.hypot(p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!);
        if (d < 3) twins.push(`${a} ${COLOUR[a]} ~ ${b} ${COLOUR[b]} (${d.toFixed(2)})`);
      }
    });
    expect(palette.length).toBeGreaterThan(300);
    expect(twins).toEqual([]);
  });

  it("every --c- name the sheets use is in the list (the CI check holds loose colours)", () => {
    const known = LIST_NAMES;
    for (const [sheet, css] of Object.entries({ ...SHEETS, "report.css": REPORT })) {
      for (const m of css.matchAll(/var\(--c-([a-z0-9-]+?)(-rgb)?\)/g)) {
        expect(known.has(m[1]!), `${sheet}: --c-${m[1]}`).toBe(true);
      }
    }
  });
});

describe("F-0171-B one colour, one meaning (Decisions 25 and 26)", () => {
  it("the meanings are the standard's colours", () => {
    // Spec 0192 (Decision 64): theirs dark red, lose dark violet.
    expect(COLOUR.theirs).toBe("#a81c1c");
    expect(COLOUR.theirsText).toBe("#f47870");
    expect(COLOUR.theirsCore).toBe("#ffd9d4");
    expect(COLOUR.lose).toBe("#6a2aa8");
    expect(COLOUR.loseText).toBe("#b48ae6");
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

  it("the other player's beam, strike and target pointer are red; nothing is periwinkle", () => {
    expect(THEIRS_BEAM.body).toBe(COLOUR.theirs);
    expect(THEIRS_BEAM.flow).toBe(COLOUR.theirsCore);
    expect(rule(BOARD, ".bf-tpointer-theirs")).toContain("--pointer: var(--c-theirs);");
    expect(Object.values(COLOUR)).not.toContain("#8f9cff");
  });

  it("something you lose is dark violet; paying from the hand is not the block blue", () => {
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
      // (The whole battlefield sheet was skipped here until spec 0237.)
      if (/gs-win-btn|gs-act\b|gs-act:|gs-ab-play/.test(sel)) continue;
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
    // (".gs-question", the old question bar, retired by spec 0222.)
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
    expect(TOKENS).toMatch(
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
    expect(GAME).not.toMatch(/\n\.gs-win-btn-second \{/);
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const f of readdirSync(dir).filter((n) => /\.tsx$/.test(n) && !/test|Dev/.test(n))) {
      expect(read(`./${f}`), f).not.toMatch(/className="pa-button/);
    }
    // Spec 0231 -- CLOSE is the shell's plain window button (WindowButton: gs-win-btn).
    expect(read("./RevealTray.tsx")).toMatch(/<WindowButton className="gs-reveal-close"/);
    expect(read("./GameWindow.tsx")).toMatch(/className=\{`gs-win-btn\$\{LOOKS\[look\]\}/);
  });
});

describe("F-0171-E one keyboard focus look", () => {
  it("a white ring with a dark halo on :focus-visible, and no other focus look", () => {
    // Spec 0267 item 1: a stack strip draws the same ring round the part of it that shows.
    const ring = rule(
      GAME,
      ".gs-screen :focus-visible:not(:where([data-window], [data-scrolls], .bf-stack-card))",
    );
    expect(ring).toContain("outline: 2px solid var(--c-focus);");
    expect(ring).toContain("box-shadow: 0 0 0 5px rgb(var(--c-focus-halo-rgb) / 70%);");
    for (const [sheet, css] of Object.entries(SHEETS)) {
      const text = noComments(css);
      for (const m of text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
        const sel = m[1]!.trim();
        // The exemptions: a typing box's ring waits for the Tab key; an open window
        // holds the keyboard itself with no ring round it (spec 0238), or its
        // scrolling cards do (spec 0251).
        if (sel === ".gs-screen :is([data-window], [data-scrolls]):focus") continue;
        if (/^\.gs-screen :|^html\[data-focus-by/.test(sel)) continue;
        expect(m[2], `${sheet}: ${sel}`).not.toContain("outline: none");
        if (!/:focus/.test(sel)) continue;
        // Spec 0267 item 1 (A-04): a stack strip's ring is the same white ring, drawn round the
        // part of the strip that shows (its band), so it cuts no other strip.
        if (sel === ".bf-stack-slot:has(> .bf-stack-card:focus-visible)::after") {
          expect(m[2], sel).toMatch(
            /outline: calc\(2px \/ var\(--stack-scale, 1\)\) solid var\(--c-focus\);/,
          );
          continue;
        }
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
      ".bf-pile,\n.bf-tpointer-share,\n.bf-stack-many,\n.bf-marked-n b,\n.gs-ztray-many,\n.gs-cw-cnt,\n.gs-win-tile-many,\n.gs-known-n,\n.gs-report-n",
    );
    expect(bubble).toContain("background: var(--c-bubble);");
    expect(bubble).toContain("color: var(--c-bubble-ink);");
  });

  it("close is drawn one way: the cancel coin's ×, no × or ✕ letters on a close button", () => {
    expect(CLOSE_PATH).toBe("M7 7l10 10M17 7L7 17");
    for (const f of [
      "./GameChat.tsx",
      "./GameScreen.tsx",
      "../shell/NoticeStack.tsx",
      "../report/ReportDialog.tsx",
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

  it("no file of the game screen names a face of its own (spec 0288)", () => {
    const dir = dirname(fileURLToPath(import.meta.url));
    for (const f of readdirSync(dir).filter((n) => /\.(css|tsx?)$/.test(n) && !/test/.test(n))) {
      expect(read(`./${f}`), f).not.toMatch(/["'](Inter|Segoe UI|Arial|Barlow[^"']*)["']/);
    }
  });
});

// Spec 0192 (Decision 64, Canvas 21 v2) -- the two changed meanings stay
// readable: words in their colour and in the lose colour on the window, and
// the Discard act button's words and coin figure on their fills. WCAG 2
// contrast ratio, (L1 + 0.05) / (L2 + 0.05).
const luminance = (colour: string): number => {
  const [r, g, b] = rgbOf(colour).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
/** `top` at `alpha` over `under`, as the sheet's `rgb(var(--c-x-rgb) / N%)`. */
const over = (top: string, alpha: number, under: string): string =>
  "#" +
  rgbOf(top)
    .map((v, i) => Math.round(v * alpha + rgbOf(under)[i]! * (1 - alpha)))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");

describe("F-0242 the quiet words are readable (Decision 105 S4 A)", () => {
  it("quiet is at least 4.5:1 on the lightest ground behind each of its words, and dimmer than a step to come", () => {
    // The plate and the waiting button end in slate12, the steps' rail and the chat are darker.
    for (const ground of [COLOUR.slate12, COLOUR.slate7, COLOUR.slate4, COLOUR.window])
      expect(contrast(COLOUR.quiet, ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(COLOUR.quiet, COLOUR.slate7)).toBeLessThan(
      contrast(COLOUR.slate72, COLOUR.slate7) - 2,
    );
  });
  it("every one of them takes it by its name", () => {
    for (const s of [".gs-waiting-sub", ".gs-paused-mine .gs-waiting-sub", ".gs-log-step"])
      expect(rule(GAME, s), s).toContain("color: var(--c-quiet);");
  });
});

describe("F-0192 their dark red and the lose violet are readable", () => {
  it("words in their colour use theirsText, at least 4.5:1 on the window", () => {
    expect(contrast(COLOUR.theirsText, COLOUR.window)).toBeGreaterThanOrEqual(4.5);
    // The stack strip's aim band: the window at 88% over the card -- at worst over white.
    expect(
      contrast(COLOUR.theirsText, over(COLOUR.window, 0.88, COLOUR.white)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(rule(BOARD, ".bf-said-theirs")).toContain("color: var(--c-theirs-text);");
    // No word is written in the dark red itself.
    for (const [sheet, css] of Object.entries(SHEETS)) {
      expect(noComments(css), sheet).not.toMatch(/(^|[\s;{])color: var\(--c-theirs\)/m);
    }
  });

  it("loseText is at least 4.8:1 on the window, and on the lose tints the Discard choice uses", () => {
    expect(contrast(COLOUR.loseText, COLOUR.window)).toBeGreaterThanOrEqual(4.8);
    expect(
      contrast(COLOUR.loseText, over(COLOUR.lose, 0.22, COLOUR.window)),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrast(COLOUR.loseText, over(COLOUR.lose, 0.34, COLOUR.window)),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it("the Discard act button: its words at least 4.5:1 on both ends of its fill, its coin's ring violet", () => {
    const act = rule(GAME, ".gs-act.gs-act-discard");
    expect(act).toContain("color: var(--c-lose-text);");
    expect(act).toContain("var(--c-violet-12) 0%, var(--c-mauve-7) 100%");
    expect(contrast(COLOUR.loseText, COLOUR.violet12)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(COLOUR.loseText, COLOUR.mauve7)).toBeGreaterThanOrEqual(4.5);
    expect(rule(GAME, ".gs-act-discard .gs-coin")).toContain("--coin-ring: var(--c-lose);"); // spec 0254
  });

  it("their dark red and the lose violet never look alike (and neither is the attack orange)", () => {
    const [a, b, c] = [rgbOf(COLOUR.theirs), rgbOf(COLOUR.lose), rgbOf(COLOUR.attack)];
    const far = (x: number[], y: number[]) => Math.hypot(...x.map((v, i) => v - y[i]!));
    expect(far(a, b)).toBeGreaterThan(100);
    expect(far(a, c)).toBeGreaterThan(100);
  });
});
