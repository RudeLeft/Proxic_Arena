// The owner's choice: working decks, autosave and
// Put in Deck Depot, by real clicks on the Deck Builder and Deck Depot, as the
// administrator RudeLeft (and Pat, a player, who shares a deck).
//
// A local stack holds no card list (PROXIC_CARD_LIST_HOURS=0), so this file
// puts five printings in it for the run -- the five basic lands of the CI
// deck, each wearing that deck's own picture, as the picture copy records a
// copied one -- a made-up land with no picture, and some finished games for
// the record (a stack with the full card list keeps it; these go beside it); psql in the stack's
// database (PROXIC_E2E_CONTAINER), as pages-keyboard does. All of it is taken out
// afterwards. Screenshots go to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { ciFixture, shooter } from "./game-kit";
import {
  csrfOf,
  secondPassword,
  secondUser,
  shareOpenDeckWith,
  signIn,
  signInAs,
  testUser,
  uploadPackage,
  openNewDeck,
} from "./helpers";
import {
  addPrinting,
  closeCardList,
  container,
  newSearchFile,
  openCardList,
  sql,
  userId,
} from "./stack-database";

const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0272";
const LANDS = ["Mountain", "Island", "Forest", "Swamp", "Plains"];

test.describe.configure({ mode: "serial" });
test.skip(!container, "needs PROXIC_E2E_CONTAINER (psql in the stack's database)");

/** A land in the live card list, marked as this file's: only what the list has of every card. */
const land = (name: string, type: string, number: number, picture: string | null) =>
  addPrinting({
    name,
    type,
    set: "m10",
    number: `${number}`,
    artist: MARK,
    colors: 0,
    stats: null,
    rarity: null,
    setName: null,
    setType: null,
    layout: null,
    released: "2009-07-17",
    picture,
  });

/**
 * Every deck and working deck of the signed-in player named in [names] goes,
 * and any import of the CI deck (a package is imported once per player).
 */
async function clearNamed(page: Page, owner: string, names: string[]) {
  const list = names.map((n) => `'${n}'`).join(",");
  const id = userId(owner);
  const sha = createHash("sha256").update(readFileSync(ciFixture)).digest("hex");
  sql(`DELETE FROM working_deck WHERE owner_user_id = '${id}' AND display_name IN (${list})`);
  const decks = sql(
    `SELECT deck_id FROM imported_deck WHERE owner_user_id = '${id}' ` +
      `AND (display_name IN (${list}) OR package_sha256 = '${sha}')`,
  );
  const headers = { "X-CSRF-Token": await csrfOf(page) };
  for (const deck of decks.split("\n").filter(Boolean))
    expect((await page.request.delete(`/api/decks/${deck}`, { headers })).ok()).toBe(true);
}

async function importAs(page: Page, name: string): Promise<string> {
  const response = await uploadPackage(page, ciFixture, name);
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { deckId: string }).deckId;
}

/** The working deck's lines as the server keeps them: "4 Mountain" each. */
const serverLines = (name: string) =>
  sql(
    `SELECT string_agg(l.quantity || ' ' || l.card_name, ', ' ORDER BY l.position) FROM working_deck w ` +
      `JOIN working_deck_line l USING (working_deck_id) WHERE w.display_name = '${name}' ` +
      `AND w.owner_user_id = '${userId(testUser)}'`,
  );

const depotLines = (deckId: string) =>
  sql(
    `SELECT string_agg(quantity || ' ' || card_name, ', ' ORDER BY line_number) FROM deck_entry WHERE deck_id = '${deckId}'`,
  );

const snap = shooter(SHOTS);

const builder = (page: Page) => page.locator(".pa-builder-deck:visible");
const line = (page: Page, card: string) =>
  builder(page).locator(".pa-builder-line", {
    has: page.locator(".pa-builder-card", { hasText: new RegExp(`^${card}$`) }),
  });
