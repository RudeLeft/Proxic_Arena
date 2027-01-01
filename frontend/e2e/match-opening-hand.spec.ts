// The start of the game, with the opening hand laid out.
//
// A real game from the Leyline deck: whoever is asked to play or draw
// answers in the window; the host mulligans once and puts a card back by
// clicking it (one click, then Keep); a Leyline offered is ticked on its
// card and begins the game on the battlefield. The other player is told,
// in the right-hand column, how many times the host mulliganed.

import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  boardCards,
  cardNameOf,
  clearEverything,
  gameRunning,
  orLookAgain,
  sharedDeck,
  SOON,
  startAMatch,
} from "./match-helpers";
import { until } from "./waits";

const pkg = join(process.cwd(), "..", "Test Deck", "leyline-deck.zip");

test("the opening hand: play or draw, a mulligan put back by clicking, a Leyline ticked", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no Leyline deck package built");
  const viewport = { width: 1920, height: 1080 };
  const hc = await browser.newContext({ viewport });
  const gc = await browser.newContext({ viewport });
  const host = await hc.newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await gc.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  /** What the opening window asks now, and whether it only waits. */
  const asks = async (page: Page) =>
    JSON.stringify(
      await page
        .locator(".gs-opening")
        .evaluateAll((all: Element[]) =>
          all.map((w) => [
            w.getAttribute("data-waiting"),
            w.className,
            w.getAttribute("data-kind"),
            w.querySelector(".gs-opening-title")?.textContent,
            w.querySelector(".gs-opening-line")?.textContent,
            w.querySelectorAll(".gs-opening-card").length,
          ]),
        ),
    );
  let ticked: { page: Page; name: string } | null = null;
  let putBack = false;
  let toldMulligan = false;
  try {
    // The guest (who keeps) is dealt a Leyline, so the first game offers one.
    for (let game = 0; game < 2 && !(ticked && putBack); game++) {
      const deck = await sharedDeck(host, guest, pkg);
      await startAMatch(host, guest, deck, {
        settle: false,
        deal: {
          guest: {
            hand: ["Leyline of Sanctity", "Swamp", "Swamp", "Swamp", "Swamp", "Swamp", "Swamp"],
          },
        },
      });
      let mulliganed = false;
      await until(async () => {
        if ((await gameRunning(host).count()) > 0) return true;
        // Bounded: the window can close
        // or move to its next question between its count and these reads and
        // clicks; a timed-out one looks again instead of waiting out the test.
        await orLookAgain(async () => {
          for (const page of [host, guest]) {
            const window = page.locator(".gs-opening");
            if ((await window.count()) === 0) continue;
            // The one window stays between the opening's
            // questions (waiting for the next) and while Keep closes it: nothing
            // to answer there.
            if (
              (await window.getAttribute("data-waiting", SOON)) === "true" ||
              ((await window.getAttribute("class", SOON)) ?? "").includes("gs-opening-closing")
            )
              continue;
            const asked = await asks(page);
            const title = (await page.locator(".gs-opening-title").textContent(SOON)) ?? "";
            const line = (await page.locator(".gs-opening-line").textContent(SOON)) ?? "";
            const buttons = page.locator(".gs-opening-button");
            // The question's kind, not its words (PROTO-006).
            if ((await window.getAttribute("data-kind", SOON)) === "tuckCardsViaMulligan") {
              expect(title).toMatch(/^Put 1 card back/i);
              await page.locator(".gs-opening-card:not(.gs-opening-still)").first().click(SOON);
              await expect(page.locator(".gs-opening-back")).toHaveCount(1);
              await buttons.first().click(SOON);
              putBack = true;
              if (page === host) {
                // The game counts the mulligan once the card is back; the
                // other player is told, in the column or, while choosing their
                // own hand, over it.
                await expect
                  .poll(
                    async () =>
                      (await guest.locator(".gs-waiting, .gs-opening-line").allTextContents()).join(
                        " ",
                      ),
                    { timeout: 20_000 },
                  )
                  .toMatch(/mulliganed once/i);
                toldMulligan = true;
              }
            } else if (/^Begin with it on the battlefield/i.test(title) && !ticked) {
              // The Leyline alone, in the window Keep had just faded: there to be seen again.
              const card = page.locator(".gs-opening-card");
              await expect(card).toHaveCount(1);
              const name = await cardNameOf(card);
              expect(line).toContain(`${name} may start the game on your side.`);
              for (const part of [".gs-opening-head", ".gs-opening-card", ".gs-opening-buttons"])
                await expect
                  .poll(() =>
                    page
                      .locator(part)
                      .first()
                      .evaluate((el) => getComputedStyle(el).opacity),
                  )
                  .toBe("1");
              await expect(buttons).toHaveText([/Begin with it/i, /Keep it in hand/i]);
              ticked = { page, name };
              await buttons.first().click(SOON);
            } else if (page === host && /Keep this hand/i.test(title) && !mulliganed) {
              await page.locator(".gs-opening-button", { hasText: "Mulligan" }).click(SOON);
              mulliganed = true;
            } else {
              await buttons.first().click(SOON);
            }
            // Until this question has left the window: its button would answer the next one.
            await until(async () => (await asks(page)) !== asked, 5_000);
            break;
          }
        });
        return false;
      }, 120_000);
      if (!(ticked && putBack)) await clearEverything(host);
    }

    expect(putBack, "a card was put back by clicking it").toBe(true);
    expect(toldMulligan, "the other player was told of the mulligan").toBe(true);
    expect(ticked, "a Leyline was offered in four games").not.toBeNull();
    // Where the game put it: on that player's battlefield, uncast.
    await expect(
      boardCards(ticked!.page, "viewer").filter({ hasText: ticked!.name }).first(),
    ).toBeVisible({ timeout: 30_000 });
    await ticked!.page.screenshot({ path: "test-results/seen/opening-hand-leyline.png" });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hc.close();
    await gc.close();
  }
});
