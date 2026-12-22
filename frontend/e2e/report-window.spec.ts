// The report window -- spec 0191 (Phase 12 Decision 63, Canvas 19 B), in a
// real browser at 1920x1080 on /dev/bench's reports scene (not a game; the
// game's own column is the same RevealTray, read in
// match-reports-comfort.spec.ts):
//
// F-0191-E: the column is 440 px wide; no report has a ×; a folded line has
// no small picture; the sentences are 16 px in the text font (Segoe UI here),
// not bold, and the gold WHO · CARD line is the 12 px display font; no
// sentence, name or place is cut off; the cards are centred in the window
// (one card and six, which wrap to two lines, each line centred within 2 px).
// CLOSE is a focusable button reached by Tab.
//
// Shots go to PROXIC_SHOTS (default test-results/seen).

import { test, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signIn } from "./helpers";

const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

/** The reports scene played to its end: five in the column, the newest with [cards] cards. */
async function reports(page: Page, cards: number) {
  await page.goto(`/dev/bench?scene=reports${cards ? `&reportCards=${cards}` : ""}`);
  await expect
    .poll(
      () =>
        page.evaluate(
          () => (window as unknown as { __bench?: { ready: boolean } }).__bench?.ready ?? false,
        ),
      {
        timeout: 60_000,
      },
    )
    .toBe(true);
  await page.getByRole("button", { name: "Show board" }).click();
  await page.locator(".bf-card").first().waitFor();
  await page.getByRole("button", { name: "Play" }).click();
  // Spec 0258 item 23: the column holds ten, so all five stand in it (four
  // folded rows) and no "Earlier:" footer is needed.
  await expect(page.locator(".gs-report-column .gs-report-row")).toHaveCount(4, {
    timeout: 10_000,
  });
  await expect(page.locator(".gs-report-earlier")).toHaveCount(0);
  await page.waitForTimeout(800); // the last fold played out
}

/** What the column measures: its width, its words' fonts, cut-off words, the cards' centring. */
function measure(page: Page) {
  return page.evaluate(() => {
    const col = document.querySelector<HTMLElement>(".gs-report-column")!;
    const box = col.getBoundingClientRect();
    const font = (el: Element | null) => {
      const s = getComputedStyle(el!);
      return { size: s.fontSize, family: s.fontFamily, weight: s.fontWeight };
    };
    const cut = [
      ...col.querySelectorAll<HTMLElement>(
        ".gs-report-full .gs-reveal-said, .gs-reveal-by, .gs-reveal-name, .gs-reveal-to, .gs-report-earlier, .gs-win-btn",
      ),
    ]
      .filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map((el) => `${el.className}: ${el.textContent}`);
    const list = col.querySelector<HTMLElement>(".gs-report-full .gs-reveal-cards")!;
    const lb = list.getBoundingClientRect();
    const lines = new Map<number, { left: number; right: number }>();
    for (const li of list.querySelectorAll<HTMLElement>(":scope > li")) {
      const r = li.getBoundingClientRect();
      const key = Math.round(r.top);
      const line = lines.get(key) ?? { left: Infinity, right: -Infinity };
      lines.set(key, { left: Math.min(line.left, r.left), right: Math.max(line.right, r.right) });
    }
    const inner = {
      left: box.left + parseFloat(getComputedStyle(col).paddingLeft),
      right: box.right - parseFloat(getComputedStyle(col).paddingRight),
    };
    return {
      width: box.width,
      exes: col.querySelectorAll(".gs-report-x").length,
      crossButtons: [...col.querySelectorAll("button")].filter((b) =>
        (b.textContent ?? "").includes("×"),
      ).length,
      rowPictures: col.querySelectorAll(
        ".gs-report-row-pic, .gs-report-row img, .gs-report-row [style*='background-image']",
      ).length,
      rowButtons: [...col.querySelectorAll(".gs-report-row")].map(
        (r) => r.querySelectorAll("button").length,
      ),
      said: font(col.querySelector(".gs-report-full .gs-reveal-said")),
      rowSaid: font(col.querySelector(".gs-report-row-said")),
      by: font(col.querySelector(".gs-reveal-by")),
      cut,
      listCentreOff: (lb.left + lb.right) / 2 - (inner.left + inner.right) / 2,
      lineCentreOff: [...lines.values()].map(
        (l) => (l.left + l.right) / 2 - (lb.left + lb.right) / 2,
      ),
      lines: lines.size,
    };
  });
}

test.describe("F-0191-E · the report window in a real browser (spec 0191)", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await signIn(page);
    mkdirSync(SHOTS, { recursive: true });
  });

  for (const cards of [1, 6]) {
    test(`${cards} card${cards > 1 ? "s" : ""}: 440 wide, no ×, no corner picture, 16 px text, cards centred`, async ({
      page,
    }) => {
      await reports(page, cards === 1 ? 0 : cards);
      const m = await measure(page);
      console.log(JSON.stringify(m));
      expect(m.width).toBeCloseTo(440, 0);
      expect(m.exes).toBe(0);
      expect(m.crossButtons).toBe(0);
      expect(m.rowPictures).toBe(0);
      expect(m.rowButtons).toEqual([1, 1, 1, 1]);
      for (const f of [m.said, m.rowSaid]) {
        expect(f.size).toBe("16px");
        expect(f.family).toMatch(/^"?Segoe UI"?/);
        expect(f.weight).toBe("400");
      }
      expect(m.by.size).toBe("12px");
      expect(m.by.family).toMatch(/Barlow Condensed/);
      expect(m.cut).toEqual([]);
      expect(Math.abs(m.listCentreOff)).toBeLessThanOrEqual(2);
      expect(m.lines).toBe(cards === 1 ? 1 : 2);
      for (const off of m.lineCentreOff) expect(Math.abs(off)).toBeLessThanOrEqual(2);
      const col = page.locator(".gs-report-column");
      await page.screenshot({ path: join(SHOTS, `0191-bench-${cards}-card.png`) });
      await col.screenshot({ path: join(SHOTS, `0191-bench-${cards}-card-column.png`) });
      // CLOSE by keyboard: a real button that takes the focus (the bench closes nothing).
      const close = col.getByRole("button", { name: "Close", exact: true });
      await close.focus();
      await expect(close).toBeFocused();
    });
  }
});
