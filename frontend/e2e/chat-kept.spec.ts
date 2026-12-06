// Spec 0158 (owner, by prompt, 2026-12-06) -- the lobby chat is kept, and
// you can edit or delete your own messages, between real players.
//
// RudeLeft (an administrator on the test stacks) and Pat: a line survives
// Pat's refresh; RudeLeft's edit reaches Pat with "(edited)", and RudeLeft's
// delete shows Pat "Message deleted"; Pat cannot edit RudeLeft's words; as
// an administrator RudeLeft deletes Pat's line. A refresh shows it all the
// same. With PROXIC_E2E_SHOTS set, the look (A, compact rows) is saved there
// at each step, for the owner.

import { test, expect, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { extraPlayers, secondPassword, secondUser, signIn, signInAs } from "./helpers";

const shots = process.env["PROXIC_E2E_SHOTS"] ?? null;

async function openLobby(page: Page) {
  if (new URL(page.url()).pathname !== "/play") await page.goto("/play");
  await expect(page.getByRole("heading", { name: "Players" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
}

async function player(browser: Browser, name: string | null, password = "") {
  const page = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  if (name === null) await signIn(page);
  else await signInAs(page, name, password);
  await openLobby(page);
  return page;
}

const chat = (page: Page) => page.getByRole("region", { name: "Chat", exact: true });
const row = (page: Page, text: string) => chat(page).locator(".pa-chat-msg", { hasText: text });
const deleted = (page: Page) => chat(page).getByText("Message deleted", { exact: true });

async function say(page: Page, text: string) {
  await page.getByLabel("Message the lobby").fill(text);
  await page.getByRole("button", { name: "Send" }).click();
}

async function shot(page: Page, name: string) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await chat(page).screenshot({ path: join(shots, `${name}.png`) });
}

test("the lobby chat is kept through a refresh; edits and deletes reach the other player", async ({
  browser,
}) => {
  const host = await player(browser, null);
  const guest = await player(browser, secondUser, secondPassword);
  const third = extraPlayers[0]!;
  const ash = await player(browser, third.name, third.password);
  try {
    const stamp = Date.now();
    // A few people talking, for the look.
    await say(host, `Anyone up for a game? ${stamp}`);
    await say(guest, `Give me two minutes, building a deck ${stamp}`);
    await say(ash, `I'm in after that ${stamp}`);
    await say(ash, `Winner plays me ${stamp}`);
    await say(host, `Deal ${stamp}`);
    await expect(row(guest, `Deal ${stamp}`)).toBeVisible();
    // Look A: a run from one person shares one header (Ash's two lines, one name).
    const ashRun = chat(guest)
      .locator(".pa-chat-line")
      .filter({ has: guest.locator(".pa-chat-msg", { hasText: `Winner plays me ${stamp}` }) });
    await expect(ashRun.locator(".pa-chat-msg")).toHaveCount(2);
    await expect(ashRun.locator(".pa-chat-who")).toHaveCount(1);
    await expect(row(host, `Deal ${stamp}`).locator("xpath=..")).toHaveClass(/pa-chat-mine/);
    await shot(host, "1-lobby-compact");

    // A refresh keeps it, and none of it is "new".
    await guest.reload();
    await openLobby(guest);
    await expect(row(guest, `Anyone up for a game? ${stamp}`)).toBeVisible();
    await expect(row(guest, `Deal ${stamp}`)).toBeVisible();
    await expect(chat(guest).getByRole("separator", { name: "New messages" })).toHaveCount(0);
    await shot(guest, "7-after-refresh");

    // The toolbar: react, edit and delete on your own; react only on theirs.
    await row(host, `Deal ${stamp}`).hover();
    const mine = row(host, `Deal ${stamp}`);
    await expect(mine.getByRole("button", { name: "Edit your message" })).toBeVisible();
    await shot(host, "2-hover-toolbar");
    await row(guest, `Deal ${stamp}`).hover();
    await expect(
      row(guest, `Deal ${stamp}`).getByRole("button", { name: "React to this line" }),
    ).toBeVisible();
    await expect(
      row(guest, `Deal ${stamp}`).getByRole("button", { name: "Edit your message" }),
    ).toHaveCount(0);
    await expect(
      row(guest, `Deal ${stamp}`).getByRole("button", { name: "Delete this message" }),
    ).toHaveCount(0);

    // Edit: in place, Enter saves; the other player sees the new words, (edited).
    await mine.getByRole("button", { name: "Edit your message" }).click();
    const box = chat(host).getByRole("textbox", { name: "Edit your message" });
    await box.fill(`Deal, I'll open a room called Friday night ${stamp}`);
    await shot(host, "3-editing");
    await box.press("Enter");
    const edited = row(guest, `Deal, I'll open a room called Friday night ${stamp}`);
    await expect(edited).toBeVisible();
    await expect(edited.getByText("(edited)")).toBeVisible();
    await expect(row(guest, `Deal ${stamp}`).filter({ hasNotText: "Friday" })).toHaveCount(0);
    await shot(guest, "4-edited");

    // Delete your own: asked once, then "Message deleted" for everybody.
    const before = await deleted(guest).count();
    const editedMine = row(host, `Friday night ${stamp}`);
    await editedMine.hover();
    await editedMine.getByRole("button", { name: "Delete this message" }).click();
    const ask = chat(host).getByRole("group", { name: "Delete this message?" });
    await expect(ask).toBeVisible();
    await shot(host, "5-delete-confirm");
    await ask.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(deleted(guest)).toHaveCount(before + 1);
    await expect(chat(guest).getByText(`Friday night ${stamp}`)).toHaveCount(0);
    await shot(guest, "6-message-deleted");

    // An administrator deletes somebody else's line.
    const patLine = row(host, `Give me two minutes, building a deck ${stamp}`);
    await patLine.hover();
    await patLine.getByRole("button", { name: "Delete this message" }).click();
    await chat(host)
      .getByRole("group", { name: "Delete this message?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(deleted(guest)).toHaveCount(before + 2);
    await expect(chat(guest).getByText(`building a deck ${stamp}`)).toHaveCount(0);

    // A refresh shows the same: the words are gone, the places stay.
    await guest.reload();
    await openLobby(guest);
    await expect(row(guest, `I'm in after that ${stamp}`)).toBeVisible();
    await expect(chat(guest).getByText(`Friday night ${stamp}`)).toHaveCount(0);
    await expect(chat(guest).getByText(`building a deck ${stamp}`)).toHaveCount(0);
    await expect(deleted(guest)).toHaveCount(before + 2);
    // The chat's allowance is per player and outlives this test (ChatLimiter: five
    // at once, one more every 2 s): RudeLeft spent it here, and the next spec's
    // first line from RudeLeft was refused "Slow down a moment." Give it back.
    await host.waitForTimeout(10_000);
  } finally {
    for (const page of [host, guest, ash]) await page.context().close();
  }
});
