// Spec 0284 (Phase 13 step 11, Decision 161, Canvas 84) -- the Deck Builder's
// deck tabs, as Pat uses them: four decks open beside the page's title, the
// gold dot on the ones Deck Depot does not have as they are, the + with every
// deck that is put away, a change never lost by switching or closing, the
// tabs there again next time, and a row too full for them all.

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { shot } from "./game-kit";
import { emailOf, fromPlus, signIn, testUser } from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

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

const GOBLINS = "Tabs Rakdos Goblins";
const BURN = "Tabs Red Burn";
const TEMPO = "Tabs Mono-Blue Tempo";
const ELVES = "Tabs Elf Tribal";
const OWNER = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);

const clean = () => {
  sql("DELETE FROM working_deck WHERE display_name LIKE 'Tabs %'");
  sql("DELETE FROM imported_deck WHERE display_name LIKE 'Tabs %'");
};

/** A working deck of 20 Mountain; [depot] puts it in Deck Depot with so many. */
function made(name: string, depot?: number, tab?: number) {
  const id = randomUUID();
  const origin = depot === undefined ? null : randomUUID();
  if (origin) {
    sql(
      `INSERT INTO imported_deck (deck_id, display_name, source_filename, total_cards, distinct_cards, ` +
        `import_schema_version, owner_user_id) VALUES ('${origin}', '${name}', 'tabs', ${depot}, 1, 1, '${OWNER()}')`,
    );
    sql(
      `INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, resolution_status) ` +
        `VALUES ('${origin}', 1, ${depot}, 'Mountain', 'Mountain', 'RESOLVED')`,
    );
  }
  sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name, origin_deck_id, origin_version, tab_position) ` +
      `VALUES ('${id}', '${OWNER()}', '${name}', ${origin ? `'${origin}', 1` : "NULL, NULL"}, ${tab ?? "NULL"})`,
  );
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name) VALUES ('${id}', 1, 20, 'Mountain')`,
  );
}

const copies = (name: string) =>
  sql(
    `SELECT sum(quantity) FROM working_deck_line JOIN working_deck USING (working_deck_id) WHERE display_name = '${name}'`,
  );

const seen = (page: Page, name: string) => shot(page, join(SHOTS, `${name}.png`));

const tabs = (page: Page) => page.locator(".pa-db-tab");
const tab = (page: Page, name: string) =>
  tabs(page).filter({ has: page.getByText(name, { exact: true }) });
const shownDeck = (page: Page) => page.locator(".pa-builder-deck:visible");
/** Opens [name]'s tab and adds one more Mountain to it. */
async function oneMore(page: Page, name: string) {
  await tab(page, name).locator(".pa-db-tab-name").click();
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(name);
  const line = shownDeck(page).locator(".pa-builder-line", { hasText: "Mountain" });
  await line.hover();
  await line.locator(".pa-builder-line-btn", { hasText: "One more" }).click();
}

test.beforeEach(async ({ page }) => {
  clean();
  sql(`UPDATE working_deck SET tab_position = NULL WHERE owner_user_id = '${OWNER()}'`);
  await signIn(page);
});
test.afterAll(clean);

