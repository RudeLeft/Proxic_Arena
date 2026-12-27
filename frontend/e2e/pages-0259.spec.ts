// Spec 0259 (Canvas 57, Decision 125) -- the pages, in a real browser, by what
// a player sees and does: the Account badges as one Tab stop (item 1),
// signed out while Deck Depot is open (item 5), a bad watch link (item 6), the
// deck check marked in Deck Depot (item 9), "turn 41" kept whole at 150%
// (item 10) and the "could not be reached" notice going on reconnect (item
// 11). The header (item 4) and the room name (item 7) are in
// pages-0259-browsers.spec.ts, which Firefox runs too; the header during a
// game (item 3) in match-header-0259.spec.ts.
//
// Item 9 renames two of RudeLeft's interaction-deck lines to cards the engine
// doesn't know (psql in the stack's database, as match-wording-pages does,
// so PROXIC_E2E_CONTAINER is needed) and puts them back afterwards.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import {
  deckRow,
  uploadPackage,
  noticeCard,
  section,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";
import {
  chooseDeck,
  clearEverything,
  expectReady,
  inviteIn,
  openRoom,
  realClick,
  seatOf,
  sharedDeck,
} from "./match-helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

/** psql in the stack's database container. */
function sql(statement: string): string {
  const db = container!.replace("arena-server", "postgres");
  return execFileSync(
    "docker",
    ["exec", db, "sh", "-c", `psql -U "$POSTGRES_USER" -d proxic -Atc "${statement}"`],
    { encoding: "utf-8" },
  ).trim();
}

/** The element that has the keyboard, described by what it shows. */
const focused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return {
      id: el?.id ?? "",
      type: (el as HTMLInputElement | null)?.type ?? "",
      badge: el?.dataset["badge"] ?? "",
      text: (el?.textContent ?? "").trim().slice(0, 60),
    };
  });

test("item 1: Account's 25 badges are one Tab stop; the arrow keys step through their notes", async ({
  page,
}) => {
  await signIn(page);
  const me = (
    (await (await page.request.get("/api/auth/me")).json()) as { user: { userId: string } }
  ).user.userId;
  // 25 of the Hall's badges (not the Belt or Season Champion, which the
  // season's own facts carry).
  const keys = [
    "flawless",
    "nemesis",
    "iron-wall",
    "against-the-odds",
    "back-from-the-brink",
    "perfect-season",
    "grand-slam",
    "dynasty",
    "clean-sweep",
    "infinite",
    "speed-demon",
    "giant-slayer",
    "loyal",
    "library-burner",
    "haymaker",
    "spellslinger",
    "deck-master",
    "alternate-ending",
    "by-a-thread",
    "pacifist",
    "board-wipe",
    "mana-screwed",
    "on-fire",
    "podium",
    "upset",
  ];
  // The Hall's real answer, with this player holding 25 badges.
  await page.route("**/api/hall", async (route) => {
    const response = await route.fetch();
    const hall = (await response.json()) as {
      board: { userId: string; badges: { key: string }[] }[];
      badges?: { key: string; holders: { userId: string; at: string }[] }[];
    };
    const row = hall.board.find((r) => r.userId === me);
    if (row) row.badges = keys.map((key) => ({ key }));
    else
      hall.badges = keys.map((key) => ({
        key,
        holders: [{ userId: me, at: "2026-12-01T00:00:00Z" }],
      }));
    await route.fulfill({ response, json: hall });
  });
  await page.goto("/account");
  const wall = page.locator(".pa-season-badges .pa-hp-chip");
  await expect(wall).toHaveCount(25);

  // Tab from the top of the page until the badges have the keyboard.
  let presses = 0;
  while (!(await focused(page)).badge && presses < 80) {
    await page.keyboard.press("Tab");
    presses += 1;
  }
  const first = await focused(page);
  expect(first.badge, "Tab reaches the badges").not.toBe("");
  const notes = page.locator(".pa-season-badges .pa-hp-chip-tip");
  await expect(notes.nth(0)).toBeVisible();

  // One more Tab leaves the wall for the next control on the page, the
  // Sounds switch under it (the spec's gate said the Email box, which comes
  // one stop later, at the top of the right column), never the second badge.
  await page.keyboard.press("Tab");
  const after = await focused(page);
  expect(after.badge).toBe("");
  expect(after.type).toBe("checkbox");
  await page.keyboard.press("Tab");
  expect((await focused(page)).id).toBe("account-email");

  // Back on the wall, the right arrow shows the second badge's note.
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  expect((await focused(page)).badge).toBe(first.badge);
  await page.keyboard.press("ArrowRight");
  const second = await focused(page);
  expect(second.badge).not.toBe(first.badge);
  await expect(notes.nth(1)).toBeVisible();
  await expect(notes.nth(0)).toBeHidden();
});

