// The Ring and a dungeon on the board — PHASE_06 §6.96-6.97, P6-AO.
//
// The worker-level check (scripts/check-tracked-state.py) proves the
// protocol carries them. This proves a PLAYER can see them: the
// Ring-bearer marked on its card for both players, how many times the
// Ring has tempted its player, the Ring and the Undercity -- with the
// room the venture marker is in -- in the command zone.
//
// The deck is protocol/fixtures/ring-deck; both players play it the
// same way. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/ring-deck.zip" protocol/fixtures/ring-deck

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
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";

test.describe.configure({ timeout: 1_200_000 });

const ringPackage = join(process.cwd(), "..", "Test Deck", "ring-deck.zip");

// What each spell costs, so nothing unaffordable is clicked: Forge
// offers spells it cannot pay for, and an unpaid cast rolls back to
// the same question. In the order they are worth casting.
const COSTS: Record<string, { B: number; W: number; total: number }> = {
  "Call of the Ring": { B: 1, W: 0, total: 2 },
  "White Plume Adventurer": { B: 0, W: 1, total: 3 },
  "Walking Corpse": { B: 1, W: 0, total: 2 },
  "Child of Night": { B: 1, W: 0, total: 2 },
  "Savannah Lions": { B: 0, W: 1, total: 1 },
  "Elite Vanguard": { B: 0, W: 1, total: 1 },
};

test("the Ring-bearer, the Ring and the dungeon room show on the board", async ({ browser }) => {
  test.skip(!existsSync(ringPackage), "no ring deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, ringPackage);
    // DEALT (spec 0098). A random game sometimes never reached a dungeon:
    // "no dungeon room was shown (the game ended: Your opponent won on
    // turn 25.)" (ROADMAP's flakes). Both seats open with Call of the Ring
    // (the Ring tempts), White Plume Adventurer (the initiative: the
    // Undercity), a creature to bear the Ring, and both colours of land.
    const dealt = {
      hand: [
        "Call of the Ring",
        "White Plume Adventurer",
        "Elite Vanguard",
        "Swamp",
        "Swamp",
        "Plains",
        "Plains",
      ],
      top: ["Plains", "Swamp", "Walking Corpse", "Plains", "Swamp"],
    };
    await startAMatch(host, guest, deckName, { deal: { host: dealt, guest: dealt } });

    // Creatures on the table, not the stack: a trigger there shows its own
    // words (Phase 9 W-20), which may say "Ring-bearer" too.
    const bearers = (page: Page) =>
      matchPanel(page)
        .locator('.bf-cards button.bf-card:not([data-zone="stack"])')
        // Spec 0076: a gold ring on the card, the word in its label.
        .filter({ has: page.locator(".bf-mark-ring") })
        // Spec 0178: pointing at the ring sigil says it (its note).
        .filter({ has: page.locator('.bf-badge-at[data-note="Ring-bearer"]') });
    // Spec 0250: the Ring and a dungeon are rows on the player's plate.
    const RING = '.gs-seat .gs-mark[data-mark="ring"]';
    const DUNGEON = '.gs-seat .gs-mark[data-mark="dungeon"]:has([data-room])';
    const seen = async (selector: string) =>
      (await matchPanel(host).locator(selector).count()) > 0 ||
      (await matchPanel(guest).locator(selector).count()) > 0;
    const everything = async () =>
      (await seen(RING)) &&
      (await seen(DUNGEON)) &&
      (await bearers(host).count()) > 0 &&
      (await bearers(guest).count()) > 0;
    const asking = async (page: Page) =>
      (await isAsked(page)) ||
      (await matchPanel(page).getByRole("button", { name: "Pass" }).count()) > 0;

    // A game that has ended shows nothing more: stop and say how it ended,
    // instead of watching a finished table until the deadline (CI
    // 41860617095 did for 16 minutes).
    const ended = async () =>
      [
        ...(await host.locator("#gs-over-text").allTextContents()),
        ...(await guest.locator("#gs-over-text").allTextContents()),
      ].join(" ");

    const watch = driveGame([host, guest], { budgetMs: 1_000_000, stepMs: 180_000 });
    while (watch.running() && !(await everything())) {
      if (await ended()) break;
      await watch.check();
      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;
      if (!live) {
        await host.waitForTimeout(100);
        continue;
      }
      const panel = matchPanel(live);
      const heading = (await panel.locator(".gs-question-title").allTextContents()).join(" ");
      const prompt = (await panel.locator(".decision-prompt").allTextContents()).join(" ");
      const options = await choices(live);
      const labels = await options.allTextContents();
      const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));

      let pick = -1;
      if (
        /Choose a creature to (attack|block)/.test(prompt) ||
        /Declare (attackers|blockers)/.test(heading)
      ) {
        // No combat: the initiative stays where it was taken.
        pick = -1;
      } else if (/Your move/.test(heading)) {
        const mine = panel.locator(
          '.bf-cards button[data-controller="viewer"][data-object-id]:not([data-zone="viewer:hand"])',
        );
        const untapped = mine.filter({ hasNotText: "tapped" });
        const swamps = await cardCount(untapped.filter({ hasText: "Swamp" }));
        const plains = await cardCount(untapped.filter({ hasText: "Plains" }));
        const swampsOut = await cardCount(mine.filter({ hasText: "Swamp" }));
        const plainsOut = await cardCount(mine.filter({ hasText: "Plains" }));
        pick = find(
          new RegExp(`^${swampsOut <= plainsOut ? "Swamp" : "Plains"} · no cost · Play land`),
        );
        if (pick < 0) pick = find(/Play land/);
        for (const [name, cost] of Object.entries(COSTS)) {
          if (pick >= 0) break;
          if (
            (name === "Call of the Ring" || name === "White Plume Adventurer") &&
            (await mine.filter({ hasText: name }).count()) > 0
          )
            continue;
          const affordable = swamps >= cost.B && plains >= cost.W && swamps + plains >= cost.total;
          if (affordable) pick = find(new RegExp(`^${name} · \\{`));
        }
      } else if (/Pay 2 life\? You have ([0-7])\./.test(prompt)) {
        // Call of the Ring's draw, every upkeep: paying it every time is
        // how the host died on turn 25 in CI 41860617095 before either
        // player found White Plume Adventurer. Nobody attacks, so with the
        // life kept the game runs until both have drawn one.
        pick = -1;
      } else if (labels.length) {
        // The Ring-bearer, paying 2 life, a dungeon room, a scry,
        // mana and targets: Forge's first.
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
    expect(await seen(RING), `the Ring never tempted anyone${why}`).toBe(true);
    // The player's list, opened as a player does: the Ring is in the command zone.
    const ringPage = (await matchPanel(host).locator(RING).count()) > 0 ? host : guest;
    await ringPage.locator(RING).first().click();
    const list = ringPage.locator(".gs-status-list");
    await expect(
      list.locator('[data-list-mark="ring"]'),
      `the Ring is not in the list${why}`,
    ).toContainText(/^The Ring \d/);
    await list.getByRole("button", { name: "Close" }).click();
    expect(await seen(DUNGEON), `no dungeon room was shown${why}`).toBe(true);
    // Public: both players see the same Ring-bearers.
    await expect.poll(() => bearers(host).count(), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect
      .poll(async () => (await bearers(guest).count()) === (await bearers(host).count()), {
        timeout: 15_000,
        message: "both players see the same Ring-bearers",
      })
      .toBe(true);
    await host.screenshot({ path: "test-results/seen/ring-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/ring-guest.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
