// Spec 0298 (Decision 173, Canvas 94) -- the Deck Builder's looks and windows,
// by real clicks at 1920 x 1080: the List's columns whole, Put in Deck Depot's
// and Deck Stats' ways to close, a filter's number the same as Search's, one
// shape of text box on every page, and the + menu's small x.
//
// CI's stack holds no card list, so the four printings it needs go in for the
// run (psql in the stack's database) and come out afterwards.

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { shot } from "./game-kit";
import { deckRow, emailOf, signIn, testUser } from "./helpers";
import { until } from "./waits";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-looks";

test.describe.configure({ mode: "serial" });
test.skip(!container, "needs PROXIC_E2E_CONTAINER (psql in the stack's database)");
test.use({ viewport: { width: 1920, height: 1080 } });

function sql(statement: string): string {
  const db = container!.replace("arena-server", "postgres");
  return execFileSync(
    "docker",
    ["exec", db, "sh", "-c", `psql -U "$POSTGRES_USER" -d proxic -Atc "${statement}"`],
    { encoding: "utf-8" },
  ).trim();
}

const TWIN = "Zzyzx Twin";
const LONG = "Zzyzx, Guardian of the Long and Winding Northern Fields";
const OWNER = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);

/** One printing of a creature, in the live card list. */
const printing = (name: string, set: string, number: number, rarity: string) =>
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, power, toughness, rarity, set_code, ` +
      `set_name, set_type, collector_number, lang, released_at, paper, games, promo, promo_types, frame_effects, ` +
      `finishes, artist, reserved, full_art, game_changer, image_png, legalities, keywords, related_parts, card_faces, ` +
      `layout, content_kind, colors_mask, identity_mask, produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, ` +
      `pips_g, pips_c, back_mana_cost) ` +
      `SELECT live_slot, gen_random_uuid(), '${name}', lower('${name}'), '{1}{W}', 2, 'Creature — Human Soldier', ` +
      `'Creature — Human Soldier', '', '', 'W', 'W', '', '', '2', '2', '${rarity}', '${set}', 'Test Set', 'expansion', ` +
      `'${number}', 'en', '2030-01-01', true, 'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, ` +
      `'https://cards.invalid/${set}.png', '{}', '[]', '[]', '[]', 'normal', 'card', 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, '' ` +
      `FROM card_list_state WHERE id = 1`,
  );

/** A deck of [lines]; with [depot], Deck Depot has the same one. */
function made(name: string, lines: [number, string][], depot = false): string {
  const id = randomUUID();
  const origin = depot ? randomUUID() : null;
  if (origin)
    sql(
      `INSERT INTO imported_deck (deck_id, display_name, source_filename, total_cards, distinct_cards, ` +
        `import_schema_version, owner_user_id) VALUES ('${origin}', '${name}', 'looks', 60, 1, 1, '${OWNER()}')`,
    );
  sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name, origin_deck_id, origin_version) ` +
      `VALUES ('${id}', '${OWNER()}', '${name}', ${origin ? `'${origin}', 1` : "NULL, NULL"})`,
  );
  lines.forEach(([quantity, card], i) => {
    sql(
      `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name) VALUES ('${id}', ${i + 1}, ${quantity}, '${card}')`,
    );
    if (origin)
      sql(
        `INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, resolution_status) ` +
          `VALUES ('${origin}', ${i + 1}, ${quantity}, '${card}', '${card}', 'RESOLVED')`,
      );
  });
  return id;
}

const clean = () => {
  sql("DELETE FROM working_deck WHERE display_name LIKE 'Looks %'");
  sql("DELETE FROM imported_deck WHERE display_name LIKE 'Looks %'");
  sql(`DELETE FROM card_printing WHERE artist = '${MARK}'`);
};

let slotWasEmpty = false;
let switchedAt = "";

test.beforeAll(() => {
  clean();
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  printing(TWIN, "e98a", 1, "uncommon");
  printing(TWIN, "e98b", 2, "uncommon");
  printing(LONG, "e98a", 3, "uncommon");
  // A type the filters offer; a full card list has it already.
  sql(
    `INSERT INTO card_catalog (slot, catalog, position, value) SELECT live_slot, 'card-types', 2980000, 'Creature' ` +
      `FROM card_list_state WHERE id = 1 AND NOT EXISTS (SELECT 1 FROM card_catalog WHERE catalog = 'card-types' ` +
      `AND value = 'Creature' AND slot = live_slot)`,
  );
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
});

test.afterAll(() => {
  clean();
  sql("DELETE FROM card_catalog WHERE catalog = 'card-types' AND position = 2980000");
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? `'${switchedAt}'` : "NULL"} WHERE id = 1`,
  );
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
});

