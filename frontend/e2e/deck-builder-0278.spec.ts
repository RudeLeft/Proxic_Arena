// Spec 0278 (Phase 13 step 8, Decision 154, Canvas 80) -- decklists in and
// out by real clicks, as the administrator RudeLeft, with the canvas's Rakdos
// Goblins list copied from Moxfield: From a list beside New deck; the list
// pasted into the box and read as it arrives ("56 of 60 main-deck cards
// found", the Goblin Guid line and the Lightning Bolt (ASTX) 76s swap named
// beside the box, each marked on its own row, the Maybeboard named); the typo
// fixed in the box and the count changing; Make the deck making a new deck
// with the printings read; Download on the Saved line saving "Rakdos
// Goblins.txt", which pasted back makes the same deck; Upload a .txt file;
// a .txt file dropped on the box; nothing cut, wrapped or overlapping at
// 1920 x 1080 and 1920 x 947.
//
// CI's stack holds no card list, so this file puts the printings the list
// names in it (psql in the stack's database, PROXIC_E2E_CONTAINER, as spec
// 0275's does), each only where the list has no printing at that set and
// number already, so a stack with the whole card list reads its own. They
// and the decks made are taken out afterwards. Screenshots to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { emailOf, signIn, testUser } from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0278";
const DECK = "Rakdos Goblins";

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
const LIVE = "(SELECT live_slot FROM card_list_state WHERE id = 1)";

interface Card {
  name: string;
  set: string;
  number: string;
  type?: string;
  layout?: string;
  kind?: string;
  /** Scryfall's word for a printing it has no picture of. */
  imageStatus?: string;
}

/** One printing in the live list, marked as this file's, unless the list has one at its set and number. */
function printing(card: Card) {
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, power, toughness, rarity, set_code, ` +
      `set_name, set_type, collector_number, lang, released_at, paper, games, promo, promo_types, frame_effects, ` +
      `finishes, artist, reserved, full_art, game_changer, image_png, image_status, legalities, keywords, ` +
      `related_parts, card_faces, layout, content_kind, colors_mask, identity_mask, produced_mask, trait_flags, ` +
      `pips_w, pips_u, pips_b, pips_r, pips_g, pips_c, back_mana_cost) ` +
      `SELECT ${LIVE}, '${randomUUID()}', ${q(card.name)}, lower(${q(card.name)}), '{R}', 1, ` +
      `${q(card.type ?? "Instant")}, ${q(card.type ?? "Instant")}, '', '', 'R', 'R', '', '', '', '', 'rare', ` +
      `'${card.set.toLowerCase()}', 'Test Set 0278', 'expansion', ${q(card.number)}, 'en', '2030-02-02', true, ` +
      `'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, 'https://cards.invalid/0278.png', ` +
      `${card.imageStatus ? q(card.imageStatus) : "NULL"}, '{}', '[]', '[]', '[]', '${card.layout ?? "normal"}', ` +
      `'${card.kind ?? "card"}', 8, 8, 0, 0, 0, 0, 0, 1, 0, 0, '' ` +
      `WHERE NOT EXISTS (SELECT 1 FROM card_printing WHERE slot = ${LIVE} AND lower(set_code) = ` +
      `'${card.set.toLowerCase()}' AND collector_number = ${q(card.number)})`,
  );
}

const userId = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);

/** The made deck's lines as saved: "4 Lightning Bolt PLST CLB-187 main", by name. */
const savedLines = (name: string) =>
  sql(
    `SELECT string_agg(l.quantity || ' ' || l.card_name || ' ' || coalesce(l.set_code, '') || ' ' || ` +
      `coalesce(l.collector_number, '') || CASE WHEN l.sideboard THEN ' side' ELSE ' main' END, '|' ` +
      `ORDER BY l.sideboard, l.card_name, l.set_code) FROM working_deck_line l JOIN working_deck d ` +
      `USING (working_deck_id) WHERE d.display_name = ${q(name)} AND d.owner_user_id = '${userId()}'`,
  ).split("|");

