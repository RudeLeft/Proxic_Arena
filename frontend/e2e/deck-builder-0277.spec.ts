// Spec 0277 (Phase 13 step 7, Decision 153, Canvas 79) -- the deck stats by
// real clicks, as the administrator RudeLeft: Canvas 79's Rakdos Goblins (60
// cards) with two Duress in its sideboard, opened in the Deck Builder; Deck
// stats opens the window; the numbers players read (types, the curve's bar
// labels under each switch and its legend, Red's light mark, the land odds,
// Krenko's draw odds row); nothing cut, wrapped or overlapping at 1920 x 1080
// and 1920 x 947, only the draw odds rows scrolling; Show a sample hand shows
// seven cards, none from the sideboard, Draw a card eight, New hand seven,
// Back to stats the stats again; X and Escape close it.
//
// CI's stack holds no card list, so this file puts the printings it needs in
// it (psql in the stack's database, PROXIC_E2E_CONTAINER, as specs 0274 and
// 0275 do): real cards in a made-up set, with the colors and mana they make.
// The deck is written straight into the stack's database. All of it is taken
// out afterwards. Screenshots to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { emailOf, signIn, testUser } from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0277";
const DECK = "Rakdos Goblins 0277";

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

const q = (text: string) => `'${text.replace(/'/g, "''")}'`;

// name, copies, cost, mana value, type line, identity, makes (masks: W 1, U 2, B 4, R 8, G 16)
type Card = [string, number, string, number, string, number, number];
const RAKDOS: Card[] = [
  ["Goblin Bushwhacker", 4, "{R}", 1, "Creature — Goblin Warrior", 8, 0],
  ["Goblin Guide", 4, "{R}", 1, "Creature — Goblin Scout", 8, 0],
  ["Mogg Fanatic", 4, "{R}", 1, "Creature — Goblin", 8, 0],
  ["Goblin Chieftain", 4, "{1}{R}{R}", 3, "Creature — Goblin", 8, 0],
  ["Goblin Warchief", 4, "{1}{R}{R}", 3, "Creature — Goblin Warrior", 8, 0],
  ["Goblin Ringleader", 4, "{3}{R}", 4, "Creature — Goblin", 8, 0],
  ["Krenko, Mob Boss", 2, "{2}{R}{R}", 4, "Legendary Creature — Goblin Warrior", 8, 0],
  ["Lightning Bolt", 4, "{R}", 1, "Instant", 8, 0],
  ["Thoughtseize", 4, "{B}", 1, "Sorcery", 4, 0],
  ["Terminate", 2, "{B}{R}", 2, "Instant", 12, 0],
  ["Kolaghan's Command", 2, "{1}{B}{R}", 3, "Instant", 12, 0],
  ["Fell the Profane // Fell Mire", 2, "{2}{B}{B}", 4, "Instant // Land", 4, 4],
  ["Blood Crypt", 4, "", 0, "Land — Swamp Mountain", 12, 12],
  ["Dragonskull Summit", 4, "", 0, "Land", 12, 12],
  ["Mountain", 10, "", 0, "Basic Land — Mountain", 8, 8],
  ["Swamp", 2, "", 0, "Basic Land — Swamp", 4, 4],
];
const DURESS: Card = ["Duress", 2, "{B}", 1, "Sorcery", 4, 0];
/** A wide deck for the scrolling draw odds: 20 one-copy spells more (made up), 36 rows. */
const WIDE: Card[] = Array.from({ length: 20 }, (_, i): Card => [
  `Zzyzx Spark ${String.fromCharCode(65 + i)}`,
  1,
  "{R}",
  1,
  "Instant",
  8,
  0,
]);
const WIDE_DECK = `${DECK} wide`;