test.beforeEach(async ({ page }) => signIn(page));

const seen = (page: Page, name: string) => shot(page, join(SHOTS, `${name}.png`));
const window = (page: Page) => page.locator(".pa-db-window");
const search = (page: Page) => page.getByRole("button", { name: /^Search · / });

test("F-0298-A, F-0298-D: a filter's number is Search's, in Pictures and the List, and the List's columns show whole", async ({
  page,
}) => {
  await page.goto("/deck-builder");
  await page.getByPlaceholder("Part of a name").fill("zzyzx twin");
  const creature = page.locator(".pa-db-chip", { hasText: /^Creature/ }).locator(".pa-db-count");
  await expect(search(page)).toHaveText("Search · 1 Card");
  await expect(creature).toHaveText("1");
  await search(page).click();
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(search(page)).toHaveText("Search · 2 Printings");
  await expect(creature).toHaveText("2");

  const row = page.locator(".pa-db-row").first();
  await expect(row).toContainText("Uncommon");
  await seen(page, "looks-list");
  // A long name or type may be shortened in its column; every column, and all of Rarity, shows,
  // the sorted heading's arrow included. Null while the List has no row: a new order empties it
  // and draws its rows a moment later.
  const look = () =>
    page.locator(".pa-db-results").evaluate((results) => {
      const heads = [...results.querySelectorAll(".pa-db-heading")];
      const rarity = results.querySelector(".pa-db-row")?.lastElementChild;
      if (!rarity) return null;
      const list = results.querySelector(".pa-db-results-scroll")!;
      const edge = list.getBoundingClientRect().left + list.clientWidth;
      return [...heads, rarity]
        .filter((c) => c.getBoundingClientRect().right > edge + 1 || c.scrollWidth > c.clientWidth)
        .map((c) => c.textContent);
    });
  const cut = async () => {
    let found = await look();
    await until(async () => (found ??= await look()) !== null, 5_000);
    return found;
  };
  const headings = page.locator(".pa-db-heading");
  await expect(headings).toHaveCount(6);
  expect(await cut()).toEqual([]);
  for (const name of ["Cost", "Name", "Type", "Power", "Toughness", "Rarity"]) {
    await headings.filter({ hasText: name }).click();
    await expect(headings.filter({ hasText: name })).toHaveText(`${name} ▲`);
    await expect(row).toBeVisible();
    expect(await cut()).toEqual([]);
  }
});

test("F-0298-B: Put in Deck Depot's window, for a deck that has not changed, closes three ways", async ({
  page,
}) => {
  const id = made("Looks Untouched", [[60, "Mountain"]], true);
  await page.goto(`/deck-builder?deck=${id}`);
  const put = page.getByRole("button", { name: "Put in Deck Depot" });
  const ways: [string, () => Promise<void>][] = [
    ["the x", () => window(page).getByTitle("Close").click()],
    ["Escape", () => page.keyboard.press("Escape")],
    ["a click outside", () => page.mouse.click(40, 540)],
  ];
  for (const [way, close] of ways) {
    await put.click();
    await expect(window(page), way).toContainText(
      "The cards are the same, so updating Looks Untouched keeps its record (0-0).",
    );
    if (way === "the x") await seen(page, "looks-put-in-deck-depot");
    await close();
    await expect(window(page), way).toHaveCount(0);
  }
});

