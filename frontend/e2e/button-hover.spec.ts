// Spec 0267 item 2 (Phase 12 Decision 138, A-03): pointing at a window's
// button keeps its look. The gold main button stays gold (it only brightens),
// the outlined second button and a window's card tile stay see-through: the
// pages' own button hover (slate blue) no longer reaches them. Read on the
// component catalog, every window drawn, in a real browser.

import { expect, test, type Locator } from "@playwright/test";
import { signIn } from "./helpers";

test.use({ viewport: { width: 1920, height: 1080 } });

/** What fills it: its background picture (the gold's gradient) and colour. */
const fill = (el: Locator) =>
  el.evaluate((e) => {
    const s = getComputedStyle(e);
    return { picture: s.backgroundImage, colour: s.backgroundColor };
  });

test("spec 0267 item 2: pointing at a window's buttons keeps their look", async ({ page }) => {
  await signIn(page);
  await page.goto("/dev/catalog?all=1");
  await expect(page.locator("[data-family]").last()).toBeAttached();
  const kinds: [string, string][] = [
    ["the gold main button", ".gs-win-btn-main:not(:disabled)"],
    ["the second button", ".gs-win-btn:not(.gs-win-btn-main, .gs-btn-corner, :disabled)"],
    ["a card tile", ".gs-win-tile:not(:disabled)"],
  ];
  for (const [what, selector] of kinds) {
    const el = page.locator(selector).filter({ visible: true }).first();
    await el.scrollIntoViewIfNeeded();
    await page.mouse.move(1, 1);
    const resting = await fill(el);
    if (what === "the gold main button") expect(resting.picture).toContain("gradient");
    await el.hover();
    await expect.poll(() => el.evaluate((e) => e.matches(":hover"))).toBe(true);
    await expect.poll(() => fill(el), { message: what }).toEqual(resting);
  }
});
