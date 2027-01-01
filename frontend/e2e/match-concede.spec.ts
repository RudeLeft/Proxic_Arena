// Concede and Abandon, in the browser.
//
// Concede is FORGE's concession: a real loss, and Forge names the
// winner. Abandon stays, for a stuck or broken game, and has no winner.
// Both ask first. scripts/lab/check-concede.py proves the worker half
// against Forge (on your move, while the other player is asked, mid-cast,
// refused in the mulligan); this proves what both players are shown.

import { clearOfGoldEdge } from "./goldEdge";
import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import {
  myId,
  noticeCard,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";
import {
  chatButton,
  clearEverything,
  gameChat,
  gameResult,
  matchPanel,
  openChatOn,
  sharedDeck,
  startAMatch,
  whoseTurn,
  gameMenu,
  noteOf,
} from "./match-helpers";
import { ciFixture, realExport } from "./game-kit";

const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;

async function twoPlayers(browser: import("@playwright/test").Browser) {
  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  return { host, guest };
}

interface HallNow {
  board: { userId: string; wins: number }[];
  qualifying: { userId: string; wins: number }[];
  records: unknown[];
  latest: { kind: string; players: string[]; turn: number | null }[];
}

/** The Hall as [page]'s player reads it, and their wins this season. */
async function hallOf(page: Page): Promise<{ hall: HallNow; wins: number }> {
  const me = await myId(page);
  const hall = (await (await page.request.get("/api/hall")).json()) as HallNow;
  const line = [...hall.board, ...hall.qualifying].find((r) => r.userId === me);
  return { hall, wins: line?.wins ?? 0 };
}

async function close(host: Page, guest: Page) {
  await clearEverything(host).catch(() => undefined);
  await host.context().close();
  await guest.context().close();
}

test("conceding is a real loss: Forge names the other player the winner, and both are told", async ({
  browser,
}) => {
  test.skip(!pkg, "no deck package available");
  const { host, guest } = await twoPlayers(browser);
  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    // (in a real game) the Hall before the concession.
    const before = await hallOf(guest);
    // luck: conceded at the first decision, whoever holds it
    await startAMatch(host, guest, deckName);
    // The game proper: someone holds priority (before then, Forge's
    // own client refuses a concession too -- check-concede.py).
    await whoseTurn(host, guest);

    const menu = matchPanel(host);

    // Chat opens from Chat & Log beside List choices. The guest
    // says something, and the host's button counts it until the host opens it.
    // Nothing on the table touches its gold edge: the table, a plate's list, the chat.
    await expect(async () => clearOfGoldEdge(host, "the table")).toPass({ timeout: 20_000 });
    for (const details of await host.locator("button.gs-thisturn").all()) {
      await details.click();
      await expect(host.locator(".gs-thisturn-list")).toBeVisible();
      await expect(async () => clearOfGoldEdge(host, "Turn Details")).toPass({ timeout: 20_000 });
      await host.keyboard.press("Escape");
    }
    await expect(chatButton(host)).toHaveText("Chat & Log");
    const guestChat = await openChatOn(guest, /^Chat/);
    // The game's own chat, not the lobby's.
    await guestChat.getByPlaceholder("Type a message…").fill("good game");
    await guestChat.getByRole("button", { name: "Send" }).click();
    await expect(chatButton(host)).toHaveText("Chat & Log1", { timeout: 15_000 });
    await host.screenshot({ path: "test-results/seen/chat-flashing.png", fullPage: true });
    await chatButton(host).click();
    const chat = gameChat(host);
    await expect(chat).toContainText("good game");
    await expect(async () => clearOfGoldEdge(host, "the chat")).toPass({ timeout: 20_000 });
    const box = await chat.boundingBox();
    expect(box?.x ?? 99, "the chat should open on the left").toBeLessThan(40);
    // The cross says what it does in the note a player sees on it.
    const closeChat = chat.locator('[data-hover-note="Close the chat"]');
    expect(await noteOf(host, closeChat)).toEqual({
      title: "Close the chat",
      line: "Open it again with Chat & Log.",
    });
    await closeChat.click();
    await expect(chatButton(host)).toBeVisible();
    await expect(chatButton(host)).toHaveText("Chat & Log");

    // The gear holds Bigger text, Concede and Abandon game; its note names it.
    expect((await noteOf(host, gameMenu(menu)))?.title).toBe("Game menu");
    await gameMenu(menu).click();
    await host.screenshot({ path: "test-results/seen/game-menu.png", fullPage: true });
    await menu.getByRole("button", { name: "Concede" }).click();
    // It asks first, and keeping playing changes nothing.
    // In the shared game window, naming who wins; the gold button,
    // Escape and Enter each keep playing.
    const ask = menu.locator(".gs-end-ask").filter({ hasText: "Concede This Game?" });
    for (const keep of ["button", "Escape", "Enter"]) {
      await expect(ask).toContainText(`${secondUser} wins, and it can't be undone.`);
      if (keep === "button") await ask.getByRole("button", { name: "Keep Playing" }).click();
      else await host.keyboard.press(keep);
      await expect(ask).toHaveCount(0);
      await gameMenu(menu).click();
      await menu.locator(".gs-dock-menu").getByRole("button", { name: "Concede" }).click();
    }
    await ask.getByRole("button", { name: "Concede", exact: true }).click();

    // FORGE's result, for each of them (worded as a concession below).
    await expect(gameResult(host)).toHaveText(`${secondUser} Won`, { timeout: 60_000 });
    await expect(gameResult(guest)).toHaveText("Victory", { timeout: 60_000 });
    await host.screenshot({ path: "test-results/seen/conceded-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/conceded-guest.png", fullPage: true });

    // The banner says it once, and can be put away to look
    // at the board; the column's button then goes back to the room.
    const banner = guest.locator(".gs-over");
    await expect(banner.getByRole("heading", { name: "Victory" })).toBeVisible();
    await expect(banner.locator(".gs-over-why")).toHaveText(
      new RegExp(`^${testUser} conceded on turn \\d+\\.$`), // Whole sentences
    );
    await expect(
      host.locator(".gs-over").getByRole("heading", { name: `${secondUser} Won` }),
    ).toBeVisible();
    await banner.getByRole("button", { name: "Look at the Battlefield" }).click();
    await expect(banner).toHaveCount(0);
    await guest.screenshot({ path: "test-results/seen/game-over-aside.png" });
    await guest.getByRole("button", { name: "Show the Result" }).click();
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Look at the Battlefield" }).click();
    await guest.getByRole("button", { name: /^Back to the room/i }).click();
    await expect(guest).toHaveURL(/\/play$/);

    // The owner's choice: the concession counts for the winner's
    // wins and the latest results, but for no record.
    await expect
      .poll(async () => (await hallOf(guest)).wins, { timeout: 30_000 })
      .toBe(before.wins + 1);
    const after = await hallOf(guest);
    expect(after.hall.records, "a concession sets no record").toEqual(before.hall.records);
    expect(after.hall.latest[0]?.kind).toBe("win");
    await guest
      .locator("nav.pa-nav")
      .getByRole("link", { name: "Hall of Champions", exact: true })
      .click();
    await guest.getByRole("button", { name: "Latest", exact: true }).click();
    // Each result is a card -- W, the winner's face, the line, then turn and when.
    const latest = guest.locator(".pa-hp-tab-body li").first();
    await expect(latest.locator(".pa-hp-lt-mark")).toHaveText("W");
    await expect(latest.locator("b")).toHaveText(`${secondUser} beat ${testUser}`);
    await expect(latest.locator("small")).toContainText(/^turn /);
    await guest.screenshot({ path: "test-results/seen/hall-after-concession.png" });
  } finally {
    await close(host, guest);
  }
});

