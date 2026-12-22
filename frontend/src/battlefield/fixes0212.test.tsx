// @vitest-environment jsdom

// Spec 0212 (Phase 12 Decision 86, Canvas 35 A) -- the Gate 9 closure layout
// fixes.
//
// F-0212-B  the target pointer on a table card stands inside it, just under
//           its name bar, within its outline: never above its top edge (the
//           card in the row above), and meeting none of the card's own marks
//           (the tap mark, the gem, the left column under its new roof, the
//           zZz, haste, the pile's count, the middle strip, a land's mana,
//           another cost's sign, the attack seal) at every card height the
//           supported screens draw; a stack card's pointer stays above it.
// F-0212-C  the game screen's one scale: height / 1080, 1 at 1920x1080 and 2
//           at 3840x2160, never under 1; the screen is drawn at it, and the
//           style sheets' viewport units are divided by it.

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board, type StackView } from "./Board";
import { CardBadges, badgeRoof, pointerRoof } from "./CardBadges";
import { combatScript } from "./fixture";
import { geometry, SIZE_STEPS } from "./layout";
import { BADGE_ROOF_PILE, tapRoof } from "./CardBadges";
import {
  CARD_W,
  COLUMN_LEFT,
  GEM_LEFT,
  GEM_TOP,
  GEM_SIZE,
  NAME_BAR_H,
  sigilH,
  stripPlace,
  tapPlace,
} from "./SigilParts";
import { pointerBoxes, pointerFoot, pointerTop } from "./TargetPointer";
import { screenZoom, uiScaleFor, uiScaleStyle, unzoomRect } from "./uiScale";

interface R {
  x: number;
  y: number;
  w: number;
  h: number;
}
const meets = (a: R, b: R) =>
  a.x < b.x + b.w - 1e-6 &&
  b.x < a.x + a.w - 1e-6 &&
  a.y < b.y + b.h - 1e-6 &&
  b.y < a.y + a.h - 1e-6;
// --- the target pointer inside its card ---------------------------------------

/** Every card height the supported screens draw (as 0211's gate): Normal and Compact. */
const HEIGHTS = [
  { width: 1920, height: 947 },
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
  { width: 3840, height: 2160 },
].flatMap((v) => SIZE_STEPS.map((step) => geometry(v).cardH * step));

/** The card's own marks, in card heights from its top-left (fixes0211.test.tsx's boxes). */
function marks(H: number, gem: boolean, share: boolean): (R & { name: string })[] {
  const S = sigilH(H);
  const B = 1 / H; // the 1 px border
  const tap = tapPlace(S);
  const strip = stripPlace(1, S);
  const roof = Math.min(badgeRoof(H), tapRoof(H), pointerRoof(H, share));
  return [
    { name: "name bar", x: 0, y: 0, w: CARD_W, h: NAME_BAR_H },
    { name: "tap mark", x: tap.left, y: tap.top, w: S, h: S },
    ...(gem ? [{ name: "pick gem", x: GEM_LEFT, y: GEM_TOP, w: GEM_SIZE, h: GEM_SIZE }] : []),
    // The left column at its roof (a counter's badge is its widest piece).
    {
      name: "left column",
      x: B + COLUMN_LEFT,
      y: 1 - B - roof,
      w: Math.max(S, 0.45),
      h: roof - 0.15,
    },
    { name: "zZz", x: B + 0.045, y: B + 0.145, w: 0.25, h: 0.27 },
    { name: "haste", x: B + 0.045, y: B + 0.15, w: S, h: S },
    { name: "pile count", x: B + 0.03, y: B + 0.155, w: 0.07 * 3.2, h: 0.07 * 1.44 },
    { name: "middle strip", x: B + strip.left, y: B + 0.5 - S / 2, w: S, h: S },
    { name: "mana symbol", x: B + CARD_W / 2 - 0.12, y: B + 1 - 0.18 - 0.17, w: 0.24, h: 0.17 },
    { name: "another cost's sign", x: CARD_W + 0.081 - 0.207, y: -0.081, w: 0.207, h: 0.207 },
    {
      name: "attack seal",
      x: CARD_W + 0.08 - 0.26,
      y: -(0.08 + 0.06),
      w: 0.26 * 1.3,
      h: 0.26 * 1.2,
    },
  ];
}

