// Player state on the board — PHASE_06 §6.96, P6-AO.
//
// The worker-level check (scripts/check-player-state.py) proves the
// protocol carries Forge's player and global state. This proves a
// PLAYER can see it: poison, energy and the monarch, on the totals
// line of the player they belong to.
//
// The deck is protocol/fixtures/state-deck; both players play it the
// same way. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/state-deck.zip" protocol/fixtures/state-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answer,
  cardCount,
  choices,
  clearEverything,
  isAsked,
  matchPanel,
  said,
  sharedDeck,
  shownTexts,
  startAMatch,
  watchGame,
} from "./match-helpers";

test.describe.configure({ timeout: 1_200_000 });

const statePackage = join(process.cwd(), "..", "Test Deck", "state-deck.zip");

// What each spell costs, so nothing unaffordable is clicked: Forge
// offers spells it cannot pay for, and an unpaid cast rolls back to
// the same question.
const COSTS: Record<string, { G: number; W: number; total: number }> = {
  "Glistener Elf": { G: 1, W: 0, total: 1 },
  "Blight Mamba": { G: 1, W: 0, total: 2 },
  "Servant of the Conduit": { G: 1, W: 0, total: 2 },
  "Palace Jailer": { G: 0, W: 2, total: 4 },
  "Palace Sentinels": { G: 0, W: 1, total: 4 },
};
const INFECT = ["Glistener Elf", "Blight Mamba"];
const MONARCH = ["Palace Jailer", "Palace Sentinels"];

// A cast is "Name · {cost} · Creature ..."; an ability on the same card
// is "Name · {1}{G}: Regenerate ..." or "Name · {T}, Pay ...". Matching
// only "Name · {" also activated Blight Mamba's regeneration every main
// phase until the lands ran out, so neither player ever cast the Palace
// card in hand and nobody became the monarch (CI 41905836041, 18 min).
const cast = (name: string) => new RegExp(`^${name} · (\\{[^}]*\\})+ · `);