/** Pointing at a deck line shows its buttons; clicks the one whose tip says [tip]. */
async function lineButton(page: Page, card: string, tip: string) {
  await line(page, card).hover();
  await line(page, card)
    .locator(".pa-builder-line-btn", { has: page.locator(".pa-builder-tip", { hasText: tip }) })
    .click();
}
const plus = (page: Page, card: string) => lineButton(page, card, "One more");
const minus = (page: Page, card: string) => lineButton(page, card, "One fewer");

let redBurn = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  const page = await browser.newPage();
  await signIn(page);
  await clearNamed(page, testUser, [
    "Red Burn",
    "Red Burn Mk II",
    "Red Burn 2",
    "New Deck",
    "New Deck 2",
    "Forty-one",
    "Lands of Pat",
  ]);
  redBurn = await importAs(page, "Red Burn");
  await page.close();

  // The card list: five printings, each with the CI deck's own picture of it.
  openCardList();
  newSearchFile();
  LANDS.forEach((name, i) => {
    // Numbers past the set's last card (249): a stack with the whole card list has the real ones too.
    land(name, `Basic Land — ${name}`, 280 + i, `https://cards.invalid/${name}.png`);
    sql(
      `INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by) ` +
        `SELECT p.id, 0, e.art_sha256, p.image_png, 32, now(), 'FILL' FROM card_printing p, deck_entry e ` +
        `WHERE p.artist = '${MARK}' AND p.name = '${name}' AND e.deck_id = '${redBurn}' AND e.card_name = '${name}'`,
    );
  });

  // Red Burn's record with RudeLeft: two wins and a loss against Pat.
  const me = userId(testUser);
  const pat = userId(secondUser);
  ["winner:seat 1 on turn 6", "winner:seat 1 on turn 8", "winner:seat 2 on turn 7"].forEach(
    (result, i) => {
      const match = sql("SELECT gen_random_uuid()");
      sql(
        `INSERT INTO match (match_id, setup_id, room_id, status, preset_id, forge_commit, forge_release, ` +
          `worker_protocol_version, public_protocol_version, created_at, started_at, ended_at, result_summary) VALUES ` +
          `('${match}', gen_random_uuid(), gen_random_uuid(), 'ENDED', 'open-format', '${MARK}', '${MARK}', 1, 1, ` +
          `now() - interval '${i + 2} hours', now() - interval '${i + 2} hours', now() - interval '${i + 1} hours', '${result}')`,
      );
      sql(
        `INSERT INTO match_participant (match_id, user_id, seat_number, deck_id, deck_name_snapshot, display_name_snapshot) ` +
          `VALUES ('${match}', '${me}', 1, '${redBurn}', 'Red Burn', '${testUser}'), ` +
          `('${match}', '${pat}', 2, NULL, 'Lands', '${secondUser}')`,
      );
    },
  );
});

test.afterAll(async ({ browser }) => {
  test.setTimeout(120_000);
  sql(`DELETE FROM match WHERE forge_commit = '${MARK}'`);
  sql(
    `DELETE FROM card_picture WHERE printing_id IN (SELECT id FROM card_printing WHERE artist = '${MARK}')`,
  );
  sql(`DELETE FROM card_printing WHERE artist = '${MARK}'`);
  closeCardList();
  const page = await browser.newPage();
  await signIn(page);
  await clearNamed(page, testUser, [
    "Red Burn",
    "Red Burn Mk II",
    "Red Burn 2",
    "New Deck",
    "New Deck 2",
    "Forty-one",
    "Lands of Pat",
  ]);
  await page.close();
  const pat = await browser.newPage();
  await signInAs(pat, secondUser, secondPassword);
  await clearNamed(pat, secondUser, ["Lands of Pat"]);
  await pat.close();
});

test.use({ viewport: { width: 1920, height: 1080 } });

