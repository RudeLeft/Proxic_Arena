// Spec 0198 (Phase 12 Decisions 66 and 68): the component catalog, /dev/catalog.
//
// The unit test (catalog0198.test.tsx) proves the page mounts every family and
// that every entry has its matrix row. This proves it through the real path: the
// real server, a real browser, the real CSS. Signed in, the page loads; every
// family is there in the standards' order; drawn in full (?all=1) no piece fails
// to draw and every "meets its standard" box is a matrix row; each family is
// photographed at 1920 (the test's attachments), and one at 2560 and 3840.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { signIn } from "./helpers";

/** Attach a picture; also keep it in PROXIC_CATALOG_SHOTS when that names a folder. */
async function keep(info: TestInfo, name: string, body: Buffer): Promise<void> {
  await info.attach(name, { body, contentType: "image/png" });
  const dir = process.env.PROXIC_CATALOG_SHOTS;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), body);
  }
}

const FAMILIES = [
  "colours",
  "layers",
  "sigils",
  "card-marks",
  "arrows",
  "windows",
  "stack",
  "player-plate",
  "buttons",
  "words",
];

async function openCatalog(page: Page, query: string): Promise<void> {
  await page.goto(`/dev/catalog${query}`);
  await expect(page.locator(".ct-label")).toContainText("Not a game");
}

test.describe("spec 0198: the component catalog", () => {
  test.setTimeout(180_000);

  test("signed out, the page asks for sign-in", async ({ page }) => {
    await page.goto("/dev/catalog");
    await expect(page).toHaveURL(/\/login/);
  });

  test("every family, every entry drawn, none failing; each family photographed at 1920", async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await signIn(page);
    await openCatalog(page, "?all=1");
    await expect(page.locator("[data-family]")).toHaveCount(FAMILIES.length);
    expect(await page.locator("[data-family]").evaluateAll((els) => els.map((e) => e.id))).toEqual(
      FAMILIES,
    );
    const entries = await page.locator("[data-entry]").count();
    expect(entries).toBeGreaterThan(150);
    await expect(page.locator('[data-drawn="false"]')).toHaveCount(0);
    // Let the tables measure and focus their piece.
    await page.waitForTimeout(1500);
    await expect(page.locator("[data-draw-failed]")).toHaveCount(0);
    await expect(page.locator('[data-meets="missing"]')).toHaveCount(0);
    expect(await page.locator('[data-meets="yes"], [data-meets="not yet"]').count()).toBe(entries);
    // Every family's index link leads to its anchor.
    for (const fid of FAMILIES) {
      await expect(page.locator(`.ct-index a[href="#${fid}"]`)).toHaveCount(1);
    }
    // The top bar is pinned; in a picture of one family it would stand over it.
    await page.addStyleTag({ content: ".ct-top { position: static; }" });
    for (const fid of FAMILIES) {
      const family = page.locator(`section#${fid}`);
      await family.scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
      await keep(info, `family-${fid}-1920.png`, await family.screenshot());
    }
    await page.addStyleTag({ content: ".ct-top { position: sticky; }" });
    await keep(info, "catalog-1920-full.png", await page.screenshot({ fullPage: true }));
  });

  test("an entry's address lands on it; size and seat switches keep the page whole", async ({
    page,
  }, info) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await signIn(page);
    await openCatalog(page, "#target-pointer");
    // It stays there while the pieces above it draw (the page holds it 3 s).
    await page.waitForTimeout(3500);
    await expect(page.locator("#target-pointer")).toBeInViewport();
    await expect(page.locator('#target-pointer .ct-entry-live [data-drawn="true"]')).toHaveCount(1);
    for (const size of ["2560", "3840"]) {
      await openCatalog(page, `?size=${size}&seat=theirs#sigils`);
      await expect(page.locator(".ct-page")).toHaveAttribute("data-size", size);
      await expect(page.locator(".ct-page")).toHaveAttribute("data-seat", "theirs");
      await page.waitForTimeout(1000);
      await expect(page.locator("[data-draw-failed]")).toHaveCount(0);
      const first = page.locator("#sigils [data-entry]").first();
      await first.scrollIntoViewIfNeeded();
      await keep(info, `sigils-${size}.png`, await page.screenshot());
    }
  });

  test("spec 0264 item 5g: windows at the game's own scale, the Discard act the size of the others", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await signIn(page);
    /** The box of the first [selector] drawn inside entry [id] at [size]. */
    const boxIn = async (size: string, id: string, selector: string) => {
      await openCatalog(page, `?size=${size}#${id}`);
      const piece = page.locator(`#${id} .ct-entry-live ${selector}`).first();
      await expect(piece).toBeVisible({ timeout: 15_000 });
      return (await piece.boundingBox())!;
    };
    // The Deal window: 380 wide at 1920, twice that at 3840, as in the game (zoom 2).
    const deal1920 = await boxIn("1920", "win-deal", ".gs-win");
    const deal3840 = await boxIn("3840", "win-deal", ".gs-win");
    expect(deal3840.width / deal1920.width).toBeCloseTo(2, 1);
    // The Discard act button is drawn at the size every other act button is.
    for (const size of ["1920", "3840"]) {
      const pass = await boxIn(size, "act-pass", ".gs-act, .gs-waiting");
      const discard = await boxIn(size, "act-discard", ".gs-act");
      expect(Math.abs(discard.width - pass.width), `${size}: width`).toBeLessThan(1);
      expect(Math.abs(discard.height - pass.height), `${size}: height`).toBeLessThan(1);
    }
  });
});
