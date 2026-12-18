// @vitest-environment jsdom

// Spec 0191 (Phase 12 Decision 63, Canvas 19 B) -- the report window: 440
// wide at 1920 x 1080 (F-0191-A), no × and no small corner picture
// (F-0191-B), the sentences in the 16 px reading text (F-0191-C), the cards
// centred (F-0191-D; measured in a real browser by e2e/report-window.spec.ts).
import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { resolve } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { geometry } from "./layout";
import { COLUMN_W } from "./reports";
import { RevealTray } from "./RevealTray";
import type { SnapshotReveal } from "../match";

const card = (id: string, name: string) =>
  ({
    id,
    seat: 2,
    name,
    art: `art:${id}`,
    crop: `crop:${id}`,
    tapped: false,
    faceDown: false,
    known: true,
    kind: "other",
    types: "",
    power: null,
    toughness: null,
  }) as never;

const report = (n: number, said: string, source: string): SnapshotReveal => ({
  key: `action:${n}`,
  title: said,
  said,
  stamp: n,
  by: 2,
  source,
  cards: [card(`action:${n}:0`, "Forest")],
});

const three: SnapshotReveal = {
  ...report(
    3,
    "RudeLeft searched their library, putting a Forest into their hand.",
    "Many Partings",
  ),
  gathered: [report(1, "RudeLeft scried 1.", "Opt"), report(2, "RudeLeft drew.", "Divination")],
};

const who = (seat: number | null) => ({ name: seat === 2 ? "RudeLeft" : "You", face: <b /> });

function column(width: number, height: number, onClose = () => {}) {
  return render(
    <RevealTray
      reveal={three}
      who={who(2)}
      whoOf={who}
      geometry={geometry({ width, height })}
      artUrl={(a) => a}
      onClose={onClose}
    />,
  ).container;
}

const css = withLookTokens(readFileSync(resolve(__dirname, "game.css"), "utf8"));
/** Every rule for exactly this selector (starting its own line), joined. */
const rule = (sel: string) => {
  const found = css.split(/\n(?=\S)/).filter((block) => block.startsWith(`${sel} {`));
  expect(found.length, sel).toBeGreaterThan(0);
  return found.join("\n");
};

describe("F-0191-A · the report column is 440 wide at 1920 x 1080", () => {
  it("440 at 1920 x 1080, scaling with the screen's height as before", () => {
    expect(COLUMN_W).toBe(440);
    const at = (w: number, h: number) =>
      parseFloat(column(w, h).querySelector<HTMLElement>(".gs-report-column")!.style.width);
    expect(at(1920, 1080)).toBe(440);
    // The play area's 40% cap is far from it at 1920 (655 px): 440 is not cut.
    expect(geometry({ width: 1920, height: 1080 }).play.w * 0.4).toBeGreaterThan(440);
    expect(at(2560, 1440)).toBeCloseTo((440 * 1440) / 1080, 2);
    // A browser window at 1920 (about 947 high) scales it down, as before.
    expect(at(1920, 947)).toBeCloseTo((440 * 947) / 1080, 2);
  });
});

describe("F-0191-B · no × and no small corner picture", () => {
  it("no report has a × of its own; CLOSE (a real button, named Close) closes the column", () => {
    let closed = 0;
    const c = column(1920, 1080, () => (closed += 1));
    expect(c.querySelectorAll(".gs-report-row")).toHaveLength(2);
    expect(c.querySelector(".gs-report-x")).toBeNull();
    expect(c.querySelector('[aria-label^="Close this report"]')).toBeNull();
    const buttons = [...c.querySelectorAll("button")];
    expect(buttons.filter((b) => (b.textContent ?? "").includes("×"))).toHaveLength(0);
    // Each folded line is one button: opening it.
    for (const row of c.querySelectorAll(".gs-report-row"))
      expect(row.querySelectorAll("button")).toHaveLength(1);
    const close = buttons.filter((b) => /close/i.test(b.textContent ?? ""));
    expect(close).toHaveLength(1);
    expect(close[0]!.getAttribute("type")).toBe("button");
    expect(close[0]!.textContent).toBe("Close");
    expect(close[0]!.tabIndex).toBe(0);
    fireEvent.click(close[0]!);
    expect(closed).toBe(1);
  });

  it("a folded line has no picture: only its medallion, WHO · CARD and the sentence", () => {
    const c = column(1920, 1080);
    expect(c.querySelector(".gs-report-row-pic")).toBeNull();
    for (const row of c.querySelectorAll<HTMLElement>(".gs-report-row")) {
      expect(row.querySelector("img")).toBeNull();
      expect(row.querySelector("[style*='background-image']")).toBeNull();
      expect(row.innerHTML).not.toMatch(/art:|crop:/);
    }
  });

  it("the style sheet keeps no × rule and no room for one", () => {
    expect(css).not.toMatch(/\.gs-report-x\b/);
    expect(css).not.toMatch(/\.gs-report-row-pic\b/);
    expect(rule(".gs-report-column .gs-reveal-head")).not.toMatch(/padding-right/);
    expect(rule(".gs-report-column .gs-report-row-open")).not.toMatch(/padding-right/);
  });
});

describe("F-0191-C · the sentences in the 16 px reading text", () => {
  it("the open report and the folded lines: the text font, 16 px, not bold", () => {
    for (const sel of [".gs-report-column .gs-reveal-said", ".gs-report-row-said"]) {
      const r = rule(sel);
      expect(r, sel).toMatch(/font-family: var\(--pa-text\);/);
      expect(r, sel).toMatch(/font-size: var\(--pa-size-base\);/);
      expect(r, sel).toMatch(/font-weight: 400;/);
      expect(r, sel).not.toMatch(/--pa-card|font-weight: 700|--pa-size-md/);
    }
    expect(readFileSync(resolve(__dirname, "../styles.css"), "utf8")).toMatch(
      /--pa-size-base: 1rem;/,
    );
  });

  it("the gold WHO · CARD line is as it was", () => {
    const r = rule(".gs-reveal-by");
    expect(r).toMatch(/font-family: var\(--pa-display\);/);
    expect(r).toMatch(/font-size: var\(--pa-size-xs\);/);
    expect(r).toMatch(/color: var\(--c-gold-line\);/);
    const c = column(1920, 1080);
    expect(c.querySelector(".gs-report-full .gs-reveal-by")!.textContent).toBe(
      "RudeLeft · Many Partings",
    );
  });
});

describe("F-0191-D · the cards centred in the window", () => {
  it("the column's cards wrap and are centred", () => {
    const r = rule(".gs-report-column .gs-reveal-cards");
    expect(r).toMatch(/justify-content: center;/);
    expect(r).toMatch(/flex-wrap: wrap;/);
  });
});
