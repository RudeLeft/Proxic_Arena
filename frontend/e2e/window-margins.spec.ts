// The owner's choice: every game window has the same space on its left
// and right, each row of its cards or answers stands in the middle, and Peek
// is as far from the left edge as the last button from the right one.
//
// Read from the component catalog, which draws the game's own windows, one
// card to thirty-six; a new window's entry is measured with no change here.

import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";
import { crossesOff, marginsOf } from "./window-margins";

test("every window: the same space left and right", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  await page.goto("/dev/catalog?all=1");
  const windows = page.locator('[data-entry^="win-"] :is(.gs-win, .gs-ztray)');
  await expect(page.locator('[data-entry="win-types"] .gs-win').last()).toBeAttached();
  await expect(page.locator('[data-entry="win-zone-viewer"] .gs-ztray').last()).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
  const uneven: string[] = [];
  let rows = 0;
  for (const win of await windows.all()) {
    const m = await win.evaluate(marginsOf);
    const name = await win.evaluate(
      (el) =>
        `${el.closest("[data-entry]")!.getAttribute("data-entry")}: ${el.querySelector(".gs-win-head, .gs-ztray-head")?.textContent ?? ""}`,
    );
    rows += m.rows.length;
    for (const [left, right] of [...m.rows, ...(m.foot ? [m.foot] : [])])
      if (right !== null && Math.abs(left - right) > 1.5)
        uneven.push(`${name}: ${left.toFixed(1)} left, ${right.toFixed(1)} right`);
  }
  expect(uneven).toEqual([]);
  expect(rows).toBeGreaterThan(60);
  // The one ×: its size, its cross in the middle, its place in the corner.
  expect(await page.locator(".pa-window-close").count()).toBeGreaterThan(4);
  expect(await crossesOff(page)).toEqual([]);
});