test("a new deck is kept, saved through a lost connection, refused by the import's words", async ({
  page,
  context,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  await page.goto("/deck-builder");
  await openNewDeck(page);
  await expect(builder(page).locator(".pa-builder-name")).toHaveText(/^New Deck/);
  await builder(page).getByRole("button", { name: "Rename" }).click();
  await builder(page).locator(".pa-builder-rename input").fill("Forty-one");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // Search adds cards now. Mountain by its suggestion, then this file's printing of it.
  await page.getByPlaceholder("Part of a name").fill("mountain");
  await page.locator(".pa-db-suggestion", { hasText: /^Mountain$/ }).click();
  await page.getByRole("button", { name: /^Search · / }).click();
  // (A stack with the full card list has its own Mountain beside this file's;
  // either one's window lists every printing named Mountain.)
  await page
    .locator(".pa-db-tile", { has: page.locator(".pa-db-caption", { hasText: /^Mountain$/ }) })
    .first()
    .locator(".pa-db-card")
    .click();
  await page.locator(".pa-db-printing", { hasText: MARK }).click();
  await page.getByRole("button", { name: "Add 1 to the Deck" }).click();
  await page.locator(".pa-db-window > .pa-window-close").click();
  await expect(builder(page).locator(".pa-builder-head")).toHaveText("Main Deck1 of 60");
  for (let i = 0; i < 40; i++) await plus(page, "Mountain");
  await expect(builder(page).locator(".pa-builder-head")).toHaveText("Main Deck41 of 60");
  await expect(builder(page).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(serverLines("Forty-one")).toBe("41 Mountain");

  // The tab closed and opened again: all 41 there, "Saved"; not in Deck Depot.
  await page.close();
  const again = await context.newPage();
  await again.goto("/deck-builder");
  await again.locator(".pa-db-tab-name", { hasText: "Forty-one" }).click();
  await expect(builder(again).locator(".pa-builder-head")).toHaveText("Main Deck41 of 60");
  await expect(builder(again).getByText("Saved", { exact: true })).toBeVisible();
  // Its printing: the picture shown when its line is pointed at.
  await line(again, "Mountain").hover();
  await expect(again.locator(".pa-builder-picture-cap")).toHaveText("M10 280 · Mountain");
  const library = await (await again.request.get("/api/decks")).text();
  expect(library).not.toContain("Forty-one");

  // Refused, each reason under the button; it stays, saved.
  await again.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    again.getByText("Forty-one was not put in Deck Depot. It stays here, saved."),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    again.getByText("Open Format requires at least 60 cards. This deck has 41."),
  ).toBeVisible();
  await snap(again, "refusal-lines");

  // The network cut mid-change, then back.
  await context.setOffline(true);
  await plus(again, "Mountain");
  await expect(again.getByText("Not saved, trying again")).toBeVisible({
    timeout: 10_000,
  });
  await snap(again, "not-saved-line");
  await context.setOffline(false);
  await expect(builder(again).getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });
  expect(serverLines("Forty-one")).toBe("42 Mountain");

  // Grown to 60, it goes straight in, with its pictures from the picture copy.
  for (let i = 0; i < 18; i++) await plus(again, "Mountain");
  await again.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(again.getByText("Open in Deck Depot")).toBeVisible({ timeout: 120_000 });
  const added = sql(
    `SELECT total_cards || ' ' || (SELECT count(*) FROM deck_entry e WHERE e.deck_id = d.deck_id AND e.art_sha256 IS NOT NULL) ` +
      `FROM imported_deck d WHERE display_name = 'Forty-one' AND owner_user_id = '${userId(testUser)}'`,
  );
  expect(added).toBe("60 1");
});