test("abandoning ends the match with no winner once both players agree", async ({ browser }) => {
  test.skip(!pkg, "no deck package available");
  const { host, guest } = await twoPlayers(browser);
  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    // luck: abandoned at the first decision, whoever holds it
    await startAMatch(host, guest, deckName);
    await whoseTurn(host, guest);

    const askToEnd = async (page: Page, other: string) => {
      const menu = matchPanel(page);
      await gameMenu(menu).click();
      await menu.getByRole("button", { name: "Abandon Game" }).click();
      const ask = menu.locator(".gs-end-ask").filter({ hasText: `Ask ${other} to End This Game?` });
      await expect(ask).toContainText(`If ${other} agrees, nobody wins`);
      await ask.getByRole("button", { name: `Ask ${other}` }).click();
    };
    const told = (page: Page, words: string) =>
      page.locator(".gs-away-win").filter({ hasText: words });

    // The guest asks; the host plays on, and the guest is told.
    await askToEnd(guest, testUser);
    await expect(matchPanel(guest)).toContainText(`You asked ${testUser} to end the game.`);
    const asked = told(host, `${secondUser} Wants to End This Game`);
    await expect(asked).toContainText("If you agree, nobody wins, and it can't be resumed.");
    await host.screenshot({ path: "test-results/seen/abandon-asked.png" });
    // A refresh keeps the question.
    await host.reload();
    await asked.getByRole("button", { name: "Keep Playing" }).click();
    await expect(asked).toHaveCount(0);
    const no = told(guest, `${testUser} Wants to Keep Playing`);
    await expect(no).toContainText("You can ask again next turn, or concede.");
    await no.getByRole("button", { name: "Close" }).click();
    await expect(no).toHaveCount(0);

    // Asked again on the same turn: not yet. The host asks, and the guest agrees.
    await askToEnd(guest, testUser);
    await expect(matchPanel(guest)).toContainText("You can ask again next turn.");
    await askToEnd(host, secondUser);
    await told(guest, `${testUser} Wants to End This Game`)
      .getByRole("button", { name: "End the Game" })
      .click();

    for (const page of [host, guest]) {
      // A card: the title, and what it means.
      await expect(noticeCard(page, "The game was abandoned")).toContainText(
        "Nobody won it, and the room is open again.",
        { timeout: 60_000 },
      );
    }
  } finally {
    await close(host, guest);
  }
});
