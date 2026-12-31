// A Commander game for 4 by real clicks: the host makes the room bigger, a
// friend sits down and the computer takes the other 2 seats, and it starts.

import { test, expect } from "@playwright/test";
import {
  clearDecks,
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
  expectReady,
  gameRunning,
  inviteIn,
  markReady,
  openRoom,
  seatOf,
  settlePregame,
  yourRoom,
} from "./match-helpers";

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
    await clearDecks(host, testUser);
    await clearDecks(guest, secondUser);
    await depotDeck(host, testUser, MINE, [
      [1, KRENKO, true],
      [99, "Mountain"],
    ]);
    await depotDeck(guest, secondUser, THEIRS, [
      [1, TYMNA, true],
      [1, THRASIOS, true],
      [98, "Island"],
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
    await host.screenshot({ path: "test-results/seen/commander-four-table.png" });
    await host.getByRole("button", { name: /^Chat & Log/ }).click();
    await expect(async () => clearOfGoldEdge(host, "the chat")).toPass({ timeout: 20_000 });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