test("Edit, a swap kept apart from Deck Depot, Update restarts the record, Add as a new deck keeps it", async ({
  page,
  browser,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  // Shared with Pat, who sees the new list after the Update.
  await page.goto(`/decks?deck=${redBurn}`);
  await shareOpenDeckWith(page, secondUser);
  // The Hall's kept games are read again on an icon change: the seeded record shows.
  const headers = { "X-CSRF-Token": await csrfOf(page), "Content-Type": "application/json" };
  await page.request.put(`/api/decks/${redBurn}/icon`, { headers, data: { icon: "dragon" } });
  await page.reload();
  const head = page.locator(".pa-deck-head");
  await expect(head.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await snap(page, "depot-header-edit");
  await head.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/deck-builder\?deck=/);
  await expect(page.getByText("Working deck · from Deck Depot")).toBeVisible();

  // Two Mountains out, two Islands in; the tab closed.
  await minus(page, "Mountain");
  await minus(page, "Mountain");
  await plus(page, "Island");
  await plus(page, "Island");
  await expect(page.getByText("2 cards changed since it was put in Deck Depot")).toBeVisible({
    timeout: 10_000,
  });
  await expect(builder(page).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  const before = depotLines(redBurn);
  const url = page.url();
  await page.close();
  const tab = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await signIn(tab);
  expect(depotLines(redBurn)).toBe(before);
  await tab.goto(url);
  await expect(tab.getByText("2 cards changed since it was put in Deck Depot")).toBeVisible();
  await snap(tab, "saved-changed");

  // The window, the note with the record; Update.
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    tab.getByText("Red Burn is already in Deck Depot. 2 cards changed since it was put there."),
  ).toBeVisible();
  await expect(tab.getByText('Update "Red Burn"')).toBeVisible();
  await expect(
    tab.getByText(
      "Updating Red Burn changes the deck itself. Its record (2-1) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.",
    ),
  ).toBeVisible();
  await snap(tab, "update-window");
  await tab.getByRole("button", { name: "Update Red Burn" }).click();
  await expect(
    tab.getByText(/Red Burn is updated in Deck Depot\. Its record starts again at 0-0\./),
  ).toBeVisible({
    timeout: 120_000,
  });
  expect(depotLines(redBurn)).toBe("11 Mountain, 15 Island, 13 Forest, 13 Swamp, 13 Plains");
  expect(
    sql(
      `SELECT display_name || ' ' || icon || ' ' || version FROM imported_deck WHERE deck_id = '${redBurn}'`,
    ),
  ).toBe("Red Burn dragon 2");
  await tab.getByRole("link", { name: "Open in Deck Depot" }).click();
  await expect(tab.locator(".pa-deck-hero")).toContainText("Red Burn");
  const summary = (await (await tab.request.get("/api/decks")).json()) as {
    mine: { deckId: string; displayName: string; wins?: number; losses?: number }[];
  };
  expect(summary.mine.find((d) => d.deckId === redBurn)).toMatchObject({ wins: 0, losses: 0 });

  // Pat, who has it shared, sees the new list.
  const patPage = await browser.newPage();
  await signInAs(patPage, secondUser, secondPassword);
  const seen = (await (await patPage.request.get(`/api/decks/${redBurn}`)).json()) as {
    entries: { cardName: string; quantity: number }[];
  };
  expect(seen.entries.find((e) => e.cardName === "Island")?.quantity).toBe(15);

  // A rename only, then Update: the record stays (games at version 2 seeded now).
  sql(
    `UPDATE match_participant SET deck_version = 2 WHERE deck_id = '${redBurn}' AND match_id IN ` +
      `(SELECT match_id FROM match WHERE forge_commit = '${MARK}')`,
  );
  await tab.request.put(`/api/decks/${redBurn}/icon`, {
    headers: { ...headers, "X-CSRF-Token": await csrfOf(tab) },
    data: { icon: "dragon" },
  });
  await tab.goBack();
  await builder(tab).getByRole("button", { name: "Rename" }).click();
  await tab.locator(".pa-builder-rename input").fill("Red Burn Mk II");
  await tab.getByRole("button", { name: "Save", exact: true }).click();
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    tab.getByText("The cards are the same, so updating Red Burn keeps its record (2-1)."),
  ).toBeVisible();
  await tab.getByRole("button", { name: "Update Red Burn" }).click();
  await expect(
    tab.getByText("Red Burn Mk II is updated in Deck Depot. Its record stays."),
  ).toBeVisible({ timeout: 120_000 });
  await tab.getByRole("button", { name: "Cancel" }).click();
  const kept = (await (await tab.request.get("/api/decks")).json()) as typeof summary;
  expect(kept.mine.find((d) => d.deckId === redBurn)).toMatchObject({ wins: 2, losses: 1 });

  // Add as a new deck: two decks; the original's record unchanged.
  await plus(tab, "Plains");
  await expect(builder(tab).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await tab.getByText("Add As a New Deck", { exact: true }).first().click();
  await tab.locator(".pa-builder-pick input.pa-input").fill("Red Burn 2");
  await tab
    .locator(".pa-builder-choice")
    .getByRole("button", { name: "Add As a New Deck" })
    .click();
  await expect(tab.getByText("Red Burn 2 is in Deck Depot, beside Red Burn Mk II.")).toBeVisible({
    timeout: 120_000,
  });
  const both = (await (await tab.request.get("/api/decks")).json()) as typeof summary;
  expect(both.mine.map((d) => d.displayName)).toEqual(
    expect.arrayContaining(["Red Burn Mk II", "Red Burn 2"]),
  );
  expect(both.mine.find((d) => d.deckId === redBurn)).toMatchObject({ wins: 2, losses: 1 });
  expect(sql(`SELECT version FROM imported_deck WHERE deck_id = '${redBurn}'`)).toBe("2");
  sql(`UPDATE imported_deck SET display_name = 'Red Burn' WHERE deck_id = '${redBurn}'`);
  await patPage.close();
});

test("a card with no picture on any printing greys the button and is named", async ({ page }) => {
  await signIn(page);
  // A made-up card whose only printing has no picture, put in Red Burn 2 (a
  // real card's other printings have pictures on a stack with the full card list).
  const card = "Zzyzx Unpictured Land";
  land(card, "Land", 299, null);
  const working = `(SELECT working_deck_id FROM working_deck WHERE display_name = 'Red Burn 2' AND owner_user_id = '${userId(testUser)}')`;
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name) ` +
      `SELECT ${working}, max(position) + 1, 1, '${card}' FROM working_deck_line WHERE working_deck_id = ${working}`,
  );
  try {
    const id = sql(`SELECT ${working}`);
    await page.goto(`/deck-builder?deck=${id}`);
    await expect(page.getByText(`Waits for the picture of ${card}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Put in Deck Depot" })).toBeDisabled();
    await snap(page, "waiting-line");
  } finally {
    sql(`DELETE FROM working_deck_line WHERE card_name = '${card}'`);
  }
});

