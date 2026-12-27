// Spec 0274 (Phase 13 step 5, Decision 150, Canvas 77) -- the Deck Builder
// page by real clicks, at 1920 x 1080 and in a browser window (1920 x 947),
// as the administrator RudeLeft (and Pat, who may not open it): type
// "goblin", tick Red, read the count beside Creature, click it, Search, open
// Zzyzx Goblin Chieftain's printings, pick one, see it big, Add 1 to the deck; the
// result's +, the magnifier's close-up, List's six columns and a heading's
// sort, a faded choice that can't be clicked, Advanced filters' tag, and
// nothing cut, wrapped or overlapping. Spec 0283 adds comparing printings side
// by side. Spec 0287 adds the formats: a deck built for Commander, and Search by it.
// Spec 0292 adds the sideboard's +, adding every picked card, a search with no
// card in it, and the search kept for the next visit.
//
// CI's stack holds no card list, so this file puts the cards it needs in it
// for the run (psql in the stack's database, PROXIC_E2E_CONTAINER, as spec
// 0272's does): three printings of Zzyzx Goblin Chieftain (one with no picture)
// and Zzyzx Goblin Tester, a card the engine does not know, so "Can't be
// played yet" (made-up names: a real card's own printings would be another
// card beside these), and Zzyzx Spark, a red instant with no "goblin" in its
// name, so the Instant choice is faded once "goblin" is typed. The filters'
// Card type choices come from the card list's own list of card types, so
// Creature and Instant are put in that list too when it lacks them (CI's is
// empty). A stack with the full card list keeps it; these are added beside
// it. All of it is taken out afterwards. Screenshots to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  emailOf,
  fromPlus,
  secondPassword,
  secondUser,
  signIn,
  signInAs,
  testUser,
} from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0274";
const DECK = "Goblins 0274";
/** Where this file's card types go in the card list's list of them. */
const CATALOG_AT = 2_740_000;

test.describe.configure({ mode: "serial" });
test.skip(!container, "needs PROXIC_E2E_CONTAINER (psql in the stack's database)");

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

/** Zzyzx Goblin Scout 1 to this many, for the comparison. */
const SCOUTS = 6;

/** What the printings below are: a 2/2 red Goblin unless told otherwise. */
const GOBLIN = {
  cost: "{1}{R}{R}",
  cmc: 3,
  type: "Creature — Goblin",
  text: "Haste",
  stats: "'2', '2'",
  redPips: 2,
};
const SPARK = {
  cost: "{R}",
  cmc: 1,
  type: "Instant",
  text: "Deals 1 damage",
  stats: "NULL, NULL",
  redPips: 1,
};

/** One printing of a red card, in the live list, marked as this file's. */
function printing(
  name: string,
  set: string,
  setName: string,
  number: string,
  released: string,
  artist: string,
  picture: boolean,
  card = GOBLIN,
) {
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, power, toughness, rarity, set_code, ` +
      `set_name, set_type, collector_number, lang, released_at, paper, games, promo, promo_types, frame_effects, ` +
      `finishes, artist, reserved, full_art, game_changer, image_png, legalities, keywords, related_parts, card_faces, ` +
      `layout, content_kind, colors_mask, identity_mask, produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, ` +
      `pips_g, pips_c, back_mana_cost) ` +
      `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), gen_random_uuid(), '${name}', lower('${name}'), ` +
      `'${card.cost}', ${card.cmc}, '${card.type}', '${card.type}', '${card.text}', lower('${card.text}'), 'R', 'R', '', '', ` +
      `${card.stats}, 'rare', ` +
      `'${set}', '${setName}', 'expansion', '${number}', 'en', '${released}', true, 'paper', false, '[]', '[]', '[]', ` +
      `'${artist}', false, false, false, ${picture ? `'https://cards.invalid/${set}.png'` : "NULL"}, '{}', '[]', '[]', ` +
      `'[]', 'normal', 'card', 8, 8, 0, 0, 0, 0, 0, ${card.redPips}, 0, 0, ''`,
  );
}

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

/** Every chosen piece of words on the page: none cut off, none on two lines where it should be one. */
async function nothingCut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const selectors = [
      ".pa-db-chip",
      ".pa-db-tag",
      ".pa-db-label",
      ".pa-db-mode-btn",
      ".pa-db-view",
      ".pa-db-results-count",
      ".pa-db-heading",
      ".pa-db-band",
      ".pa-db-switch",
      ".pa-db-advanced",
      ".pa-db-window-title",
      ".pa-db-window-count",
      ".pa-db-window-said",
      ".pa-db-picked-buttons .pa-btn",
      ".pa-db-filters-foot .pa-btn",
      ".pa-builder-saved",
      ".pa-builder-changed",
      ".pa-builder-format-open",
    ];
    for (const el of document.querySelectorAll<HTMLElement>(selectors.join(","))) {
      const box = el.getBoundingClientRect();
      if (box.width === 0) continue;
      const style = getComputedStyle(el);
      const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5;
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`cut: ${el.className} "${el.textContent}"`);
      if (lines.size > 1 && box.height > line * 1.6 + 16)
        bad.push(`wrapped: ${el.className} "${el.textContent}"`);
    }
    // The three columns side by side, inside the window; the page itself does not scroll.
    const cols = [".pa-db-filters", ".pa-db-results", ".pa-db-deck"].map((s) =>
      document.querySelector(s)!.getBoundingClientRect(),
    );
    // Spec 0297 (Decision 172): the filters 540 wide and the deck 440, the results the rest.
    const wide = cols.map((c) => Math.round(c.width));
    if (wide[0] !== 540 || wide[2] !== 440) bad.push(`the columns are ${wide.join(", ")} wide`);
    for (let i = 1; i < cols.length; i++)
      if (cols[i]!.left < cols[i - 1]!.right) bad.push(`columns ${i - 1} and ${i} overlap`);
    if (cols.some((c) => c.bottom > innerHeight)) bad.push("a column runs below the window");
    if (document.documentElement.scrollHeight > innerHeight + 1) bad.push("the page scrolls");
    return bad;
  });
}

/** Decks the comparison makes by adding to none. */
const made: string[] = [];

let slotWasEmpty = false;
let switchedAt = "";

test.beforeAll(() => {
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  printing(
    "Zzyzx Goblin Chieftain",
    "e74a",
    "Test Set A",
    "7",
    "2030-02-02",
    `${MARK} Artist A`,
    true,
  );
  printing(
    "Zzyzx Goblin Chieftain",
    "e74b",
    "Test Set B",
    "8",
    "2030-01-01",
    `${MARK} Artist B`,
    true,
  );
  printing(
    "Zzyzx Goblin Chieftain",
    "e74c",
    "Test Set C",
    "9",
    "2030-03-03",
    `${MARK} Artist C`,
    false,
  );
  printing("Zzyzx Goblin Tester", "e74a", "Test Set A", "10", "2030-02-02", MARK, true);
  // Spec 0283: enough different cards for a full comparison and one too many.
  for (let i = 1; i <= SCOUTS; i++)
    printing(
      `Zzyzx Goblin Scout ${i}`,
      "e74a",
      "Test Set A",
      `${20 + i}`,
      "2030-02-02",
      MARK,
      true,
    );
  printing("Zzyzx Spark", "e74a", "Test Set A", "11", "2030-02-02", MARK, true, SPARK);
  // The card types the filters offer, in the live list's own list (positions past any real one's).
  ["Creature", "Instant"].forEach((type, i) =>
    sql(
      `INSERT INTO card_catalog (slot, catalog, position, value) ` +
        `SELECT live_slot, 'card-types', ${CATALOG_AT + i}, '${type}' FROM card_list_state WHERE id = 1 ` +
        `AND NOT EXISTS (SELECT 1 FROM card_catalog WHERE catalog = 'card-types' AND value = '${type}' ` +
        `AND slot = (SELECT live_slot FROM card_list_state WHERE id = 1))`,
    ),
  );
  // A new search file, with these printings in it (its address names the switch's time, so a new time each run).
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE '${DECK}%' AND owner_user_id = '${userId(testUser)}'`,
  );
});

