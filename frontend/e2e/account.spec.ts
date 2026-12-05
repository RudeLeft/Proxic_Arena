// Spec 0138 — Account in two columns, against the real stack.
//
// F-0138-B: at 1920x1080 the page's content fits without scrolling, as a
// player and as the administrator.
// F-0138-C: "Your Season" reads /api/hall once, not at all after a Hall visit
// in the same tab, and nothing on the page moves when it lands.
// (F-0138-A, every section working as before, is the Account tests already in
// auth, admin, device-link and lobby.)

import { test, expect, type Page } from "@playwright/test";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";

/** The page fits its window: nothing to scroll, across or down. */
async function fits(page: Page) {
  return page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    window: window.innerHeight,
    width: document.documentElement.scrollWidth,
    across: window.innerWidth,
  }));
}

/** Where every panel on the page is drawn. */
const panels = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".pa-account .pa-panel")].map((panel) => {
      const box = panel.getBoundingClientRect();
      return [box.x, box.y, box.width, box.height].map(Math.round);
    }),
  );

for (const who of ["player", "administrator"] as const) {
  test(`F-0138-B: Account fits 1920x1080 without scrolling, as the ${who}`, async ({ page }) => {
    expect(page.viewportSize()).toEqual({ width: 1920, height: 1080 });
    if (who === "player") await signInAs(page, secondUser, secondPassword);
    else await signIn(page);
    await page.goto("/account");
    await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
    // Everything the page reads has landed: the email line, the computers' count, the season.
    await expect(page.locator("#account-email-hint")).not.toHaveText(" ");
    await expect(page.getByRole("region", { name: "Deck Builder" })).toContainText(/linked/);
    await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
    const size = await fits(page);
    expect(size.height, JSON.stringify(size)).toBeLessThanOrEqual(size.window);
    expect(size.width, JSON.stringify(size)).toBeLessThanOrEqual(size.across);
    // Two columns, side by side.
    const columns = await page
      .locator(".pa-account-column")
      .evaluateAll((all) => all.map((c) => c.getBoundingClientRect().x));
    expect(columns).toHaveLength(2);
    expect(columns[1]!).toBeGreaterThan(columns[0]! + 500);
  });
}

test("F-0138-C: Your season reads the Hall once, never after a Hall visit, and moves nothing", async ({
  page,
}) => {
  const hallReads: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/hall") hallReads.push(request.url());
  });
  await signInAs(page, secondUser, secondPassword);

  // The Hall's answer held back, so the page is drawn without it first.
  let release: () => void = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/hall", async (route) => {
    await held;
    await route.continue();
  });
  hallReads.length = 0;
  await page.goto("/account");
  await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("#account-email-hint")).not.toHaveText(" ");
  await expect(page.getByRole("region", { name: "Deck Builder" })).toContainText(/linked/);
  const before = await panels(page);
  release();
  await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".pa-season-value").first()).not.toBeEmpty();
  expect(await panels(page)).toEqual(before);
  await page.unroute("**/api/hall");
  expect(hallReads).toHaveLength(1);

  // Back to Account in the same tab: drawn from what was kept, nothing read.
  const nav = page.getByRole("navigation", { name: "Pages" });
  await nav.getByRole("link", { name: "Lobby" }).click();
  await nav.getByRole("link", { name: "Account" }).click();
  await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
  expect(hallReads).toHaveLength(1);

  // A fresh tab: the Hall first (its own read), then Account reads nothing new.
  await page.goto("/hall");
  await expect(page.getByRole("heading", { level: 1, name: "Hall of Champions" })).toBeVisible();
  await expect.poll(() => hallReads.length).toBe(2);
  await nav.getByRole("link", { name: "Account" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
  await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator(".pa-season-value").first()).not.toBeEmpty();
  expect(hallReads).toHaveLength(2);
});
