// Each printing of a card wears its own picture -- spec 0053, F-0053-B.
//
// The deck is sixty Mountains in four printings (Duel Decks: Elves vs.
// Goblins 59, 60, 61, 62, fifteen of each), and its package carries the
// name's picture plus a picture of its own for each other printing, each a
// different colour. Before spec 0053 every Mountain wore the name's picture;
// now each wears its printing's, so the two players' opening hands show more
// than one picture between them (one hand of seven all one printing: about 1
// in 15,000; both hands the same one: about 1 in a billion). A Mountain
// played shows the opponent the same picture its owner sees.
//
// The deck is protocol/fixtures/printings-deck. CI builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/printings-deck.zip" protocol/fixtures/printings-deck --printings

import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  askedWords,
  boardCards,
  choices,
  clearEverything,
  handCards,
  isAsked,
  passes,
  sharedDeck,
  startAMatch,
  watchGame,
  wordsOf,
} from "./match-helpers";

test.describe.configure({ timeout: 600_000 });

const printingsDeck = join(process.cwd(), "..", "Test Deck", "printings-deck.zip");

test("each printing of a card wears its own picture", async ({ browser }) => {
  test.skip(!existsSync(printingsDeck), "no printings deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, printingsDeck);
    // luck: a deal names cards, not printings; both hands one same printing is about 1 in a billion
    await startAMatch(host, guest, deckName, { settle: false });

    // Keep, go first, play a land, until the host has a Mountain in play.
    const deadline = Date.now() + 300_000;
    const watch = watchGame([host, guest]);
    while (Date.now() < deadline && (await boardCards(host, "viewer").count()) === 0) {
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

    // Each player's own hand, on their own screen: every Mountain has a
    // picture, and the two hands together show more than one. One hand alone
    // can be all one printing by luck (about 1 in 15,000 for seven cards; CI
    // run 43134079830 dealt the host one, while the guest's hand showed all
    // four); both hands the same single printing is about 1 in a billion. A
    // game where every Mountain wears one picture still fails here every time.
    const handSources = async (page: typeof host, who: string) => {
      const pictures = handCards(page).locator("img.bf-art");
      await expect(pictures.first(), `${who}'s hand cards wear pictures`).toBeVisible({
        timeout: 60_000,
      });
      const sources = await pictures.evaluateAll((imgs) =>
        imgs.map((img) => (img as HTMLImageElement).getAttribute("src") ?? ""),
      );
      expect(
        sources.length,
        `${who}: a hand of Mountains, each with a picture`,
      ).toBeGreaterThanOrEqual(5);
      expect(sources.every(Boolean), `${who}: every hand card has a picture`).toBe(true);
      return sources;
    };
    const hostSources = await handSources(host, "host");
    const guestSources = await handSources(guest, "guest");
    expect(
      new Set([...hostSources, ...guestSources]).size,
      `four printings in the deck: the two hands show more than one picture (host ${new Set(hostSources).size}, guest ${new Set(guestSources).size})`,
    ).toBeGreaterThan(1);

    // The Mountain played: the same picture on both screens.
    const mine = boardCards(host, "viewer").filter({ hasText: "Mountain" }).first();
    const picture = mine.locator("img.bf-art");
    await expect(picture).toBeVisible({ timeout: 30_000 });
    const src = await picture.getAttribute("src");
    const theirs = boardCards(guest, "opponent").filter({ hasText: "Mountain" }).first();
    await expect(theirs.locator("img.bf-art")).toHaveAttribute("src", src!, { timeout: 30_000 });
    await host.screenshot({ path: "test-results/seen/printing-pictures-host.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
