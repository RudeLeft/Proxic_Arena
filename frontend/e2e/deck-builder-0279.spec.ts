// Spec 0279 (Phase 13 step 9, Decision 155, Canvas 81) -- Print proxies by
// real clicks, as the administrator RudeLeft, from the Deck Builder and from
// Deck Depot: the print window's ticks recount the pages, a printing with no
// picture shows the red block and one click clears it, Make the PDF shows its
// two steps, then Download PDF gives a PDF with the right page count; Cancel
// mid-way leaves no PDF. At 1920 x 1080 and 1920 x 947, the window on screen.
//
// No test touches Scryfall: the pictures come from a stand-in on the host
// (this file's own, at the stack's port + 2000, where PROXIC_TEST_SCRYFALL_URL
// points the stack: ci/run/local-stack.sh, docker-compose.ci.yml), and every
// printing this file prints is its own, pointing there. CI's stack holds no
// card list, so this file puts its printings in it (psql in the stack's
// database, PROXIC_E2E_CONTAINER, as specs 0274 to 0278 do): made-up cards
// in made-up sets, one with two faces, one making a token, one printing with
// no picture beside one with, a sideboard card; and the CI deck in Deck Depot
// with its lands moved onto this file's printings. All of it is taken out
// afterwards. Screenshots to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { emailOf, signIn, testUser, uploadPackage } from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0279";
const DECK = "Zzyzx Goblins 0279";
const DEPOT = "Lands 0279";
const ciDeck = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
const stackPort = Number(new URL(process.env.PROXIC_E2E_URL ?? "http://localhost:8080").port || 80);
const STAND_PORT = stackPort + 2000;
const STAND = `http://host.docker.internal:${STAND_PORT}`;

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

