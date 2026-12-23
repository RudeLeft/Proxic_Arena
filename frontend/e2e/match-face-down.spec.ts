// A face-down creature on the board — PHASE_06 §6.44, P6-I.
//
// The worker-level check (scripts/check-face-down.py) reads every frame
// the opponent is sent while a morph is face down. This proves what
// each PLAYER sees: the controller its own card, named and marked face
// down; the opponent a "Face-down" creature with no name and no picture.
//
// The deck is protocol/fixtures/morph-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/morph-deck.zip" protocol/fixtures/morph-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  askedWords,
  boardCards,
  cardCount,
  choices,
  clearEverything,
  doing,
  isAsked,
  matchPanel,
  passes,
  seenText,
  sharedDeck,
  startAMatch,
  wordsOf,
} from "./match-helpers";
import { driveGame } from "./game-driver";

test.describe.configure({ timeout: 1_200_000 });

const morphPackage = join(process.cwd(), "..", "Test Deck", "morph-deck.zip");
const MORPHS = ["Willbender", "Echo Tracer", "Fathom Seer", "Stratus Dancer"];

test("a face-down creature is named for its controller and hidden from the opponent", async ({
  browser,
}) => {
  test.skip(!existsSync(morphPackage), "no morph deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, morphPackage);
    await startAMatch(host, guest, deckName);

    // PHASE_07 §7.18: a face-down permanent is a card back with its
    // public power/toughness; its name only for the controller.
    const faceDownMine = matchPanel(host).locator(
      '.bf-cards button.bf-card[data-controller="viewer"][data-face="down"]',
    );
    const asking = async (page: Page) => (await isAsked(page)) || (await passes(page).count()) > 0;

    let answered = 0;
    const watch = driveGame([host, guest], { budgetMs: 1_000_000, stepMs: 510_000 });
    while (watch.running() && (await faceDownMine.count()) === 0) {
      await watch.check();
      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;
      if (!live) {
        await host.waitForTimeout(100);
        continue;
      }
      const heading = await askedWords(live);
      const options = await choices(live);
      const labels = await wordsOf(options);
      const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));

      let pick = -1;
      if (/Your move/.test(heading)) {
        pick = find(/Play land/);
        if (pick < 0 && live === host) {
          const islands = await cardCount(
            boardCards(host, "viewer")
              .filter({ hasText: "Island" })
              .filter({ hasNotText: "tapped" }),
          );
          // The morph row, its {3} first and "Morph" with its turn-up cost (spec 0267
          // item 18: the bracketed "cast this card face down" reminder is left to the
          // close-up); a cast row's card text, which names Morph too, is not read.
          if (islands >= 3) pick = labels.findIndex((label) => /\bMorph\b/.test(doing(label)));
        }
      } else if ((/Pay the mana|^\s*Pay \{/.test(heading) ? 0 : -1) >= 0) {
        pick = /Pay the mana|^\s*Pay \{/.test(heading) ? 0 : -1;
      } else if (labels.length && (await passes(live).count()) === 0) {
        pick = 0;
      }
      if (pick >= 0) {
        await answer(options.nth(pick));
      } else {
        await answer(passes(live));
      }
      answered += 1;
      await live.waitForTimeout(40);
    }

    // The controller: its own card, by name, marked face down.
    await expect(faceDownMine.first(), `after ${answered} decisions`).toBeVisible();
    const name = (await faceDownMine.first().locator(".bf-name").textContent())?.trim() ?? "";
    expect(MORPHS, `the controller's face-down card is named ${name}`).toContain(name);

    // The opponent: a Face-down creature, nothing that names it, no
    // picture, and not the controller's word for it either.
    const hidden = matchPanel(guest).locator(
      '.bf-cards button.bf-card[data-controller="opponent"][data-face="down"]:not([data-zone$=":hand"])',
    );
    await expect(hidden.first()).toBeVisible({ timeout: 30_000 });
    await expect(hidden.first().locator("img")).toHaveCount(0);
    await expect(hidden.first().locator(".bf-name")).toHaveCount(0);
    // What the rules make public (owner decision 2026-10-20): a 2/2
    // creature, drawn among the creatures.
    await expect(hidden.first()).toContainText("2/2");
    await expect(hidden.first()).toHaveAttribute("data-zone", /creature/i);
    await expect(hidden.first().locator(".bf-type")).toHaveText("Face down");
    // Spec 0260 item 5 (C-19): nowhere on the opponent's page -- board,
    // stack, log, notes -- leaving out only the opponent's own cards (the
    // deck is shared, so their own hand may hold the same morphs).
    const opponentWords = await seenText(
      guest,
      '[data-controller="viewer"], [data-zone="viewer:hand"]',
    );
    for (const morph of MORPHS) {
      expect(opponentWords, `the opponent's page names ${morph}`).not.toContain(morph);
    }
    await host.screenshot({ path: "test-results/seen/face-down-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/face-down-guest.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
