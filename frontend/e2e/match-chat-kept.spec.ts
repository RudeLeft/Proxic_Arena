// Spec 0158 (owner, by prompt, 2026-12-06) -- a game's chat is kept as long
// as the game exists: a refresh in the middle of a game brings the whole
// conversation back, and an edit or a delete in it reaches the other player
// (TEST-012: the players really do it, in a real game).
//
// With PROXIC_E2E_SHOTS set, the game's chat window (look A) is saved there.

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";

test.describe.configure({ timeout: 600_000 });

const realExport = join(process.cwd(), "..", "Test Deck", "Basic_Mono_Red_65_Card_Deck.zip");
const ciFixture = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;
const shots = process.env["PROXIC_E2E_SHOTS"] ?? null;

const gameChat = (page: Page) => page.getByRole("complementary", { name: "Game chat" });
const row = (page: Page, text: string) => gameChat(page).locator(".pa-chat-msg", { hasText: text });

/** The game chat open on its Chat tab (it is drawn with the board: after a refresh, wait). */
async function openChat(page: Page) {
  const chat = gameChat(page);
  const opener = chat.locator("button.gs-chat-tab");
  await expect(opener.or(chat.getByRole("tab", { name: /^Chat/ })).first()).toBeVisible({
    timeout: 60_000,
  });
  if ((await opener.count()) > 0 && (await opener.getAttribute("aria-expanded")) !== "true") {
    await opener.click({ timeout: 15_000 });
  }
  await chat.getByRole("tab", { name: /^Chat/ }).click({ timeout: 15_000 });
  await expect(chat.getByLabel("Message the game")).toBeVisible();
}

async function say(page: Page, text: string) {
  await gameChat(page).getByLabel("Message the game").fill(text);
  await gameChat(page).getByRole("button", { name: "Send" }).click();
}

test("a game's chat survives a refresh, and an edit and a delete reach the other player", async ({
  browser,
}) => {
  test.skip(!pkg, "no deck package available");
  const host = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  try {
    const deckName = await sharedDeck(host, guest, pkg!);
    await startAMatch(host, guest, deckName, { settle: false });
    const stamp = Date.now();

    await openChat(host);
    await openChat(guest);
    await say(host, `gl hf ${stamp}`);
    await say(guest, `you too ${stamp}`);
    await say(host, `my deck is all mountains ${stamp}`);
    await expect(row(guest, `my deck is all mountains ${stamp}`)).toBeVisible();

    // The guest refreshes in the middle of the game: the conversation is back.
    await guest.reload();
    await openChat(guest);
    for (const line of [
      `gl hf ${stamp}`,
      `you too ${stamp}`,
      `my deck is all mountains ${stamp}`,
    ]) {
      await expect(row(guest, line)).toBeVisible({ timeout: 30_000 });
    }
    // ...and none of it is news: no unread count on the Chat tab.
    await expect(gameChat(guest).getByRole("tab", { name: /^Chat/ })).toHaveAttribute(
      "aria-label",
      "Chat",
    );
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await gameChat(guest).screenshot({ path: join(shots, "8-game-chat-after-refresh.png") });
    }

    // An edit in the game's chat reaches the other seat, marked edited.
    const mine = row(host, `my deck is all mountains ${stamp}`);
    await mine.hover();
    await mine.getByRole("button", { name: "Edit your message" }).click();
    const box = gameChat(host).getByRole("textbox", { name: "Edit your message" });
    await box.fill(`my deck is mostly mountains ${stamp}`);
    await box.press("Enter");
    const edited = row(guest, `my deck is mostly mountains ${stamp}`);
    await expect(edited).toBeVisible();
    await expect(edited.getByText("(edited)")).toBeVisible();

    // Nobody edits somebody else's words: the guest's line has no Edit for the
    // host (RudeLeft is an administrator on the test stacks, so Delete shows).
    const guestLine = row(host, `you too ${stamp}`);
    await guestLine.hover();
    await expect(guestLine.getByRole("button", { name: "React to this line" })).toBeVisible();
    await expect(guestLine.getByRole("button", { name: "Edit your message" })).toHaveCount(0);
    await expect(guestLine.getByRole("button", { name: "Delete this message" })).toBeVisible();

    // A delete of your own: asked once, then "Message deleted" for both.
    const theirs = row(guest, `you too ${stamp}`);
    await theirs.hover();
    await theirs.getByRole("button", { name: "Delete this message" }).click();
    await gameChat(guest)
      .getByRole("group", { name: "Delete this message?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(gameChat(host).getByText(`you too ${stamp}`)).toHaveCount(0);
    await expect(gameChat(host).getByText("Message deleted", { exact: true })).toHaveCount(1);
    if (shots)
      await gameChat(host).screenshot({ path: join(shots, "9-game-chat-edit-delete.png") });

    // The host refreshes too: the edit and the delete are kept.
    await host.reload();
    await openChat(host);
    await expect(row(host, `my deck is mostly mountains ${stamp}`)).toBeVisible({
      timeout: 30_000,
    });
    await expect(gameChat(host).getByText("Message deleted", { exact: true })).toHaveCount(1);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
