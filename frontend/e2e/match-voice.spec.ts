// Spec 0155 -- Discord voice, in a real game, against a stand-in Discord
// (e2e/discord-stand-in.ts; the real one is never called): the Voice Chat
// box above Chat lists who is in the Lobby voice channel, live (empty, three,
// eleven folded into a faces strip and opened), its big button opens the
// Lobby channel; the table's channel is made when the room opens, the game
// menu's Join voice opens it, the room keeps it after the game (a rematch
// keeps the same channel), the room's card in Open Rooms offers it, and with
// the live list gone the box says "Voice list unavailable" while the button
// still works. Discord links open in a new tab; the test answers discord.com
// itself, so nothing leaves the machine.
//
// The stack must point at the stand-in: ci/run/local-stack.sh does (port + 1000),
// CI's compose file names 9080. Every other spec runs with nothing listening
// there, Discord "down": no box, no buttons.
//
// Spec 0156 -- Link Discord and the move: Admin's box takes the Client
// Secret and shows the redirect address; the Account page links (Discord's
// authorize page answered here, straight back with a code) and unlinks; in
// your own room, linked and in Lobby voice, Join voice moves you with no
// Discord window ("In voice"), in another channel it still opens Discord,
// and leaving the room puts you back in Lobby at once; in a game, the menu's
// Join voice moves the (linked) guest, and leaving their seat after the game
// puts them back in Lobby.
//
// Spec 0157 -- the words: JOIN LOBBY VOICE CHAT ("Opens in Discord", no icon,
// the headset badge before the title), "No players connected.", the Chat's
// bubble badge, and JOIN ROOM VOICE CHAT on Your room, the Open Rooms card
// and the Games Being Played row, each measured on one line with 20% to
// spare (e2e/oneLine.ts).
//
// PROXIC_VOICE_SHOTS=<folder> also saves the owner's screenshots there.

import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DiscordStandIn, GUILD } from "./discord-stand-in";
import { FALLBACK_MS } from "../src/account/discordApp";
import { extraPlayers, secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { expectOneLine } from "./oneLine";
import {
  clearEverything,
  csrfOf,
  matchPanel,
  openRoom,
  sharedDeck,
  startAMatch,
  whoseTurn,
  yourRoom,
  gameMenu,
} from "./match-helpers";
import { ciFixture, realExport } from "./game-kit";

const pkg = existsSync(realExport) ? realExport : existsSync(ciFixture) ? ciFixture : null;
const base = process.env.PROXIC_E2E_URL ?? "http://127.0.0.1:8080";
const shots = process.env.PROXIC_VOICE_SHOTS ?? null;

let discord: DiscordStandIn | null = null;

test.beforeAll(async () => {
  discord = await DiscordStandIn.start(DiscordStandIn.portFor(base));
});

test.afterAll(async () => {
  await discord?.stop();
  discord = null;
});

/** discord.com answered here: a click on a Discord link opens a tab that goes nowhere real. */
async function noRealDiscord(context: BrowserContext) {
  await context.route(/^https:\/\/(discord\.com|discord\.gg)\//, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: "<title>Discord (stand-in)</title>",
    }),
  );
}

async function voiceShot(page: Page, name: string, what?: ReturnType<Page["locator"]>) {
  await page.screenshot({ path: `test-results/seen/voice-${name}.png` });
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: join(shots, `${name}.png`) });
  if (what) await what.screenshot({ path: join(shots, `${name}-box.png`) });
}

/**
 * Where [link] opens: its https address, in a new tab. A plain click tries
 * the Discord app first (owner, 2026-12-06: "App first, then browser"), and
 * a browser's "Open Discord?" prompt can hold every later click on the page,
 * so the links are read here, not clicked. One plain click, the test's last
 * action, checks the fall-back to the browser tab (appFallsBack below); the
 * app-first logic is tested in discordApp0155.test.ts.
 */
async function opens(_page: Page, link: ReturnType<Page["locator"]>): Promise<string> {
  await expect(link).toHaveAttribute("target", "_blank");
  return (await link.getAttribute("href")) ?? "";
}

/** A plain click with no Discord app: the page stays, and the channel opens in a tab after the wait. */
async function appFallsBack(page: Page, link: ReturnType<Page["locator"]>, url: string) {
  const before = page.url();
  const started = Date.now();
  const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
  await tab.waitForLoadState();
  expect(tab.url()).toBe(url);
  expect(Date.now() - started).toBeGreaterThanOrEqual(FALLBACK_MS - 100);
  expect(page.url()).toBe(before);
  await tab.close();
}

