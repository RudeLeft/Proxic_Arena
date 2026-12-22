// Spec 0259 items 4 and 7 (Canvas 57 12.16 and 12.19, Decision 125), in the
// main browsers: Chrome and Edge by PROXIC_E2E_CHANNEL, Firefox as an
// ENGINE_SPEC project (PROXIC_E2E_ENGINES=firefox, playwright.config.ts):
//
//   4. the header's keyboard: Tab from the page's start reaches LOBBY first
//      (the Proxic logo is never a stop) with the buttons' white ring, and a
//      click on the logo still opens the Lobby;
//   7. a room name never wraps: the limit (17) is what fits one line in the
//      Players box with the widest letter at 1920 x 1080, measured in Chrome,
//      Edge and Firefox on Windows; a room of 17 W's stays on one line inside
//      the box in every row, and one more letter is refused.

import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { emailOf, secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, inviteIn, openRoom } from "./match-helpers";

/** The room-name limit: RoomNames.MAX_LENGTH, LobbyPage ROOM_NAME_MAX. */
const LIMIT = 17;

test("item 4: Tab reaches LOBBY first with the white ring; the logo is no stop but opens the Lobby", async ({
  page,
}) => {
  await signIn(page);
  // To Deck Depot by its tab (a second load straight after signing in is
  // dropped by Firefox), then loaded again: the keyboard from the page's start.
  await page.getByRole("link", { name: "Deck Depot" }).click();
  await expect(page.getByRole("heading", { name: "Deck Depot" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Deck Depot" })).toBeVisible();
  await page.keyboard.press("Tab");
  const first = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const style = getComputedStyle(el);
    return {
      text: el.textContent?.trim(),
      outline: style.outlineStyle === "none" ? "none" : style.outlineColor,
    };
  });
  expect(first.text?.toUpperCase()).toBe("LOBBY");
  expect(first.outline).toBe("rgb(255, 255, 255)");

  await page.locator(".pa-logo").click();
  await expect(page).toHaveURL(/\/play$/);
});

/** Each "In WWW…" line in this page's Players box: one line, inside the box? */
const whereLines = (page: Page) =>
  page.evaluate(() => {
    const box = [...document.querySelectorAll("section")].find(
      (s) => s.querySelector("h2")?.textContent?.trim() === "Players",
    )!;
    const right = box.getBoundingClientRect().right;
    return [...document.querySelectorAll(".pa-player-where > span")]
      .filter((span) => span.textContent?.startsWith("In WWW"))
      .map((span) => {
        const range = document.createRange();
        range.selectNodeContents(span);
        const rects = [...range.getClientRects()];
        return {
          text: span.textContent,
          lines: new Set(rects.map((r) => Math.round(r.top))).size,
          inside: Math.max(...rects.map((r) => r.right)) <= right,
        };
      });
  });

test("item 7: a room of the limit in W's stays on one line in every Players row; one more letter is refused", async ({
  browser,
}) => {
  test.setTimeout(180_000);
  const third = (
    JSON.parse(readFileSync(join(process.cwd(), "e2e", "match-accounts.json"), "utf-8")) as {
      accounts: { name: string; password: string }[];
    }
  ).accounts[0]!;
  const open = async (sign: (page: Page) => Promise<void>) => {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    await sign(page);
    await clearEverything(page);
    return page;
  };
  const host = await open(signIn);
  const guest = await open((page) => signInAs(page, secondUser, secondPassword));
  const watcher = await open((page) => signInAs(page, emailOf(third.name), third.password));
  try {
    for (const page of [host, guest, watcher]) await page.goto("/play");

    // One more letter: the field takes no more, and the server refuses it.
    const field = host.getByPlaceholder("Room name (optional)");
    await field.fill("W".repeat(LIMIT + 1));
    await expect(field).toHaveValue("W".repeat(LIMIT));
    const csrf = (await host.context().cookies()).find((c) => c.name === "proxicarena_csrf")?.value;
    const refused = await host.request.post("/api/rooms", {
      headers: { "X-CSRF-Token": csrf ?? "" },
      data: { name: "W".repeat(LIMIT + 1) },
    });
    expect(refused.status()).toBe(422);
    expect(((await refused.json()) as { errorCode: string }).errorCode).toBe("INVALID_ROOM_NAME");

    await openRoom(host, "W".repeat(LIMIT));
    await inviteIn(host, guest, secondUser);
    // The page's text face is Segoe UI on Windows, where the limit was
    // measured (UI-006: the owner's screens); a Linux machine's stand-in face
    // has other widths, so there the line is only read, not held.
    const segoe = await host.evaluate(() => {
      const pen = document.createElement("canvas").getContext("2d")!;
      const width = (font: string) => ((pen.font = font), pen.measureText("WWWW").width);
      return width('14px "Segoe UI", monospace') !== width("14px monospace");
    });
    for (const page of [host, guest, watcher]) {
      await expect.poll(async () => (await whereLines(page)).length).toBeGreaterThan(0);
      const lines = await whereLines(page);
      console.log(`0259 room name rows: ${JSON.stringify(lines)} (Segoe UI: ${segoe})`);
      if (segoe)
        expect(
          lines.every((l) => l.lines === 1 && l.inside),
          JSON.stringify(lines),
        ).toBe(true);
    }
  } finally {
    for (const page of [host, guest, watcher]) {
      await clearEverything(page);
      await page.context().close();
    }
  }
});
