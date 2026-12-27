// Spec 0050 — one look for every notice (F-0050-C, D, F, G, J).
//
// Invitations, requests and their endings through two real players are in
// lobby.spec. These prove the stack itself: news fades after 8 s and waits
// while it is pointed at; past three, the waiting ones are named on one line
// ("Waiting: ...", spec 0257); and in a game
// the game's own grey messages are gone (spec 0124), and a dropped
// connection is the blue card. The news here
// is the server's own message, said again by the test (routeWebSocket),
// so no other player is needed to decline anything.

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { noticeCard, secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/testing/test-boards";

/** The lobby socket, with a way to say things to the page as the server. */
async function lobbySocket(page: Page): Promise<() => WebSocketRoute | null> {
  let client: WebSocketRoute | null = null;
  await page.routeWebSocket("**/ws/user", (ws) => {
    client = ws;
    const server = ws.connectToServer();
    server.onMessage((message) => ws.send(message));
    ws.onMessage((message) => server.send(message));
  });
  return () => client;
}

function declined(name: string): string {
  return JSON.stringify({
    type: "INVITATION_ENDED",
    reason: "DECLINED",
    direction: "FROM_YOU",
    other: { userId: `id-${name}`, displayName: name },
  });
}

test("news fades after 8 s, waits while pointed at, and past three the waiting ones are named", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const socket = await lobbySocket(page);
  await signIn(page);
  // By the link, not a reload: the socket the test holds stays the page's.
  await page.getByRole("link", { name: "Deck Depot" }).click();
  await expect(page.locator(".pa-connection").filter({ hasText: "Connected" })).toBeVisible();
  await expect.poll(() => socket() !== null).toBe(true);
  const stack = page.locator(".pa-notes");

  // Four at once: the newest three, then the waiting one named.
  for (const name of ["Ash", "Bea", "Cal", "Dee"]) socket()!.send(declined(name));
  await expect(stack.locator("[data-notice]")).toHaveCount(3);
  await expect(stack.locator("[data-notice]").first()).toContainText(
    "Dee declined your invitation",
  );
  await expect(stack.locator(".pa-notes-more")).toHaveText("Waiting: Ash declined your invitation");
  // Pointed at from here (P11 test sweep, habit 1): the cards fade 8 s after
  // they came, and the picture and the close below took part of those 8 s
  // before the pointer arrived on a slow runner. The pointer stays on the
  // stack through the close (its button is in the stack).
  await stack.hover();
  await page.waitForTimeout(400); // past the slide-in
  await page.screenshot({ path: "test-results/seen/notices-stack.png" });

  // Closing the top one brings the waiting one up.
  await noticeCard(page, "Dee declined").locator(".pa-note-close").click();
  await expect(noticeCard(page, "Ash declined")).toBeVisible();
  await expect(stack.getByText(/^Waiting:/)).toHaveCount(0);

  // Pointed at, nothing fades.
  await stack.hover();
  await page.waitForTimeout(9_000);
  await expect(stack.locator("[data-notice]")).toHaveCount(3);

  // Let go: gone within the 8 s (less what had already run).
  await page.mouse.move(10, 600);
  await expect(stack.locator("[data-notice]")).toHaveCount(0, { timeout: 10_000 });
});

test("in a game, the game says nothing at the top right (spec 0124); a dropped connection is the blue card", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  // The guest's game socket: its last snapshot, and a way to drop it.
  let client: WebSocketRoute | null = null;
  let last = "";
  const whole = new WholeBoards();
  let dropped = false;
  await guest.routeWebSocket("**/ws/matches/**", (ws) => {
    if (dropped) {
      void ws.close({ code: 1011 });
      return;
    }
    client = ws;
    const server = ws.connectToServer();
    server.onMessage((message) => {
      // P11-D3: kept whole, so the board made from it below is a whole board.
      // P11-D4: a delta too; the page is handed the whole board (it takes one
      // at any time), so the board this test sends meets no later delta.
      if (typeof message === "string" && /"MATCH_(SNAPSHOT|DELTA)"/.test(message)) {
        last = whole.take(message);
        ws.send(last);
        return;
      }
      ws.send(message);
    });
    ws.onMessage((message) => server.send(message));
  });

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    // luck: notices and a dropped socket only; no card is played
    await startAMatch(host, guest, deck);
    await expect.poll(() => last !== "").toBe(true);

    // Spec 0124 (owner Q4 "Remove both"): the game's own grey "GAME" notice
    // is gone. A board carrying a notice (as an older worker sent them) shows
    // nothing at the top right.
    const said = JSON.parse(last) as { state: { notices?: string[]; noticesTotal?: number } };
    said.state.notices = [...(said.state.notices ?? []), "RudeLeft flipped a coin: heads."];
    said.state.noticesTotal = (said.state.noticesTotal ?? 0) + 1;
    (client as WebSocketRoute | null)?.send(JSON.stringify(said));
    await guest.waitForTimeout(1500);
    await expect(noticeCard(guest, "RudeLeft flipped a coin: heads")).toHaveCount(0);
    await expect(guest.locator("[data-notice]")).toHaveCount(0);

    // A dropped connection: the blue card, gone once it is back.
    dropped = true;
    await (client as WebSocketRoute | null)?.close({ code: 1011 });
    const reconnecting = noticeCard(guest, "Reconnecting to the game");
    await expect(reconnecting).toBeVisible();
    await guest.screenshot({ path: "test-results/seen/notices-game-reconnecting.png" });
    dropped = false;
    await expect(reconnecting).toHaveCount(0, { timeout: 30_000 });
  } finally {
    await clearEverything(host).catch(() => {});
    await clearEverything(guest).catch(() => {});
    await hostContext.close();
    await guestContext.close();
  }
});
