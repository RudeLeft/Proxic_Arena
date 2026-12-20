// @vitest-environment jsdom
// Spec 0198 (Decisions 66 and 68), Phase 12 Gate 9 -- the catalog entries
// the compliance matrix had as "not yet" for want of a test, each held to
// its standard as the page draws it: the damage figure (Standard 6 item 5),
// the seen eye (Standard 4 item 2's one look of a mark; since spec 0216,
// Decision 91 Q4 A, the cut-corner mark tile with no ring),
// the question answered on the battlefield (Standard 2 items 1-3, Standard 3,
// Standard 4 items 1 and 4) and the act button's coins (Standard 2 items 3
// and 7).

import { readFileSync } from "node:fs";
import { withLookTokens } from "../lookTokens";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import DevCatalogPage from "./DevCatalogPage";
import { CLOSE_PATH } from "../CloseMark";
import { COLOUR } from "../colours";
import { SIGN_COLOUR } from "../PaySign";

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const GAME = withLookTokens(read("../game.css"));
const BOARD = withLookTokens(read("../battlefield.css"));
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n\s*\n/g, "\n");

/** The declarations of the rule whose selector list is exactly [selector] (first match). */
function rule(css: string, selector: string): string {
  const text = `}\n${noComments(css)}`;
  const at = text.indexOf(`}\n${selector} {\n`);
  expect(at, selector).toBeGreaterThanOrEqual(0);
  return text.slice(at + 1, text.indexOf("\n}\n", at + 1));
}

beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("fetch", () => Promise.resolve({ ok: false }));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1920);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(1080);
});

/** The page, drawn afresh for each test (each test's render is cleaned up after it). */
let page: HTMLElement;
beforeEach(async () => {
  page = render(
    <MemoryRouter initialEntries={["/dev/catalog?all=1"]}>
      <DevCatalogPage />
    </MemoryRouter>,
  ).container;
  await new Promise((r) => setTimeout(r, 0));
});

const entry = (id: string) => page.querySelector<HTMLElement>(`[data-entry="${id}"] .ct-near`)!;

describe("marks-damage: only the size it has now, the damage orange (Standard 6 item 5)", () => {
  it('a 4/5 with 2 damage reads "4/3", the 3 alone in orange', () => {
    const pt = entry("marks-damage").querySelector<HTMLElement>(
      '[data-object-id="card:101"] .bf-pt',
    )!;
    expect(pt.textContent).toBe("4/3");
    expect(pt.querySelector(".dmg")!.textContent).toBe("3");
    expect(pt.dataset["damaged"]).toBe("true");
    expect(pt.dataset["hoverNoteLine"]).toBe("4/5 with 2 damage"); // spec 0234: the game's note
    expect(rule(BOARD, ".bf-pt .dmg")).toContain("color: var(--c-attack);");
  });
});

describe("marks-seen-sign: the eye on the mark tile (spec 0216, Decision 91 Q4 A)", () => {
  it("is the seen sigil on a hand card: the cut-corner tile, bone rim, no ring, no pay sign", () => {
    const sign = entry("marks-seen-sign").querySelector<HTMLElement>('[data-sign="seen"]')!;
    expect(sign.classList).toContain("bf-seen");
    expect(sign.classList).not.toContain("bf-pay-sign");
    expect(sign.getAttribute("aria-hidden")).toBe("true");
    const tile = sign.querySelector<HTMLElement>('.bf-mark[data-sigil="seen"]')!;
    expect(tile.dataset["rim"]).toBe("bone");
    expect(tile.classList).toContain("bf-rim-bone");
    expect(entry("marks-seen-sign").querySelector(".bf-pay-sign")).toBeNull();
    const seen = rule(BOARD, ".bf-seen");
    expect(seen).not.toMatch(/border|radius/);
    // The reveal cost's own eye (a window's pay sign) keeps its white.
    expect(SIGN_COLOUR.reveal).toBe(COLOUR.white);
  });

  it("top left in your hand, bottom left in theirs (each card hides the right of the one before)", () => {
    expect(rule(BOARD, ".bf-seen.bf-seen-bottom-left")).toContain("top: auto;");
    expect(read("../Board.tsx")).toContain('r.side === "viewer" ? "top-left" : "bottom-left"');
  });
});

describe("win-table-question: a short window that sends you to the table", () => {
  it("is one of the window family, pointing at its card", () => {
    const win = entry("win-table-question").querySelector<HTMLElement>(".gs-bubble")!;
    expect(win.classList).toContain("gs-win");
    expect(win.getAttribute("role")).toBe("dialog");
    expect(win.dataset["side"]).toBeTruthy();
    expect(win.querySelector(".gs-bubble-pointer")).not.toBeNull();
  });

  it("WHO · CARD once and the title once; the creature chosen on the table, not listed", () => {
    const win = entry("win-table-question").querySelector<HTMLElement>(".gs-bubble")!;
    expect(win.querySelector(".gs-win-from")!.textContent).toBe("Pacifism");
    expect(win.querySelector("h2.gs-win-title")!.textContent).toBe("Choose a creature");
    expect(win.textContent.split("Choose a creature")).toHaveLength(2);
    expect(win.querySelector(".gs-win-list")).toBeNull();
    expect(win.textContent).not.toContain("Hill Giant");
  });
});

describe("act-coins: one coin, its emblem saying what the button does", () => {
  it("every emblem drawn, each its own picture, the cancel coin the one close mark", () => {
    const coins = [...entry("act-coins").querySelectorAll<HTMLElement>(".ct-coin")];
    expect(coins.length).toBe(12);
    const drawn = new Map(
      coins.map((c) => [
        c.querySelector("small")!.textContent,
        c.querySelector(".gs-coin svg path")!.getAttribute("d"),
      ]),
    );
    for (const [name, d] of drawn) expect(d, name ?? "").toMatch(/^M/);
    expect(new Set(drawn.values()).size).toBe(coins.length);
    expect(drawn.get("cancel")).toBe(CLOSE_PATH);
    for (const c of coins) {
      const svg = c.querySelector(".gs-coin svg")!;
      expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
      // Spec 0254: the waiting coin holds the lobby's hourglass, filling the circle.
      const wait = c.querySelector("small")!.textContent === "wait";
      expect(svg.classList.contains("pa-hourglass"), c.textContent ?? "").toBe(wait);
      expect(svg.getAttribute("width")).toBe(wait ? "34" : "22");
    }
  });

  it("the coin is gold with a dark figure: the act button's own gold", () => {
    const coin = rule(GAME, ".gs-coin");
    expect(coin).toContain("var(--c-gold-85)");
    expect(coin).toContain("border-radius: 50%;");
    expect(rule(GAME, ".gs-coin svg:where(:not(.pa-hourglass)) path")).toContain(
      "stroke: var(--c-gold-6);",
    );
  });
});
