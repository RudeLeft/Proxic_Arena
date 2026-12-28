// Spec 0136 (F-0136-B, AGENTS TEST-012) -- a real game played to its end by
// life, through the page: the host REALLY casts Lightning Bolt and Lava Axe
// at the guest (and Boggart Brute, attacking with it if the game asks for
// attackers), until the guest is at 0. (On stack B, 2026-12-03: four Bolts and
// two Axes, 22 damage, the guest at -2 on turn 14; the Brute never attacked.) The result is the game's own ("You won"), and the server saves
// its numbers (one match_player_numbers row per player) and why the loser
// lost (match.loss_reason "LifeReachedZero"); the rows are read from the
// database after the run (the As built has them).
//
// Dealt (spec 0098: the stack runs with PROXIC_TEST_DEALS): the host's
// lands, three Bolts and the Brute in hand, a fourth Bolt to draw; the guest
// has lands only and passes. The deck is protocol/fixtures/
// menace-prevention-deck; CI builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/menace-prevention-deck.zip" protocol/fixtures/menace-prevention-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  attackWithAll,
  boardCards,
  cardCount,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  gameResult,
  matchPanel,
  passButton,
  PAYING,
  realClick,
  sharedDeck,
  startAMatch,
  TARGETING,
} from "./match-helpers";
import { driveGame } from "./game-driver";

// Firefox and WebKit run this game too, where a test gets a page's 45 s unless it says otherwise.
test.describe.configure({ timeout: 300_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "menace-prevention-deck.zip");
const LANDS = /^(Mountain|Forest|Plains)/;

test("a game played to its end by life: Bolts and a Brute until the guest is at 0", async ({
  browser,
  browserName,
}) => {
  const webkit = browserName === "webkit";
  // limit: WebKit on GitHub's machines plays this same game in 6.3 minutes (Firefox: 3.0).
  if (webkit) test.setTimeout(600_000);
  test.skip(!existsSync(pkg), "no menace-prevention deck package (CI builds it)");
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Mountain",
            "Mountain",
            "Mountain",
            "Lightning Bolt",
            "Lightning Bolt",
            "Lightning Bolt",
            "Boggart Brute",
          ],
          top: [
            "Mountain",
            "Mountain",
            "Lightning Bolt",
            "Mountain",
            "Lava Axe",
            "Mountain",
            "Lava Axe",
          ],
        },
        guest: {
          hand: ["Forest", "Plains", "Forest", "Plains", "Forest", "Plains", "Forest"],
          top: ["Plains", "Forest", "Plains", "Forest", "Plains", "Forest", "Plains", "Forest"],
        },
      },
    });

    let bolts = 0;
    let axes = 0;
    let attacks = 0;
    const watch = driveGame([host, guest], {
      budgetMs: webkit ? 540_000 : 240_000,
      stepMs: 120_000,
      everyMs: 100,
      seen: () => ({ bolts, axes, attacks }),
      allowEnd: true,
    });
    const ended = async () => (await host.locator(".gs-over").count()) > 0;

    while (!(await ended()) && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        if (await ended()) break;
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-reveal-close").count()) > 0) {
          await clickNow(page.locator(".gs-reveal-close"));
          continue;
        }
        if (await answerCardTray(page)) continue;

        const kind =
          (await panel
            .locator(".gs-combat")
            .getAttribute("data-kind", { timeout: 200 })
            .catch(() => null)) ?? "";
        if (kind === "declareAttackers") {
          // The host REALLY attacks the guest with everything (the Brute).
          if (isHost && (await attackWithAll(page))) attacks += 1;
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }

        const cast = page.locator(".gs-cast:not(.gs-cast-leaving)");
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if ((await targeting.count()) > 0 || (await cast.count()) > 0) {
          if ((await targeting.count()) > 0) {
            // The Bolt or the Axe at the guest: a real click on her life.
            const at = page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
            if ((await at.count()) > 0) await realClick(page, at);
            continue;
          }
          const tap = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone="viewer:hand"])',
            )
            .filter({ hasText: LANDS });
          const listedNow = panel.locator(".gs-win li button, .gs-question li button");
          if ((await tap.count()) > 0) await clickIf(tap, PAYING);
          else if ((await listedNow.count()) > 0) await clickUnlessCombat(listedNow, TARGETING);
          else
            await clickUnlessCombat(
              panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)"),
              TARGETING,
            );
          continue;
        }

        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed);
          else if ((await main.count()) > 0) await clickUnlessCombat(main);
          else await clickNow(passButton(page));
          continue;
        }

        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const inHand = (name: RegExp) => hand.filter({ hasText: name });
        const stackEmpty = (await page.locator('button[data-zone="stack"]').count()) === 0;
        let pick = null;
        if (stackEmpty && (await inHand(LANDS).count()) > 0) pick = inHand(LANDS);
        else if (stackEmpty && isHost) {
          if (
            (await cardCount(boardCards(page, "viewer").filter({ hasText: /^Boggart Brute/ }))) ===
              0 &&
            (await inHand(/^Boggart Brute/).count()) > 0
          )
            pick = inHand(/^Boggart Brute/);
          else if ((await inHand(/^Lava Axe/).count()) > 0) {
            pick = inHand(/^Lava Axe/);
            axes += 1;
          } else if ((await inHand(/^Lightning Bolt/).count()) > 0) {
            pick = inHand(/^Lightning Bolt/);
            bolts += 1;
          }
        }
        if (pick && (await pick.count()) > 0) await realClick(page, pick.first());
        else await clickNow(passButton(page));
      }
    }

    // The game's own result, on the host's page: the host won.
    await expect(gameResult(host)).toHaveText("You Won", { timeout: 30_000 });
    // And the guest's: she lost, her opponent won.
    await expect(gameResult(guest)).toHaveText(/ Won$/, { timeout: 30_000 });
    await expect(gameResult(guest)).not.toHaveText("You Won");
    const life = (page: Page) => page.locator(".gs-seat-viewer .gs-life-n").first().textContent();
    const guestLife = Number((await life(guest))?.replace(/[^\d-−]/g, "").replace("−", "-"));
    console.log(
      `[0136] over: ${bolts} Bolt clicks, ${attacks} attacks; the guest's life ${guestLife}`,
    );
    expect(guestLife, "the guest lost by life").toBeLessThanOrEqual(0);
  } finally {
    // Nothing left running for the next spec.
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