test.afterAll(() => {
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE '${DECK}%' AND owner_user_id = '${userId(testUser)}'`,
  );
  for (const id of made) sql(`DELETE FROM working_deck WHERE working_deck_id = '${id}'`);
  sql(`DELETE FROM card_printing WHERE artist LIKE '${MARK}%'`);
  sql(
    `DELETE FROM card_catalog WHERE catalog = 'card-types' AND position BETWEEN ${CATALOG_AT} AND ${CATALOG_AT + 1}`,
  );
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? `'${switchedAt}'` : "NULL"} WHERE id = 1`,
  );
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
});

const filters = (page: Page) => page.locator(".pa-db-filters");
const results = (page: Page) => page.locator(".pa-db-results");
const deck = (page: Page) => page.locator(".pa-builder-deck:visible");
/** Spec 0275: a deck line's printing is on the picture shown when the line is pointed at. */
async function printingOf(page: Page, name: string) {
  await deck(page)
    .locator(".pa-builder-line", {
      has: page.locator(".pa-builder-card", { hasText: new RegExp(`^${name}$`) }),
    })
    .hover();
  return page.locator(".pa-builder-picture-cap");
}
const chip = (page: Page, block: string, name: string) =>
  filters(page)
    .locator(".pa-db-block", {
      has: page.locator(".pa-db-label", { hasText: new RegExp(`^${block}$`) }),
    })
    .locator(".pa-db-chip", { hasText: new RegExp(`^${name}[\\d,]*$`) });
const tile = (page: Page, name: string) =>
  results(page).locator(".pa-db-tile", {
    has: page.locator(".pa-db-caption", { hasText: new RegExp(`^${name}$`) }),
  });

/** Scrolls the results until [name]'s card is drawn (only what is on screen is). */
async function findTile(page: Page, name: string) {
  const scroller = results(page).locator(".pa-db-results-scroll");
  await scroller.hover();
  // From the top: only the cards on screen are drawn.
  await page.mouse.wheel(0, -1_000_000);
  await page.waitForTimeout(200);
  for (let i = 0; i < 200 && (await tile(page, name).count()) === 0; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(60);
  }
  await expect(tile(page, name)).toBeVisible();
  await tile(page, name).scrollIntoViewIfNeeded();
  return tile(page, name);
}