test("Edit a copy of a shared deck; a player has Edit on their own deck", async ({ browser }) => {
  test.setTimeout(300_000);
  const pat = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await signInAs(pat, secondUser, secondPassword);
  await clearNamed(pat, secondUser, ["Lands of Pat"]);
  const lands = await importAs(pat, "Lands of Pat");
  await pat.goto(`/decks?deck=${lands}`);
  await shareOpenDeckWith(pat, testUser);
  // The owner's choice: a player who is not an
  // administrator has Edit and Print proxies on their own deck.
  const patHead = pat.locator(".pa-deck-head");
  await expect(patHead.getByRole("button", { name: "Rename" })).toBeVisible();
  await expect(patHead.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await expect(patHead.getByRole("button", { name: "Print Proxies" })).toBeVisible();
  const before = depotLines(lands);

  // RudeLeft's copy is his own; Pat's deck is untouched.
  const me = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await signIn(me);
  await me.goto(`/decks?deck=${lands}`);
  const copy = me.locator(".pa-deck-head").getByRole("button", { name: "Edit a Copy" });
  await expect(copy).toBeVisible();
  await snap(me, "depot-header-edit-a-copy");
  await copy.click();
  await expect(me.getByText("Working deck · new")).toBeVisible();
  await expect(builder(me).locator(".pa-builder-name")).toHaveText("Lands of Pat");
  await minus(me, "Plains");
  await expect(builder(me).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(depotLines(lands)).toBe(before);
  expect(sql(`SELECT owner_user_id FROM working_deck WHERE display_name = 'Lands of Pat'`)).toBe(
    userId(testUser),
  );
  await me.close();
  await pat.close();
});
