// A Commander game for 2 players, by real clicks: the room plays Commander and
// offers only Commander decks, each plate has its commander's box, a click on
// the box casts it, one that dies is asked for its place and costs 2 more, and
// its combat damage is counted on its box.

import { test, expect, type Page } from "@playwright/test";
import {
  clearCommanderDecks,
  commanderCards,
  depotDeck,
  KRENKO,
  MINE,
  THEIRS,
  THRASIOS,
  TYMNA,
} from "./commander-kit";
import { secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
import {
  aimAtThem,
  answerCardTray,
  chooseDeck,
  clearEverything,
  clickIf,
  clickNow,
  clickUnless,
  discardIfAsked,
  expectReady,
  gameRunning,
  inviteIn,
  markReady,
  matchPanel,
  openRoom,
  passButton,
  passCombat,
  PAYING,
  queueDeal,
  realClick,
  seatOf,
  settlePregame,
  TARGETING,
  yourRoom,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { choosableOn, lit, onBoard, resolveNow, stackCount } from "./game-kit";

const box = (page: Page, side: "viewer" | "opponent") =>
  matchPanel(page).locator(`.gs-seat-${side} .gs-command`);

commanderCards();

test("a Commander game: the room, the box, casting from it, its return and its damage", async ({
  browser,
}) => {
  const screen = { viewport: { width: 1920, height: 1080 } };
  const host = await (await browser.newContext(screen)).newPage();
  const guest = await (await browser.newContext(screen)).newPage();
  try {
    await signIn(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(host);
    await clearEverything(guest);
    await clearCommanderDecks(host, testUser);
    await clearCommanderDecks(guest, secondUser);
    await depotDeck(host, testUser, MINE, [
      [1, KRENKO, true],
      [1, "Lightning Bolt"],
      [98, "Mountain"],
    ]);
    await depotDeck(guest, secondUser, THEIRS, [
      [1, TYMNA, true],
      [1, THRASIOS, true],
      [98, "Island"],
    ]);

    // The room plays Commander once the host says so, and offers no other deck.
    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    await yourRoom(host).getByRole("button", { name: "Commander", exact: true }).click();
    await expect(yourRoom(guest).locator(".pa-room-format strong")).toHaveText("Commander");
    await host.screenshot({ path: "test-results/seen/commander-room.png" });
    const offered = yourRoom(host).locator(".pa-deck-select option:not([disabled])");
    await expect(offered).toHaveText([new RegExp(`^${MINE} \\(100 cards\\)`)]);
    await chooseDeck(host, MINE);
    await markReady(host);
    await expectReady(seatOf(host, testUser));
    await chooseDeck(guest, THEIRS);
    await expectReady(seatOf(guest, testUser));
    await markReady(guest);
    await expectReady(seatOf(guest, secondUser));
    const start = host.getByRole("button", { name: "Start Game" });
    await expect(start).toBeEnabled();
    await queueDeal(host, {
      [testUser]: { hand: ["Lightning Bolt"], battlefield: Array<string>(11).fill("Mountain") },
      [secondUser]: {},
    });
    await start.click();
    await settlePregame(host, guest);
    await expect(gameRunning(host)).toBeVisible({ timeout: 600_000 });

    // 40 life each, and a box beside each plate on both screens.
    for (const page of [host, guest]) {
      await expect(matchPanel(page).locator(".gs-seat .gs-life")).toHaveText(["40", "40"]);
      await expect(box(page, "viewer")).toBeVisible();
      await expect(box(page, "opponent")).toBeVisible();
    }
    // One commander alone; two partners share one box, each with its own cost.
    await expect(box(host, "viewer").locator("h3")).toHaveText("Commander");
    await expect(box(host, "viewer").locator(".gs-command-cost img")).toHaveCount(3);
    await expect(box(host, "opponent").locator("h3")).toHaveText("Commanders");
    await expect(box(host, "opponent").getByRole("button")).toHaveCount(2);
    await host.screenshot({ path: "test-results/seen/commander-table.png" });

    // Cast from its box; shot by its own player's bolt, asked for its place, cast again for 2 more; then it attacks.
    const mine = box(host, "viewer");
    const krenko = /Krenko/;
    const did = { casts: 0, bolted: false, asked: "", extra: 0, hit: "" };
    const watch = driveGame([host, guest], {
      budgetMs: 300_000,
      stepMs: 120_000,
      everyMs: 150,
      seen: () => did,
    });
    while (watch.running() && !did.hit) {
      await watch.check();
      const text = (await mine.textContent()) ?? "";
      if (text.includes("Pat3 of 21")) did.hit = text;
      if (await answerPlace(host, did)) continue;
      if ((await host.locator(PAYING).count()) > 0) {
        const lands = choosableOn(host, "viewer", /Mountain/);
        if ((await lands.count()) > 0) await clickIf(lands.first(), PAYING);
        continue;
      }
      if ((await host.locator(TARGETING).count()) > 0) {
        const at = choosableOn(host, "viewer", krenko);
        if ((await at.count()) > 0) await realClick(host, at.first());
        continue;
      }
      if (await answerCardTray(host)) continue;
      if (await discardIfAsked(host)) continue;
      if (await discardIfAsked(guest)) continue;
      if ((await matchPanel(guest).locator("button.gs-act-combat").count()) > 0) {
        await passCombat(guest);
        continue;
      }
      if ((await matchPanel(host).locator("button.gs-act-combat").count()) > 0) {
        // Krenko at Pat, then the attack; no attack while it can't.
        const able = choosableOn(host, "viewer", krenko);
        if (did.casts < 2 || (await able.count()) === 0) {
          await passCombat(host);
          continue;
        }
        await realClick(host, able.first());
        await aimAtThem(host);
        const attack = matchPanel(host).locator("button.gs-act-combat:not([disabled])");
        await clickNow(attack);
        continue;
      }
      if ((await stackCount(host)) + (await stackCount(guest)) > 0) {
        if (did.casts === 1 && !did.asked && text.includes("On the stack"))
          await host.screenshot({ path: "test-results/seen/commander-on-stack.png" });
        for (const page of [host, guest]) await resolveNow(page);
        continue;
      }
      const ready = mine.locator(".gs-castable");
      if (did.casts < 2 && (await ready.count()) > 0) {
        did.extra = await mine.locator(".gs-command-extra img").count();
        await host.screenshot({ path: `test-results/seen/commander-ready-${did.casts}.png` });
        if (await realClick(host, ready.first())) did.casts++;
        await expect(ready).toHaveCount(0);
        continue;
      }
      const bolt = lit(host, /Lightning Bolt/);
      if (did.casts === 1 && !did.bolted && (await onBoard(host, "viewer", krenko).count()) > 0) {
        await host.screenshot({ path: "test-results/seen/commander-battlefield.png" });
        if ((await bolt.count()) > 0) did.bolted = await realClick(host, bolt.first());
        continue;
      }
      for (const page of [guest, host])
        if ((await passButton(page).count()) > 0) {
          await clickUnless(passButton(page), `${PAYING}, ${TARGETING}, button.gs-act-combat`);
          break;
        }
    }
    await host.screenshot({ path: "test-results/seen/commander-damage.png" });
    expect(did.asked.toLowerCase()).toContain(`where does ${KRENKO} go?`.toLowerCase());
    expect(did.asked).toContain("Graveyard");
    expect(did.casts).toBe(2);
    expect(did.extra).toBe(1);
    await expect(mine).toContainText("Cast 2 times");
    await expect(mine).toContainText("Pat3 of 21");
    // The other player reads the same of it: they are "You".
    await expect(box(guest, "opponent")).toContainText("You3 of 21");
    // Nothing of it is left for the tests after it: an unfinished game takes the Lobby's place.
    await clearEverything(host);
    await clearCommanderDecks(host, testUser);
    await clearCommanderDecks(guest, secondUser);
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});

/** "Where does Krenko go?": to the command zone. */
async function answerPlace(page: Page, did: { asked: string }): Promise<boolean> {
  const button = page.getByRole("button", { name: "Command Zone", exact: true });
  // Read at once: the window this script just answered may be closing.
  const [asked] = await page.locator(".gs-win", { has: button }).allInnerTexts();
  if (!asked) return false;
  did.asked = asked;
  await page.screenshot({ path: "test-results/seen/commander-where.png" });
  await clickNow(button);
  return true;
}