for (const [width, height] of [
  [1920, 1080],
  [1920, 947],
] as const) {
  test(`the paper's check at ${width} x ${height}: goblin, Red, Creature, Search, Zzyzx Goblin Chieftain's printings, Add 1`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const big = height === 1080;
    const name = `${DECK} at ${height}`;
    await page.setViewportSize({ width, height });
    await signIn(page);
    await page.goto("/decks");
    // The header's button, right of Deck Depot.
    const nav = page.locator(".pa-nav a");
    await expect(nav.filter({ hasText: "Deck Builder" })).toBeVisible();
    const labels = (await nav.allTextContents()).map((t) => t.trim());
    expect(labels.indexOf("Deck Builder")).toBe(labels.indexOf("Deck Depot") + 1);
    await nav.filter({ hasText: "Deck Builder" }).click();
    await expect(page).toHaveURL(/\/deck-builder/);
    const wasAt = page.url();
    await fromPlus(page, "New Deck");
    await expect(page).not.toHaveURL(wasAt);
    await expect(deck(page).locator(".pa-builder-name")).toHaveText(/^New Deck/);
    await deck(page).getByRole("button", { name: "Rename" }).click();
    await deck(page).locator(".pa-builder-rename input").fill(name);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(deck(page).locator(".pa-builder-name")).toHaveText(name);

    await filters(page).getByPlaceholder("Part of a name").fill("goblin", { timeout: 120_000 });
    await filters(page).locator(".pa-db-pip-r").click();
    const creature = chip(page, "Card Type", "Creature");
    await expect(creature.locator(".pa-db-count")).toHaveText(/^[\d,]+$/);
    await creature.click();
    await expect(creature).toHaveClass(/pa-db-on/);
    // A choice that would leave nothing is faded and can't be clicked.
    const faded = filters(page).locator(".pa-db-chip:disabled").first();
    await expect(faded).toBeDisabled();
    await expect(faded).toHaveCSS("opacity", "0.35");
    if (big) await shot(page, "tags-and-faded-choices");

    await page.getByRole("button", { name: /^Search · / }).click();
    await expect(results(page).locator(".pa-db-results-count")).toHaveText(/^[\d,]+ cards?$/);
    // Pictures: as many cards as Creature's count says; List: as many printings (spec 0298).
    const counted = async (noun: string) => {
      const n = await creature.locator(".pa-db-count").innerText();
      await expect(results(page).locator(".pa-db-results-count")).toHaveText(`${n} ${noun}`);
      return Number(n.replace(/,/g, ""));
    };
    const cards = await counted("cards");
    await results(page).getByRole("button", { name: "List" }).click();
    await expect(results(page).locator(".pa-db-results-count")).toHaveText(/printings$/);
    expect(await counted("printings")).toBeGreaterThan(cards);
    await results(page).getByRole("button", { name: "Pictures" }).click();
    await expect(results(page).locator(".pa-db-results-count")).toHaveText(/cards?$/);
    // A picture that is not there settles as the card's words (CI and test stacks have none).
    await expect(results(page).locator(".pa-card-wait")).toHaveCount(0, { timeout: 30_000 });
    if (big) await shot(page, "whole-page-pictures");

    // Zzyzx Goblin Tester: the dark band across its picture.
    const tester = await findTile(page, "Zzyzx Goblin Tester");
    await expect(tester.locator(".pa-db-band")).toHaveText("Can't be played yet");
    await tester.hover();
    // Side + and + (spec 0292), the magnifier and Compare (spec 0283).
    await expect(tester.locator(".pa-db-round")).toHaveCount(4);
    if (big) await shot(page, "cant-be-played-yet-pointed-at");
    // The +: one copy of the printing on show.
    await tester.getByRole("button", { name: "+", exact: true }).click();
    await expect(await printingOf(page, "Zzyzx Goblin Tester")).toHaveText(
      "E74A 10 · Zzyzx Goblin Tester",
    );
    // The magnifier: Deck Depot's close-up.
    await tester.hover();
    await tester.locator(".pa-db-round").nth(2).click();
    await expect(page.locator(".pa-zoom-name")).toHaveText("Zzyzx Goblin Tester");
    await expect(page.locator(".pa-zoom-meta")).toHaveText("Test Set A · 2030 · No. 10");
    await page.keyboard.press("Escape");
    await expect(page.locator(".pa-zoom")).toHaveCount(0);

    // Zzyzx Goblin Chieftain's printings window.
    const chieftain = await findTile(page, "Zzyzx Goblin Chieftain");
    await chieftain.hover();
    if (big) await shot(page, "pointed-at-card");
    await chieftain.locator(".pa-db-card").click();
    const win = page.locator(".pa-db-window");
    await expect(win.locator(".pa-db-window-title")).toHaveText("Zzyzx Goblin Chieftain");
    await expect(win.locator(".pa-db-window-count")).toHaveText(/^\d+ printings · newest first$/);
    // At first the quick add's: the newest English paper one with a picture (not Test Set C's, which has none).
    await expect(win.locator(".pa-db-printing.pa-db-on")).toContainText(`${MARK} Artist A`);
    await win.locator(".pa-db-printing", { hasText: `${MARK} Artist C` }).click();
    await expect(win.locator(".pa-db-window-said")).toHaveText("No picture: pick one that has one");
    await expect(win.locator(".pa-db-printing", { hasText: `${MARK} Artist C` })).toContainText(
      "No Picture",
    );
    await win.locator(".pa-db-printing", { hasText: `${MARK} Artist B` }).click();
    await expect(win.locator(".pa-db-printing.pa-db-on")).toContainText(`${MARK} Artist B`);
    await expect(win.locator(".pa-db-picked-facts")).toHaveText(
      `Test Set B · 2030 · No. 8 · ${MARK} Artist B`,
    );
    await expect(win.locator(".pa-db-picked-art")).toBeVisible();
    expect(await nothingCut(page)).toEqual([]);
    await shot(page, big ? "printings-window" : "printings-window-947");
    await win.getByRole("button", { name: "Add 1 to the Deck" }).click();
    await win.locator(".pa-window-close").click();
    await expect(win).toHaveCount(0);
    await expect(await printingOf(page, "Zzyzx Goblin Chieftain")).toHaveText(
      "E74B 8 · Zzyzx Goblin Chieftain",
    );
    await expect(deck(page).getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });

    // List: the Windows app's six columns; a heading sorts.
    await results(page).getByRole("button", { name: "List" }).click();
    await expect(results(page).locator(".pa-db-heading")).toHaveText([
      "Cost",
      "Name",
      "Type",
      "Power",
      "Toughness",
      "Rarity",
    ]);
    const firstNames = async () =>
      (await results(page).locator(".pa-db-row-name").allInnerTexts()).slice(0, 8);
    await expect(results(page).locator(".pa-db-row").first()).toBeVisible();
    const before = await firstNames();
    const nameHeading = results(page).locator(".pa-db-heading", { hasText: /^Name/ });
    await nameHeading.click();
    await expect(nameHeading).toContainText("▲");
    await nameHeading.click();
    await expect(nameHeading).toContainText("▼");
    await expect.poll(firstNames).not.toEqual(before);
    const after = await firstNames();
    expect(after.map((n) => n.toLowerCase())).toEqual(
      [...after.map((n) => n.toLowerCase())].sort().reverse(),
    );
    if (big) await shot(page, "whole-page-list");

    // Advanced filters: Rarity inside, then closed: its pick is a tag under the button.
    const advanced = filters(page).getByRole("button", { name: /Advanced Filters/ });
    await advanced.click();
    await chip(page, "Rarity", "Rare").click();
    await advanced.scrollIntoViewIfNeeded();
    if (big) await shot(page, "advanced-filters-open");
    await advanced.click();
    const tag = filters(page).locator(".pa-db-tag", { hasText: "Rarity: Rare" });
    await expect(tag).toBeVisible();
    expect(await nothingCut(page)).toEqual([]);
    if (!big) await shot(page, "whole-page-947");
    await tag.locator(".pa-db-tag-x").click();
    await expect(tag).toHaveCount(0);
  });
}