/** One printing in the live list, marked as this file's: no picture anywhere (the words show). */
function printing([name, , cost, cmc, type, identity, makes]: Card, number: number) {
  const letters = (mask: number) =>
    ["W", "U", "B", "R", "G"].filter((_, i) => mask & (1 << i)).join(",");
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, power, toughness, rarity, set_code, ` +
      `set_name, set_type, collector_number, lang, released_at, paper, games, promo, promo_types, frame_effects, ` +
      `finishes, artist, reserved, full_art, game_changer, image_png, legalities, keywords, related_parts, card_faces, ` +
      `layout, content_kind, colors_mask, identity_mask, produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, ` +
      `pips_g, pips_c, back_mana_cost) ` +
      `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), '${randomUUID()}', ${q(name)}, lower(${q(name)}), ` +
      `${q(cost)}, ${cmc}, ${q(type)}, ${q(type)}, '', '', '${letters(identity)}', '${letters(identity)}', ` +
      `'${letters(makes)}', '', '', '', 'rare', 'e77a', 'Test Set 0277', 'expansion', '${number}', 'en', ` +
      `'2030-02-02', true, 'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, ` +
      `'https://cards.invalid/0277.png', '{}', '[]', '[]', '[]', 'normal', 'card', ` +
      `${identity}, ${identity}, ${makes}, 0, 0, 0, 0, 0, 0, 0, ''`,
  );
}

const userId = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);

let deckId = "";
let wideId = "";
let slotWasEmpty = false;
let switchedAt = "";

