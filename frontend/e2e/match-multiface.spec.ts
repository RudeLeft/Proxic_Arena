// A two-faced card turns over, in the browser — PHASE_06 §6.79,
// §6.81, P6-BF and P6-AJ.
//
// Delver of Secrets // Insectile Aberration. The worker-level check
// (scripts/check-multiface.py) proves the protocol: one object id,
// Forge's other face, the back's characteristics, and the look at the
// top card reaching the player. This proves what a player SEES:
//
//   the front    Delver of Secrets, 1/1, with its imported picture
//   the look     asked "Reveal cards to other players?", the page has
//                already said which card is on top
//   the back     the same card now reads Insectile Aberration, 3/2,
//                and does NOT wear the front's picture -- a package
//                carries front images only (§6.81: "where available"),
//                and a transformed card shown as its front is a lie
//
// The deck is protocol/fixtures/delver-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/delver-deck.zip" protocol/fixtures/delver-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  askedWords,
  choices,
  clearEverything,
  isAsked,
  matchPanel,
  passes,
  sharedDeck,
  startAMatch,
  wordsOf,
} from "./match-helpers";
import { driveGame } from "./game-driver";

test.describe.configure({ timeout: 1_200_000 });

const delverPackage = join(process.cwd(), "..", "Test Deck", "delver-deck.zip");

test("a two-faced card turns over: same card, Forge's other face, no borrowed picture", async ({
  browser,
}) => {
  test.skip(!existsSync(delverPackage), "no Delver deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, delverPackage);
    // Dealt (spec 0271): the host opens with Delver and an Island, and its
    // next two draws are instants, so the upkeep look always finds one to
    // reveal whichever seat plays first.
    await startAMatch(host, guest, deckName, {
      settle: false,
      deal: { host: { hand: ["Delver of Secrets", "Island"], top: ["Opt", "Opt"] } },
    });

    const mine = matchPanel(host).locator(
      '.bf-cards button[data-controller="viewer"][data-object-id]:not([data-zone="viewer:hand"])',
    );
    const front = mine.filter({ hasText: "Delver of Secrets" });
    const back = mine.filter({ hasText: "Insectile Aberration" });
    const asking = async (page: Page) => (await isAsked(page)) || (await passes(page).count()) > 0;

    let sawFront = false;
    let frontPicture: string | null = null;
    let sawLook = false;
    // What both screens say, for a failure that has to explain itself:
    // CI once spent the whole budget here with nothing on record.
    const screens = async () =>
      `host: ${(await matchPanel(host).innerText()).slice(0, 600)}
---
guest: ${(await matchPanel(guest).innerText()).slice(0, 600)}`;
    let quietSince = Date.now();
    const watch = driveGame([host, guest], { budgetMs: 1_000_000, stepMs: 90_000 });
    while (watch.running()) {
      if ((await back.count()) > 0) break;
      await watch.check();

      if (!sawFront && (await front.count()) > 0) {
        // The front, with its imported picture.
        await expect(front.first().locator("img.bf-art")).toBeVisible({ timeout: 30_000 });
        frontPicture = await front
          .first()
          .locator("img.bf-art")
          .getAttribute("src", { timeout: 5000 });
        sawFront = true;
      }

      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;
      if (!live) {
        if (Date.now() - quietSince > 60_000) {
          throw new Error(`nobody was asked anything for a minute:
${await screens()}`);
        }
        await host.waitForTimeout(100);
        continue;
      }
      quietSince = Date.now();
      const panel = matchPanel(live);
      // A window's title too (.gs-win-title): spec 0221 put a yes-or-no's question there,
      // its buttons saying only what happens.
      const heading = [
        await askedWords(live),
        ...(await panel.locator(".gs-win-title:not(.gs-question-title)").allTextContents()),
      ].join(" ");
      const options = await choices(live);
      const labels = await wordsOf(options);
      const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));

      let pick = -1;
      if (/Keep this hand/i.test(heading)) {
        pick = find(/Keep/);
      } else if (live === host && /reveal cards to other players/i.test(heading)) {
        // The look reached the player before the question did: the card,
        // face up in the reveal tray (spec 0045; it was a fading line).
        await expect(panel.locator(".gs-reveal")).toContainText("Delver of Secrets");
        if (!sawLook) {
          await host.screenshot({ path: "test-results/seen/delver-look.png", fullPage: true });
          sawLook = true;
        }
        // The yes: listed first (the worker sends the yes, then the no), its words
        // the worker's for the kind (spec 0221) -- here the engine's own, "Yes".
        pick = find(/^Yes/);
        if (pick < 0) pick = 0;
      } else if (live === host) {
        pick = find(/Play land/i);
        if (pick < 0 && (await front.count()) === 0) pick = find(/^Delver of Secrets · \{U\}/);
        if (pick < 0) pick = /Pay the mana|^\s*Pay \{/i.test(heading) ? 0 : -1;
      } else {
        pick = find(/Play land/i);
      }
      if (pick < 0 && (await passes(live).count()) === 0 && labels.length) {
        pick = 0;
      }
      if (pick >= 0) {
        await answer(options.nth(pick));
      } else {
        await answer(passes(live));
      }
      await live.waitForTimeout(40);
    }

    const said = (await back.count()) > 0 ? "" : await screens();
    expect(
      sawFront,
      `Delver never reached the battlefield
${said}`,
    ).toBe(true);
    expect(
      sawLook,
      `never asked to reveal the top card
${said}`,
    ).toBe(true);
    // The same card, turned over: the back face's name and numbers, and
    // the back face's OWN picture (PHASE_07 §7.59, P7-W: the package
    // carries it under "Insectile Aberration") -- never the front's.
    await expect(back.first()).toBeVisible({ timeout: 60_000 });
    await expect(back.first()).toContainText("3/2");
    const backArt = back.first().locator("img.bf-art");
    await expect(backArt, "the back face's own picture").toBeVisible({ timeout: 30_000 });
    expect(await backArt.getAttribute("src"), "not the front's picture").not.toBe(frontPicture);
    await expect(front).toHaveCount(0);
    await host.screenshot({ path: "test-results/seen/delver-back.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