for (const [width, height] of [
  [1920, 1080],
  [1920, 947],
] as const) {
  test(`comparing at ${width} x ${height}: picked in Results, the printings window and the deck, seven at most, copies added and taken out`, async ({
    page,
  }) => {
    const seen = (name: string) => shot(page, height === 1080 ? name : `${name}-947`);
    await page.setViewportSize({ width, height });
    await signIn(page);
    // No deck open: its tabs put away (spec 0284).
    sql(`UPDATE working_deck SET tab_position = NULL WHERE owner_user_id = '${userId(testUser)}'`);
    await page.goto("/deck-builder");
    await filters(page).getByPlaceholder("Part of a name").fill("zzyzx goblin");
    await page.getByRole("button", { name: /^Search · / }).click();
    const bar = page.locator(".pa-db-compare-bar");
    const pictures = bar.locator(".pa-db-compare-pick");
    const count = bar.locator(".pa-db-compare-count");
    const open = bar.getByRole("button", { name: "Compare" });
    const pick = async (name: string) => {
      await tile(page, name).hover();
      await tile(page, name).getByTitle("Compare").click();
    };

    // One picked: the bar shows it and waits for a second.
    await expect(tile(page, "Zzyzx Goblin Scout 1")).toBeVisible();
    await expect(bar).toHaveCount(0);
    await pick("Zzyzx Goblin Scout 1");
    await expect(count).toHaveText("1 of 7: pick one more");
    await expect(open).toBeDisabled();
    // A picked card keeps its gold mark when the pointer leaves.
    await count.hover();
    await expect(tile(page, "Zzyzx Goblin Scout 1").locator(".pa-db-compared-mark")).toBeVisible();

    // Two printings of one card, from its printings window.
    await tile(page, "Zzyzx Goblin Chieftain").locator(".pa-db-card").click();
    const win = page.locator(".pa-db-window");
    for (const artist of ["A", "B"]) {
      await win.locator(".pa-db-printing", { hasText: `${MARK} Artist ${artist}` }).click();
      await win.getByRole("button", { name: "Compare" }).click();
    }
    await seen("compare-printings-window");
    await win.locator(".pa-window-close").click();
    await pick("Zzyzx Goblin Scout 2");
    await expect(count).toHaveText("4 of 7");
    await expect(page.locator(".pa-card-wait")).toHaveCount(0, { timeout: 30_000 });
    await seen("compare-bar-four");

    // The window: four in one row; + with no deck open makes one, − takes a copy out again.
    await open.click();
    await expect(win.locator(".pa-db-window-title")).toHaveText("Comparing 4 Cards");
    const cards = win.locator(".pa-db-compared");
    await expect(cards).toHaveCount(4);
    const rows = async () =>
      new Set(await cards.evaluateAll((all) => all.map((c) => c.getBoundingClientRect().top))).size;
    expect(await rows()).toBe(1);
    const board = (card: number, name: "Main" | "Side") =>
      cards.nth(card).locator(".pa-db-compared-board", { hasText: name });
    await expect(board(0, "Main").getByRole("button", { name: "−" })).toBeDisabled();
    await board(0, "Main").getByRole("button", { name: "+" }).click();
    await board(0, "Main").getByRole("button", { name: "+" }).click();
    await expect(board(0, "Main").locator("b")).toHaveText("2");
    await board(2, "Side").getByRole("button", { name: "+" }).click();
    await expect(board(2, "Side").locator("b")).toHaveText("1");
    await expect(board(1, "Side").locator("b")).toHaveText("0");
    await board(0, "Main").getByRole("button", { name: "−" }).click();
    await expect(board(0, "Main").locator("b")).toHaveText("1");
    await seen("compare-four");
    await page.keyboard.press("Escape");
    await expect(win).toHaveCount(0);
    // The deck has them, and one deck was made, not two.
    const madeId = new URL(page.url()).searchParams.get("deck");
    expect(madeId).toBeTruthy();
    made.push(madeId!);
    await expect(deck(page).locator(".pa-builder-card")).toHaveText(["Zzyzx Goblin Scout 1"]);
    await expect(deck(page).getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });

    // From a deck line: the same printing is the same pick, so pressing Compare there takes it out.
    const line = deck(page).locator(".pa-builder-line", { hasText: "Zzyzx Goblin Scout 1" });
    await line.hover();
    const compareLine = line.locator(".pa-builder-line-btn", { hasText: "Compare" });
    await compareLine.hover();
    await seen("compare-deck-line");
    await compareLine.click();
    await expect(count).toHaveText("3 of 7");
    await compareLine.click();
    await expect(count).toHaveText("4 of 7");

    // Seven, from a List row too; an eighth is refused in words, and the picks stay.
    await results(page).getByRole("button", { name: "List" }).click();
    const row = results(page).locator(".pa-db-row-place", { hasText: "Zzyzx Goblin Scout 3" });
    await row.hover();
    await seen("compare-list-row");
    await row.getByTitle("Compare").click();
    await results(page).getByRole("button", { name: "Pictures" }).click();
    for (const i of [4, 5]) await pick(`Zzyzx Goblin Scout ${i}`);
    await expect(count).toHaveText("7 of 7");
    await pick("Zzyzx Goblin Scout 6");
    await expect(count).toHaveText("7 is the most. Take one out first.");
    await expect(pictures).toHaveCount(7);
    await seen("compare-bar-full");

    // Seven in two rows, every card and button inside the window, nothing scrolled.
    await open.click();
    await expect(cards).toHaveCount(7);
    expect(await rows()).toBe(2);
    const outside = await win.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return [...el.querySelectorAll(".pa-db-compared, .pa-db-stepper")].filter((c) => {
        const b = c.getBoundingClientRect();
        return b.left < box.left || b.right > box.right || b.top < box.top || b.bottom > box.bottom;
      }).length;
    });
    expect(outside).toBe(0);
    await seen("compare-seven");
    await win.locator(".pa-window-close").click();

    // One taken out makes room; Clear puts the bar away.
    await pictures.first().getByTitle("Take out").click();
    await expect(count).toHaveText("6 of 7");
    await bar.getByRole("button", { name: "Clear" }).click();
    await expect(bar).toHaveCount(0);
  });
}

