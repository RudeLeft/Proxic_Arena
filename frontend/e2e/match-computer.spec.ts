// A game against the computer, by real clicks: "Test This Deck" opens your room
// with the deck and the computer in it, the computer plays its own turns,
// the deck's line in Deck Depot counts the game, and Play Again starts another.

import { test, expect, type Page } from "@playwright/test";
import { deckRow, signIn, testUser, theComputer, uploadPackage } from "./helpers";
import {
  attackWithAll,
  clearEverything,
  clickUnless,
  discardIfAsked,
  expectReady,
  gameResult,
  gameRunning,
  matchPanel,
  passButton,
  queueDeal,
  seatOf,
  settlePregame,
  yourRoom,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { deckZip, onBoard } from "./game-kit";

const DECK = "green-deck";

/** Opens the deck in Deck Depot; its games won and lost, as its two lines show them. */
async function openedDeck(page: Page) {
  await page.goto("/decks");
  await deckRow(page, DECK).first().click();
  const score = async (of: string) => {
    const line = page.locator("dl > div", { hasText: of });
    await expect(line).toBeVisible();
    return ((await line.locator("dd").innerText()).match(/\d+/g) ?? []).map(Number);
  };
  return { players: await score("Against Players"), computer: await score("Against the Computer") };
}

test("Test This Deck: the computer sits down, plays, loses, and the deck counts it", async ({
  browser,
}) => {
  const page = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  try {
    await signIn(page);
    await clearEverything(page);
    await page.goto("/decks");
    // 409: they have it already.
    expect([201, 409]).toContain((await uploadPackage(page, deckZip(`${DECK}.zip`))).status());
    const before = await openedDeck(page);
    await page.getByRole("button", { name: "Test This Deck" }).click();

    // Your room, with your deck chosen and the computer in the other seat.
    const computer = seatOf(page, theComputer);
    await expect(computer).toBeVisible();
    await expect(yourRoom(page).locator(".pa-deck-select select option:checked")).toContainText(
      DECK,
    );
    const its = yourRoom(page).locator(".pa-room-computer");
    const mine = await its.locator("option", { hasText: DECK }).first().getAttribute("value");
    await its.locator("select").selectOption(mine);
    await its.getByRole("button", { name: "Easy" }).click();
    await expect(its.locator(".pa-choice-on")).toHaveText("Easy");
    await expectReady(computer);
    await page.screenshot({ path: "test-results/seen/computer-room.png" });
    const start = page.getByRole("button", { name: "Start Game" });
    await expect(start).toBeEnabled();
    await queueDeal(page, {
      [testUser]: {
        battlefield: [
          ...Array<string>(4).fill("Colossal Dreadmaw"),
          ...Array<string>(4).fill("Steel Leaf Champion"),
        ],
      },
      [theComputer]: { hand: ["Forest"] },
    });
    // Who goes first, across the middle of the table.
    const first = page.locator(".gs-start");
    const banner = first.boundingBox({ timeout: 120_000 });
    await start.click();
    await settlePregame(page, page);
    const at = (await banner)!;
    expect(Math.abs(at.y + at.height / 2 - 540), "the banner is in the middle").toBeLessThan(4);
    await expect(gameRunning(page)).toBeVisible({ timeout: 600_000 });

    // It plays a land on a turn of its own; then everything attacks it.
    const did = { land: false, attacks: 0 };
    const watch = driveGame([page], {
      budgetMs: 240_000,
      stepMs: 90_000,
      everyMs: 150,
      // Winning is what it is for: the end may come between two looks.
      allowEnd: true,
      seen: () => did,
    });
    while (watch.running() && (await gameResult(page).count()) === 0) {
      await watch.check();
      if (!did.land && (await onBoard(page, "opponent", /Forest/).count()) > 0) {
        did.land = true;
        await page.screenshot({ path: "test-results/seen/computer-table.png" });
      }
      if (await discardIfAsked(page)) continue;
      const combat = matchPanel(page).locator("button.gs-act-combat");
      if (did.land && (await combat.count()) > 0 && (await attackWithAll(page))) {
        await combat.click();
        did.attacks++;
        continue;
      }
      if ((await passButton(page).count()) > 0)
        await clickUnless(passButton(page), ".gs-act-waiting");
    }
    expect(did.land, "the computer played a land").toBe(true);
    await expect(gameResult(page)).toHaveText("Victory");
    await page.screenshot({ path: "test-results/seen/computer-won.png" });

    // Play Again: the same 2 decks, without a visit to the room.
    await page.getByRole("button", { name: "Play Again" }).click();
    await expect(page.locator(".gs-over")).toHaveCount(0, { timeout: 60_000 });
    await settlePregame(page, page);
    await expect(gameRunning(page)).toBeVisible({ timeout: 60_000 });
    expect(page.url()).toMatch(/\/game$/);

    // Only the deck's own line counts it.
    await clearEverything(page);
    const after = await openedDeck(page);
    expect(after.computer[0]).toBe(before.computer[0]! + 1);
    expect(after.computer[1]).toBe(before.computer[1]);
    expect(after.players).toEqual(before.players);
    await page.getByRole("button", { name: "Test This Deck" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/seen/computer-deck.png" });
  } finally {
    await page.context().close();
  }
});
