// Spec 0272 (Phase 13 step 3, Decision 149) -- working decks, autosave and
// Put in Deck Depot, by real clicks on the Deck Builder's placeholder page and
// Deck Depot, as the administrator RudeLeft (and Pat, who shares a deck and
// who may not open the page).
//
// A local stack holds no card list (PROXIC_CARD_LIST_HOURS=0), so this file
// puts five printings in it for the run -- the five basic lands of the CI
// deck, each wearing that deck's own picture, as the picture copy records a
// copied one -- a made-up land with no picture, and some finished games for
// the record (a stack with the full card list keeps it; these go beside it); psql in the stack's
// database (PROXIC_E2E_CONTAINER), as pages-0259 does. All of it is taken out
// afterwards. Screenshots go to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  emailOf,
  secondPassword,
  secondUser,
  shareOpenDeckWith,
  signIn,
  signInAs,
  testUser,
  uploadPackage,
} from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const ciDeck = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
const MARK = "e2e-0272";
const LANDS = ["Mountain", "Island", "Forest", "Swamp", "Plains"];

test.describe.configure({ mode: "serial" });
test.skip(!container, "needs PROXIC_E2E_CONTAINER (psql in the stack's database)");

/** psql in the stack's database container. */
function sql(statement: string): string {
  const db = container!.replace("arena-server", "postgres");
  return execFileSync(
    "docker",
    [
      "exec",
      db,
      "sh",
      "-c",
      `psql -U "$POSTGRES_USER" -d proxic -Atc "${statement.replace(/"/g, '\\"')}"`,
    ],
    { encoding: "utf-8" },
  ).trim();
}

const userId = (name: string) =>
  sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(name)}'`);

const csrfOf = async (page: Page) =>
  (await page.context().cookies()).find((c) => c.name === "proxicarena_csrf")?.value ?? "";

/**
 * Every deck and working deck of the signed-in player named in [names] goes,
 * and any import of the CI deck (a package is imported once per player).
 */
