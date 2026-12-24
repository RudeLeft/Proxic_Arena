// Spec 0259 item 3 (Canvas 57 12.15, Decision 125): during a game the page's
// header is under the game screen, so Tab never reaches it. Before, 8 of the
// Tab stops were the hidden header's (Sign Out among them): a player Tabbing
// through the board lost the keyboard under it.
//
// A real game: Tab through every stop of the game screen, round to where it
// started; the keyboard never lands in the header.

import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";

const pkg = join(process.cwd(), "..", "Test Deck", "interaction-deck.zip");

test("item 3: in a game, Tab goes round the game screen and never into the header", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no interaction deck package (CI builds it)");
  test.setTimeout(300_000);
  const viewport = { width: 1920, height: 1080 };
  const contexts = [await browser.newContext({ viewport }), await browser.newContext({ viewport })];
  const host = await contexts[0]!.newPage();
  const guest = await contexts[1]!.newPage();
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deckName = await sharedDeck(host, guest, pkg);
    // luck: keyboard Tab stops only; any hand, either seat first
    await startAMatch(host, guest, deckName);
    await expect(host.locator(".gs-rail")).toBeVisible();

    // The header is there, under the game screen.
    await expect(host.locator("header .pa-tab").first()).toBeAttached();
    const stops: { inHeader: boolean; what: string }[] = [];
    for (let i = 0; i < 120; i += 1) {
      await host.keyboard.press("Tab");
      const at = await host.evaluate(() => {
        const el = document.activeElement;
        return {
          inHeader: !!el?.closest("header.pa-header, .pa-header"),
          what: `${el?.tagName ?? ""}.${(el as HTMLElement | null)?.className ?? ""} ${(el?.textContent ?? "").trim().slice(0, 30)}`,
        };
      });
      stops.push(at);
    }
    expect(
      stops.filter((s) => s.inHeader).map((s) => s.what),
      "Tab stops in the header",
    ).toEqual([]);
    // The walk did go somewhere: the game's own controls took the keyboard.
    expect(new Set(stops.map((s) => s.what)).size).toBeGreaterThan(1);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    for (const c of contexts) await c.close();
  }
});