test("a player who is not an administrator has the Deck Builder button and its page (Gate A)", async ({
  page,
}) => {
  await signInAs(page, secondUser, secondPassword);
  await page.goto("/decks");
  const button = page.locator(".pa-nav a", { hasText: "Deck Builder" });
  await expect(button).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(/\/deck-builder/);
  await expect(page.locator(".pa-db-layout")).toBeVisible();
});

for (const height of [1080, 947]) {
  test(`the card-size slider at 1920 x ${height}: every stop from edge to edge, no card cut, squashed or jumping on the way`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1920, height });
    await signIn(page);
    await page.goto("/deck-builder");
    await filters(page).getByPlaceholder("Part of a name").fill("zzyzx");
    await page.getByRole("button", { name: /^Search · / }).click();
    const tiles = results(page).locator(".pa-db-tile");
    await expect(tiles.first().locator(".pa-db-card")).toBeVisible();
    const slider = results(page).locator(".pa-db-size input");

    // Bigger to the end, smaller to the other end, back to five; at each stop the glide is held at
    // its start, its middle and its end, so the result does not hang on how fast this machine is.
    const seen = await slider.evaluate(async (input: HTMLInputElement) => {
      const column = document.querySelector(".pa-db-results-scroll")!;
      const box = column.getBoundingClientRect();
      const shape = 680 / 488;
      const drawn = () =>
        new Map(
          [...document.querySelectorAll<HTMLElement>(".pa-db-tile")]
            .filter((t) => t.querySelector(".pa-db-card"))
            .map((t) => [
              t.querySelector(".pa-db-caption")!.textContent,
              { card: t.querySelector(".pa-db-card")!.getBoundingClientRect(), node: t },
            ]),
        );
      const faults: string[] = [];
      const stops: number[] = [];
      for (const value of [4, 5, 6, 5, 4, 3, 2, 1, 0, 1, 2, 3, 6, 0, 3]) {
        const was = drawn();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
          input,
          String(value),
        );
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
        const glides = document
          .getAnimations()
          .filter((a) => (a.effect as KeyframeEffect).target?.classList.contains("pa-db-tile"));
        glides.forEach((a) => a.pause());
        for (const at of [0, 110, 219]) {
          glides.forEach((a) => (a.currentTime = at));
          for (const [name, { card, node }] of drawn()) {
            const where = `${name}, stop ${value}, ${at} ms`;
            if (card.left < box.left - 0.5 || card.right > box.right + 0.5)
              faults.push(`${where}: cut at the side`);
            if (Math.abs(card.height / card.width - shape) > 0.02)
              faults.push(`${where}: squashed`);
            const old = was.get(name);
            if (old && old.node !== node) faults.push(`${where}: drawn anew`);
            if (
              at === 0 &&
              old &&
              Math.hypot(card.left - old.card.left, card.top - old.card.top) > 1.5
            )
              faults.push(`${where}: jumped`);
          }
          for (const [name, { card }] of was)
            if (card.bottom > box.top && card.top < box.bottom && !drawn().has(name))
              faults.push(`${name}, stop ${value}, ${at} ms: gone from sight`);
        }
        glides.forEach((a) => a.finish());
        const now = [...drawn().values()].map((d) => d.card);
        const row = now.filter((c) => Math.abs(c.top - now[0]!.top) < 1);
        stops.push(row.length);
        if (
          Math.abs(row[0]!.left - box.left - 22) > 1 ||
          Math.abs(box.right - row.at(-1)!.right - 22) > 1
        )
          faults.push(`stop ${value}: the row does not reach the edges`);
        if (glides.length === 0) faults.push(`stop ${value}: nothing glided`);
        // The next stop once the cards that left are taken away.
        await new Promise((done) => setTimeout(done, 260));
      }
      return { faults, stops };
    });
    expect(seen.faults).toEqual([]);
    expect(seen.stops).toEqual([4, 3, 2, 3, 4, 5, 6, 7, 8, 7, 6, 5, 2, 8, 5]);

    // The biggest: a whole card fits in sight; the top left card stays after a scroll.
    await slider.fill("6");
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const view = (await results(page).locator(".pa-db-results-scroll").boundingBox())!;
    const card = (await tiles.first().locator(".pa-db-card").boundingBox())!;
    expect(card.y + card.height).toBeLessThanOrEqual(view.y + view.height);
    await shot(page, `card-size-two-${height}`);

    // The smallest; pointing at a card shows its whole name and the small buttons.
    await slider.fill("0");
    await page.waitForFunction(() => document.getAnimations().length === 0);
    await tile(page, "Zzyzx Goblin Chieftain").hover();
    const caption = tile(page, "Zzyzx Goblin Chieftain").locator(".pa-db-caption");
    expect(await caption.evaluate((c) => c.scrollWidth <= c.clientWidth)).toBe(true);
    // "Can't be played yet" stands whole on the small card.
    const band = tile(page, "Zzyzx Goblin Chieftain").locator(".pa-db-band");
    expect(
      await band.evaluate((b) => {
        const words = document.createRange();
        words.selectNodeContents(b);
        return words.getBoundingClientRect().width <= b.getBoundingClientRect().width;
      }),
    ).toBe(true);
    await shot(page, `card-size-eight-${height}`);

    // Remembered on this computer; List has no slider.
    await page.reload();
    await expect(slider).toHaveValue("0");
    await results(page).getByRole("button", { name: "List" }).click();
    await expect(slider).toHaveCount(0);
    await results(page).getByRole("button", { name: "Pictures" }).click();
    await slider.fill("3");
  });
}