test.beforeAll(() => {
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  [...RAKDOS, DURESS, ...WIDE].forEach((card, i) => printing(card, i + 1));
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE ${q(`${DECK}%`)} AND owner_user_id = '${userId()}'`,
  );
  deckId = workingDeck(DECK, [...RAKDOS, DURESS]);
  wideId = workingDeck(WIDE_DECK, [...RAKDOS, DURESS, ...WIDE]);
});

/** A working deck of [cards] (Duress in the sideboard), straight into the database; its id. */
function workingDeck(name: string, cards: Card[]): string {
  const id = randomUUID();
  sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) VALUES ('${id}', '${userId()}', ${q(name)})`,
  );
  const rows = cards.map(
    ([card, copies], i) =>
      `('${id}', ${i}, ${copies}, ${q(card)}, 'E77A', '${i + 1}', ${card === "Duress"})`,
  );
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name, set_code, collector_number, sideboard) VALUES ${rows.join(", ")}`,
  );
  return id;
}

test.afterAll(() => {
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE ${q(`${DECK}%`)} AND owner_user_id = '${userId()}'`,
  );
  sql(`DELETE FROM card_printing WHERE artist = '${MARK}'`);
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? `'${switchedAt}'` : "NULL"} WHERE id = 1`,
  );
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
});

const statsWindow = (page: Page) => page.locator(".pa-db-stats");
const part = (page: Page, title: string) =>
  statsWindow(page).locator(".pa-db-stats-sec", {
    has: page.locator(".pa-db-stats-head", { hasText: title }),
  });
const barLabels = (page: Page, title: string) => part(page, title).locator(".pa-db-chart-slot b");

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

async function openStats(page: Page, height: number, id = deckId, name = DECK) {
  await page.setViewportSize({ width: 1920, height });
  await signIn(page);
  await page.goto(`/deck-builder?deck=${id}`);
  await page
    .locator(".pa-db-results-head")
    .getByRole("button", { name: "Deck stats" })
    .click({ timeout: 180_000 });
  await expect(statsWindow(page).getByText(`${name}: deck stats`)).toBeVisible();
}

/** The window's words: none cut or wrapped, the window on screen, columns apart, only the draw odds scrolling. */
async function nothingCut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const win = document.querySelector(".pa-db-stats")!.getBoundingClientRect();
    if (win.top < 0 || win.bottom > innerHeight || win.left < 0 || win.right > innerWidth)
      bad.push("the window runs off the screen");
    const one = [
      ".pa-db-window-title",
      ".pa-db-stats-big span",
      ".pa-db-stats-head",
      ".pa-db-stats-switch button",
      ".pa-db-stats-type",
      ".pa-db-stats-table th",
      ".pa-db-stats-table td",
      ".pa-db-chart-slot b",
      ".pa-db-chart-axis span",
      ".pa-db-stats-legend span",
      ".pa-db-stats .pa-btn",
    ];
    for (const el of document.querySelectorAll<HTMLElement>(one.join(","))) {
      if (el.getBoundingClientRect().width === 0) continue;
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`cut: ${el.className} "${el.textContent}"`);
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1)
          bad.push(`wrapped: ${el.className} "${el.textContent}"`);
      }
    }
    // The bar numbers sit apart from each other.
    const labels = [...document.querySelectorAll(".pa-db-chart-slot b")].map((b) =>
      b.getBoundingClientRect(),
    );
    labels.forEach((a, i) => {
      const b = labels[i + 1];
      if (b && Math.abs(a.top - b.top) < a.height && a.right > b.left + 1)
        bad.push(`bar numbers ${i} and ${i + 1} overlap`);
    });
    const cols = [...document.querySelectorAll<HTMLElement>(".pa-db-stats-col")];
    cols.forEach((col, i) => {
      const r = col.getBoundingClientRect();
      if (r.bottom > win.bottom) bad.push(`column ${i + 1} runs below the window`);
      if (i < 2 && col.scrollHeight > col.clientHeight + 1) bad.push(`column ${i + 1} overflows`);
      for (const sec of col.querySelectorAll(".pa-db-stats-sec"))
        if (sec.getBoundingClientRect().right > r.right + 1)
          bad.push(`a part of column ${i + 1} is wider than it`);
      const next = cols[i + 1]?.getBoundingClientRect();
      if (next && r.right > next.left) bad.push(`columns ${i + 1} and ${i + 2} overlap`);
    });
    if (document.documentElement.scrollHeight > innerHeight + 1) bad.push("the page scrolls");
    return bad;
  });
}

test("Deck stats shows Rakdos Goblins' numbers, nothing cut, at 1920 x 1080", async ({ page }) => {
  test.setTimeout(300_000);
  await openStats(page, 1080);
  const win = statsWindow(page);
  await expect(win.locator(".pa-db-stats-top .pa-db-stats-big")).toHaveText(
    "60cards2.15average mana value20lands",
  );
  await expect(part(page, "Card types").locator(".pa-db-stats-type")).toHaveText([
    "Creatures2643%",
    "Instants1017%",
    "Sorceries47%",
    "Lands2033%",
  ]);
  await expect(part(page, "Card types").locator(".pa-db-stats-note")).toHaveText(
    "Fell the Profane // Fell Mire counts as an instant: a double-faced card counts by its front face.",
  );
  const mana = part(page, "Mana symbols and sources");
  await expect(mana.locator("tbody tr")).toHaveText(["Black1212", "Red4418!"]);
  await expect(mana.locator("tbody tr").nth(1).locator(".pa-builder-mark-warn")).toBeVisible();
  await expect(mana.locator(".pa-db-stats-note")).toHaveText(
    "22 cards make mana. Red is light: fewer cards make it than half its symbols.",
  );
  await expect(barLabels(page, "Mana curve")).toHaveText([
    "0",
    "20",
    "2",
    "10",
    "8",
    "0",
    "0",
    "0",
  ]);
  await expect(part(page, "Mana curve").locator(".pa-db-stats-note")).toHaveText(
    "Average mana value 2.15 · the 20 lands are not counted.",
  );
  const lands = part(page, "Lands in the opening hand");
  await expect(lands.locator(".pa-db-stats-big")).toHaveText(
    "2.3lands on average71.7%chance of 2 to 4",
  );
  await expect(barLabels(page, "Lands in the opening hand")).toHaveText([
    "4.8%",
    "20%",
    "32%",
    "27%",
    "12%",
    "3.1%",
    "0.4%",
    "0.02%",
  ]);
  await expect(lands.locator(".pa-db-stats-note")).toHaveText(
    "Lands in the first 7 cards. Gold: 2 to 4 lands. 0 or 1 land: 24.7% · 5 or more: 3.6%.",
  );
  const odds = part(page, "Draw odds");
  await expect(odds.locator("tbody tr", { hasText: "Krenko, Mob Boss" })).toHaveText(
    "Krenko, Mob Boss222.1%28.0%36.3%",
  );
  await expect(odds.locator("tbody tr")).toHaveCount(16);
  await expect(odds.locator("tbody tr").first()).toHaveText("Goblin Bushwhacker439.9%48.8%60.1%");
  await expect(odds.getByText("Duress")).toHaveCount(0);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "stats-window");

  await part(page, "Mana curve").getByRole("button", { name: "By type" }).click();
  await expect(part(page, "Mana curve").locator(".pa-db-stats-legend span")).toHaveText([
    "Creatures 26",
    "Instants 10",
    "Sorceries 4",
  ]);
  await expect(barLabels(page, "Mana curve")).toHaveText([
    "0",
    "20",
    "2",
    "10",
    "8",
    "0",
    "0",
    "0",
  ]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "curve-by-type");
  await part(page, "Mana curve").getByRole("button", { name: "By color" }).click();
  await expect(part(page, "Mana curve").locator(".pa-db-stats-legend span")).toHaveText([
    "Black 6",
    "Red 30",
    "Multicolor 4",
  ]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "curve-by-color");

  await win.getByRole("button", { name: "Close" }).click();
  await expect(win).toHaveCount(0);
  await page.locator(".pa-db-results-head").getByRole("button", { name: "Deck stats" }).click();
  await expect(win).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(win).toHaveCount(0);
});

test("the sample hand: seven from the main deck, Draw a card, New hand, Back to stats", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openStats(page, 1080);
  const win = statsWindow(page);
  const hand = win.locator(".pa-db-hand-card");
  const names = new Set(RAKDOS.map((c) => c[0]));
  /** The hand's names, read off the cards (no picture: the card's words show). */
  const handNames = async (count: number) => {
    await expect(hand.locator(".pa-card-words-name")).toHaveCount(count, { timeout: 30_000 });
    return hand.locator(".pa-card-words-name").allTextContents();
  };
  // A random hand never holding Duress proves nothing once; ten hands of seven, 70 cards, do.
  await win.getByRole("button", { name: "Show a sample hand" }).click();
  await expect(win.getByText(`${DECK}: sample hand`)).toBeVisible();
  for (let i = 0; i < 10; i += 1) {
    if (i > 0) await win.getByRole("button", { name: "New hand" }).click();
    await expect(hand).toHaveCount(7);
    for (const name of await handNames(7)) expect(names.has(name), name).toBe(true);
  }
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "sample-hand");
  await win.getByRole("button", { name: "Draw a card" }).click();
  await expect(hand).toHaveCount(8);
  const eight = await handNames(8);
  expect(names.has(eight[7]!)).toBe(true);
  // The eighth card wraps under the first row, inside the window.
  const [first, last] = [await hand.first().boundingBox(), await hand.nth(7).boundingBox()];
  expect(last!.y).toBeGreaterThan(first!.y + first!.height);
  expect(Math.round(last!.x)).toBe(Math.round(first!.x));
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "sample-hand-eight-cards");
  await win.getByRole("button", { name: "New hand" }).click();
  await expect(hand).toHaveCount(7);
  await win.getByRole("button", { name: "Back to stats" }).click();
  await expect(win.getByText(`${DECK}: deck stats`)).toBeVisible();
  await expect(barLabels(page, "Mana curve")).toHaveText([
    "0",
    "20",
    "2",
    "10",
    "8",
    "0",
    "0",
    "0",
  ]);
});

test("at 1920 x 947 the window fits the screen and only the draw odds rows scroll", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openStats(page, 947);
  await expect(part(page, "Draw odds").locator("tbody tr")).toHaveCount(16);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "stats-window-947");
});

test("a deck of 80 cards in 36 rows: at 1920 x 947 the draw odds rows scroll, nothing else", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await openStats(page, 947, wideId, WIDE_DECK);
  const odds = part(page, "Draw odds");
  await expect(odds.locator("tbody tr")).toHaveCount(36);
  await expect(statsWindow(page).locator(".pa-db-stats-top .pa-db-stats-big")).toHaveText(
    "80cards1.77average mana value20lands",
  );
  expect(await nothingCut(page)).toEqual([]);
  const scroller = odds.locator(".pa-db-stats-odds-scroll");
  expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  const last = odds.locator("tbody tr").last();
  await last.scrollIntoViewIfNeeded();
  // The deck column's order: lands last.
  await expect(last).toHaveText("Swamp216.8%21.4%27.9%");
  await expect(odds.locator("tbody tr", { hasText: "Zzyzx Spark T" })).toHaveText(
    "Zzyzx Spark T18.8%11.3%15.0%",
  );
  await expect(last).toBeInViewport();
});
