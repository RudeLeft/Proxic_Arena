// A Commander game for 2 players, by real clicks: the room plays Commander and
// offers only Commander decks, each plate has its commander's box, a click on
// the box casts it, one that dies is asked for its place and costs 2 more, and
// its combat damage is counted on its box.
//
// The decks are made in the stack's database: a stack without a card list gets
// these few cards, a stack with one uses its own.

import { test, expect, type Page } from "@playwright/test";
import {
  addPrinting,
  closeCardList,
  container,
  newSearchFile,
  openCardList,
  q,
  sql,
  userId,
} from "./stack-database";
import {
  csrfOf,
  uploadPackage,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";
import {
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
import { choosableOn, ciFixture, lit, onBoard, resolveNow, stackCount } from "./game-kit";

const MARK = "Commander spec";
const KRENKO = "Krenko, Mob Boss";
const TYMNA = "Tymna the Weaver";
const THRASIOS = "Thrasios, Triton Hero";
const MINE = "Commander spec: Krenko";
const THEIRS = "Commander spec: Partners";

const LEGEND = "Legendary Creature — ";
const CARDS = [
  { name: KRENKO, set: "ddt", number: "952", type: `${LEGEND}Goblin Warrior`, colors: 8 },
  {
    name: TYMNA,
    set: "c16",
    number: "948",
    type: `${LEGEND}Human Cleric`,
    colors: 5,
    text: "Partner",
  },
  {
    name: THRASIOS,
    set: "c16",
    number: "946",
    type: `${LEGEND}Merfolk`,
    colors: 18,
    text: "Partner",
  },
  { name: "Lightning Bolt", set: "m10", number: "946", type: "Instant", colors: 8 },
  { name: "Mountain", set: "m10", number: "942", type: "Basic Land — Mountain", colors: 8 },
  { name: "Island", set: "m10", number: "934", type: "Basic Land — Island", colors: 2 },
];
const printingOf = (name: string) => {
  const { set, number } = CARDS.find((c) => c.name === name)!;
  return { setCode: set, collectorNumber: number };
};

/** A Commander deck in [name]'s Deck Depot, put there from the Deck Builder. */
async function depotDeck(
  page: Page,
  owner: string,
  name: string,
  cards: [number, string, boolean?][],
) {
  const headers = { "X-CSRF-Token": await csrfOf(page) };
  const id = sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) ` +
      `VALUES (gen_random_uuid(), '${userId(owner)}', ${q(name)}) RETURNING working_deck_id`,
  ).split("\n")[0]!;
  const lines = cards.map(([quantity, cardName, commander]) => ({
    ...{ quantity, cardName, commander: commander ?? false, ...printingOf(cardName) },
  }));
  const saved = await page.request.put(`/api/working-decks/${id}/lines`, {
    headers,
    data: { revision: 1, lines },
  });
  expect(saved.status(), await saved.text()).toBe(200);
  const put = await page.request.post(`/api/working-decks/${id}/put`, {
    headers,
    data: { update: false, displayName: name },
  });
  expect(put.ok(), await put.text()).toBe(true);
}

async function clearDecks(page: Page, owner: string) {
  const mine = `owner_user_id = '${userId(owner)}' AND display_name LIKE '${MARK}%'`;
  sql(`DELETE FROM working_deck WHERE ${mine}`);
  const headers = { "X-CSRF-Token": await csrfOf(page) };
  for (const deck of sql(`SELECT deck_id FROM imported_deck WHERE ${mine}`).split("\n"))
    if (deck)
      expect((await page.request.delete(`/api/decks/${deck}`, { headers })).ok()).toBe(true);
}

const box = (page: Page, side: "viewer" | "opponent") =>
  matchPanel(page).locator(`.gs-seat-${side} .gs-command`);

test.skip(!container, "needs the stack's database (PROXIC_E2E_CONTAINER)");

// Each card's own printing, numbered past its set's last card, wearing a picture of the CI deck.
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage();
  await signIn(page);
  // 409: they have it already.
  expect([201, 409]).toContain((await uploadPackage(page, ciFixture)).status());
  await page.close();
  openCardList();
  for (const { text = "", ...card } of CARDS)
    addPrinting({ ...card, text, artist: MARK, stats: ["1", "1"] });
  sql(
    `UPDATE card_printing SET legalities = '{"commander":"legal"}', image_status = 'highres_scan' WHERE artist = '${MARK}'`,
  );
  sql(
    `INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by) ` +
      `SELECT p.id, 0, (SELECT art_sha256 FROM deck_entry WHERE art_sha256 IS NOT NULL AND card_name = 'Mountain' LIMIT 1), ` +
      `p.image_png, 32, now(), 'FILL' FROM card_printing p WHERE p.artist = '${MARK}'`,
  );
  newSearchFile();
});

test.afterAll(() => {
  const ours = `artist = '${MARK}'`;
  sql(`DELETE FROM card_picture WHERE printing_id IN (SELECT id FROM card_printing WHERE ${ours})`);
  sql(`DELETE FROM card_printing WHERE ${ours}`);
  closeCardList();
});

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
    await clearDecks(host, testUser);
    await clearDecks(guest, secondUser);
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
        // Krenko at Pat's life total, then the attack; no attack while it can't.
        const able = choosableOn(host, "viewer", krenko);
        if (did.casts < 2 || (await able.count()) === 0) {
          await passCombat(host);
          continue;
        }
        await realClick(host, able.first());
        await realClick(host, host.locator('.gs-seat-opponent .gs-life[data-choosable="true"]'));
        const attack = matchPanel(host).locator("button.gs-act-combat:not([disabled])");
        await expect(attack).toContainText("Attack with");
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
    await clearDecks(host, testUser);
    await clearDecks(guest, secondUser);
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});

/** "Where does Krenko go?": to the command zone. */
async function answerPlace(page: Page, did: { asked: string }): Promise<boolean> {
  const button = page.getByRole("button", { name: "Command Zone", exact: true });
  if ((await button.count()) === 0) return false;
  did.asked = await page.locator(".gs-win", { has: button }).innerText();
  await page.screenshot({ path: "test-results/seen/commander-where.png" });
  await clickNow(button);
  return true;
}