async function clearNamed(page: Page, owner: string, names: string[]) {
  const list = names.map((n) => `'${n}'`).join(",");
  const id = userId(owner);
  const sha = createHash("sha256").update(readFileSync(ciDeck)).digest("hex");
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
  const response = await uploadPackage(page, ciDeck, name);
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

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const builder = (page: Page) => page.locator(".pa-builder-deck");
const line = (page: Page, card: string) =>
  builder(page).locator(".pa-builder-line", {
    has: page.locator(".pa-builder-card", { hasText: new RegExp(`^${card}$`) }),
  });
/** Spec 0275: pointing at a deck line shows its buttons; clicks the one whose tip says [tip]. */
async function lineButton(page: Page, card: string, tip: string) {
  await line(page, card).hover();
  await line(page, card)
    .locator(".pa-builder-line-btn", { has: page.locator(".pa-builder-tip", { hasText: tip }) })
    .click();
}
const plus = (page: Page, card: string) => lineButton(page, card, "One more");
const minus = (page: Page, card: string) => lineButton(page, card, "One fewer");

let slotWasEmpty = false;
let switchedAt = "";
let redBurn = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  const page = await browser.newPage();
  await signIn(page);
  await clearNamed(page, testUser, [
    "Red Burn",
    "Red Burn Mk II",
    "Red Burn 2",
    "New deck",
    "New deck 2",
    "Forty-one",
    "Lands of Pat",
  ]);
  redBurn = await importAs(page, "Red Burn");
  await page.close();

  // The card list: five printings, each with the CI deck's own picture of it.
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  // Spec 0274: a new search file, with these printings in it (its address names the switch's time, so a new time each run).
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  LANDS.forEach((land, i) => {
    sql(
      `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
        `oracle_text_search, colors, color_identity, produced_mana, color_indicator, set_code, collector_number, lang, ` +
        `released_at, paper, games, promo, promo_types, frame_effects, finishes, artist, reserved, full_art, game_changer, ` +
        `image_png, legalities, keywords, related_parts, card_faces, content_kind, colors_mask, identity_mask, produced_mask, ` +
        `trait_flags, pips_w, pips_u, pips_b, pips_r, pips_g, pips_c, back_mana_cost) ` +
        `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), gen_random_uuid(), '${land}', lower('${land}'), '', 0, ` +
        `'Basic Land — ${land}', 'Basic Land — ${land}', '', '', '', '', '', '', 'm10', '${230 + i}', 'en', '2009-07-17', ` +
        `true, 'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, 'https://cards.invalid/${land}.png', ` +
        `'{}', '[]', '[]', '[]', 'card', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ''`,
    );
    sql(
      `INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by) ` +
        `SELECT p.id, 0, e.art_sha256, p.image_png, 32, now(), 'FILL' FROM card_printing p, deck_entry e ` +
        `WHERE p.artist = '${MARK}' AND p.name = '${land}' AND e.deck_id = '${redBurn}' AND e.card_name = '${land}'`,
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
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? `'${switchedAt}'` : "NULL"} WHERE id = 1`,
  );
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
  const page = await browser.newPage();
  await signIn(page);
  await clearNamed(page, testUser, [
    "Red Burn",
    "Red Burn Mk II",
    "Red Burn 2",
    "New deck",
    "New deck 2",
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

test("checks 1, 2 and 6: a new deck is kept, saved through a lost connection, refused by the import's words", async ({
  page,
  context,
}) => {
  test.setTimeout(300_000);
  await signIn(page);
  await page.goto("/deck-builder");
  await page.getByRole("button", { name: "New deck" }).click();
  await expect(builder(page).getByRole("button", { name: /^New deck/ })).toBeVisible();
  await builder(page)
    .getByRole("button", { name: /^New deck/ })
    .click();
  await builder(page).locator(".pa-builder-rename input").fill("Forty-one");
  await page.getByRole("button", { name: "Save name" }).click();
  // Spec 0274: search adds cards now. Mountain by its suggestion, then this file's printing of it.
  await page.getByPlaceholder("Part of a name").fill("mountain");
  await page.locator(".pa-db-suggestion", { hasText: /^Mountain$/ }).click();
  await page.getByRole("button", { name: "Search", exact: true }).click();
  // (A stack with the full card list has its own Mountain beside this file's;
  // either one's window lists every printing named Mountain.)
  await page
    .locator(".pa-db-tile", { has: page.locator(".pa-db-caption", { hasText: /^Mountain$/ }) })
    .first()
    .locator(".pa-db-card")
    .click();
  await page.locator(".pa-db-printing", { hasText: MARK }).click();
  await page.getByRole("button", { name: "Add 1 to the deck" }).click();
  await page.locator(".pa-db-window-close").click();
  await expect(builder(page).locator(".pa-builder-head")).toHaveText("Main deck1 of 60");
  for (let i = 0; i < 40; i++) await plus(page, "Mountain");
  await expect(builder(page).locator(".pa-builder-head")).toHaveText("Main deck41 of 60");
  await expect(builder(page).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(serverLines("Forty-one")).toBe("41 Mountain");

  // Check 1: the tab closed and opened again: all 41 there, "Saved"; not in Deck Depot.
  await page.close();
  const again = await context.newPage();
  await again.goto("/deck-builder");
  await again.getByRole("button", { name: /^Forty-one/ }).click();
  await expect(builder(again).locator(".pa-builder-head")).toHaveText("Main deck41 of 60");
  await expect(builder(again).getByText("Saved", { exact: true })).toBeVisible();
  // Its printing: the picture shown when its line is pointed at.
  await line(again, "Mountain").hover();
  await expect(again.locator(".pa-builder-picture-cap")).toHaveText("M10 230 · Mountain");
  const library = await (await again.request.get("/api/decks")).text();
  expect(library).not.toContain("Forty-one");

  // Check 6: refused, each reason under the button; it stays, saved.
  await again.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    again.getByText("Forty-one was not put in Deck Depot. It stays here, saved."),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    again.getByText("Open Format requires at least 60 cards. This deck has 41."),
  ).toBeVisible();
  await shot(again, "refusal-lines");

  // Check 2: the network cut mid-change, then back.
  await context.setOffline(true);
  await plus(again, "Mountain");
  await expect(again.getByText("Not saved: no connection, trying again")).toBeVisible({
    timeout: 10_000,
  });
  await shot(again, "not-saved-line");
  await context.setOffline(false);
  await expect(builder(again).getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });
  expect(serverLines("Forty-one")).toBe("42 Mountain");

  // Grown to 60, it goes straight in, with its pictures from the picture copy.
  for (let i = 0; i < 18; i++) await plus(again, "Mountain");
  await again.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(again.getByText("Open it in Deck Depot")).toBeVisible({ timeout: 120_000 });
  const added = sql(
    `SELECT total_cards || ' ' || (SELECT count(*) FROM deck_entry e WHERE e.deck_id = d.deck_id AND e.art_sha256 IS NOT NULL) ` +
      `FROM imported_deck d WHERE display_name = 'Forty-one' AND owner_user_id = '${userId(testUser)}'`,
  );
  expect(added).toBe("60 1");
});

test("checks 3 and 4: Edit, a swap kept apart from Deck Depot, Update restarts the record, Add as a new deck keeps it", async ({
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
  await shot(page, "depot-header-edit");
  await head.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/deck-builder\?deck=/);
  await expect(page.getByText("Working deck · from Deck Depot")).toBeVisible();

  // Check 3: two Mountains out, two Islands in; the tab closed.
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
  await shot(tab, "placeholder-saved-changed");

  // Check 4: the window, the note with the record; Update.
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    tab.getByText("Red Burn is already in Deck Depot. 2 cards changed since it was put there."),
  ).toBeVisible();
  await expect(tab.getByText("Update “Red Burn”")).toBeVisible();
  await expect(
    tab.getByText(
      "Updating Red Burn changes the deck itself. Its record (2-1) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.",
    ),
  ).toBeVisible();
  await shot(tab, "update-window");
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
  await tab.getByRole("button", { name: "Red Burn", exact: true }).click();
  await tab.locator(".pa-builder-rename input").fill("Red Burn Mk II");
  await tab.getByRole("button", { name: "Save name" }).click();
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(
    tab.getByText("Only its name or icon changed, so updating Red Burn keeps its record (2-1)."),
  ).toBeVisible();
  await tab.getByRole("button", { name: "Update Red Burn" }).click();
  await expect(
    tab.getByText("Red Burn Mk II is updated in Deck Depot. Its record stays."),
  ).toBeVisible({ timeout: 120_000 });
  await tab.getByRole("button", { name: "Keep building" }).click();
  const kept = (await (await tab.request.get("/api/decks")).json()) as typeof summary;
  expect(kept.mine.find((d) => d.deckId === redBurn)).toMatchObject({ wins: 2, losses: 1 });

  // Add as a new deck: two decks; the original's record unchanged.
  await plus(tab, "Plains");
  await expect(builder(tab).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  await tab.getByRole("button", { name: "Put in Deck Depot" }).click();
  await tab.getByText("Add as a new deck", { exact: true }).first().click();
  await tab.locator(".pa-builder-pick input.pa-input").fill("Red Burn 2");
  await tab
    .locator(".pa-builder-choice")
    .getByRole("button", { name: "Add as a new deck" })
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

test("check 6: a card with no picture on any printing greys the button and is named", async ({
  page,
}) => {
  await signIn(page);
  // A made-up card whose only printing has no picture, put in Red Burn 2 (a
  // real card's other printings have pictures on a stack with the full card list).
  const card = "Zzyzx Unpictured Land";
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, set_code, collector_number, lang, ` +
      `released_at, paper, games, promo, promo_types, frame_effects, finishes, artist, reserved, full_art, game_changer, ` +
      `image_png, legalities, keywords, related_parts, card_faces, content_kind, colors_mask, identity_mask, produced_mask, ` +
      `trait_flags, pips_w, pips_u, pips_b, pips_r, pips_g, pips_c, back_mana_cost) ` +
      `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), gen_random_uuid(), '${card}', lower('${card}'), '', 0, ` +
      `'Land', 'Land', '', '', '', '', '', '', 'm10', '299', 'en', '2009-07-17', ` +
      `true, 'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, NULL, ` +
      `'{}', '[]', '[]', '[]', 'card', 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ''`,
  );
  const working = `(SELECT working_deck_id FROM working_deck WHERE display_name = 'Red Burn 2' AND owner_user_id = '${userId(testUser)}')`;
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name) ` +
      `SELECT ${working}, max(position) + 1, 1, '${card}' FROM working_deck_line WHERE working_deck_id = ${working}`,
  );
  try {
    await page.goto("/deck-builder");
    await page.getByRole("button", { name: /^Red Burn 2/ }).click();
    await expect(page.getByText(`Waits for the picture of ${card}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Put in Deck Depot" })).toBeDisabled();
    await shot(page, "waiting-line");
  } finally {
    sql(`DELETE FROM working_deck_line WHERE card_name = '${card}'`);
  }
});