/** What the list copied from Moxfield names (Canvas 80), and the card the typo means. */
const CARDS: Card[] = [
  { name: "Goblin Bushwhacker", set: "ZEN", number: "125" },
  { name: "Goblin Guide", set: "ZEN", number: "126" },
  { name: "Mogg Fanatic", set: "EMA", number: "138" },
  { name: "Goblin Chieftain", set: "DDT", number: "41" },
  { name: "Goblin Warchief", set: "DOM", number: "130" },
  { name: "Goblin Ringleader", set: "M20", number: "143" },
  { name: "Krenko, Mob Boss", set: "FDN", number: "204" },
  { name: "Lightning Bolt", set: "PLST", number: "CLB-187" },
  // A signed Art Series card: Scryfall has no picture of it.
  {
    name: "Lightning Bolt // Lightning Bolt",
    set: "ASTX",
    number: "76s",
    type: "Card // Card",
    layout: "art_series",
    kind: "art",
    imageStatus: "missing",
  },
  { name: "Thoughtseize", set: "TSR", number: "334" },
  { name: "Terminate", set: "MAR", number: "40" },
  { name: "Kolaghan's Command", set: "2X2", number: "381" },
  { name: "Fell the Profane // Fell Mire", set: "MH3", number: "244", layout: "modal_dfc" },
  { name: "Blood Crypt", set: "RNA", number: "245", type: "Land — Swamp Mountain" },
  { name: "Dragonskull Summit", set: "XLN", number: "252", type: "Land" },
  { name: "Mountain", set: "FDN", number: "279", type: "Basic Land — Mountain" },
  { name: "Swamp", set: "FDN", number: "277", type: "Basic Land — Swamp" },
  { name: "Smash to Smithereens", set: "MM2", number: "124" },
  { name: "Goblin Rabblemaster", set: "M15", number: "145" },
];

const LIST = [
  "Deck",
  "4 Goblin Bushwhacker (ZEN) 125",
  "4 Goblin Guid",
  "4 Mogg Fanatic (EMA) 138",
  "4 Goblin Chieftain (DDT) 41",
  "4 Goblin Warchief (DOM) 130",
  "4 Goblin Ringleader (M20) 143",
  "2 Krenko, Mob Boss (FDN) 204",
  "4 Lightning Bolt (ASTX) 76s",
  "4 Thoughtseize (TSR) 334",
  "2 Terminate (MAR) 40",
  "2 Kolaghan's Command (2X2) 381",
  "2 Fell the Profane // Fell Mire (MH3) 244",
  "4 Blood Crypt (RNA) 245",
  "4 Dragonskull Summit (XLN) 252",
  "10 Mountain (FDN) 279",
  "2 Swamp (FDN) 277",
  "",
  "Sideboard",
  "2 Smash to Smithereens (MM2) 124",
  "1 Goblin Rabblemaster (M15) 145",
  "",
  "Maybeboard",
  "1 Goblin Lackey (USG) 190",
  "1 Goblin Piledriver (ONS) 205",
].join("\n");

let slotWasEmpty = false;
/** "Lightning Bolt (PLST) CLB-187": the newest English paper Lightning Bolt with a picture (Decision 141 Q3). */
let swapped = "";

