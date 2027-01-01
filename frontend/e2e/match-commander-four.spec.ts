// A Commander game for 4 by real clicks: the host makes the room bigger, a friend sits down
// and the computer takes the other 2 seats. The table turns by a click; a card at the side is
// a target in 1 click; 1 attack goes at 2 players, and the friend blocks only what comes at them.

import { test, expect } from "@playwright/test";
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
import { clearOfGoldEdge } from "./goldEdge";
import { secondPassword, secondUser, signIn, signInAs, testUser, theComputer } from "./helpers";
import {
  chooseDeck,
  clearEverything,
  clickIf,
  discardIfAsked,
  expectReady,
  gameRunning,
  inviteIn,
  isAsked,
  markReady,
  openRoom,
  passButton,
  passCombat,
  PAYING,
  PRIORITY,
  queueDeal,
  realClick,
  seatOf,
  settlePregame,
  TARGETING,
  wordsOf,
  yourRoom,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { choosableOn, lit, stackCount } from "./game-kit";

commanderCards();

test("a room for 4: a friend and 2 computers sit down, and the game starts", async ({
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
      [1, "Raging Goblin"],
      [1, "Goblin Piker"],
      [96, "Mountain"],
    ]);
    await depotDeck(guest, secondUser, THEIRS, [
      [1, TYMNA, true],
      [1, THRASIOS, true],
      [1, "Coral Merfolk"],
      [1, "Horned Turtle"],
      [96, "Island"],
    ]);

    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    const room = yourRoom(host);
    // Open Format is for 2: only Commander asks how many play.
    await expect(room.getByRole("button", { name: "4", exact: true })).toHaveCount(0);
    // The friend sits down first; then the host makes the room bigger.
    await inviteIn(host, guest, secondUser);
    await room.getByRole("button", { name: "Commander", exact: true }).click();
    await room.getByRole("button", { name: "4", exact: true }).click();
    await expect(room.locator(".pa-seat")).toHaveCount(4);

    const computers = room.locator(".pa-room-computer");
    for (const seated of [1, 2]) {
      await room.getByRole("button", { name: "Play the Computer" }).first().click();
      await expect(computers).toHaveCount(seated);
      const deck = computers.nth(seated - 1).locator("select");
      const mine = await deck.locator("option", { hasText: MINE }).first().getAttribute("value");
      await deck.selectOption(mine);
    }
    await expect(room.locator(".pa-seat-open")).toHaveCount(0);
    await expectReady(seatOf(host, `${theComputer} 2`));
    await chooseDeck(host, MINE);
    await markReady(host);
    await chooseDeck(guest, THEIRS);
    await markReady(guest);
    await expectReady(seatOf(host, secondUser));
    await host.screenshot({ path: "test-results/seen/commander-four-room.png" });
    await queueDeal(host, {
      [testUser]: {
        hand: ["Lightning Bolt"],
        battlefield: ["Mountain", "Mountain", "Raging Goblin", "Goblin Piker"],
      },
      [secondUser]: { battlefield: ["Coral Merfolk", "Horned Turtle"] },
      [theComputer]: {},
      [`${theComputer} 2`]: {},
    });
    await host.getByRole("button", { name: "Start Game" }).click();
    await settlePregame(host, guest);
    await expect(gameRunning(host)).toBeVisible({ timeout: 600_000 });
    await expect(gameRunning(guest)).toBeVisible();
    // The Turning Table: one player across, one at each side, a small plate for all 3.
    const plates = host.locator(".gs-seat-small");
    await expect(plates).toHaveCount(3);
    await expect(host.locator(".bf-wing")).toHaveCount(2);
    const across = host.locator("[data-across]");
    // A click on a name turns the table to them, and so does one on their plate.
    for (const turn of [host.locator("[data-turn-to]").first(), plates.last()]) {
      const seat =
        (await turn.getAttribute("data-turn-to")) ?? (await turn.getAttribute("data-seat"));
      await turn.click({ position: { x: 20, y: 20 } });
      await expect(across).toHaveAttribute("data-across", seat!);
    }
    await expect(async () => clearOfGoldEdge(host, "the table")).toPass({ timeout: 20_000 });
    // The words under a commander at the side are whole: Pat has 2.
    for (const words of await host.locator(".bf-lead-words").all())
      expect(await words.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(
        1,
      );
    await host.screenshot({ path: "test-results/seen/commander-four-table.png" });
    await host.getByRole("button", { name: /^Chat & Log/ }).click();
    await expect(async () => clearOfGoldEdge(host, "the chat")).toPass({ timeout: 20_000 });
    await host.keyboard.press("Escape");

    const friend = (await plates.filter({ hasText: secondUser }).getAttribute("data-seat"))!;
    const turnToFriend = host.locator(`[data-turn-to="${friend}"]`);
    const did = { target: false, sent: "", blocks: [] as string[], hits: "" };
    const watch = driveGame([host, guest], {
      budgetMs: 600_000,
      stepMs: 120_000,
      everyMs: 150,
      seen: () => did,
    });
    while (watch.running() && !did.hits) {
      await watch.check();
      // The friend: 1 attacker of the 2 comes at them, and only that one glows.
      if ((await guest.locator('.gs-combat[data-kind="declareBlockers"]').count()) > 0) {
        if (did.blocks.length === 0) {
          await clickIf(choosableOn(guest, "viewer", /Turtle/).first(), "button.gs-act-combat");
          const glowing = guest.locator('.bf-card[data-attacking="true"][data-choosable="true"]');
          await expect(glowing).toHaveCount(1);
          did.blocks = await wordsOf(glowing);
          await guest.screenshot({ path: "test-results/seen/commander-four-block.png" });
        }
        await passCombat(guest);
        continue;
      }
      if (did.sent) {
        const lives = await host.locator(".gs-seat-small .gs-life").allTextContents();
        if (lives.filter((life) => Number(life) < 40).length === 2) did.hits = lives.join(" ");
      }
      if ((await host.locator(PAYING).count()) > 0) {
        await clickIf(choosableOn(host, "viewer", /Mountain/).first(), PAYING);
        continue;
      }
      // Their Merfolk stands at the side: 1 click there, the table not turned.
      if ((await host.locator(TARGETING).count()) > 0) {
        const merfolk = host.locator('.bf-card[data-choosable="true"]', { hasText: /Merfolk/ });
        await expect(host.locator(`.bf-wing[data-wing-seat="${friend}"]`)).toHaveCount(1);
        await host.screenshot({ path: "test-results/seen/commander-four-target.png" });
        await realClick(host, merfolk.first());
        did.target = true;
        continue;
      }
      if ((await host.locator('.gs-combat[data-kind="declareAttackers"]').count()) > 0) {
        if (did.sent) {
          await passCombat(host);
          continue;
        }
        // 1 at the player across, then the table turned to the friend, and 1 at them.
        const act = host.locator("button.gs-act-combat");
        await realClick(host, choosableOn(host, "viewer", /Raging/).first());
        await expect(act).toContainText("Attack with 1");
        await turnToFriend.click();
        await expect(across).toHaveAttribute("data-across", friend);
        await realClick(host, choosableOn(host, "viewer", /Piker/).first());
        await expect(act).toContainText("Attack with 2");
        await host.screenshot({ path: "test-results/seen/commander-four-attack.png" });
        await act.click();
        did.sent = "both";
        continue;
      }
      if (await discardIfAsked(host)) continue;
      if (await discardIfAsked(guest)) continue;
      const mine = (await host.locator(".gs-whose-mine").count()) > 0;
      if (mine && !did.target && (await stackCount(host)) === 0) {
        // The friend at the side, whoever the last turn turned it to.
        if ((await turnToFriend.count()) === 0) {
          await host.locator("[data-turn-to]").first().click();
          continue;
        }
        const bolt = lit(host, /Lightning Bolt/);
        if ((await bolt.count()) > 0) {
          await realClick(host, bolt.first());
          continue;
        }
      }
      for (const page of [host, guest])
        if ((await isAsked(page)) && (await passButton(page).count()) > 0)
          await clickIf(passButton(page).first(), PRIORITY);
    }
    expect(did.target, "the Bolt took its target at the side").toBe(true);
    expect(did.blocks.join(), "only the attacker that came at them could be blocked").toMatch(
      /Piker/,
    );
    expect(did.hits, "both players were hit").not.toBe("");
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