test("item 5: signed out while Deck Depot is open, a click on a deck says so, and Sign In comes back to Deck Depot", async ({
  page,
}) => {
  test.skip(!container, "PROXIC_E2E_CONTAINER not set: the session is ended in the database");
  await signInAs(page, secondUser, secondPassword);
  // A deck of Pat's own to click: on CI's shards no earlier test may have left one. On a
  // reused local stack an earlier run already gave Pat this package: the server refuses it
  // again (409, "You already have this deck"), and that deck, by its id, is the one to click.
  let name = `Item 5 deck ${Date.now()}`;
  const upload = await uploadPackage(
    page,
    join(process.cwd(), "..", "Test Deck", "menace-prevention-deck.zip"),
    name,
  );
  if (upload.status() === 409) {
    const existing = ((await upload.json()) as { problems: string[] }).problems[0];
    const mine = (
      (await (await page.request.get("/api/decks")).json()) as {
        mine: { deckId: string; displayName: string }[];
      }
    ).mine;
    name = mine.find((deck) => deck.deckId === existing)!.displayName;
  } else expect(upload.status(), await upload.text()).toBe(201);
  await page.goto("/decks");
  const deck = deckRow(page, name);
  await expect(deck.first()).toBeVisible();
  // Ended elsewhere: every session of this account goes.
  sql(
    `DELETE FROM user_session WHERE user_id = (SELECT user_id FROM app_user WHERE display_name = '${secondUser}')`,
  );
  await deck.first().click();
  await expect(page.getByText("Your session ended. Please sign in again.")).toBeVisible();
  await expect(page.getByText("That Deck Could Not Be Opened")).toHaveCount(0);
  await page.getByLabel("Email").fill(`${secondUser.toLowerCase()}@proxic.test`);
  await page.getByLabel("Password", { exact: true }).fill(secondPassword);
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(page).toHaveURL(/\/decks$/);
  await expect(page.getByRole("heading", { name: "Deck Depot" })).toBeVisible();
});

test("item 6: a watch link that names no game says so, and Back to Lobby opens the Lobby", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/watch/nope");
  await expect(page.getByRole("heading", { name: "That Game Wasn't Found" })).toBeVisible({
    timeout: 5_000,
  });
  await page.getByRole("button", { name: "Back to Lobby" }).click();
  await expect(page).toHaveURL(/\/play$/);
});