test("the List's columns: chosen, moved, sized, filtered by, and the same on another computer", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  sql(`UPDATE app_user SET list_columns = NULL WHERE user_id = '${userId(testUser)}'`);
  await signIn(page);
  const openList = async (on: Page) => {
    await on.goto("/deck-builder");
    await filters(on).getByPlaceholder("Part of a name").fill("zzyzx");
    await on.getByRole("button", { name: /^Search · / }).click();
    await results(on).getByRole("button", { name: "List", exact: true }).click();
    await expect(results(on).locator(".pa-db-row").first()).toBeVisible();
  };
  await openList(page);
  const list = results(page);
  const headings = list.locator(".pa-db-heading");
  const count = list.locator(".pa-db-results-count");
  const head = (name: string) =>
    list.locator(".pa-db-head", {
      has: page.locator(".pa-db-heading", { hasText: new RegExp(`^${name}`) }),
    });
  await expect(count).toHaveText("11 printings");

  // Set and Year on, Power off; the Name's own line can't be pressed.
  const menu = list.locator(".pa-db-columns");
  await menu.getByRole("button", { name: "Columns", exact: true }).click();
  for (const name of ["Set", "Year", "Mana Value", "Power"])
    await menu.getByRole("button", { name, exact: true }).click();
  await expect(menu.getByRole("button", { name: "Name", exact: true })).toBeDisabled();
  await shot(page, "columns-menu");
  await page.keyboard.press("Escape");
  await expect(menu.locator(".pa-db-menu")).toHaveCount(0);

  // Dragged: Set goes to Type's place.
  await head("Set").dragTo(head("Type"), { sourcePosition: { x: 14, y: 16 } });
  const order = ["Cost", "Name", "Set", "Type", "Toughness", "Rarity", "Year", "Mana Value"];
  await expect(headings).toHaveText(order);
  await expect(list.locator(".pa-db-row").first()).toContainText("E74");

  // Sized by the line at its right end.
  const wide = (await head("Name").boundingBox())!;
  await page.mouse.move(wide.x + wide.width, wide.y + 17);
  await page.mouse.down();
  await page.mouse.move(wide.x + wide.width + 60, wide.y + 17, { steps: 4 });
  await page.mouse.up();
  expect((await head("Name").boundingBox())!.width).toBeCloseTo(wide.width + 60, 0);

  // Wider than its place, the list slides and the names stay in sight.
  const scroller = list.locator(".pa-db-results-scroll");
  const nameAt = (await list.locator(".pa-db-row-name").first().boundingBox())!.x;
  await scroller.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  expect(await scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(50);
  expect((await list.locator(".pa-db-row-name").first().boundingBox())!.x).toBeCloseTo(nameAt, 0);
  await shot(page, "columns-slid");
  await scroller.evaluate((el) => (el.scrollLeft = 0));

  // Mana value 2 or more: the Spark (1) goes; its tag says so.
  await head("Mana Value").getByTitle("Filter by mana value").click();
  await list.getByPlaceholder("Smallest").fill("2");
  await expect(count).toHaveText("10 of 11 printings");
  await list.getByPlaceholder("Biggest").fill("1");
  await expect(list.getByText("The smallest is above the biggest.")).toBeVisible();
  await shot(page, "columns-numbers");
  await expect(count).toHaveText("10 of 11 printings");
  await list.getByPlaceholder("Biggest").fill("");
  await page.keyboard.press("Escape");
  // One set ticked: its count follows the other heading's filter.
  await head("Set").getByTitle("Filter by set").click();
  const setA = list.locator(".pa-db-tick-line", { hasText: "Test Set A" });
  const offered = Number(await setA.locator("span").last().innerText());
  await setA.click();
  await expect(count).toHaveText(`${offered} of 11 printings`);
  await shot(page, "columns-filter");
  await page.keyboard.press("Escape");
  const tags = list.locator(".pa-db-results-tags .pa-db-tag");
  await expect(tags).toHaveText(["Mana Value: 2 or more", "Set: E74A"]);
  await expect(list.locator(".pa-db-head-filters .pa-db-heading")).toHaveText([
    "Set",
    "Mana Value",
  ]);

  // Pictures too: no Spark, and the tags say why. An x takes its filter away.
  await list.getByRole("button", { name: "Pictures", exact: true }).click();
  await expect(tile(page, "Zzyzx Goblin Chieftain")).toBeVisible();
  await expect(tile(page, "Zzyzx Spark")).toHaveCount(0);
  await expect(tags).toHaveCount(2);
  await shot(page, "columns-pictures-tags");
  await tags.first().getByRole("button").click();
  await expect(tile(page, "Zzyzx Spark")).toBeVisible();

  // A new Search starts without them.
  await page.getByRole("button", { name: /^Search · / }).click();
  await expect(tags).toHaveCount(0);
  await expect(count).toHaveText("9 cards");

  // Another computer: the same columns, order and widths. Reset puts the starting ones back.
  const other = await (
    await browser.newContext({ viewport: { width: 1920, height: 947 } })
  ).newPage();
  await signIn(other);
  await openList(other);
  await expect(results(other).locator(".pa-db-heading")).toHaveText(order);
  const there = results(other).locator(".pa-db-head", { hasText: /^Name/ });
  expect((await there.boundingBox())!.width).toBeCloseTo(wide.width + 60, 0);
  await results(other).getByRole("button", { name: "Columns", exact: true }).click();
  await results(other).getByRole("button", { name: "Reset", exact: true }).click();
  await expect(results(other).locator(".pa-db-heading")).toHaveText([
    "Cost",
    "Name",
    "Type",
    "Power",
    "Toughness",
    "Rarity",
  ]);
  expect((await there.boundingBox())!.width).toBeCloseTo(wide.width, 0);
  await other.context().close();
});