test("decks open in tabs, keep every change through switching and closing, and are there next time", async ({
  page,
}) => {
  made(GOBLINS, 23);
  made(BURN, 20);
  made(TEMPO);
  made(ELVES);
  await page.goto("/deck-builder");

  // Nothing open: the player's decks fill the deck column.
  await page.locator(".pa-builder-list").getByRole("button", { name: GOBLINS }).click();
  await expect(page.locator(".pa-builder-list")).toHaveCount(0);
  await fromPlus(page, new RegExp(`^${BURN}`));
  await fromPlus(page, new RegExp(`^${TEMPO}`));
  await expect(tabs(page).locator(".pa-db-tab-name")).toHaveText([GOBLINS, BURN, TEMPO]);
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(TEMPO);

  // The gold dot, and why, on pointing.
  await expect(tab(page, GOBLINS).locator(".pa-builder-dot")).toBeVisible();
  await expect(tab(page, BURN).locator(".pa-builder-dot")).toHaveCount(0);
  await tab(page, GOBLINS).hover();
  await expect(tab(page, GOBLINS).locator(".pa-db-tab-tip")).toHaveText(
    "3 changes not in Deck Depot yet",
  );
  await seen(page, "tabs-dot-note");
  await tab(page, TEMPO).hover();
  await expect(tab(page, TEMPO).locator(".pa-db-tab-tip")).toHaveText("Not in Deck Depot yet");

  // The + holds the decks that are not open.
  await page.locator(".pa-db-tab-plus").click();
  const plus = page.locator(".pa-db-menu-plus");
  await expect(plus.getByRole("button", { name: ELVES })).toBeVisible();
  await expect(plus.getByRole("button", { name: BURN })).toHaveCount(0);
  await seen(page, "tabs-plus-menu");
  await page.keyboard.press("Escape");
  await expect(plus).toHaveCount(0);

  // A change, and at once another tab: it is saved, and its tab gets the dot.
  await oneMore(page, BURN);
  await tab(page, GOBLINS).locator(".pa-db-tab-name").click();
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(GOBLINS);
  await expect(tab(page, BURN).locator(".pa-builder-dot")).toBeVisible();
  expect(copies(BURN)).toBe("21");

  // A change, and at once the tab closed by a middle click: saved, and there when opened again.
  await oneMore(page, TEMPO);
  await tab(page, TEMPO).click({ button: "middle" });
  await expect(tabs(page)).toHaveCount(2);
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(BURN);
  await fromPlus(page, new RegExp(`^${TEMPO}`));
  // The deck itself first: the one shown until then has 21 cards too.
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(TEMPO);
  await expect(shownDeck(page).locator(".pa-builder-head")).toHaveText("Main Deck21 of 60");
  expect(copies(TEMPO)).toBe("21");

  // Next time: the same tabs, and the deck changed last.
  await page.goto("/lobby");
  await page.goto("/deck-builder");
  await expect(tabs(page).locator(".pa-db-tab-name")).toHaveText([GOBLINS, BURN, TEMPO]);
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(TEMPO);

  // The open tab's menu: Make a copy.
  await tab(page, TEMPO).locator(".pa-db-tab-more").click();
  await seen(page, "tabs-deck-menu");
  await page.getByRole("button", { name: "Make a Copy" }).click();
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(`${TEMPO} 2`);
  await expect(tabs(page)).toHaveCount(4);
  await expect.poll(() => copies(`${TEMPO} 2`)).toBe("21");

  // Another tab's right click: everything else is put away, nothing is deleted.
  await tab(page, GOBLINS).click({ button: "right" });
  await page.getByRole("button", { name: "Close Other Decks" }).click();
  await expect(tabs(page).locator(".pa-db-tab-name")).toHaveText([GOBLINS]);
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(GOBLINS);
  await tab(page, GOBLINS).locator(".pa-db-tab-btn").last().click();
  await expect(tabs(page)).toHaveCount(0);
  for (const name of [GOBLINS, BURN, TEMPO, `${TEMPO} 2`, ELVES])
    await expect(
      page.locator(".pa-builder-list .pa-builder-deck-name", {
        hasText: new RegExp(`^${name}\\d+ cards$`),
      }),
    ).toBeVisible();
});

test("more tabs than fit: names get shorter, then the rest wait behind a button", async ({
  page,
}) => {
  const names = Array.from({ length: 16 }, (_, i) => `Tabs A Fairly Long Deck Name ${i + 1}`);
  names.forEach((name, i) => made(name, undefined, i + 1));
  await page.setViewportSize({ width: 1920, height: 947 });
  await page.goto(
    `/deck-builder?deck=${sql(`SELECT working_deck_id FROM working_deck WHERE display_name = '${names[0]}'`)}`,
  );
  await expect(tab(page, names[0]!)).toBeVisible();
  const drawn = await tabs(page).count();
  expect(drawn).toBeGreaterThanOrEqual(8);
  expect(drawn).toBeLessThan(16);
  const past = await page.locator(".pa-db-tabs").evaluate((strip) => {
    const edge = strip.getBoundingClientRect().right;
    return [...strip.children].filter((c) => c.getBoundingClientRect().right > edge + 1).length;
  });
  expect(past).toBe(0);
  await expect(tab(page, names[15]!)).toHaveCount(0);
  await page.locator(".pa-db-tab-all").click();
  await seen(page, "tabs-too-many");
  const menu = (await page.locator(".pa-db-menu").boundingBox())!;
  expect(menu.x + menu.width).toBeLessThanOrEqual(1920);
  await page.locator(".pa-db-menu").getByRole("button", { name: names[15]! }).click();
  await expect(tab(page, names[15]!)).toBeVisible();
  await expect(shownDeck(page).locator(".pa-builder-name")).toHaveText(names[15]!);
});
