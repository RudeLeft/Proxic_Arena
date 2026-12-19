// Concede and Abandon, in the browser — PHASE_07 §7.55, P7-T.
//
// Concede is FORGE's concession: a real loss, and Forge names the
// winner. Abandon stays, for a stuck or broken game, and has no winner.
// Both ask first. scripts/check-concede.py proves the worker half
// against Forge (on your move, while the other player is asked, mid-cast,
// refused in the mulligan); this proves what both players are shown.

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { noticeCard, secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
import { clearEverything, matchPanel, sharedDeck, startAMatch, whoseTurn } from "./match-helpers";
import { ciFixture, realExport } from "./game-kit";

test.describe.configure({ timeout: 900_000 });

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
  const me = (
    (await (await page.request.get("/api/auth/me")).json()) as { user: { userId: string } }
  ).user.userId;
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
    // Spec 0134 (F-0134-A in a real game): the Hall before the concession.
    const before = await hallOf(guest);
    await startAMatch(host, guest, deckName);
    // The game proper: someone holds priority (before then, Forge's
    // own client refuses a concession too -- check-concede.py).
    await whoseTurn(host, guest);

    const menu = matchPanel(host);

    // Chat opens from its tab on the left edge; there is no chat icon by
    // the gear (owner 2026-10-28). The guest says something, and the
    // host's tab pulses until the host opens the chat.
    await expect(menu.getByRole("button", { name: /^Chat/ })).toHaveCount(0);
    const guestChat = guest.getByRole("complementary", { name: "Game chat" });
    await guestChat.getByRole("button", { name: "Open the game chat" }).click();
    // Spec 0013 — the game's own chat, not the lobby's.
    await guestChat.getByLabel("Message the game").fill("good game");
    await guestChat.getByRole("button", { name: "Send" }).click();
    const flashing = menu.getByRole("button", { name: "Open the game chat, new messages" });
    await expect(flashing).toBeVisible({ timeout: 15_000 });
    await expect(flashing).toHaveClass(/gs-chat-tab-unread/);
    await host.screenshot({ path: "test-results/seen/chat-flashing.png", fullPage: true });
    await flashing.click();
    const chat = host.getByRole("complementary", { name: "Game chat" });
    await expect(chat).toContainText("good game");
    const box = await chat.boundingBox();
    expect(box?.x ?? 99, "the chat should open on the left").toBeLessThan(10);
    // Spec 0016 (6) — no Close button: the tab closes it.
    await expect(chat.getByRole("button", { name: "Close", exact: true })).toHaveCount(0);
    await chat.getByRole("button", { name: "Close the game chat" }).click();
    await expect(chat.getByRole("button", { name: "Open the game chat" })).toBeVisible();

    // The gear holds Bigger text, Concede and Abandon match (spec 0035 took Stops out).
    await menu.getByRole("button", { name: "Game menu" }).click();
    await host.screenshot({ path: "test-results/seen/game-menu.png", fullPage: true });
    await menu.getByRole("button", { name: "Concede" }).click();
    // It asks first, and keeping playing changes nothing.
    // Spec 0242: in the shared game window, naming who wins; the gold button,
    // Escape and Enter each keep playing.
    const ask = menu.getByRole("dialog", { name: "Concede this game?" });
    for (const keep of ["button", "Escape", "Enter"]) {
      await expect(ask).toContainText(`${secondUser} wins, and it can't be undone.`);
      if (keep === "button") await ask.getByRole("button", { name: "Keep playing" }).click();
      else await host.keyboard.press(keep);
      await expect(ask).toHaveCount(0);
      await menu.getByRole("button", { name: "Game menu" }).click();
      await menu.locator(".gs-dock-menu").getByRole("button", { name: "Concede" }).click();
    }
    await ask.getByRole("button", { name: "Concede", exact: true }).click();

    // FORGE's result, worded as a concession, for each of them.
    await expect(
      matchPanel(host).getByText(/^You conceded on turn [0-9]+\. Your opponent won\.$/),
    ).toBeVisible({
      timeout: 60_000,
    });
    await expect(
      matchPanel(guest).getByText(/^Your opponent conceded on turn [0-9]+\. You won\.$/),
    ).toBeVisible({
      timeout: 60_000,
    });
    await host.screenshot({ path: "test-results/seen/conceded-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/conceded-guest.png", fullPage: true });

    // Phase 9 W-24: the banner says it once, and can be put away to look
    // at the board; the column's button then goes back to the room.
    const banner = guest.locator(".gs-over");
    await expect(banner.getByRole("heading", { name: "You won" })).toBeVisible();
    await expect(banner.locator(".gs-over-why")).toHaveText(
      new RegExp(`^${testUser} conceded\\. Turn \\d+\\.$`), // spec 0172: whole sentences
    );
    await expect(
      host.locator(".gs-over").getByRole("heading", { name: `${secondUser} won` }),
    ).toBeVisible();
    await banner.getByRole("button", { name: "Look at the battlefield" }).click();
    await expect(banner).toHaveCount(0);
    await guest.screenshot({ path: "test-results/seen/game-over-aside.png" });
    await guest.getByRole("button", { name: "Show the result" }).click();
    await expect(banner).toBeVisible();
    await banner.getByRole("button", { name: "Look at the battlefield" }).click();
    await guest.getByRole("button", { name: /^Back to the room/ }).click();
    await expect(guest).toHaveURL(/\/play$/);

    // Spec 0134 (owner decision 2): the concession counts for the winner's
    // wins and the latest results, but for no record.
    await expect
      .poll(async () => (await hallOf(guest)).wins, { timeout: 30_000 })
      .toBe(before.wins + 1);
    const after = await hallOf(guest);
    expect(after.hall.records, "a concession sets no record").toEqual(before.hall.records);
    expect(after.hall.latest[0]?.kind).toBe("win");
    await guest
      .getByRole("navigation", { name: "Pages" })
      .getByRole("link", { name: "Hall of Champions", exact: true })
      .click();
    await guest.getByRole("tab", { name: "Latest" }).click();
    // Spec 0141: each result is a card -- W, the winner's face, the line, then turn and when.
    const latest = guest.getByRole("tabpanel", { name: "Latest" }).locator("li").first();
    await expect(latest.locator(".pa-hp-lt-mark")).toHaveText("W");
    await expect(latest.locator("b")).toHaveText(`${secondUser} beat ${testUser}`);
    await expect(latest.locator("small")).toContainText(/^turn /);
    await guest.screenshot({ path: "test-results/seen/hall-after-concession.png" });
  } finally {
    await close(host, guest);
  }
});

test("abandoning still ends the match with no winner, after asking", async ({ browser }) => {
  test.skip(!pkg, "no deck package available");
  const { host, guest } = await twoPlayers(browser);
  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    await startAMatch(host, guest, deckName);
    await whoseTurn(host, guest);

    const menu = matchPanel(guest);
    await menu.getByRole("button", { name: "Game menu" }).click();
    await menu.getByRole("button", { name: "Abandon match" }).click();
    const ask = menu.getByRole("dialog", { name: "End this match for both players?" });
    await expect(ask).toContainText("Nobody wins, and it can't be resumed.");
    await ask.getByRole("button", { name: "End the match" }).click();

    for (const page of [host, guest]) {
      // Spec 0050 — a card: the title, and what it means.
      await expect(noticeCard(page, "The game was abandoned")).toContainText(
        "Nobody won it, and the room is open again.",
        { timeout: 60_000 },
      );
    }
  } finally {
    await close(host, guest);
  }
});
