// Beginning the game with a card on the battlefield (the Leyline kind).
//
// "If Leyline of the Void is in your opening hand, you may begin the
// game with it on the battlefield." A PREGAME question, asked after
// mulligans and before the first turn, and the card is not cast: no
// mana, no stack. The page must offer it, let the player choose (or
// decline), and then show the card where Forge put it.
//
// The deck is protocol/fixtures/leyline-deck: 40 Swamps and five
// different Leylines, four of each. CI builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/leyline-deck.zip" protocol/fixtures/leyline-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  boardCards,
  choices,
  clearEverything,
  gameRunning,
  matchPanel,
  sharedDeck,
  SOON,
  startAMatch,
} from "./match-helpers";
import { until } from "./waits";

const leylinePackage = join(process.cwd(), "..", "Test Deck", "leyline-deck.zip");

test("a Leyline in the opening hand can begin the game on the battlefield, uncast", async ({
  browser,
}) => {
  test.skip(!existsSync(leylinePackage), "no Leyline deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, leylinePackage);
    // One Leyline in each opening hand, every game.
    const rest = Array.from({ length: 6 }, () => "Swamp");
    await startAMatch(host, guest, deckName, {
      settle: false,
      deal: {
        host: { hand: ["Leyline of the Void", ...rest] },
        guest: { hand: ["Leyline of Sanctity", ...rest] },
      },
    });

    const asks = /Begin with it on the battlefield/i;
    const other = /Keep this hand|Play first or draw first/i;
    const asked = new Set<Page>();

    // The pregame, answered by hand: the host begins with theirs, the guest keeps theirs.
    await until(async () => {
      if ((await gameRunning(host).count()) > 0) return true;
      for (const page of [host, guest]) {
        const panel = matchPanel(page);
        if ((await panel.locator(".gs-opening-title", { hasText: asks }).count()) > 0) {
          if (!asked.has(page)) {
            const name = page === host ? "Leyline of the Void" : "Leyline of Sanctity";
            await expect(panel.locator(".gs-opening-line")).toContainText(
              `${name} may start the game on your side.`,
            );
            await expect(panel.locator(".gs-opening-card")).toHaveCount(1);
            // A "may": keeping it is an answer too.
            await expect(panel.locator(".gs-opening-button")).toHaveText([
              /Begin with it/i,
              /Keep it in hand/i,
            ]);
            await page.screenshot({ path: "test-results/seen/leyline-offer.png", fullPage: true });
            asked.add(page);
          }
          // Bounded: the offer can go between the look and the click; then it looks again.
          await panel
            .getByRole("button", { name: page === host ? /Begin with it/i : /Keep it in hand/i })
            .click(SOON)
            .catch(() => undefined);
          return false;
        }
        const generic = panel.locator(".gs-opening-title", { hasText: other });
        const choice = await choices(page);
        if ((await generic.count()) > 0 && (await choice.count()) > 0) {
          await answer(choice);
          return false;
        }
      }
      return false;
    }, 120_000);

    await expect(gameRunning(host)).toBeVisible({ timeout: 60_000 });
    expect(asked.size, "each player was asked about their own Leyline").toBe(2);

    // The host's lies on their battlefield before turn one; the guest's stayed in their hand.
    await expect(
      boardCards(host, "viewer").filter({ hasText: "Leyline of the Void" }).first(),
    ).toBeVisible({ timeout: 30_000 });
    await expect(
      boardCards(guest, "viewer").filter({ hasText: "Leyline of Sanctity" }),
    ).toHaveCount(0);
    await host.screenshot({ path: "test-results/seen/leyline-began.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