/** A Scryfall-sized PNG of one colour, written out here (no picture library). */
function png(colour: number): Buffer {
  const width = 745;
  const height = 1040;
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.alloc(1 + width * 3);
  for (let x = 0; x < width; x++)
    row.set([colour >> 16, (colour >> 8) & 255, colour & 255], 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", head),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** The stand-in Scryfall: a PNG for every /png/ address; while [held], every answer waits. */
const stand = {
  server: null as Server | null,
  asked: [] as string[],
  held: false,
  waiting: [] as (() => void)[],
  release() {
    this.held = false;
    for (const go of this.waiting.splice(0)) go();
  },
};

// name, copies, type line, set, number, extra
interface Card {
  name: string;
  copies: number;
  type: string;
  number: number;
  side?: boolean;
  faces?: string[];
  makes?: string;
  noPicture?: boolean;
}
const TOKEN_ID = randomUUID();
const CARDS: Card[] = [
  ...["Raider", "Scout", "Chieftain", "Warchief", "Ringleader", "Bolt", "Seize", "Command"].map(
    (n, i): Card => ({ name: `Zzyzx ${n}`, copies: 4, type: "Creature — Goblin", number: i + 1 }),
  ),
  {
    name: "Zzyzx Boss",
    copies: 2,
    type: "Legendary Creature — Goblin",
    number: 10,
    makes: "Zzyzx Goblin",
  },
  {
    name: "Zzyzx Gate // Zzyzx Field",
    copies: 2,
    type: "Instant // Land",
    number: 11,
    faces: ["Zzyzx Gate", "Zzyzx Field"],
  },
  { name: "Zzyzx Fanatic", copies: 4, type: "Creature — Goblin", number: 12, noPicture: true },
  { name: "Zzyzx Peak", copies: 20, type: "Land", number: 13 },
  { name: "Zzyzx Breaker", copies: 2, type: "Instant", number: 14, side: true },
];

/** One printing in the live list, marked as this file's, its picture at the stand-in. */
function printing(c: {
  id?: string;
  name: string;
  type: string;
  set: string;
  number: string;
  kind?: string;
  faces?: string[];
  makes?: string;
  noPicture?: boolean;
}) {
  const id = c.id ?? randomUUID();
  const picture = `${STAND}/png/${c.set}-${c.number}.png?1700000000`;
  const faces = c.faces
    ? JSON.stringify(
        c.faces.map((name, i) => ({
          name,
          image_uris: { png: `${STAND}/png/${c.set}-${c.number}-${i}.png?1700000000` },
        })),
      )
    : "[]";
  const parts = c.makes
    ? JSON.stringify([
        {
          object: "related_card",
          id: TOKEN_ID,
          component: "token",
          name: c.makes,
          type_line: "Token Creature — Goblin",
        },
      ])
    : "[]";
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, set_code, set_name, collector_number, lang, ` +
      `released_at, paper, games, promo, promo_types, frame_effects, finishes, artist, reserved, full_art, game_changer, ` +
      `image_png, image_status, legalities, keywords, related_parts, card_faces, layout, content_kind, colors_mask, identity_mask, ` +
      `produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, pips_g, pips_c, back_mana_cost) ` +
      `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), '${id}', ${q(c.name)}, lower(${q(c.name)}), '{R}', 1, ` +
      `${q(c.type)}, ${q(c.type)}, '', '', 'R', 'R', '', '', '${c.set}', 'Test Set 0279', '${c.number}', 'en', ` +
      `'2030-03-0${c.set.endsWith("b") ? 4 : 3}', true, 'paper', false, '[]', '[]', '[]', '${MARK}', false, false, false, ` +
      `'${picture}', '${c.noPicture ? "missing" : "highres_scan"}', '{}', '[]', '${parts}', '${faces}', ` +
      `'${c.faces ? "modal_dfc" : "normal"}', '${c.kind ?? "card"}', 8, 8, 0, 0, 0, 0, 0, 1, 0, 0, ''`,
  );
  return id;
}

const userId = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);
const csrfOf = async (page: Page) =>
  (await page.context().cookies()).find((c) => c.name === "proxicarena_csrf")?.value ?? "";

async function clearDepot(page: Page) {
  const sha = createHash("sha256").update(readFileSync(ciDeck)).digest("hex");
  const decks = sql(
    `SELECT deck_id FROM imported_deck WHERE owner_user_id = '${userId()}' ` +
      `AND (display_name = '${DEPOT}' OR package_sha256 = '${sha}')`,
  );
  const headers = { "X-CSRF-Token": await csrfOf(page) };
  for (const deck of decks.split("\n").filter(Boolean))
    expect((await page.request.delete(`/api/decks/${deck}`, { headers })).ok()).toBe(true);
}

/** The server's print files: whole PDFs and any partial file. */
const printFiles = () =>
  execFileSync(
    "docker",
    [
      "exec",
      container!,
      "sh",
      "-c",
      "ls /data/temp/print-pdf /data/temp/print-png 2>/dev/null || true",
    ],
    { encoding: "utf-8" },
  );

let workingId = "";
let depotId = "";
let slotWasEmpty = false;
let switchedAt = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000);
  stand.server = createServer((req, res) => {
    stand.asked.push(req.url ?? "");
    const answer = () => {
      const name = (req.url ?? "").split("?")[0]!;
      if (!name.startsWith("/png/")) {
        res.writeHead(404).end();
        return;
      }
      const colour = createHash("md5").update(name).digest().readUIntBE(0, 3);
      const body = png(colour);
      res.writeHead(200, { "Content-Type": "image/png", "Content-Length": body.length }).end(body);
    };
    if (stand.held) stand.waiting.push(answer);
    else answer();
  });
  await new Promise<void>((done) => stand.server!.listen(STAND_PORT, "0.0.0.0", done));

  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  sql(`DELETE FROM card_printing WHERE artist = '${MARK}'`);
  printing({
    id: TOKEN_ID,
    name: "Zzyzx Goblin",
    type: "Token Creature — Goblin",
    set: "t79a",
    number: "1",
    kind: "token",
  });
  for (const c of CARDS) printing({ ...c, set: "e79a", number: String(c.number) });
  // Zzyzx Fanatic's other printing, with a picture.
  printing({ name: "Zzyzx Fanatic", type: "Creature — Goblin", set: "e79b", number: "50" });

  // The working deck, straight into the database.
  const me = userId();
  sql(`DELETE FROM working_deck WHERE display_name = ${q(DECK)} AND owner_user_id = '${me}'`);
  workingId = randomUUID();
  sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) VALUES ('${workingId}', '${me}', ${q(DECK)})`,
  );
  const rows = CARDS.map(
    (c, i) =>
      `('${workingId}', ${i}, ${c.copies}, ${q(c.name)}, 'E79A', '${c.number}', ${c.side ? "true" : "false"})`,
  );
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name, set_code, collector_number, sideboard) VALUES ${rows.join(", ")}`,
  );

  // Deck Depot: the CI deck, its five lands moved onto this file's printings (Forest's with no picture).
  const page = await browser.newPage();
  await signIn(page);
  await clearDepot(page);
  const response = await uploadPackage(page, ciDeck, DEPOT);
  expect(response.status(), await response.text()).toBe(201);
  depotId = ((await response.json()) as { deckId: string }).deckId;
  await page.close();
  ["Mountain", "Island", "Forest", "Swamp", "Plains"].forEach((land, i) => {
    printing({
      name: land,
      type: `Basic Land — ${land}`,
      set: "e79d",
      number: String(i + 1),
      noPicture: land === "Forest",
    });
    sql(
      `UPDATE deck_entry SET set_code = 'E79D', collector_number = '${i + 1}' WHERE deck_id = '${depotId}' AND card_name = '${land}'`,
    );
  });
  // Forest's pictured printing, copied as the picture copy records it (the CI deck's own picture of it).
  printing({ name: "Forest", type: "Basic Land — Forest", set: "e79d", number: "13" });
  sql(
    `INSERT INTO card_picture (printing_id, face, full_sha256, source, byte_size, copied_at, copied_by) ` +
      `SELECT p.id, 0, e.art_sha256, p.image_png, 32, now(), 'FILL' FROM card_printing p, deck_entry e ` +
      `WHERE p.artist = '${MARK}' AND p.name = 'Forest' AND p.collector_number = '13' ` +
      `AND e.deck_id = '${depotId}' AND e.card_name = 'Forest'`,
  );
});

test.afterAll(async ({ browser }) => {
  test.setTimeout(120_000);
  stand.release();
  await new Promise<void>((done) => (stand.server ? stand.server.close(() => done()) : done()));
  sql(`DELETE FROM working_deck WHERE display_name = ${q(DECK)} AND owner_user_id = '${userId()}'`);
  // The cards before the Depot, which signs in and can fail: left behind, they are other tests' cards.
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
  await clearDepot(page);
  await page.close();
});

const printWindow = (page: Page) => page.locator(".pa-print-window");
const pagesLine = (page: Page) => printWindow(page).locator(".pa-print-pages-line");
const tick = (page: Page, title: string) =>
  printWindow(page).locator(".pa-print-tick", { hasText: title });
const make = (page: Page) => printWindow(page).getByRole("button", { name: "Make the PDF" });

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

/** The window inside the screen, and none of its words cut. */
async function onScreen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const win = document.querySelector(".pa-print-window")!.getBoundingClientRect();
    if (win.top < 0 || win.bottom > innerHeight || win.left < 0 || win.right > innerWidth)
      bad.push("the window runs off the screen");
    for (const el of document.querySelectorAll<HTMLElement>(
      ".pa-print-window .pa-btn, .pa-print-tick b, .pa-print-count, .pa-print-pages-line, .pa-print-block-head, .pa-db-window-title",
    ))
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`cut: "${el.textContent}"`);
    return bad;
  });
}

/** A downloaded PDF's pages, read from the file. */
const pagesOf = (file: string) =>
  (
    readFileSync(file)
      .toString("latin1")
      .match(/\/Type \/Page(?!s)/g) ?? []
  ).length;

test("from the Deck Builder: the red block, the ticks, the two steps and the PDF", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await signIn(page);
  await page.goto(`/deck-builder?deck=${workingId}`);
  const saved = page.locator(".pa-builder-saved-row");
  await expect(saved.getByRole("button", { name: "Download" })).toBeVisible({ timeout: 180_000 });
  await saved.getByRole("button", { name: "Print Proxies" }).click();
  await expect(printWindow(page).getByText(`Print Proxies: ${DECK}`)).toBeVisible();

  // Zzyzx Fanatic's printing has no picture: the red block, Make the PDF off.
  const block = printWindow(page).locator(".pa-print-block");
  await expect(block).toContainText(
    "Zzyzx Fanatic (E79A 12) has no picture: pick a printing that has one",
  );
  await expect(block.locator(".pa-print-tile-words")).toHaveText(["E79B 502030"]);
  await expect(make(page)).toBeDisabled();
  await expect(
    printWindow(page).getByText("Pick a printing for Zzyzx Fanatic first."),
  ).toBeVisible();
  expect(await onScreen(page)).toEqual([]);
  await shot(page, "p0279-no-picture-block");

  // One click: every copy takes it (the deck's own save), the block goes.
  await block.locator(".pa-print-tile").click();
  await expect(block).toHaveCount(0, { timeout: 15_000 });
  await expect
    .poll(
      () =>
        sql(
          `SELECT set_code || ' ' || collector_number || ' ' || quantity FROM working_deck_line ` +
            `WHERE working_deck_id = '${workingId}' AND card_name = 'Zzyzx Fanatic'`,
        ),
      { timeout: 15_000 },
    )
    .toBe("E79B 50 4");

  // 62 main deck (the two-faced card's 2 copies print 4), 2 sideboard, the token filling page 8.
  await expect(tick(page, "Main Deck")).toContainText(
    "60 cards. Zzyzx Gate // Zzyzx Field has 2 faces, so its 2 copies print 4.",
  );
  await expect(tick(page, "Main Deck").locator(".pa-print-count")).toHaveText("62proxies");
  await expect(tick(page, "Sideboard")).toContainText("2 Zzyzx Breaker.");
  await expect(tick(page, "Brought with the Deck")).toContainText(
    "8 Zzyzx Goblin from Zzyzx Boss: one of each, then they fill the last page.",
  );
  await expect(pagesLine(page)).toHaveText("8pages · 72 cards · no empty places");
  await expect(printWindow(page).locator(".pa-print-sheet")).toHaveCount(8);
  await tick(page, "Sideboard").click();
  await tick(page, "Brought with the Deck").click();
  await expect(pagesLine(page)).toHaveText("7pages · 62 cards · 1 empty place");
  await expect(printWindow(page).locator(".pa-print-sheet")).toHaveCount(7);
  await tick(page, "Sideboard").click();
  await tick(page, "Brought with the Deck").click();
  await expect(pagesLine(page)).toHaveText("8pages · 72 cards · no empty places");
  expect(await onScreen(page)).toEqual([]);
  await shot(page, "p0279-print-window");

  // Make the PDF: the pictures held at the stand-in, so the first step shows.
  stand.held = true;
  await make(page).click();
  await expect(printWindow(page).getByText("Getting the card pictures")).toBeVisible();
  await expect(printWindow(page).getByText(/^0 of 15 pictures/)).toBeVisible();
  await expect(printWindow(page).getByText("Get the 15 card pictures from Scryfall")).toBeVisible();
  await expect(printWindow(page).getByText("Lay out 8 pages, 72 cards")).toBeVisible();
  await expect(printWindow(page).getByText("Closing the window stops it too.")).toBeVisible();
  await shot(page, "p0279-progress");
  stand.release();
  await expect(printWindow(page).getByText(`${DECK} proxies.pdf is ready`)).toBeVisible({
    timeout: 60_000,
  });
  await expect(
    printWindow(page).getByText(
      "8 pages, 72 cards: 62 main deck, 2 sideboard, 8 tokens. Kept until tomorrow's clean-up.",
    ),
  ).toBeVisible();
  await shot(page, "p0279-ready");
  // Every picture came from the stand-in, each exact printing once.
  const pictures = stand.asked.filter((u) => u.startsWith("/png/"));
  expect(new Set(pictures).size).toBe(pictures.length);
  expect(pictures).toHaveLength(15);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    printWindow(page).getByRole("link", { name: "Download PDF" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(`${DECK} proxies.pdf`);
  const file = join(SHOTS, "p0279-builder.pdf");
  mkdirSync(SHOTS, { recursive: true });
  await download.saveAs(file);
  expect(pagesOf(file)).toBe(8);
  await printWindow(page).getByText("Close", { exact: true }).click();
  await expect(printWindow(page)).toHaveCount(0);
});

test("from Deck Depot: the header's button, a pick that keeps the record, and Cancel mid-way", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await page.setViewportSize({ width: 1920, height: 947 });
  await signIn(page);
  await page.goto(`/decks?deck=${depotId}`);
  const head = page.locator(".pa-deck-head-actions");
  await expect(head.getByRole("button", { name: "Edit", exact: true })).toBeVisible({
    timeout: 60_000,
  });
  await head.getByRole("button", { name: "Print Proxies" }).click();
  await expect(printWindow(page).getByText(`Print Proxies: ${DEPOT}`)).toBeVisible();
  await expect(printWindow(page).locator(".pa-print-block")).toContainText(
    "Forest (E79D 3) has no picture: pick a printing that has one",
  );
  expect(await onScreen(page)).toEqual([]);
  const version = sql(`SELECT version FROM imported_deck WHERE deck_id = '${depotId}'`);

  // The owner's pick is saved in the Depot deck: no new version.
  await printWindow(page).locator(".pa-print-tile", { hasText: "E79D 13" }).click();
  await expect(printWindow(page).locator(".pa-print-block")).toHaveCount(0, { timeout: 60_000 });
  expect(
    sql(
      `SELECT set_code || ' ' || collector_number FROM deck_entry WHERE deck_id = '${depotId}' AND card_name = 'Forest'`,
    ),
  ).toBe("E79D 13");
  expect(sql(`SELECT version FROM imported_deck WHERE deck_id = '${depotId}'`)).toBe(version);
  await expect(make(page)).toBeEnabled();

  // Cancel mid-way: the pictures held, Cancel, then nothing of it is left.
  const pdfs = (): string[] => printFiles().match(/\S+\.(pdf|part|download)\b/gi) ?? [];
  const before = pdfs();
  stand.held = true;
  await make(page).click();
  await expect(printWindow(page).getByText("Getting the card pictures")).toBeVisible();
  await printWindow(page).getByRole("button", { name: "Cancel" }).click();
  stand.release();
  await expect(make(page)).toBeVisible();

  // Made whole this time (once the cancelled job has stopped): 65 lands, 8 pages.
  const ready = printWindow(page).getByText(`${DEPOT} proxies.pdf is ready`);
  await expect(async () => {
    if (await make(page).isVisible()) await make(page).click();
    await expect(ready).toBeVisible({ timeout: 5_000 });
  }).toPass({ timeout: 60_000 });
  // The cancelled job left nothing: one PDF more, this one, and no partial file.
  const after = pdfs();
  expect(after.filter((f) => !before.includes(f))).toHaveLength(1);
  expect(after.filter((f) => /\.(part|download)$/.test(f))).toEqual([]);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    printWindow(page).getByRole("link", { name: "Download PDF" }).click(),
  ]);
  const file = join(SHOTS, "p0279-depot.pdf");
  await download.saveAs(file);
  expect(pagesOf(file)).toBe(8);
  await printWindow(page).getByText("Close", { exact: true }).click();
  await shot(page, "p0279-deck-depot-header-button");
});
