// A second game downloads no picture again.
//
// Two games in a row, the same two players in the same browsers, the same
// deck. The first game downloads each picture (the table copy, the
// close-up fetched ahead, the art crop) from its one address,
// /api/pictures/{sha}. The second finds every one in the browser's own
// cache: the browser's network log shows no picture request reaching the
// server. With an address per game (/api/matches/{id}/assets/{sha}) the second
// game would download them all again, so no page asks for a per-match or
// per-deck address.
//
// The deck is protocol/fixtures/crop-deck (a picture and an art crop). CI
// builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/crop-deck.zip" protocol/fixtures/crop-deck --crops

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  askedWords,
  boardCards,
  choices,
  clearEverything,
  isAsked,
  passes,
  sharedDeck,
  startAMatch,
  watchGame,
  wordsOf,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const cropDeck = join(process.cwd(), "..", "Test Deck", "crop-deck.zip");

/**
 * Pictures the browser downloaded: any byte that came over the network for one, a "not changed"
 * answer too. A picture from the browser's own cache brings none. (Chrome's `fromDiskCache` is not
 * asked: it was false once for a picture the server was never asked for, CI run 52037806148.)
 */
async function pictureTraffic(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  const fromServer: string[] = [];
  const oldAddresses: string[] = [];
  const pictures = new Map<string, string>();
  cdp.on("Network.requestWillBeSent", ({ requestId, request: { url } }) => {
    if (/\/api\/(matches|decks)\/[^/]+\/assets\//.test(url)) oldAddresses.push(url);
    if (url.includes("/api/pictures/")) pictures.set(requestId, url);
  });
  cdp.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    const url = pictures.get(requestId);
    pictures.delete(requestId);
    if (url && encodedDataLength > 0) fromServer.push(url);
  });
  cdp.on("Network.loadingFailed", ({ requestId }) => pictures.delete(requestId));
  return { fromServer, oldAddresses, onTheirWay: () => pictures.size };
}

type Traffic = Awaited<ReturnType<typeof pictureTraffic>>;

async function playUntilAMountain(host: Page, guest: Page, traffic: Traffic) {
  const mine = boardCards(host, "viewer").filter({ hasText: "Mountain" });
  const theirs = boardCards(guest, "viewer").filter({ hasText: "Mountain" });
  const deadline = Date.now() + 300_000;
  const watch = watchGame([host, guest]);
  while (Date.now() < deadline && ((await mine.count()) === 0 || (await theirs.count()) === 0)) {
    await watch.check();
    const live = (await isAsked(host)) ? host : (await isAsked(guest)) ? guest : null;
    if (!live) {
      await host.waitForTimeout(100);
      continue;
    }
    const options = await choices(live);
    const labels = await wordsOf(options);
    const heading = await askedWords(live);
    let pick = labels.findIndex((label) =>
      (/Keep this hand/i.test(heading) ? /Keep/ : /Play land/i).test(label),
    );
    if (pick < 0 && /Play first|go first/i.test(heading + labels.join(" "))) pick = 0;
    if (pick >= 0) await answer(options.nth(pick));
    else await answer(passes(live));
    await live.waitForTimeout(40);
  }
  await expect(mine.first().locator("img.bf-crop")).toBeVisible({ timeout: 60_000 });
  await expect(theirs.first().locator("img.bf-crop")).toBeVisible({ timeout: 60_000 });
  // The close-ups fetched ahead: a picture never made before takes the server a while.
  await host.waitForTimeout(1_000);
  await expect.poll(traffic.onTheirWay, { timeout: 60_000 }).toBe(0);
}

test("a second game against the same deck downloads no picture again", async ({ browser }) => {
  test.skip(!existsSync(cropDeck), "no art-crop deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, cropDeck);

    const first = await pictureTraffic(host);
    // luck: an all-Mountain deck: any land played is a Mountain, by either seat
    await startAMatch(host, guest, deckName, { settle: false });
    await playUntilAMountain(host, guest, first);
    await expect
      .poll(() => first.fromServer, {
        message: "the first game downloads the pictures, a close-up fetched ahead included",
        timeout: 60_000,
      })
      .toContainEqual(expect.stringMatching(/\?size=full$/));
    await expect.poll(first.onTheirWay, { timeout: 60_000 }).toBe(0);

    await clearEverything(host);
    first.fromServer.length = 0;
    // luck: the same all-Mountain deck: any hand, either seat first
    await startAMatch(host, guest, deckName, { settle: false });
    await playUntilAMountain(host, guest, first);
    expect(first.fromServer, "the second game finds every picture in the browser's cache").toEqual(
      [],
    );
    expect(first.oldAddresses, "no page uses a per-match or per-deck address").toEqual([]);
    await host.screenshot({ path: "test-results/seen/picture-reuse-second-game.png" });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
