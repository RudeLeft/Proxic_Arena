// Beginning the game with a card on the battlefield — PHASE_06 §6.68,
// acceptance P6-AC (the Leyline-style half).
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
//   node scripts/make-ci-deck.mjs "Test Deck/leyline-deck.zip" protocol/fixtures/leyline-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  boardCards,
  choices,
  clearEverything,
  discardIfAsked,
  gameRunning,
  matchPanel,
  sharedDeck,
  SOON,
  startAMatch,
  wordsOf,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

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
    // Spec 0271 -- a Leyline in each opening hand, every game.
    await startAMatch(host, guest, deckName, {
      settle: false,
      deal: { host: { hand: ["Leyline of the Void"] }, guest: { hand: ["Leyline of Sanctity"] } },
    });

    const opening = /Your opening hand/i;
    const other = /Keep this hand|Play first or draw first|Put \w+ cards? back/i;
    const began: { page: Page; name: string }[] = [];
    let offered = 0;

    // The pregame, answered by hand. Each player with a Leyline is
    // asked once per pick: take the first one offered, then Pass.
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline) {
      if ((await gameRunning(host).count()) > 0) break;

      let handled = false;
      for (const page of [host, guest]) {
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        if ((await panel.locator(".gs-opening-title", { hasText: opening }).count()) > 0) {
          const options = await choices(page);
          await expect(options.first()).toBeVisible();
          const labels = await wordsOf(options);
          const picked = began.filter((entry) => entry.page === page).length;

          if (picked === 0) {
            offered += 1;
            // Forge's own effects, from this player's opening hand.
            expect(labels.length).toBeGreaterThan(0);
            expect(labels.every((label) => /^Leyline of /.test(label))).toBe(true);
            expect(
              labels.every((label) => /begin the game with it on the battlefield/i.test(label)),
            ).toBe(true);
            // A "may": declining is an answer, so Pass is offered.
            await expect(panel.getByRole("button", { name: "Pass" })).toBeVisible();
            // And the page says it is not a spell.
            await expect(panel.getByText(/They aren't cast and cost nothing/i)).toBeVisible();
            await page.screenshot({ path: "test-results/seen/leyline-offer.png", fullPage: true });

            // Bounded (P11 test sweep, habit 4): the offer can go between the
            // look and the click; a click that timed out looks again.
            if (
              await options
                .first()
                .click(SOON)
                .then(
                  () => true,
                  () => false,
                )
            )
              began.push({ page, name: labels[0]!.split(/ [·—] /)[0]! });
          } else {
            // One is enough: "no more" is the other answer to test.
            await panel
              .getByRole("button", { name: "Pass" })
              .click(SOON)
              .catch(() => undefined);
          }
          handled = true;
          break;
        }
        const generic = panel.locator(".gs-opening-title", { hasText: other });
        const choice = await choices(page);
        if ((await generic.count()) > 0 && (await choice.count()) > 0) {
          await answer(choice);
          handled = true;
          break;
        }
      }
      if (!handled) await host.waitForTimeout(100);
      else await host.waitForTimeout(150);
    }

    await expect(gameRunning(host)).toBeVisible({
      timeout: 60_000,
    });
    expect(offered, "no player was offered a Leyline from the opening hand").toBeGreaterThan(0);

    // Where Forge put it: on that player's own battlefield, before
    // turn one, and no longer in their hand.
    for (const { page, name } of began) {
      const battlefield = boardCards(page, "viewer");
      await expect(battlefield.filter({ hasText: name }).first()).toBeVisible({
        timeout: 30_000,
      });
    }
    await began[0]!.page.screenshot({
      path: "test-results/seen/leyline-began.png",
      fullPage: true,
    });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