test("poison, energy and the monarch show on the board as Forge's state", async ({ browser }) => {
  test.skip(!existsSync(statePackage), "no state deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, statePackage);
    // DEALT (spec 0098; P11 test sweep, habit 2). Undealt, an infect
    // creature, an energy card and a Palace card had to be drawn by luck,
    // and nobody blocks, so the game could end on poison before the monarch
    // showed. Each seat opens with Glistener Elf, Servant of the Conduit and
    // Palace Jailer and the lands for them.
    const dealt = {
      hand: [
        "Forest",
        "Glistener Elf",
        "Plains",
        "Servant of the Conduit",
        "Forest",
        "Plains",
        "Palace Jailer",
      ],
      top: ["Forest", "Plains", "Forest", "Plains", "Forest", "Plains"],
    };
    await startAMatch(host, guest, deckName, { deal: { host: dealt, guest: dealt } });

    // Spec 0038: counters and markers are in the status trays.
    const totals = (page: Page) => matchPanel(page).locator(".gs-seat, .gs-status");
    // Read as the screen reader reads it: the tray's whole text, its hidden
    // sentence included ("Pat: five energy, the monarch"). A has-text filter
    // never matched that sentence: CI run 44913657691 asked 2,378 times
    // while the monarch was on the board and got 0 every time.
    const seen = async (pattern: RegExp) => {
      for (const page of [host, guest]) {
        const texts = await shownTexts(totals(page));
        if (texts.some((text) => pattern.test(text))) return true;
      }
      return false;
    };
    // Spec 0113: counts in words ("three poison counters"), "the monarch".
    // Each is remembered once shown: they need not show at the same moment
    // (CI run 44910790927: the monarch and energy showed all game, poison
    // only as the game ended, when the monarch's line had gone).
    const shown = { poison: false, energy: false, monarch: false };
    const everything = async () => {
      shown.poison ||= await seen(/\w+ poison/);
      shown.energy ||= await seen(/\w+ energy/);
      // Not \b: the tray's count follows the hidden sentence with no space
      // ("..., the monarch1"), and CI run 44920299488 missed it all game.
      shown.monarch ||= await seen(said("monarch"));
      return shown.poison && shown.energy && shown.monarch;
    };
    const asking = async (page: Page) =>
      (await isAsked(page)) ||
      (await matchPanel(page).getByRole("button", { name: "Pass" }).count()) > 0;

    // A game that has ended shows nothing more: stop and say how it ended,
    // instead of watching a finished table until the deadline.
    const ended = async () =>
      [
        ...(await host.locator("#gs-over-text").allTextContents()),
        ...(await guest.locator("#gs-over-text").allTextContents()),
      ].join(" ");

    const deadline = Date.now() + 1_000_000;
    const watch = watchGame([host, guest]);
    while (Date.now() < deadline && !(await everything())) {
      if (await ended()) break;
      await watch.check();
      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;
      if (!live) {
        await host.waitForTimeout(100);
        continue;
      }
      const panel = matchPanel(live);
      const heading = (await panel.locator(".gs-question-title").allTextContents()).join(" ");
      const options = await choices(live);
      const labels = await options.allTextContents();
      const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));
      const poisoned = shown.poison;
      const monarch = shown.monarch;

      let pick = -1;
      const prompt = (await panel.locator(".decision-prompt").allTextContents()).join(" ");
      if (/Choose a creature to block with/.test(prompt)) {
        // Never block: every infect attacker connects, so the game poisons
        // somebody. Taking Forge's first answer here blocked every infect
        // creature, and poison came only when a blocker happened to be
        // missing (CI and locally, 2026-10-29: three runs in six).
        pick = -1;
      } else if (/Choose a creature to attack/.test(prompt)) {
        // Infect attacks until someone has been poisoned once.
        if (!poisoned)
          pick = labels.findIndex((label) => INFECT.some((name) => label.startsWith(name)));
      } else if (/Your move/.test(heading)) {
        const lands = panel
          .locator(
            '.bf-cards button[data-controller="viewer"][data-object-id]:not([data-zone="viewer:hand"])',
          )
          .filter({ hasNotText: "tapped" });
        const forests = await cardCount(lands.filter({ hasText: "Forest" }));
        const plains = await cardCount(lands.filter({ hasText: "Plains" }));
        const hubs = await cardCount(lands.filter({ hasText: "Aether Hub" }));
        pick = find(/^Aether Hub · no cost · Play land/);
        if (pick < 0) pick = find(/Play land/);
        // What is still missing is cast first: a Palace card while there
        // is no monarch, infect while nobody is poisoned.
        const wanted = (name: string) =>
          (MONARCH.includes(name) && !monarch) || (INFECT.includes(name) && !poisoned);
        const spells = Object.entries(COSTS).sort(
          ([a], [b]) => Number(wanted(b)) - Number(wanted(a)),
        );
        for (const [name, cost] of spells) {
          if (pick >= 0) break;
          const affordable =
            forests >= cost.G && plains >= cost.W && forests + plains + hubs >= cost.total;
          if (affordable) pick = find(cast(name));
        }
      } else {
        // Mana, targets, confirmations: Forge's first. Mandatory
        // questions with nothing else to go on take it too.
        if (
          (/Pay the mana|^\s*Pay \{/.test(heading) ? 0 : -1) >= 0 ||
          find(/^Pay the cost/) >= 0 ||
          labels.length
        )
          pick = 0;
      }
      if (pick >= 0) {
        await answer(options.nth(pick));
      } else {
        await answer(panel.getByRole("button", { name: "Pass" }));
      }
      await live.waitForTimeout(40);
    }

    const why = (await ended()) ? ` (the game ended: ${await ended()})` : "";
    await everything();
    expect(shown.poison, `nobody was ever poisoned${why}`).toBe(true);
    expect(shown.energy, `nobody ever had energy${why}`).toBe(true);
    expect(shown.monarch, `nobody ever became the monarch${why}`).toBe(true);
    // Forge's internal effect pieces are not "the command zone": a
    // regeneration shield and the monarch's own bookkeeping object
    // once showed there.
    for (const page of [host, guest]) {
      await expect(
        totals(page).filter({ hasText: /Command zone: .*(Regeneration|The Monarch)/ }),
      ).toHaveCount(0);
    }
    await host.screenshot({ path: "test-results/seen/player-state-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/player-state-guest.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