describe("F-0258-M · item 13: the pick and damage gems stand on the picture", () => {
  it("off the name bar, inside the card, meeting none of its marks nor the pointer, at every card height", () => {
    const gem = { x: GEM_LEFT, y: GEM_TOP, w: GEM_SIZE, h: GEM_SIZE };
    for (const H of HEIGHTS)
      for (const share of [false, true]) {
        const where = `${H.toFixed(1)} px card${share ? " with a share" : ""}`;
        expect(gem.y, `${where}: under the name bar`).toBeGreaterThanOrEqual(NAME_BAR_H);
        expect(gem.x + gem.w, where).toBeLessThanOrEqual(CARD_W);
        expect(gem.y + gem.h, `${where}: over the bottom bar`).toBeLessThanOrEqual(1 - NAME_BAR_H);
        const others = [
          ...marks(H, false, share).filter((m) => m.name !== "pick gem"),
          ...pointerBoxes(H, share),
        ];
        for (const m of others)
          expect(meets(gem, m), `${where}: the gem meets the ${m.name}`).toBe(false);
      }
  });
});

describe("F-0212-B · the target pointer inside its target", () => {
  it("within its card's outline, under the name bar, at every card height", () => {
    for (const H of HEIGHTS)
      for (const share of [false, true])
        for (const p of pointerBoxes(H, share)) {
          const where = `${H.toFixed(1)} px card, ${p.name}`;
          // Never above its card's top edge: the card in the row above is safe.
          expect(p.y, where).toBeGreaterThan(NAME_BAR_H);
          expect(p.x, where).toBeGreaterThan(0);
          expect(p.x + p.w, where).toBeLessThanOrEqual(CARD_W);
          expect(p.y + p.h, where).toBeLessThan(0.5);
        }
  });

  it("meets none of the card's own marks (tapped, a gem, sick, a pile, attacking, the column...)", () => {
    for (const H of HEIGHTS)
      for (const gem of [false, true])
        for (const share of [false, true])
          for (const p of pointerBoxes(H, share))
            for (const m of marks(H, gem, share))
              expect(
                meets(p, m),
                `${H.toFixed(1)} px card${gem ? " with a gem" : ""}: the ${p.name} meets the ${m.name}`,
              ).toBe(false);
  });

  it("the left column's roof steps down below it, and the column folds under it (drawn)", () => {
    for (const H of HEIGHTS) {
      expect(pointerRoof(H)).toBeLessThan(badgeRoof(H));
      expect(1 - 1 / H - pointerRoof(H, true)).toBeGreaterThan(pointerFoot(H, true));
      // Still room for two sigils (BADGE_ROOF_PILE is the pile's lower roof).
      expect(pointerRoof(H, true)).toBeGreaterThan(BADGE_ROOF_PILE - 0.2);
    }
    const H = 120;
    const KEYWORDS = ["Flying", "Deathtouch", "Lifelink", "Vigilance", "Trample", "Reach"];
    const column = (n: number, pointer: boolean) => {
      const view = render(
        <CardBadges
          card={{ keywords: KEYWORDS.slice(0, n) }}
          pile={false}
          room={{
            pile: false,
            mana: false,
            state: false,
            zzz: false,
            pointer: pointer ? { share: false } : undefined,
          }}
          drawnH={H}
        />,
      );
      const more = view.container.querySelector(".bf-badges")?.getAttribute("data-folded") ?? null;
      view.unmount();
      return more;
    };
    // The most sigils that stand up a 120 px card without a "+N"; with the
    // pointer inside, that many fold: the column stops below the pointer.
    let most = 0;
    while (most < KEYWORDS.length && column(most + 1, false) === null) most++;
    expect(most).toBeGreaterThan(1);
    expect(column(most, false)).toBeNull();
    expect(column(most, true)).not.toBeNull();
  });

  it("the style sheet draws pointerBoxes' numbers", () => {
    const css = withLookTokens(
      readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf-8"),
    );
    const arrow = /\.bf-tpointer-inside \.bf-tpointer-arrow \{([^}]*)\}/.exec(css)![1]!;
    expect(arrow).toContain("left: calc(var(--card-h) * 0.31);");
    expect(arrow).toContain("top: calc(var(--card-h) * var(--tp-top, 0.186));");
    expect(arrow).toContain("bottom: auto;");
    const share = /\.bf-tpointer-inside \.bf-tpointer-share \{([^}]*)\}/.exec(css)![1]!;
    expect(share).toContain("left: calc(var(--card-h) * 0.31 + var(--tp-h) * 0.2019);");
    expect(share).toContain("top: calc(var(--card-h) * max(var(--tp-top, 0.186), 0.2));");
    expect(share).toContain("font-size: calc(var(--card-h) * 0.1);");
    const bubble = /\n\.bf-tpointer-share \{([^}]*)\}/.exec(css)![1]!;
    expect(bubble).toContain("min-width: 1.5em;");
    expect(bubble).toContain("line-height: 1.5;");
    expect(share).toContain("padding: 0 calc(var(--card-h) * 0.02);");
    // The fallback top is a 136.5 px card's (1920x1080 Normal).
    expect(pointerTop(geometry({ width: 1920, height: 1080 }).cardH)).toBeCloseTo(0.186, 3);
  });
});