test("checks 7 and 8: Edit a copy of a shared deck; a player has Edit and the Deck Builder (Gate A)", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const pat = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await signInAs(pat, secondUser, secondPassword);
  await clearNamed(pat, secondUser, ["Lands of Pat"]);
  const lands = await importAs(pat, "Lands of Pat");
  await pat.goto(`/decks?deck=${lands}`);
  await shareOpenDeckWith(pat, testUser);
  // Check 8, since Gate A (spec 0282, Decision 158): a player who is not an
  // administrator has Edit and Print proxies on their own deck, and the page.
  const patHead = pat.locator(".pa-deck-head");
  await expect(patHead.getByRole("button", { name: "Rename" })).toBeVisible();
  await expect(patHead.getByRole("button", { name: "Edit", exact: true })).toBeVisible();
  await expect(patHead.getByRole("button", { name: "Print proxies" })).toBeVisible();
  await pat.goto("/deck-builder");
  await expect(pat).toHaveURL(/\/deck-builder/);
  await expect(pat.locator(".pa-db-layout")).toBeVisible();
  const before = depotLines(lands);

  // Check 7: RudeLeft's copy is his own; Pat's deck is untouched.
  const me = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await signIn(me);
  await me.goto(`/decks?deck=${lands}`);
  const copy = me.locator(".pa-deck-head").getByRole("button", { name: "Edit a copy" });
  await expect(copy).toBeVisible();
  await shot(me, "depot-header-edit-a-copy");
  await copy.click();
  await expect(me.getByText("Working deck · new")).toBeVisible();
  await expect(
    builder(me).getByRole("button", { name: "Lands of Pat", exact: true }),
  ).toBeVisible();
  await minus(me, "Plains");
  await expect(builder(me).getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });
  expect(depotLines(lands)).toBe(before);
  expect(sql(`SELECT owner_user_id FROM working_deck WHERE display_name = 'Lands of Pat'`)).toBe(
    userId(testUser),
  );
  await me.close();
  await pat.close();
});
