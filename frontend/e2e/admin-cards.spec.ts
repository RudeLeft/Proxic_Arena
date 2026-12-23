// Spec 0268 (Canvas 73, Decision 144) -- Admin's "Cards and Pictures": the
// card list line in each state the canvas drew, on a 1920 x 1080 screen, and
// the red dot on the Admin menu word after three failed days.
//
// The owner: "make sure the lines dont awkwardly cut to a second line". Each
// line is measured in the browser: drawn on one line, and all of it inside
// its panel. The states come from the card list's answer, given here (the
// stack's own check never talks to Scryfall); the words and the layout are
// the page's own. PROXIC_E2E_SHOTS names a folder for a picture of each.

import { test, expect, type Page } from "@playwright/test";
import { join } from "node:path";
import { signIn } from "./helpers";

test.use({ viewport: { width: 1920, height: 1080 } });

const today = new Date();
const on = (d: number, hour = 4) =>
  new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, hour, 0).toISOString();

/** The card list's answer in each drawn state (q2 C), dated around today. */
const STATES: Record<string, Record<string, unknown>> = {
  "in-use": {
    on: true,
    listDate: on(0, 1),
    printings: 118467,
    lastCheckAt: on(0),
    lastCheck: "NEW_LIST",
    nextCheckAt: on(1),
  },
  failed: {
    on: true,
    listDate: on(-1, 1),
    printings: 118455,
    lastCheckAt: on(0),
    lastCheck: "FAILED",
    problem: "the download stopped at 61%",
    failingSince: on(0),
    failedAt: on(0),
    nextCheckAt: on(1),
  },
  checking: {
    on: true,
    listDate: on(-1, 1),
    printings: 118455,
    lastCheckAt: on(-1),
    lastCheck: "UNCHANGED",
    nextCheckAt: on(1),
    updating: true,
    step: "DOWNLOADING",
    percent: 34,
    newDate: on(0, 1),
  },
  "three-days": {
    on: true,
    listDate: on(-3, 1),
    printings: 118431,
    lastCheckAt: on(0),
    lastCheck: "FAILED",
    // The longest cause the server words today.
    problem: "the new list lacks Scryfall's planeswalker-types, keyword-abilities lists",
    failingSince: on(-2),
    failedAt: on(0),
    nextCheckAt: on(1),
  },
};

async function answer(page: Page, state: Record<string, unknown>) {
  await page.unroute("**/api/admin/card-list");
  await page.route("**/api/admin/card-list", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) }),
  );
}

/** Every line of the card list part: one line high, and wholly inside the panel. */
async function linesFit(page: Page) {
  return page.evaluate(() => {
    const panel = document.querySelector(".pa-admin-cards")!.getBoundingClientRect();
    const lines = [
      ...document.querySelectorAll(
        ".pa-admin-cards .pa-panel-head > *, p.pa-admin-cards-line:not(.pa-notice), .pa-admin-cards-line .pa-notice-text, .pa-admin-cards-next",
      ),
    ].filter((el) => (el.textContent ?? "").trim() !== "");
    return lines.map((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      const tops = new Set(rects.map((r) => Math.round(r.top)));
      const box = range.getBoundingClientRect();
      return {
        text: (el.textContent ?? "").trim(),
        rows: tops.size,
        inside: box.left >= panel.left - 0.5 && box.right <= panel.right + 0.5,
        clipped: (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1,
      };
    });
  });
}

test("each card list line fits on one line at 1920 x 1080", async ({ page }) => {
  await signIn(page);
  for (const [name, state] of Object.entries(STATES)) {
    await answer(page, state);
    await page.goto("/admin?tab=cards");
    await expect(page.locator(".pa-admin-cards .pa-panel-title")).toHaveText("Card list");
    await expect(page.locator(".pa-admin-cards-next")).toBeVisible();
    const measured = await linesFit(page);
    expect(measured.length).toBeGreaterThan(3);
    for (const line of measured) {
      expect(line.rows, `${name}: "${line.text}" is on ${line.rows} lines`).toBeLessThanOrEqual(1);
      expect(line.inside, `${name}: "${line.text}" runs out of its panel`).toBe(true);
      expect(line.clipped, `${name}: "${line.text}" is cut off`).toBe(false);
    }
    if (process.env.PROXIC_E2E_SHOTS)
      await page.screenshot({ path: join(process.env.PROXIC_E2E_SHOTS, `cards-${name}.png`) });
  }
  // What each state says, as drawn on the canvas.
  await answer(page, STATES["three-days"]!);
  await page.goto("/admin?tab=cards");
  await expect(page.locator(".pa-admin-cards .pa-status-word")).toHaveText(
    "Check failed 3 days running",
  );
  await expect(page.getByRole("button", { name: "Check now" })).toBeEnabled();
  await answer(page, STATES["checking"]!);
  await page.goto("/admin?tab=cards");
  await expect(page.locator(".pa-admin-cards-line")).toHaveText(
    /^Downloading Scryfall's list of .+: 34%$/,
  );
  await expect(page.getByRole("button", { name: "Check now" })).toBeDisabled();
});

test("three failed days put a red dot on the Admin menu word; a good check takes it away", async ({
  page,
}) => {
  await answer(page, STATES["three-days"]!);
  await signIn(page);
  await page.goto("/play");
  const dot = page.locator(".pa-nav .pa-tab-alert");
  // The header reads a few seconds after the page opens.
  await expect(dot).toBeVisible({ timeout: 15_000 });
  await expect(dot).toHaveAttribute(
    "title",
    /^Card list check failed 3 days running \(.+\)\. Open Admin to see it\.$/,
  );
  const box = await dot.boundingBox();
  expect(box?.width).toBe(12);
  if (process.env.PROXIC_E2E_SHOTS)
    await page.screenshot({
      path: join(process.env.PROXIC_E2E_SHOTS, "menu-dot.png"),
      clip: { x: 0, y: 0, width: 1920, height: 160 },
    });
  // Its click goes straight to Cards and Pictures, whose name carries the dot too.
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin\?tab=cards$/);
  await expect(page.locator(".pa-admin-tab-on .pa-admin-tab-alert")).toBeVisible();
  // The Admin page's own read of a good check clears both.
  await answer(page, STATES["in-use"]!);
  await page.reload();
  await expect(page.locator(".pa-admin-cards .pa-status-word")).toHaveText("In use");
  await expect(dot).toHaveCount(0);
  await expect(page.locator(".pa-admin-tab-alert")).toHaveCount(0);
});