test("F-0298-C: Deck Stats shows By Turn 6 beside a long name, and Escape closes it after a sample hand", async ({
  page,
}) => {
  const id = made("Looks Long", [
    [4, LONG],
    [56, TWIN],
  ]);
  await page.goto(`/deck-builder?deck=${id}`);
  await page.getByRole("button", { name: "Deck Stats" }).click();
  await expect(window(page).locator(".pa-db-window-title")).toHaveText("Deck Stats: Looks Long");
  const odds = window(page).locator(".pa-db-stats-odds");
  await expect(odds.locator("tr", { hasText: LONG })).toContainText("60.1%");
  await seen(page, "looks-deck-stats");
  const past = await odds.evaluate((part) => {
    const scroller = part.querySelector(".pa-db-stats-odds-scroll")!;
    const edge = scroller.getBoundingClientRect().left + scroller.clientWidth;
    return [...part.querySelectorAll("th, td")]
      .filter((c) => c.getBoundingClientRect().right > edge + 1)
      .map((c) => c.textContent);
  });
  expect(past).toEqual([]);
  await window(page).getByRole("button", { name: "Show a Sample Hand" }).click();
  await expect(window(page).locator(".pa-db-hand-card")).toHaveCount(7);
  await page.keyboard.press("Escape");
  await expect(window(page)).toHaveCount(0);
});

test("F-0298-E: every text box and pick-list is one shape, on every page", async ({ page }) => {
  const shapes = () =>
    page
      .locator("input.pa-input:visible, select.pa-select:visible, .pa-db-picker-open:visible")
      .evaluateAll((boxes) => [
        ...new Set(
          boxes.map(
            (b) => `${(b as HTMLElement).offsetHeight} high, ${getComputedStyle(b).borderRadius}`,
          ),
        ),
      ]);
  made("Looks Shared", [[60, "Mountain"]], true);
  for (const path of ["/deck-builder", "/account", "/decks", "/lobby", "/admin"]) {
    await page.goto(path);
    // Deck Depot: a deck's name being changed, beside its Share With pick-list.
    if (path === "/decks") {
      await deckRow(page, "Looks Shared").click();
      await page.getByRole("button", { name: "Rename" }).click();
    }
    await expect(page.locator("input.pa-input:visible").first(), path).toBeVisible();
    expect(await shapes(), path).toEqual(["40 high, 8px"]);
  }
  await page.context().clearCookies();
  await page.goto("/login");
  await expect(page.locator("input.pa-input:visible").first()).toBeVisible();
  expect(await shapes(), "Sign In").toEqual(["40 high, 8px"]);
});

test("F-0298-F: the + menu's x asks, then deletes; a long name stays on its line", async ({
  page,
}) => {
  const long = `Looks ${"A Very Long Deck Name ".repeat(3).trim()}`;
  made(long, [[1, "Mountain"]]);
  made("Looks Short", [[1, "Mountain"]]);
  await page.goto("/deck-builder");
  await page.locator(".pa-db-tab-plus").click();
  const row = (name: string) =>
    page
      .locator(".pa-db-menu .pa-builder-decks li")
      .filter({ has: page.getByText(name, { exact: true }) });
  const x = row(long).getByTitle("Delete Deck");
  await expect(x).toBeVisible();
  await x.hover();
  await seen(page, "looks-plus-menu");
  const heights = await page
    .locator(".pa-db-menu .pa-builder-decks li")
    .evaluateAll((rows) => rows.map((r) => (r as HTMLElement).offsetHeight));
  expect([...new Set(heights)]).toHaveLength(1);
  await x.click();
  await expect(page.locator(".pa-ask")).toContainText(`Delete ${long}?`);
  await page.locator(".pa-ask").getByRole("button", { name: "Delete Deck" }).click();
  await expect(row(long)).toHaveCount(0);
  await expect(row("Looks Short")).toBeVisible();
  expect(sql(`SELECT count(*) FROM working_deck WHERE display_name = '${long}'`)).toBe("0");
});