test("a deck built for Commander: Search follows it, its check says what to fix, and the file with every detail", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const name = `${DECK} to play elsewhere`;
  // The Chieftain is a Game Changer; the Spark is banned in Commander, and one is allowed in Vintage.
  const facts = (card: string, legalities: string, changer: boolean) =>
    sql(
      `UPDATE card_printing SET legalities = '${legalities}', game_changer = ${changer} ` +
        `WHERE name = '${card}' AND artist LIKE '${MARK}%'`,
    );
  facts("Zzyzx Goblin Chieftain", '{"commander":"legal","vintage":"legal"}', true);
  facts("Zzyzx Spark", '{"commander":"banned","vintage":"restricted"}', false);
  facts("Zzyzx Goblin Tester", '{"commander":"legal"}', false);
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  const id = sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) ` +
      `VALUES (gen_random_uuid(), '${userId(testUser)}', '${name}') RETURNING working_deck_id`,
  ).split("\n")[0]!;
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name, set_code, collector_number) VALUES ` +
      `('${id}', 1, 2, 'Zzyzx Goblin Chieftain', 'E74A', '7'), ('${id}', 2, 1, 'Zzyzx Spark', 'E74A', '11')`,
  );
  await page.setViewportSize({ width: 1920, height: 947 });
  await signIn(page);
  await page.goto(`/deck-builder?deck=${id}`);
  await expect(deck(page).locator(".pa-builder-name")).toHaveText(name);
  const bar = deck(page).locator(".pa-builder-fold", { hasText: "check" });
  await expect(bar).toHaveCount(0);

  // Under the deck's name: built for Commander.
  await deck(page).getByRole("button", { name: "For Any Format" }).click({ timeout: 120_000 });
  await shot(page, "format-menu");
  await deck(page).getByRole("button", { name: "Commander", exact: true }).click();
  await expect(deck(page).getByRole("button", { name: "For Commander" })).toBeVisible();
  const format = filters(page).locator(".pa-db-format .pa-db-picker-open");
  await expect(format).toContainText("Commander, as this deck");
  await filters(page).getByPlaceholder("Part of a name").fill("zzyzx");
  // Cards, not printings: the Chieftain's three printings are one (spec 0298).
  await expect(chip(page, "Format", "Can Be Played").locator(".pa-db-count")).toHaveText("2");
  await expect(chip(page, "Format", "Banned").locator(".pa-db-count")).toHaveText("1");
  await expect(chip(page, "Format", "Only One Allowed")).toBeDisabled();

  // Its check, folded at the bottom of the deck; it never stops Put in Deck Depot.
  await expect(bar).toHaveText(/Commander Check\s*3 to fix/i);
  await bar.click();
  await expect(deck(page).locator(".pa-builder-drawer li")).toContainText([
    "The deck has 3 cards. Commander needs exactly 100, your commander included.",
    "Zzyzx Goblin Chieftain: 2 copies. Commander allows 1.",
    "Zzyzx Spark is banned in Commander.",
    "1 Game Changer: Zzyzx Goblin Chieftain.",
  ]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "format-check");

  // Search by it: the Game Changers alone, then the banned.
  const count = results(page).locator(".pa-db-results-count");
  await chip(page, "Game Changers", "Only").click();
  await page.getByRole("button", { name: /^Search · / }).click();
  await expect(count).toHaveText("1 card");
  await expect(tile(page, "Zzyzx Goblin Chieftain")).toBeVisible();
  await shot(page, "format-game-changers");
  await chip(page, "Game Changers", "Any").click();
  await chip(page, "Format", "Banned").click();
  await page.getByRole("button", { name: /^Search · / }).click();
  await expect(tile(page, "Zzyzx Spark")).toBeVisible();
  await expect(count).toHaveText("1 card");

  // Another format for this search only; its list has counts.
  await chip(page, "Format", "Can Be Played").click();
  await format.click();
  await shot(page, "format-filter-list");
  await filters(page).locator(".pa-db-menu-item", { hasText: "Vintage" }).click();
  await expect(format).toHaveText(/^Vintage/);
  await expect(filters(page).getByText("Game Changers", { exact: true })).toHaveCount(0);
  await expect(deck(page).getByRole("button", { name: "For Commander" })).toBeVisible();

  // Kept with the deck: opened again, Search is Commander's.
  await page.reload();
  await expect(format).toContainText("Commander, as this deck", { timeout: 120_000 });

  // Download asks which file.
  await deck(page).getByRole("button", { name: "Download" }).click();
  await shot(page, "format-download");
  const saving = page.waitForEvent("download");
  await deck(page).getByRole("button", { name: "Every Card's Details" }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe(`${name}.json`);
  const written = JSON.parse(readFileSync(await file.path(), "utf-8")) as object;
  expect(written).toMatchObject({
    deck_name: name,
    format: "commander",
    summary: { mainboard_cards: 3, mainboard_unique_cards: 2 },
    mainboard: [
      { quantity: 2, name: "Zzyzx Goblin Chieftain", set_code: "e74a", mana_value: 3 },
      { quantity: 1, name: "Zzyzx Spark", legalities: { commander: "banned" } },
    ],
  });

  // For any format again: no check, and Search lets go of Commander.
  await deck(page).getByRole("button", { name: "For Commander" }).click();
  await deck(page).getByRole("button", { name: "Any Format" }).click();
  await expect(bar).toHaveCount(0);
  await expect(format).toHaveText(/^Any/);
});