// --- on the board -------------------------------------------------------------

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const s8 = combatScript(8);
const theirShock: StackView = {
  id: "stack:2",
  name: "Shock",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [{ object: "card:202" }],
};
const counter: StackView = {
  id: "stack:14",
  name: "Counterspell",
  by: "Bree",
  seat: 2,
  kind: "spell",
  source: null,
  targets: [{ object: "stack:13" }],
};
const myShock: StackView = {
  id: "stack:13",
  name: "Shock",
  by: "Ash",
  seat: 1,
  kind: "spell",
  source: null,
  targets: [{ player: 2 }],
};
const board = (stack: StackView[]) => (
  <Board
    battlefield={s8.board.battlefield}
    hand={s8.board.hand}
    viewerSeat={s8.board.viewerSeat}
    opponentName="Bree"
    artUrl={(a) => a}
    stack={stack}
  />
);

describe("F-0212-B · on the board", () => {
  it("a table card's pointer is inside it at its own pointerTop; a stack card's stays above", () => {
    const c = render(board([theirShock])).container;
    const target = c.querySelector<HTMLElement>('button.bf-card[data-object-id="card:202"]')!;
    const pointer = target.parentElement!.querySelector<HTMLElement>(":scope > [data-pointer]")!;
    expect(pointer.dataset["pointerAt"]).toBe("inside");
    expect(pointer.classList.contains("bf-tpointer-inside")).toBe(true);
    const h = parseFloat(
      getComputedStyle(target.closest<HTMLElement>("[style*='--card-h']")!).getPropertyValue(
        "--card-h",
      ),
    );
    expect(Number(pointer.style.getPropertyValue("--tp-top"))).toBeCloseTo(pointerTop(h), 3);
    const pile = render(board([counter, myShock])).container;
    const slot = pile.querySelector('[data-object-id="stack:13"]')!.closest(".bf-stack-slot")!;
    expect(slot.querySelector<HTMLElement>("[data-pointer]")!.dataset["pointerAt"]).toBe("above");
  });
});

// --- the screen's one scale ----------------------------------------------------

describe("F-0212-C · the game screen grows by height / 1080", () => {
  it("1 at 1920x1080 and below, 2 at 3840x2160, 4/3 at 2560x1440 and 3440x1440", () => {
    expect(uiScaleFor(1080)).toBe(1);
    expect(uiScaleFor(947)).toBe(1);
    expect(uiScaleFor(720)).toBe(1);
    expect(uiScaleFor(2160)).toBe(2);
    expect(uiScaleFor(1440)).toBeCloseTo(4 / 3, 9);
    // At 1: nothing set on the screen; above: the zoom and the variable.
    expect(uiScaleStyle(1)).toEqual({});
    expect(uiScaleStyle(2)).toEqual({ zoom: "2", "--ui-scale": "2" });
    // 3840x2160 is laid out as 1920x1080: the same table, twice as big.
    const big = geometry({ width: 3840 / uiScaleFor(2160), height: 2160 / uiScaleFor(2160) });
    expect(big).toEqual(geometry({ width: 1920, height: 1080 }));
  });

  it("the game screen is drawn at it, and says it for code that measures", () => {
    const src = readFileSync(join(process.cwd(), "src", "battlefield", "GameScreen.tsx"), "utf-8");
    expect(src).toMatch(/const uiScale = useUiScale\(\);/);
    expect(src).toMatch(/\.\.\.uiScaleStyle\(uiScale\),/);
    expect(src).toMatch(/data-ui-scale=\{uiScale === 1 \? undefined : String\(uiScale\)\}/);
    const screen = document.createElement("section");
    screen.className = "gs-screen";
    screen.dataset["uiScale"] = "2";
    const inner = document.createElement("div");
    screen.appendChild(inner);
    document.body.appendChild(screen);
    expect(screenZoom(inner)).toBe(2);
    const r = unzoomRect(new DOMRect(200, 100, 400, 60), 2);
    expect([r.x, r.y, r.width, r.height]).toEqual([100, 50, 200, 30]);
    screen.remove();
    // Outside any game screen (and none on the page): 1.
    expect(screenZoom(document.createElement("div"))).toBe(1);
  });

  it("no viewport unit in the game's style sheets is left unscaled (zoom would double it)", () => {
    for (const sheet of ["battlefield/game.css", "battlefield/battlefield.css", "report.css"]) {
      const css = readFileSync(join(process.cwd(), "src", sheet), "utf-8").replace(
        /\/\*[\s\S]*?\*\//g,
        "",
      );
      for (const m of css.matchAll(/(?<![\w-])(\d+(?:\.\d+)?)v[wh]\b[^;]*/g))
        expect(m[0], `${sheet}: ${m[0]}`).toMatch(/^\d+(?:\.\d+)?v[wh] \/ var\(--ui-scale, 1\)/);
    }
  });
});