const person = (n: number) => `3000000000000000${String(n).padStart(2, "0")}`;

/**
 * Spec 0156 -- links [page]'s player to the Discord account [who] from the
 * Account page: Discord's authorize page is answered here (the stand-in
 * sends the browser straight back with a code), the real one never asked.
 */
async function linkDiscord(page: Page, standIn: DiscordStandIn, who: { id: string; name: string }) {
  await page.context().route(/\/oauth2\/authorize\?/, (route) =>
    route.fulfill({
      status: 302,
      headers: { location: standIn.authorize(route.request().url(), base) },
    }),
  );
  standIn.authorizing = who;
  await page.goto("/account");
  const panel = page
    .locator("section.pa-panel")
    .filter({ has: page.locator("h2", { hasText: /^Discord$/ }) });
  await expect(panel.getByTestId("discord-link-state")).toHaveText("Not linked", {
    timeout: 60_000,
  });
  await panel.getByRole("button", { name: "Link Discord" }).click();
  await expect(panel.getByText("Discord linked.")).toBeVisible({ timeout: 30_000 });
  await expect(panel.getByTestId("discord-link-state")).toHaveText("Linked");
  await expect(page).toHaveURL(/\/account$/);
  return panel;
}

/** Spec 0156 -- the Client Secret saved in Admin's Discord box (the stand-in's test value). */
async function saveClientSecret(admin: Page, standIn: DiscordStandIn) {
  await admin.goto("/admin");
  await admin.locator("button.pa-admin-tab", { hasText: /^Server and Checks/ }).click();
  const box = admin.locator("section.pa-admin-discord");
  await expect(box.getByTestId("discord-state")).toHaveText("Connected", { timeout: 120_000 });
  await expect(box.getByTestId("discord-redirect")).toContainText("/api/voice/link/back");
  await box.getByLabel("Client Secret").fill(standIn.clientSecret);
  await box.getByRole("button", { name: "Save" }).click();
  await expect(box.getByText("Saved. Discord connects within a few seconds.")).toBeVisible();
  await expect(box.getByLabel("Client Secret")).toHaveAttribute("placeholder", "Saved ✓ (hidden)");
  // The Save restarts the bot's connection: Connecting…, then Connected again.
  await expect(box.getByTestId("discord-state")).toHaveText("Connected", { timeout: 30_000 });
  return box;
}

/** Spec 0156 -- unlinked again (a later run links afresh). */
async function unlinkDiscord(page: Page) {
  const response = await page.request.delete("/api/voice/link", {
    headers: { "X-CSRF-Token": await csrfOf(page) },
  });
  expect(response.ok()).toBe(true);
}
const NAMES = [
  "cory_mtg",
  "Aerri",
  "pomgy",
  "Lerix",
  "tiranish",
  "Twandle",
  "aucania",
  "Brumble",
  "Quill",
  "Ostrava",
  "Nimmet",
];