test("adding the printing on show, Side + and the picked cards; nothing fits, and what to take off; the search is there on coming back", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  sql(`UPDATE working_deck SET tab_position = NULL WHERE owner_user_id = '${userId(testUser)}'`);
  await page.goto("/deck-builder");
  const name = filters(page).getByPlaceholder("Part of a name");
  const search = filters(page).getByRole("button", { name: /^Search · / });
  await name.fill("zzyzx goblin");
  // The Chieftain, the Tester and the Scouts.
  await expect(search).toHaveText(`Search · ${SCOUTS + 2} Cards`);
  await search.click();

  // The List is of printings: the Chieftain has 3.
  await results(page).getByRole("button", { name: "List" }).click();
  await expect(search).toHaveText(`Search · ${SCOUTS + 4} Printings`);
  await results(page).getByRole("button", { name: "Pictures" }).click();
  await tile(page, "Zzyzx Goblin Scout 1").hover();
  await tile(page, "Zzyzx Goblin Scout 1").getByRole("button", { name: "Side +" }).click();
  // Into the folded Sideboard bar, which counts it.
  const side = deck(page).getByRole("button", { name: /Sideboard/ });
  await expect(side).toHaveText(/Sideboard\s*1$/);
  await side.click();
  const lines = deck(page).locator(".pa-builder-card");
  await expect(lines).toHaveText(["Zzyzx Goblin Scout 1"]);
  await expect(page).toHaveURL(/deck=/);
  made.push(new URL(page.url()).searchParams.get("deck")!);
  await tile(page, "Zzyzx Goblin Scout 1").hover();
  await shot(page, "side-plus");

  // Two picked: 1 of each to the deck.
  for (const i of [2, 3]) {
    await tile(page, `Zzyzx Goblin Scout ${i}`).hover();
    await tile(page, `Zzyzx Goblin Scout ${i}`).getByTitle("Compare").click();
  }
  const bar = page.locator(".pa-db-compare-bar");
  await shot(page, "compare-bar-adds");
  await bar.getByRole("button", { name: "Add 1 of Each" }).click();
  await expect(lines).toHaveText([
    "Zzyzx Goblin Scout 2",
    "Zzyzx Goblin Scout 3",
    "Zzyzx Goblin Scout 1",
  ]);
  await bar.getByRole("button", { name: "Clear" }).click();

  // Nothing is a Zzyzx goblin with 99 power: the 99 is what to take off.
  const power = filters(page).locator(".pa-db-pair input").first();
  await power.fill("99");
  await expect(search).toHaveText("Search · 0 Cards");
  const advice = filters(page).locator(".pa-db-loosen");
  await expect(advice).toContainText(`Without Power: 99 or more, ${SCOUTS + 2} do.`);
  await shot(page, "nothing-fits");
  await advice.getByRole("button", { name: "Take It Off" }).click();
  await expect(search).toHaveText(`Search · ${SCOUTS + 2} Cards`);

  // The note beside a filter, wholly in sight.
  await filters(page).getByText("Contains", { exact: true }).hover();
  const note = page.locator(".pa-db-filter-note");
  await expect(note).toContainText("All of these colors, and maybe more.");
  await shot(page, "filter-note");
  const over = (await note.boundingBox())!;
  expect(over.y + over.height).toBeLessThanOrEqual(1080);

  // Away and back: the words, the results and the way they show are as they were.
  await results(page).getByRole("button", { name: "List" }).click();
  await page.locator(".pa-nav a", { hasText: "Deck Depot" }).click();
  await expect(page).toHaveURL(/\/decks/);
  await page.locator(".pa-nav a", { hasText: "Deck Builder" }).click();
  await expect(name).toHaveValue("zzyzx goblin");
  await expect(results(page).locator(".pa-db-results-count")).toHaveText(`${SCOUTS + 4} printings`);
  await filters(page).getByRole("button", { name: "Clear" }).click();
  await page.reload();
  await expect(name).toHaveValue("");
});