test("item 9: the deck check's red card and button, and the marks in Deck Depot", async ({
  browser,
}) => {
  test.skip(!container, "PROXIC_E2E_CONTAINER not set: the unknown cards are put in the database");
  test.setTimeout(300_000);
  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  // RudeLeft's two decks, both shared with Pat: Pat plays the playable one.
  const decks = join(process.cwd(), "..", "Test Deck");
  await sharedDeck(host, guest, join(decks, "interaction-deck.zip"));
  const playable = await sharedDeck(host, guest, join(decks, "menace-prevention-deck.zip"));

  const deckId = sql(
    `SELECT d.deck_id FROM imported_deck d JOIN app_user u ON u.user_id = d.owner_user_id ` +
      `WHERE u.display_name = '${testUser}' AND d.display_name = 'interaction-deck'`,
  );
  const unknown = { "Hill Giant": "Mistyped Giant", "Gray Ogre": "Mistyped Ogre" };
  const rename = (from: string, to: string) =>
    sql(
      `UPDATE deck_entry SET card_name = '${to}' WHERE deck_id = '${deckId}' AND card_name = '${from}'`,
    );
  try {
    for (const [real, wrong] of Object.entries(unknown)) rename(real, wrong);
    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    await chooseDeck(host, "interaction-deck");
    await chooseDeck(guest, playable, testUser);
    for (const [page, who, others] of [
      [host, testUser, [] as string[]],
      [guest, secondUser, [testUser]],
    ] as const) {
      for (const other of others) await expectReady(seatOf(page, other));
      expect(await realClick(page, page.getByRole("button", { name: "I'm Ready" }))).toBe(true);
      await expectReady(seatOf(page, who));
    }
    const start = host.getByRole("button", { name: "Start Game" });
    await expect(start).toBeEnabled();
    expect(await realClick(host, start)).toBe(true);

    const card = host.locator('[data-notice="setup"]');
    await expect(card).toBeVisible({ timeout: 120_000 });
    await expect(card).toContainText("Your Deck Needs Attention");
    await expect(card).toContainText(
      "Some cards in this deck can't be played yet. They're marked in Deck Depot.",
    );
    await expect(card).not.toContainText("Mistyped");
    await card.getByRole("button", { name: "Open in Deck Depot" }).click();

    await expect(host).toHaveURL(new RegExp(`/decks\\?deck=${deckId}$`));
    await expect(host.getByRole("heading", { name: "interaction-deck" })).toBeVisible();
    await expect(
      host.getByText("Can't be played yet: Mistyped Ogre and Mistyped Giant"),
    ).toBeVisible();
    const tagged = host.locator(".pa-card", { has: host.getByText("Not playable yet") });
    await expect(tagged).toHaveCount(2);
    // Spec 0265: the words end each card's name line, under its picture.
    await expect(tagged.locator("figcaption")).toHaveText([
      /^Mistyped Ogre\s*Not playable yet$/i,
      /^Mistyped Giant\s*Not playable yet$/i,
    ]);
    await host.screenshot({ path: join(SHOTS, "0265-deck-depot-not-playable.png") });
    for (const size of ["Small", "Medium", "Large"]) {
      await host.getByRole("button", { name: size, exact: true }).click();
      await expect(host.getByText("Not playable yet").first()).toBeVisible();
    }

    // The guest's deck, checked by the same Start, is playable: neither.
    await section(host, "My Decks")
      .locator(".pa-deck-row")
      .filter({ hasText: playable })
      .first()
      .click();
    await expect(host.getByRole("heading", { name: playable })).toBeVisible();
    await expect(host.getByText(/Can't be played yet/i)).toHaveCount(0);
    await expect(host.getByText("Not playable yet")).toHaveCount(0);
  } finally {
    for (const [real, wrong] of Object.entries(unknown)) rename(wrong, real);
    sql(`UPDATE deck_entry SET not_playable = false WHERE deck_id = '${deckId}'`);
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
  }
});

test("item 10: at 150% the latest games keep 'turn' and its number on one line", async ({
  browser,
}) => {
  test.skip(
    !container,
    "PROXIC_E2E_CONTAINER not set: the players' ids are read from the database",
  );
  const idOf = (name: string) => sql(`SELECT user_id FROM app_user WHERE display_name = '${name}'`);
  const [rude, pat] = [idOf(testUser), idOf(secondUser)];
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1.5,
  });
  const page = await context.newPage();
  // The latest games as the deep dive saw them wrap ("RudeLeft beat Pat on
  // turn / 41"): the server's STANDINGS, with these three results.
  await page.routeWebSocket(/\/ws\/user/, (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => {
      const text = typeof message === "string" ? message : message.toString();
      const body = JSON.parse(text) as Record<string, unknown>;
      if (body["type"] === "STANDINGS") {
        body["results"] = [
          { winner: rude, loser: pat, turn: 41, draw: false, conceded: false },
          { winner: pat, loser: rude, turn: 141, draw: false, conceded: true },
          { winner: rude, loser: pat, turn: 9, draw: true, conceded: false },
        ];
        socket.send(JSON.stringify(body));
      } else socket.send(text);
    });
  });
  try {
    await signIn(page);
    await page.goto("/play");
    const results = page.locator(".pa-around-result");
    await expect(results).toHaveCount(3);
    const parted = await results.evaluateAll((items) =>
      items.flatMap((item) => {
        const walker = document.createTreeWalker(item, NodeFilter.SHOW_TEXT);
        const out: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const text = node.textContent ?? "";
          const found = /turn\s\d+/.exec(text);
          if (!found) continue;
          const range = document.createRange();
          range.setStart(node, found.index);
          range.setEnd(node, found.index + found[0].length);
          const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
          if (lines.size > 1) out.push(item.textContent ?? "");
        }
        return out;
      }),
    );
    expect(parted, "a result with 'turn' and its number on two lines").toEqual([]);
  } finally {
    await context.close();
  }
});

test("item 11: 'The server could not be reached' goes once the connection is back", async ({
  page,
}) => {
  let cut = false;
  const open: { close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/\/ws\/user/, (socket) => {
    if (cut) {
      void socket.close();
      return;
    }
    const server = socket.connectToServer();
    open.push({
      close: async () => {
        await server.close();
        await socket.close();
      },
    });
  });
  await signIn(page);
  await clearEverything(page);
  await page.goto("/play");
  await expect(page.getByRole("button", { name: "Open a Room" })).toBeEnabled();

  // The connection drops, and a click is made while it is down.
  cut = true;
  for (const socket of open) await socket.close();
  await page.route("**/api/rooms", (route) => route.abort());
  await expect(page.locator('[data-notice="reconnecting"]')).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Open a Room" }).click();
  const unreachable = noticeCard(page, "The server could not be reached.");
  await expect(unreachable).toBeVisible();

  // Back: once Reconnecting ends, the notice has gone too.
  await page.unroute("**/api/rooms");
  cut = false;
  await expect(page.locator('[data-notice="reconnecting"]')).toHaveCount(0, { timeout: 40_000 });
  await expect(unreachable).toHaveCount(0);
});
