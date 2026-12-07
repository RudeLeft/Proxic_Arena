// Spec 0138 — Account in two columns, against the real stack.
//
// F-0138-B: at 1920x1080 the page's content fits without scrolling, as a
// player and as the administrator.
// F-0138-C: "Your Season" reads /api/hall once, not at all after a Hall visit
// in the same tab, and nothing on the page moves when it lands.
// (F-0138-A, every section working as before, is the Account tests already in
// auth, admin, device-link and lobby.)
// F-0167-A: with 25 and with all 48 badges (the Hall's answer changed here),
// the badges are the Hall's own 22 px medallions, every one shown and named,
// at most two lines, and the page still fits 1920x1080 as a player and as the
// administrator, the Discord panel (spec 0156) shown too.

import { test, expect, type Page } from "@playwright/test";
import { BADGES } from "../src/hallBadges";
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

for (const who of ["player", "administrator"] as const) {
  for (const count of [25, 48]) {
    test(`F-0167-A: ${count} badges still fit 1920x1080 at the Hall's size, as the ${who}`, async ({
      page,
    }) => {
      expect(page.viewportSize()).toEqual({ width: 1920, height: 1080 });
      if (who === "player") await signInAs(page, secondUser, secondPassword);
      else await signIn(page);
      const me = (
        (await (await page.request.get("/api/auth/me")).json()) as { user: { userId: string } }
      ).user.userId;
      // The viewer on the leaderboard holding the first `count` badges (all
      // 48 is the most a player can hold: 12 in each tier).
      const held = BADGES.slice(0, count).map((badge) => ({ key: badge.key }));
      await page.route("**/api/hall", async (route) => {
        const response = await route.fetch();
        const hall = (await response.json()) as {
          board: { userId: string; rank: number; badges: unknown[] }[];
          qualifying: { userId: string }[];
        };
        hall.qualifying = hall.qualifying.filter((row) => row.userId !== me);
        const row = hall.board.find((r) => r.userId === me);
        if (row) row.badges = held;
        else
          hall.board.push({
            userId: me,
            rank: hall.board.length + 1,
            move: null,
            rating: 1000,
            change: 0,
            wins: 5,
            losses: 0,
            draws: 0,
            form: "WWWWW",
            badges: held,
            deck: null,
          } as (typeof hall.board)[number]);
        await route.fulfill({ response, json: hall });
      });
      // Discord set up but not linked: its panel is in the same column.
      await page.route("**/api/voice/link", async (route) => {
        if (route.request().method() !== "GET") return route.continue();
        await route.fulfill({
          json: { available: true, linked: false, name: null, face: null },
        });
      });
      await page.goto("/account");
      await expect(page.getByRole("heading", { level: 1, name: "Account" })).toBeVisible();
      await expect(page.locator("#account-email-hint")).not.toHaveText(" ");
      await expect(page.getByRole("region", { name: "Deck Builder" })).toContainText(/linked/);
      await expect(page.getByRole("region", { name: "Discord" })).toBeVisible();
      await expect(page.locator(".pa-season-tiles")).toHaveAttribute("aria-busy", "false");
      await expect(page.locator(".pa-season-label").last()).toHaveText(`Badges · ${count}`);

      // Every badge shown and named; the Hall's size; two lines at most.
      const chips = page.locator(".pa-season-badges .pa-hp-chip");
      await expect(chips).toHaveCount(count);
      const names = await chips.evaluateAll((all) => all.map((c) => c.getAttribute("aria-label")));
      expect(new Set(names).size).toBe(count);
      expect(names.every((name) => /, (Common|Rare|Epic|Legendary)$/.test(name ?? ""))).toBe(true);
      const boxes = await chips.evaluateAll((all) =>
        all.map((c) => {
          const box = c.getBoundingClientRect();
          return { x: Math.round(box.x), y: Math.round(box.y), w: box.width, h: box.height };
        }),
      );
      expect(boxes.every((box) => box.w === 22 && box.h === 22)).toBe(true);
      expect(boxes[1]!.x - boxes[0]!.x).toBe(17);
      const lines = new Set(boxes.map((box) => box.y));
      expect(lines.size).toBe(count > 36 ? 2 : 1);

      const size = await fits(page);
      expect(size.height, JSON.stringify(size)).toBeLessThanOrEqual(size.window);
      expect(size.width, JSON.stringify(size)).toBeLessThanOrEqual(size.across);
      await page.screenshot({ path: `test-results/seen/account-${count}-badges-${who}.png` });

      // The first line's last badge (its tip runs furthest right) and the very
      // last badge each name themselves on hover: the whole name on screen,
      // nothing drawn over any part of it.
      const firstLine = boxes.filter((box) => box.y === boxes[0]!.y).length;
      for (const [index, name] of [
        [firstLine - 1, "line-end"],
        [count - 1, "last"],
      ] as const) {
        const chip = chips.nth(index);
        await chip.hover();
        const tip = chip.locator(".pa-hp-chip-tip");
        await expect(tip).toBeVisible();
        await expect(tip).toHaveText(/\S/);
        const seen = await tip.evaluate((el) => {
          const box = el.getBoundingClientRect();
          // The tip lets the mouse through (pointer-events: none); for this
          // look only, it is made hittable so anything drawn over it shows.
          (el as HTMLElement).style.pointerEvents = "auto";
          const points = [
            [0.5, 0.5],
            [0.05, 0.1],
            [0.95, 0.1],
            [0.05, 0.9],
            [0.95, 0.9],
          ].map(([fx, fy]) => {
            const top = document.elementFromPoint(
              box.x + box.width * fx!,
              box.y + box.height * fy!,
            );
            return el === top || el.contains(top);
          });
          (el as HTMLElement).style.pointerEvents = "";
          return {
            inside:
              box.left >= 0 &&
              box.top >= 0 &&
              box.right <= window.innerWidth &&
              box.bottom <= window.innerHeight,
            onTop: points.every(Boolean),
          };
        });
        expect(seen, `badge ${index + 1}`).toEqual({ inside: true, onTop: true });
        await page.screenshot({
          path: `test-results/seen/account-${count}-badges-${who}-hover-${name}.png`,
        });
      }
    });
  }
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