test("Link Discord, then Join voice in your room moves you in with no Discord window, and leaving puts you back in Lobby", async ({
  browser,
}) => {
  const standIn = discord!;
  const host = await (await browser.newContext()).newPage();
  const me = { id: "300000000000000090", name: "rude_d" };
  try {
    await noRealDiscord(host.context());
    await signIn(host);
    await clearEverything(host);
    await unlinkDiscord(host);

    // Admin's Discord box: the Client Secret, and the redirect address to copy.
    const box = await saveClientSecret(host, standIn);
    await voiceShot(host, "admin-discord-secret", box);

    // The Account page: Not linked, then Link Discord (identify only), then Linked.
    await host.goto("/account");
    const panel = host
      .locator("section.pa-panel")
      .filter({ has: host.locator("h2", { hasText: /^Discord$/ }) });
    await expect(panel.getByTestId("discord-link-state")).toHaveText("Not linked", {
      timeout: 60_000,
    });
    await voiceShot(host, "account-discord-not-linked", panel);
    await linkDiscord(host, standIn, me);
    const asked = standIn.authorizeAsks.at(-1)!;
    expect(asked.get("scope")).toBe("identify");
    expect(asked.get("client_id")).toBe(standIn.applicationId);
    await expect(panel.getByText(me.name)).toBeVisible();
    await expect
      .poll(() => panel.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await voiceShot(host, "account-discord-linked", panel);

    // A room: its channel is made; not in voice, Join voice opens Discord as before.
    await host.goto("/play");
    await openRoom(host, "Rude's Table");
    const room = yourRoom(host);
    const join = room.getByRole("link", { name: /^(Join Room Voice Chat|Joining…|In voice)$/i });
    await expect(join).toBeVisible({ timeout: 60_000 });
    await expect(join).toHaveAttribute("data-voice", "open");
    await expect(join).toHaveText("Join Room Voice Chat");
    const lobby = standIn.named("Lobby")[0]!;
    const table = standIn.named("Rude's Table")[0]!;

    // In a music channel: still opens Discord; the bot never pulls you out of it.
    const music = standIn.named("Music")[0] ?? standIn.addVoice("Music");
    standIn.join(me.id, me.name, music.id);
    // still: the bot must leave a player in a music channel alone; a move, or its offer, shows by now
    await host.waitForTimeout(2_000);
    await expect(join).toHaveAttribute("data-voice", "open");
    await expect(room.getByText(/voice\./)).toHaveCount(0);

    // In Lobby voice: nothing moves until the click; the line says where you are.
    standIn.join(me.id, me.name, lobby.id);
    await expect(join).toHaveAttribute("data-voice", "move", { timeout: 15_000 });
    await expect(room.getByText("You're still in Lobby voice.")).toBeVisible();
    // still: nobody is moved before the click
    await host.waitForTimeout(1_000);
    expect(standIn.voice.get(me.id)).toBe(lobby.id);
    await voiceShot(host, "room-join-voice", room);

    // The click: moved by the bot, no Discord tab, "In voice".
    let tabs = 0;
    host.context().on("page", () => (tabs += 1));
    await join.click();
    await expect.poll(() => standIn.voice.get(me.id)).toBe(table.id);
    await expect(room.getByRole("link", { name: "In Voice", exact: true })).toBeVisible();
    await expect(room.getByText("You're in the voice chat for Rude's Table.")).toBeVisible();
    // still: no Discord tab opens; the page's own fall-back to one comes within this time
    await host.waitForTimeout(2_500);
    expect(tabs).toBe(0);
    expect(host.url()).toMatch(/\/play$/);
    await voiceShot(host, "room-in-voice", room);

    // Leaving (the host's way out is Close room): back in Lobby at once, not a minute later.
    const left = Date.now();
    await room.getByRole("button", { name: "Close Room" }).click();
    await expect.poll(() => standIn.voice.get(me.id), { timeout: 20_000 }).toBe(lobby.id);
    expect(Date.now() - left).toBeLessThan(20_000);
  } finally {
    standIn.join(me.id, me.name, null);
    await unlinkDiscord(host).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
  }
});

test("Voice Chat lists who is in voice, and Join voice opens the table's channel from the room and the game", async ({
  browser,
}) => {
  test.skip(!pkg, "no deck package available");
  const standIn = discord!;
  const host = await (await browser.newContext()).newPage();
  const guest = await (await browser.newContext()).newPage();
  // Spec 0156 -- the guest links their Discord; the host does not.
  const guestMe = { id: "300000000000000091", name: "pat_d" };
  try {
    await noRealDiscord(host.context());
    await noRealDiscord(guest.context());
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    await unlinkDiscord(guest);
    await saveClientSecret(host, standIn);
    await linkDiscord(guest, standIn, guestMe);

    // The server finds the stand-in on its own (it tries again every few
    // seconds while Discord is unreachable), makes Proxic Tables and Lobby,
    // and every lobby page gets the box.
    await host.goto("/play");
    const box = host.locator("section.pa-voice");
    await expect(box).toBeVisible({ timeout: 120_000 });
    await expect(box.getByText("No players connected.")).toBeVisible({
      timeout: 90_000,
    });
    await expect(box.getByText("empty")).toBeVisible();
    const lobby = standIn.named("Lobby")[0]!;
    const tables = standIn.named("Proxic Tables")[0]!;
    expect(lobby.parent_id).toBeNull();
    await voiceShot(host, "lobby-voice-empty", box);

    // The box sits above Chat, and Chat still has the rest of the column.
    const chat = host.locator("section.pa-chat");
    const [boxAt, chatAt] = [await box.boundingBox(), await chat.boundingBox()];
    expect(boxAt!.y + boxAt!.height).toBeLessThanOrEqual(chatAt!.y);
    expect(chatAt!.height).toBeGreaterThan(240);

    // Spec 0157 -- the headset badge before the title, the button's words with no icon, on one line.
    await expect(box.locator("h2 > .pa-title-badge-voice svg")).toBeVisible();
    const lobbyJoin = box.getByRole("link", { name: /Join Lobby Voice Chat/ });
    await expect(lobbyJoin.locator("svg")).toHaveCount(0);
    await expect(lobbyJoin.locator(".pa-voice-join-sub")).toHaveText("Opens in Discord");
    await expectOneLine(lobbyJoin.locator(".pa-voice-join-title"));
    await expect(
      host.locator("section.pa-chat").locator("h2 > .pa-title-badge-chat"),
    ).toBeVisible();

    // The big button opens the Lobby channel in Discord.
    expect(await opens(host, box.getByRole("link", { name: /Join Lobby Voice Chat/ }))).toBe(
      `https://discord.com/channels/${GUILD}/${lobby.id}`,
    );

    // A player new to the server is offered the invitation into it.
    await expect(box.getByRole("link", { name: "Join the Proxic Discord Server" })).toHaveAttribute(
      "href",
      "https://discord.gg/stand-in",
    );

    // Three people come into Lobby voice: listed, live, with their pictures.
    for (let i = 0; i < 3; i++) standIn.join(person(i + 1), NAMES[i]!, lobby.id);
    await expect(box.getByText("3 in voice")).toBeVisible({ timeout: 15_000 });
    await expect(box.getByRole("listitem")).toHaveText(NAMES.slice(0, 3));
    const face = box.getByRole("listitem").first().locator("img");
    await expect(face).toHaveAttribute("width", "40");
    await expect
      .poll(() => face.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await voiceShot(host, "lobby-voice-3", box);

    // Eleven: three listed and the faces strip; opened, all eleven, scrolling in the box.
    for (let i = 3; i < 11; i++) standIn.join(person(i + 1), NAMES[i]!, lobby.id);
    await expect(box.getByText("11 in voice")).toBeVisible({ timeout: 15_000 });
    await expect(box.getByRole("listitem")).toHaveCount(3);
    const strip = box.getByRole("button", { name: "See All 11" });
    await expect(strip).toHaveText("See All 11");
    await voiceShot(host, "lobby-voice-11-folded", box);
    await strip.click();
    await expect(box.getByRole("listitem")).toHaveCount(11);
    const list = box.locator(".pa-voice-list-open");
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    expect((await chat.boundingBox())!.height).toBeGreaterThan(240);
    await voiceShot(host, "lobby-voice-11-open", box);
    // In a browser window (1920x947, UI-006) Chat still fits: the list gives way.
    const tall = (await chat.boundingBox())!.height;
    await host.setViewportSize({ width: 1920, height: 947 });
    await expect.poll(async () => (await chat.boundingBox())!.height).not.toBe(tall);
    const fitted = (await chat.boundingBox())!;
    expect(fitted.y + fitted.height).toBeLessThanOrEqual(947);
    expect(fitted.height).toBeGreaterThanOrEqual(239);
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await voiceShot(host, "lobby-voice-11-open-947", box);
    await host.setViewportSize({ width: 1920, height: 1080 });
    await box.getByRole("button", { name: "Show Fewer" }).click();
    await expect(box.getByRole("listitem")).toHaveCount(3);
    // Somebody leaves: gone from the list at once.
    standIn.join(person(11), NAMES[10]!, null);
    await expect(box.getByText("10 in voice")).toBeVisible({ timeout: 15_000 });

    // A game. Its room gets a channel of its own, under Proxic Tables.
    const deckName = await sharedDeck(host, guest, pkg!);
    // luck: voice channels only; whoseTurn() works for either seat
    await startAMatch(host, guest, deckName);
    await whoseTurn(host, guest);
    await expect
      .poll(() => [...standIn.channels.values()].filter((c) => c.parent_id === tables.id).length)
      .toBe(1);
    const table = [...standIn.channels.values()].find((c) => c.parent_id === tables.id)!;
    const tableUrl = `https://discord.com/channels/${GUILD}/${table.id}`;

    // The game menu's Join voice opens it.
    const menu = matchPanel(host);
    await gameMenu(menu).click();
    const join = menu.getByRole("link", { name: /Join Voice/ });
    await expect(join).toBeVisible({ timeout: 15_000 });
    await voiceShot(host, "game-menu-join-voice");
    expect(await opens(host, join)).toBe(tableUrl);

    // Spec 0156 -- the guest, linked and in Lobby voice: the menu's Join voice
    // moves them into the table's channel, with no Discord window.
    standIn.join(guestMe.id, guestMe.name, lobby.id);
    const guestMenu = matchPanel(guest);
    await gameMenu(guestMenu).click();
    const guestJoin = guestMenu.getByRole("link", { name: /Join Voice/ });
    await expect(guestJoin).toHaveAttribute("data-voice", "move", { timeout: 15_000 });
    let guestTabs = 0;
    guest.context().on("page", () => (guestTabs += 1));
    await guestJoin.click();
    await expect.poll(() => standIn.voice.get(guestMe.id)).toBe(table.id);
    await gameMenu(guestMenu).click();
    await expect(guestMenu.getByRole("link", { name: /In voice/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(guestMenu.getByText("You're in the voice chat for your table.")).toBeVisible();
    await voiceShot(guest, "game-menu-in-voice");
    await gameMenu(guestMenu).click();
    expect(guestTabs).toBe(0);

    // Spec 0157 -- the game in Games Being Played, its JOIN ROOM VOICE CHAT on one line.
    // Seen by a third player in the Lobby (your own game is not listed there for you).
    const viewer = extraPlayers[0]!;
    const lobbyTab = await (await browser.newContext()).newPage();
    await noRealDiscord(lobbyTab.context());
    await signInAs(lobbyTab, viewer.name, viewer.password);
    if (new URL(lobbyTab.url()).pathname !== "/play") await lobbyTab.goto("/play");
    const gameRow = lobbyTab
      .locator(".pa-game-row")
      .filter({ has: lobbyTab.getByRole("link", { name: "Join Room Voice Chat", exact: true }) });
    await expect(gameRow).toHaveCount(1, { timeout: 60_000 });
    const gameJoin = gameRow.getByRole("link", { name: "Join Room Voice Chat", exact: true });
    await expect(gameJoin).toHaveText("Join Room Voice Chat");
    expect(await opens(lobbyTab, gameJoin)).toBe(tableUrl);
    await expectOneLine(gameJoin);
    await voiceShot(lobbyTab, "games-being-played-join-voice", gameRow);
    await lobbyTab.context().close();

    // The game ends; the room stays open, and so does its channel.
    await gameMenu(guestMenu).click();
    await guestMenu.getByRole("button", { name: "Abandon Game" }).click();
    await guestMenu.getByRole("button", { name: "End the Game" }).click();
    await host.goto("/play");
    const mine = host.locator(".pa-room-mine");
    const roomJoin = mine.getByRole("link", { name: "Join Room Voice Chat", exact: true });
    await expect(roomJoin).toBeVisible({ timeout: 60_000 });
    expect(await roomJoin.getAttribute("href")).toBe(tableUrl);
    // Spec 0157 -- on one line, beside the room's name and status, not wrapped below them.
    await expect(roomJoin).toHaveText("Join Room Voice Chat");
    await expectOneLine(roomJoin);
    const [titleAt, joinAt] = [
      await mine.locator(".pa-room-title").boundingBox(),
      await roomJoin.boundingBox(),
    ];
    expect(joinAt!.y).toBeLessThan(titleAt!.y + titleAt!.height);
    await voiceShot(host, "your-room-join-voice");

    // The guest leaves; the room is in their Open Rooms, with Join voice too.
    await guest.goto("/play");
    await guest.getByRole("button", { name: "Leave Seat" }).click();
    // Spec 0156 -- the linked guest left their seat: back in Lobby voice at once.
    await expect.poll(() => standIn.voice.get(guestMe.id), { timeout: 20_000 }).toBe(lobby.id);
    standIn.join(guestMe.id, guestMe.name, null);
    const card = guest
      .locator(".pa-room-card")
      .filter({ has: guest.getByRole("link", { name: "Join Room Voice Chat", exact: true }) });
    await expect(card).toHaveCount(1, { timeout: 30_000 });
    const cardJoin = card.getByRole("link", { name: "Join Room Voice Chat", exact: true });
    expect(await opens(guest, cardJoin)).toBe(tableUrl);
    await expectOneLine(cardJoin);
    expect([...standIn.channels.values()].filter((c) => c.parent_id === tables.id)).toHaveLength(1);
    await voiceShot(guest, "open-rooms-join-voice");

    // The live list goes: the box says so, and its button still works.
    standIn.gatewayDown = true;
    standIn.dropGateway();
    await expect(box.getByText("Voice list unavailable")).toBeVisible({ timeout: 30_000 });
    await expect(box.getByRole("listitem")).toHaveCount(0);
    expect(await opens(host, box.getByRole("link", { name: /Join Lobby Voice Chat/ }))).toBe(
      `https://discord.com/channels/${GUILD}/${lobby.id}`,
    );
    await voiceShot(host, "lobby-voice-unavailable", box);
    // Last, as a prompt could hold later clicks: no Discord app here, so the browser tab.
    await appFallsBack(
      host,
      box.getByRole("link", { name: /Join Lobby Voice Chat/ }),
      `https://discord.com/channels/${GUILD}/${lobby.id}`,
    );
    standIn.gatewayDown = false;
  } finally {
    standIn.join(guestMe.id, guestMe.name, null);
    await unlinkDiscord(guest).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