const forget = () =>
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE '${DECK}%' AND owner_user_id = '${userId()}'`,
  );

test.beforeAll(() => {
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  CARDS.forEach(printing);
  const [set, number] = sql(
    `SELECT upper(set_code) || '|' || collector_number FROM card_printing p WHERE slot = ${LIVE} ` +
      `AND lower(split_part(name, ' // ', 1)) = 'lightning bolt' AND content_kind = 'card' AND paper ` +
      `AND p.image_png IS NOT NULL AND coalesce(p.image_status, '') NOT IN ('missing', 'placeholder') ` +
      `ORDER BY (lang = 'en') DESC, released_at DESC NULLS LAST, set_code, collector_number LIMIT 1`,
  ).split("|");
  swapped = `Lightning Bolt (${set}) ${number}`;
  forget();
});

test.afterAll(() => {
  forget();
  sql(`DELETE FROM card_printing WHERE artist = '${MARK}'`);
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
});

const win = (page: Page) => page.locator(".pa-db-list-window");
const reading = (page: Page) => win(page).locator(".pa-db-list-read");
const counts = (page: Page) => reading(page).locator(".pa-db-list-counts span");
const box = (page: Page) => win(page).getByLabel("The list");
const marked = (page: Page, kind: "red" | "gold") => win(page).locator(`.pa-db-list-${kind}`);
const column = (page: Page) => page.locator(".pa-builder-deck");

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

async function openBuilder(page: Page, height = 1080) {
  await page.setViewportSize({ width: 1920, height });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page);
  await page.goto("/deck-builder");
  await expect(page.getByRole("button", { name: "From a list" })).toBeVisible({ timeout: 60_000 });
}

/** Copies [text] and pastes it into the box, as Pat pastes what Moxfield copied. */
async function paste(page: Page, text: string) {
  await page.evaluate((t) => navigator.clipboard.writeText(t), text);
  await box(page).click();
  await page.keyboard.press("Control+A");
  await page.keyboard.press("Control+V");
}

/** The window's words: none cut off or wrapped, all inside the window, the window inside the page. */
async function nothingCut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const window = document.querySelector(".pa-db-list-window")!.getBoundingClientRect();
    if (window.top < 0 || window.bottom > innerHeight) bad.push("the window runs off the page");
    const one = [
      ".pa-db-window-title",
      ".pa-db-list-label",
      ".pa-db-list-counts span",
      ".pa-db-list-part-head",
      ".pa-db-list-foot .pa-btn",
      ".pa-db-list-hint",
      ".pa-builder-list .pa-panel-head .pa-btn",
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
    for (const el of document.querySelectorAll<HTMLElement>(
      ".pa-db-list-window p, .pa-db-list-window .pa-btn, .pa-db-list-window .pa-input",
    )) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > window.right || r.bottom > window.bottom))
        bad.push(`outside the window: "${el.textContent}"`);
    }
    // Each mark sits on its own line of the box: the text row it marks is that line.
    const text = document.querySelector<HTMLTextAreaElement>(".pa-db-list-text")!;
    const lines = text.value.split("\n");
    const rows = [...document.querySelectorAll<HTMLElement>(".pa-db-list-marks > div")];
    rows.forEach((row, i) => {
      const top = row.getBoundingClientRect().top - text.getBoundingClientRect().top;
      if (Math.round(top) !== 10 + 22 * i - text.scrollTop) bad.push(`row ${i} is at ${top}`);
      if ((row.textContent ?? "").trim() !== (lines[i] ?? "").trim()) bad.push(`row ${i} differs`);
    });
    return bad;
  });
}

test("a pasted list is read as it arrives, its slip fixed in the box, and made into a new deck", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openBuilder(page);
  await page.getByRole("button", { name: "From a list" }).click();
  await expect(win(page).locator(".pa-db-window-title")).toHaveText("New deck from a list");
  await expect(win(page).getByLabel("Deck name")).toHaveValue("Pasted deck");
  await expect(win(page).getByRole("button", { name: "Make the deck" })).toBeDisabled();
  await shot(page, "from-a-list-window");

  await paste(page, LIST);
  await expect(counts(page)).toHaveText([
    "56 of 60 main-deck cards found",
    "3 of 3 sideboard cards found",
  ]);
  await expect(reading(page).locator(".pa-db-list-part-head")).toHaveText([
    // Each after its mark: red for no card, gold for a swap.
    /^No card found · 1 line$/,
    /^!Swapped for a printing with a picture · 1 line$/,
    "Not read · 1 section",
  ]);
  await expect(reading(page).locator(".pa-db-list-item p").first()).toHaveText(
    "4 Goblin Guid: no card by this name",
  );
  await expect(reading(page)).toContainText(
    `Lightning Bolt (ASTX) 76s has no picture: using ${swapped}`,
  );
  await expect(reading(page)).toContainText("Maybeboard: 2 lines not read");
  await expect(marked(page, "red")).toHaveText(["4 Goblin Guid"]);
  await expect(marked(page, "gold")).toHaveText(["4 Lightning Bolt (ASTX) 76s"]);
  await expect(marked(page, "red")).toHaveCSS("border-left-color", "rgb(240, 178, 168)");
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "live-reading-with-marks");

  // The typo fixed where it is marked: a click on its row, End, one letter.
  const red = (await marked(page, "red").boundingBox())!;
  await page.mouse.click(red.x + 60, red.y + red.height / 2);
  await page.keyboard.press("End");
  await page.keyboard.type("e");
  await expect(counts(page)).toHaveText([
    "60 of 60 main-deck cards found",
    "3 of 3 sideboard cards found",
  ]);
  await expect(marked(page, "red")).toHaveCount(0);
  await expect(marked(page, "gold")).toHaveCount(1);

  await win(page).getByLabel("Deck name").fill(DECK);
  await win(page).getByRole("button", { name: "Make the deck" }).click();
  await expect(win(page)).toHaveCount(0);
  await expect(column(page).locator(".pa-builder-name")).toHaveText(DECK);
  await expect(column(page).locator(".pa-builder-saved", { hasText: /^Saved$/ })).toBeVisible();
  const lines = savedLines(DECK);
  expect(lines).toHaveLength(18);
  for (const want of [
    "4 Goblin Bushwhacker ZEN 125 main",
    "4 Goblin Chieftain DDT 41 main",
    "2 Fell the Profane // Fell Mire MH3 244 main",
    "10 Mountain FDN 279 main",
    `4 ${swapped.replace(/[()]/g, "")} main`,
    "2 Smash to Smithereens MM2 124 side",
    "1 Goblin Rabblemaster M15 145 side",
  ])
    expect(lines).toContain(want);
  expect(lines.some((l) => l.startsWith("4 Goblin Guide "))).toBe(true);
  expect(lines.some((l) => /Goblin Lackey|Goblin Piledriver/.test(l))).toBe(false);
  await shot(page, "deck-made");
});

test("Download saves the open deck as a .txt file, and pasted back it makes the same deck", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openBuilder(page);
  await page.locator(".pa-builder-deck-name", { hasText: DECK }).first().click();
  await expect(column(page).locator(".pa-builder-name")).toHaveText(DECK);
  const saving = page.waitForEvent("download");
  await column(page).getByRole("button", { name: "Download" }).click();
  const file = await saving;
  expect(file.suggestedFilename()).toBe(`${DECK}.txt`);
  const text = readFileSync(await file.path(), "utf-8");
  const rows = text.split("\r\n");
  expect(rows.slice(0, 3)).toEqual([`// ${DECK}`, "", "Deck"]);
  expect(rows).toContain("4 Goblin Bushwhacker (ZEN) 125");
  expect(rows).toContain(`4 ${swapped}`);
  expect(rows).toContain("2 Fell the Profane // Fell Mire (MH3) 244");
  expect(rows.slice(rows.indexOf("Sideboard"))).toEqual([
    "Sideboard",
    "2 Smash to Smithereens (MM2) 124",
    "1 Goblin Rabblemaster (M15) 145",
    "",
  ]);
  await column(page).getByRole("button", { name: "Download" }).hover();
  await shot(page, "saved-line-download");

  // Pasted back: every line found, nothing marked, the name read from its first line.
  await page.getByRole("button", { name: /Your decks/ }).click();
  await page.getByRole("button", { name: "From a list" }).click();
  await paste(page, text);
  await expect(counts(page)).toHaveText([
    "60 of 60 main-deck cards found",
    "3 of 3 sideboard cards found",
  ]);
  await expect(reading(page)).toContainText("Every line found its printing.");
  await expect(win(page).locator(".pa-db-list-red, .pa-db-list-gold")).toHaveCount(0);
  await expect(win(page).getByLabel("Deck name")).toHaveValue(DECK);
  await win(page).getByLabel("Deck name").fill(`${DECK} again`);
  await win(page).getByRole("button", { name: "Make the deck" }).click();
  await expect(column(page).locator(".pa-builder-name")).toHaveText(`${DECK} again`);
  expect(savedLines(`${DECK} again`)).toEqual(savedLines(DECK));
});

