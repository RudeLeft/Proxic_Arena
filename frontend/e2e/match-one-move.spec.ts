// Spec 0243 (Phase 12 Decision 106; Canvas 44 S3 C, S7 A, S8 D) in two real
// games, every act a real click (AGENTS TEST-011, TEST-012):
//
//   costs  Polluted Delta: one window names both parts; Cancel there has paid
//          nothing (life 20, the land untapped), Pay both pays both. Yawgmoth:
//          one question, and the creature clicked pays the life too.
//   kill   Zilortha, Strength Incarnate: "7/3 7 to kill", "4 to kill" after a
//          Lightning Bolt, on both screens; the close-up says why.
//   votes  Plea for Power: "Your vote"; one Ballot Broker asks yes or no, two
//          the number; with Illusion of Choice "Pat's vote" and why you are asked.
//
// The deck is protocol/fixtures/one-move-deck; CI builds it; locally:
//
//   node ci/ci-decks.mjs --only one-move-deck.zip

import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  matchPanel,
  PAYING,
  passButton,
  realClick,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { groupPregame } from "./groups-driver";
import { deckZip, lit, onBoard, priorityHere, stackCount, still } from "./game-kit";

test.describe.configure({ timeout: 900_000 });

const pkg = deckZip("one-move-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const WAIT = { timeout: 60_000 };
const n = (name: string, many: number) => Array.from({ length: many }, () => name);

async function seats(browser: Browser, deal: object) {
  test.skip(!existsSync(pkg), "no one-move deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const contexts = [await browser.newContext({ viewport }), await browser.newContext({ viewport })];
  const host = await contexts[0]!.newPage();
  const guest = await contexts[1]!.newPage();
  const cleanUp = async () => {
    for (const page of [host, guest]) await clearEverything(page).catch(() => undefined);
    for (const context of contexts) await context.close();
  };
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    await startAMatch(host, guest, await sharedDeck(host, guest, pkg), { deal, settle: false });
    // The host plays first, whoever won the roll.
    await groupPregame(host, guest);
  } catch (failed) {
    await cleanUp();
    throw failed;
  }
  return { host, guest, cleanUp };
}

const shot = async (page: Page, name: string) => {
  await page.mouse.move(1300, 300);
  await still(page);
  await page.screenshot({ path: join(SHOTS, `0243-${name}.png`) });
};
const win = (page: Page) => matchPanel(page).locator(".gs-win").first();
const title = (page: Page) => win(page).locator(".gs-win-title, h2, h3").first();
const life = (page: Page) => page.locator(".gs-seat-viewer .gs-life-n");
const press = async (page: Page, name: string | RegExp) => {
  const button = win(page).getByRole("button", { name, exact: typeof name === "string" });
  await expect(button.first()).toBeVisible(WAIT);
  expect(await realClick(page, button.first())).toBe(true);
};
const click = async (page: Page, target: Locator) => {
  await expect(target.first()).toBeVisible(WAIT);
  expect(await realClick(page, target.first())).toBe(true);
};

/** Pass for whoever may act, and pay what is owed, until [done]. */
async function onTo(pages: Page[], done: () => Promise<boolean>) {
  const until = Date.now() + 120_000;
  while (!(await done())) {
    if (Date.now() > until) throw new Error("never got there");
    for (const page of pages) {
      if ((await matchPanel(page).locator(PAYING).count()) > 0) {
        const lands = page
          .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
          .filter({ hasText: /^(Island|Plains|Swamp|Mountain)/ });
        // Spec 0249 -- by the time the box comes, the mouse resting on the hand has
        // opened the next card's preview over the lands: off it, as a player would.
        if ((await lands.count()) > 0 && !(await realClick(page, lands.first())))
          await page.mouse.move(1300, 300);
        continue;
      }
      const close = page.locator(".gs-reveal .gs-reveal-close");
      if ((await close.count()) > 0) await clickNow(close);
      else if ((await priorityHere(page)) && (await stackCount(page)) > 0)
        await clickNow(passButton(page));
    }
    await pages[0]!.waitForTimeout(200);
  }
}
const asked = (page: Page, words: RegExp) => async () =>
  (await win(page).count()) > 0 && words.test((await win(page).textContent()) ?? "");
const quiet = (page: Page) => async () =>
  (await stackCount(page)) === 0 && (await win(page).count()) === 0 && (await priorityHere(page));
/** A cast just clicked, through to its end; until it begins the table is still quiet. */
async function castThrough(pages: Page[], page: Page) {
  await expect.poll(quiet(page), WAIT).toBe(false);
  await onTo(pages, quiet(page));
}

test("0243: a cost is one move, and the damage that kills is on the card", async ({ browser }) => {
  const { host, guest, cleanUp } = await seats(browser, {
    host: {
      hand: ["Lightning Bolt", ...n("Island", 6)],
      top: n("Island", 6),
      battlefield: [
        "Polluted Delta",
        "Yawgmoth, Thran Physician",
        "Zilortha, Strength Incarnate",
        "Ancient Carp",
        "Storm Crow",
        "Mountain",
      ],
    },
    guest: { hand: n("Island", 7), top: n("Island", 6), battlefield: ["Ancient Carp"] },
  });
  try {
    const mine = (name: RegExp) => onBoard(host, "viewer", name);
    // S8 D -- before any damage, on both screens; the other player's Carp is a plain 2/5.
    for (const [page, side] of [
      [host, "viewer"],
      [guest, "opponent"],
    ] as const) {
      await expect(onBoard(page, side, /^Zilortha/).locator(".bf-pt")).toHaveText(
        "7/37 to kill",
        WAIT,
      );
      await expect(onBoard(page, side, /^Ancient Carp/).locator(".bf-pt")).toHaveText(
        "2/52 to kill",
      );
    }
    await expect(onBoard(host, "opponent", /^Ancient Carp/).locator(".bf-pt")).toHaveText("2/5");
    await shot(host, "s8-no-damage");

    // S3 C -- Polluted Delta: one window; Cancel has paid nothing.
    const delta = mine(/^Polluted Delta/);
    for (const cancel of [true, false]) {
      await click(host, delta);
      await expect(title(host)).toHaveText("Pay 1 life and sacrifice Polluted Delta?", WAIT);
      await expect(win(host)).toContainText("Search your library for an Island or Swamp card");
      await expect(life(host)).toHaveText("20");
      await shot(host, cancel ? "s3-delta" : "s3-delta-again");
      await press(host, cancel ? /^Cancel/ : "Pay both");
      if (!cancel) break;
      await expect(win(host)).toHaveCount(0, WAIT);
      await expect(life(host)).toHaveText("20");
      await expect(delta.first()).toHaveAttribute("data-tapped", "false");
      await shot(host, "s3-delta-cancelled");
    }
    await expect(life(host)).toHaveText("19", WAIT);
    await expect(delta).toHaveCount(0);
    await onTo([host, guest], asked(host, /library/));
    await click(host, win(host).locator("button.gs-win-tile:not(:disabled)"));
    await clickNow(win(host).getByRole("button", { name: /^Done/ }));
    await onTo([host, guest], quiet(host));

    // Yawgmoth: the target, then one question whose pick pays the life too.
    for (const cancel of [true, false]) {
      await click(host, mine(/^Yawgmoth/));
      const row = host.locator(".gs-popup button").filter({ hasText: /counter/ });
      await click(host, row);
      await expect(title(host)).toHaveText("Put a -1/-1 counter", WAIT);
      if (cancel) await shot(host, "s3-yawgmoth-target");
      await click(host, onBoard(host, "opponent", /^Ancient Carp/));
      const go = win(host).getByRole("button", { name: /^(Done|Continue)/ });
      if (/counter/.test((await title(host).textContent()) ?? "")) await clickNow(go);
      await expect(title(host)).toHaveText("Pay 1 life and sacrifice which creature?", WAIT);
      await expect(win(host)).toContainText("Click the creature. That pays both.");
      await expect(life(host)).toHaveText("19");
      if (cancel) {
        await shot(host, "s3-yawgmoth");
        await clickNow(
          matchPanel(host)
            .locator(".gs-win button, .gs-act")
            .filter({ hasText: /Cancel/ }),
        );
        await expect(win(host)).toHaveCount(0, WAIT);
        await expect(life(host)).toHaveText("19");
        await expect(mine(/^Storm Crow/)).toHaveCount(1);
      } else {
        await click(host, mine(/^Storm Crow/));
      }
    }
    await expect(life(host)).toHaveText("18", WAIT);
    await expect(mine(/^Storm Crow/)).toHaveCount(0);
    await onTo([host, guest], quiet(host));

    // S8 D -- 3 damage: 4 left, in orange; the close-up says why.
    await click(host, lit(host, /^Lightning Bolt/));
    await expect(title(host)).toHaveText("Deal 3 damage", WAIT);
    await click(host, mine(/^Zilortha/));
    await castThrough([host, guest], host);
    for (const [page, side] of [
      [host, "viewer"],
      [guest, "opponent"],
    ] as const) {
      const pt = onBoard(page, side, /^Zilortha/).locator(".bf-pt");
      await expect(pt).toHaveText("7/34 to kill", WAIT);
      await expect(pt.locator(".bf-to-kill-hurt")).toHaveCount(1);
    }
    await shot(host, "s8-damaged");
    expect(await realClick(host, mine(/^Zilortha/).first(), { button: "right" })).toBe(true);
    await expect(host.locator(".gs-inspect")).toContainText("Dies at 7 damage (its power)", WAIT);
    await shot(host, "s8-details");
  } finally {
    await cleanUp();
  }
});

test("0243: whose vote it is, and how many extra", async ({ browser }) => {
  const { host, guest, cleanUp } = await seats(browser, {
    host: {
      hand: [
        "Plea for Power",
        "Plea for Power",
        "Illusion of Choice",
        "Ballot Broker",
        ...n("Storm Crow", 3),
      ],
      top: [...n("Island", 4), ...n("Ancient Carp", 4)],
      battlefield: ["Ballot Broker", ...n("Island", 10), ...n("Plains", 4)],
    },
    guest: { hand: n("Island", 7), top: n("Island", 6) },
  });
  try {
    const pages = [host, guest];
    const vote = async (page: Page, whose: string, name: string) => {
      await onTo(pages, asked(page, /vote for one/));
      await expect(title(page)).toHaveText(whose);
      await shot(page, name);
      await press(page, "Knowledge");
      // The next vote may look just the same: let this answer land first.
      await page.waitForTimeout(1_500);
    };
    // One Ballot Broker: a yes or no.
    await click(host, lit(host, /^Plea for Power/));
    await onTo(pages, asked(host, /Vote one more time/));
    await expect(win(host)).toContainText("Ballot Broker lets you vote an additional time.");
    await shot(host, "s7-one-broker");
    await press(host, "No");
    await vote(host, "Your vote", "s7-your-vote");
    await vote(guest, "Your vote", "s7-pats-own-vote");
    await onTo(pages, quiet(host));

    // Illusion of Choice, and a second Broker: the number, and Pat's vote is yours to choose.
    await click(host, lit(host, /^Illusion of Choice/));
    await castThrough(pages, host);
    await click(host, lit(host, /^Ballot Broker/));
    await castThrough(pages, host);
    await expect(onBoard(host, "viewer", /^Ballot Broker/)).not.toHaveCount(0);
    await click(host, lit(host, /^Plea for Power/));
    await onTo(pages, asked(host, /How many extra votes/));
    await expect(win(host)).toContainText(
      "Your two Ballot Brokers let you vote up to two additional times.",
    );
    await shot(host, "s7-two-brokers");
    await press(host, "Vote twice more");
    for (let i = 0; i < 3; i++) await vote(host, "Your vote", `s7-vote-${i + 1}-of-3`);
    await onTo(pages, asked(host, /Pat's vote/));
    await expect(win(host)).toContainText("You choose how Pat votes.");
    await vote(host, "Pat's vote", "s7-pats-vote");
    await onTo(pages, quiet(host));
  } finally {
    await cleanUp();
  }
});