test("Upload a .txt file and a .txt file dropped on the box are read as a paste is", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openBuilder(page);
  await page.getByRole("button", { name: "From a list" }).click();
  // A Moxfield-style file as Notepad saves it: a byte-order mark, Windows line ends.
  const bytes = Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(`// ${DECK}\r\n${LIST.replace(/\n/g, "\r\n")}`, "utf-8"),
  ]);
  const choosing = page.waitForEvent("filechooser");
  await win(page).getByRole("button", { name: "Upload a .txt file" }).click();
  await (await choosing).setFiles({ name: `${DECK}.txt`, mimeType: "text/plain", buffer: bytes });
  await expect(counts(page)).toHaveText([
    "56 of 60 main-deck cards found",
    "3 of 3 sideboard cards found",
  ]);
  await expect(win(page).getByLabel("Deck name")).toHaveValue(DECK);
  await expect(marked(page, "red")).toHaveText(["4 Goblin Guid"]);

  // Dropped on the box: a gold dashed edge while it is held over, then read the same way.
  const drop = async (name: string, content: string, type: string) => {
    const moving = await page.evaluateHandle(
      ([n, c, t]) => {
        const transfer = new DataTransfer();
        transfer.items.add(new File([c!], n!, { type: t! }));
        return transfer;
      },
      [name, content, type],
    );
    const area = win(page).locator(".pa-db-list-box");
    await area.dispatchEvent("dragenter", { dataTransfer: moving });
    await area.dispatchEvent("dragover", { dataTransfer: moving });
    await expect(win(page).getByText("Drop the .txt file here")).toBeVisible();
    await expect(area).toHaveCSS("border-top-style", "dashed");
    await area.dispatchEvent("drop", { dataTransfer: moving });
    await expect(win(page).getByText("Drop the .txt file here")).toHaveCount(0);
  };
  await drop(
    "Two Goblins.txt",
    "Deck\n2 Goblin Guide (ZEN) 126\n2 Krenko, Mob Boss (FDN) 204\n",
    "text/plain",
  );
  await expect(box(page)).toHaveValue(
    "Deck\n2 Goblin Guide (ZEN) 126\n2 Krenko, Mob Boss (FDN) 204\n",
  );
  await expect(counts(page)).toHaveText(["4 of 4 main-deck cards found"]);
  await expect(win(page).getByLabel("Deck name")).toHaveValue("Pasted deck");
  await shot(page, "dropped-file");
  await drop("Goblins.png", "not a list", "image/png");
  await expect(win(page).getByText("That isn't a .txt decklist.")).toBeVisible();
  await expect(counts(page)).toHaveText(["4 of 4 main-deck cards found"]);
  await win(page).getByRole("button", { name: "Cancel" }).click();
  await expect(win(page)).toHaveCount(0);
});

test("the window fits at 1920 x 947 with nothing cut or wrapped", async ({ page }) => {
  await openBuilder(page, 947);
  await page.getByRole("button", { name: "From a list" }).click();
  await paste(page, LIST);
  await expect(counts(page)).toHaveText([
    "56 of 60 main-deck cards found",
    "3 of 3 sideboard cards found",
  ]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "live-reading-947");
});
