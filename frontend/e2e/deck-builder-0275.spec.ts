// Spec 0275 (Phase 13 step 6, Decision 151, Canvas 78) -- the Deck Builder's
// deck column by real clicks, as the administrator RudeLeft: a 101-card deck
// warned at once and refused by Put in Deck Depot in the same words, left in
// the builder; five Lightning Bolts' red mark on its line; two Krenkos' gold
// warning that does not stop the deck; Brisela, a Role sheet and five
// Specialize faces brought with the deck; a line's five buttons each ending
// "Saved"; the sideboard bar opening and closing; a 100-card deck scrolling
// under a top that stays, its group heading staying; nothing cut, wrapped or
// overlapping at 1920 x 1080 and 1920 x 947.
//
// CI's stack holds no card list, so this file puts the printings it needs in
// it (psql in the stack's database, PROXIC_E2E_CONTAINER, as spec 0274's
// does): real cards in made-up sets (the engine plays them by name), and a
// made-up Specialize card with its five faces. The decks are written straight
// into the stack's database. All of it is taken out afterwards. Screenshots
// to PROXIC_SHOTS.

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { emailOf, signIn, testUser } from "./helpers";

const container = process.env.PROXIC_E2E_CONTAINER;
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const MARK = "e2e-0275";
const DECK = "Column 0275";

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

interface Card {
  name: string;
  set?: string;
  number: string;
  cost?: string;
  cmc?: number;
  type?: string;
  keywords?: string[];
  parts?: { id: string; component: string; name: string; type_line: string }[];
  layout?: string;
  kind?: string;
  id?: string;
  artist?: string;
}

/** One printing in the live list, marked as this file's. */
function printing(card: Card) {
  const id = card.id ?? randomUUID();
  sql(
    `INSERT INTO card_printing (slot, id, name, name_search, mana_cost, cmc, type_line, raw_type_line, oracle_text, ` +
      `oracle_text_search, colors, color_identity, produced_mana, color_indicator, power, toughness, rarity, set_code, ` +
      `set_name, set_type, collector_number, lang, released_at, paper, games, promo, promo_types, frame_effects, ` +
      `finishes, artist, reserved, full_art, game_changer, image_png, legalities, keywords, related_parts, card_faces, ` +
      `layout, content_kind, colors_mask, identity_mask, produced_mask, trait_flags, pips_w, pips_u, pips_b, pips_r, ` +
      `pips_g, pips_c, back_mana_cost) ` +
      `SELECT (SELECT live_slot FROM card_list_state WHERE id = 1), '${id}', ${q(card.name)}, lower(${q(card.name)}), ` +
      `${q(card.cost ?? "")}, ${card.cmc ?? 0}, ${q(card.type ?? "Instant")}, ${q(card.type ?? "Instant")}, '', '', ` +
      `'R', 'R', '', '', '', '', 'rare', '${card.set ?? "e75a"}', 'Test Set 0275', 'expansion', '${card.number}', 'en', ` +
      `'2030-02-02', true, 'paper', false, '[]', '[]', '[]', ${q(card.artist ?? MARK)}, false, false, false, ` +
      `'https://cards.invalid/0275.png', '{}', ${q(JSON.stringify(card.keywords ?? []))}, ` +
      `${q(JSON.stringify(card.parts ?? []))}, '[]', '${card.layout ?? "normal"}', '${card.kind ?? "card"}', ` +
      `8, 8, 0, 0, 0, 0, 0, 1, 0, 0, ''`,
  );
  return id;
}

const userId = () => sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(testUser)}'`);

type Line = [quantity: number, name: string, number: string, sideboard?: boolean];

/** A working deck of [lines] (all from Test Set 0275), straight into the database; its id. */
function workingDeck(name: string, lines: Line[]): string {
  const id = randomUUID();
  sql(
    `INSERT INTO working_deck (working_deck_id, owner_user_id, display_name) VALUES ('${id}', '${userId()}', ${q(name)})`,
  );
  const rows = lines.map(
    ([n, card, number, side], i) =>
      `('${id}', ${i}, ${n}, ${q(card)}, 'E75A', '${number}', ${side ? "true" : "false"})`,
  );
  sql(
    `INSERT INTO working_deck_line (working_deck_id, position, quantity, card_name, set_code, collector_number, sideboard) VALUES ${rows.join(", ")}`,
  );
  return id;
}

/** The deck's lines as saved: "4 Lightning Bolt E75A 1 main". */
const savedLines = (id: string) =>
  sql(
    `SELECT string_agg(quantity || ' ' || card_name || ' ' || coalesce(set_code, '') || ' ' || coalesce(collector_number, '') || ` +
      `CASE WHEN sideboard THEN ' side' ELSE ' main' END, '|' ORDER BY card_name, sideboard) FROM working_deck_line WHERE working_deck_id = '${id}'`,
  ).split("|");

const CREATURES = [
  "Goblin Guide",
  "Monastery Swiftspear",
  "Goblin Bushwhacker",
  "Goblin Piledriver",
  "Goblin Ringleader",
  "Goblin Matron",
  "Mogg Fanatic",
  "Mogg War Marshal",
  "Goblin Warchief",
  "Raging Goblin",
  "Goblin Lackey",
  "Siege-Gang Commander",
  "Gempalm Incinerator",
  "Goblin Chieftain",
  "Frenzied Goblin",
];
const SPELLS = [
  "Shock",
  "Lava Spike",
  "Rift Bolt",
  "Chain Lightning",
  "Fireblast",
  "Searing Spear",
  "Skullcrack",
  "Lightning Strike",
  "Incinerate",
  "Fireball",
  "Lightning Axe",
  "Burst Lightning",
  "Firebolt",
  "Flame Slash",
  "Magma Jet",
];
const BIG: Line[] = [
  ...[...CREATURES, ...SPELLS].map((name, i): Line => [2, name, String(10 + i)]),
  [40, "Mountain", "2"],
];
const LEGAL: Line[] = [
  [4, "Lightning Bolt", "1"],
  [4, "Goblin Guide", "10"],
  [52, "Mountain", "2"],
];
const SIZE = "Open Format allows at most 100 cards. This deck has 101.";
const FIVE = 'Open Format allows at most 4 copies of "Lightning Bolt". This deck has 5.';
const KRENKO =
  "Krenko, Mob Boss: 2 copies. Allowed, but it's legendary: you can control only one at a time, so Arena asks you to discard the other.";

const decks: Record<string, string> = {};
let slotWasEmpty = false;
let switchedAt = "";

test.beforeAll(() => {
  slotWasEmpty = sql("SELECT live_slot IS NULL FROM card_list_state WHERE id = 1") === "t";
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
  printing({ name: "Lightning Bolt", number: "1", cost: "{R}", cmc: 1, artist: `${MARK} A` });
  printing({
    name: "Lightning Bolt",
    set: "e75b",
    number: "1",
    cost: "{R}",
    cmc: 1,
    artist: `${MARK} B`,
  });
  printing({ name: "Mountain", number: "2", type: "Basic Land — Mountain" });
  CREATURES.forEach((name, i) =>
    printing({ name, number: String(10 + i), cost: "{1}{R}", cmc: 2, type: "Creature — Goblin" }),
  );
  SPELLS.forEach((name, i) => printing({ name, number: String(25 + i), cost: "{R}", cmc: 1 }));
  // Krenko makes Goblins; Monstrous Rage a Monster Role; Bruna melds with Gisela into Brisela.
  const goblin = randomUUID();
  const sheet = randomUUID();
  const brisela = randomUUID();
  const gisela = randomUUID();
  const bruna = randomUUID();
  printing({
    id: goblin,
    name: "Goblin",
    number: "t1",
    type: "Token Creature — Goblin",
    kind: "token",
  });
  // Another printing of it, and a card of the same name, which is no token (spec 0294).
  printing({
    name: "Goblin",
    set: "e75b",
    number: "t9",
    type: "Token Creature — Goblin",
    kind: "token",
    artist: `${MARK} B`,
  });
  printing({ name: "Goblin", number: "60", type: "Creature — Goblin" });
  printing({
    name: "Krenko, Mob Boss",
    number: "40",
    cost: "{2}{R}{R}",
    cmc: 4,
    type: "Legendary Creature — Goblin Warrior",
    parts: [
      { id: goblin, component: "token", name: "Goblin", type_line: "Token Creature — Goblin" },
    ],
  });
  const roleType = "Token Enchantment — Aura Role // Token Enchantment — Aura Role";
  printing({ id: sheet, name: "Monster // Sorcerer", number: "t2", type: roleType, kind: "token" });
  printing({
    name: "Monstrous Rage",
    number: "41",
    cost: "{R}",
    cmc: 1,
    parts: [{ id: sheet, component: "token", name: "Monster // Sorcerer", type_line: roleType }],
  });
  const meld = [
    {
      id: bruna,
      component: "meld_part",
      name: "Bruna, the Fading Light",
      type_line: "Legendary Creature — Angel Horror",
    },
    {
      id: gisela,
      component: "meld_part",
      name: "Gisela, the Broken Blade",
      type_line: "Legendary Creature — Angel Horror",
    },
    {
      id: brisela,
      component: "meld_result",
      name: "Brisela, Voice of Nightmares",
      type_line: "Legendary Creature — Eldrazi Angel",
    },
  ];
  printing({
    id: bruna,
    name: "Bruna, the Fading Light",
    number: "42",
    cost: "{5}{W}{W}",
    cmc: 7,
    type: "Legendary Creature — Angel Horror",
    layout: "meld",
    parts: meld,
  });
  printing({
    id: gisela,
    name: "Gisela, the Broken Blade",
    number: "43",
    cost: "{2}{W}{W}",
    cmc: 4,
    type: "Legendary Creature — Angel Horror",
    layout: "meld",
    parts: meld,
  });
  printing({
    id: brisela,
    name: "Brisela, Voice of Nightmares",
    number: "44",
    cost: "",
    cmc: 11,
    type: "Legendary Creature — Eldrazi Angel",
    layout: "meld",
    parts: meld,
  });
  // A Specialize card (made up) and the five cards it turns into.
  const faces = ["White", "Blue", "Black", "Red", "Green"].map((colour) => ({
    id: randomUUID(),
    component: "combo_piece",
    name: `Zzyzx Specialist, the ${colour}`,
    type_line: "Legendary Creature — Human Warrior",
  }));
  faces.forEach((face, i) =>
    printing({
      id: face.id,
      name: face.name,
      number: String(46 + i),
      cost: "{2}{R}",
      cmc: 3,
      type: face.type_line,
    }),
  );
  printing({
    name: "Zzyzx Specialist, the Test",
    number: "45",
    cost: "{2}{R}",
    cmc: 3,
    type: "Legendary Creature — Human Warrior",
    keywords: ["Specialize"],
    parts: faces,
  });
  switchedAt = sql("SELECT coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1");
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE '${DECK}%' AND owner_user_id = '${userId()}'`,
  );
  decks.big = workingDeck(`${DECK} 101 cards`, [...BIG.slice(0, -1), [41, "Mountain", "2"]]);
  decks.hundred = workingDeck(`${DECK} 100 cards`, BIG);
  decks.bolts = workingDeck(`${DECK} five Bolts`, [[5, "Lightning Bolt", "1"], ...LEGAL.slice(1)]);
  decks.legal = workingDeck(`${DECK} legal`, LEGAL);
  decks.brought = workingDeck(`${DECK} brought`, [
    [2, "Krenko, Mob Boss", "40"],
    [1, "Monstrous Rage", "41"],
    [1, "Bruna, the Fading Light", "42"],
    [1, "Gisela, the Broken Blade", "43"],
    [1, "Zzyzx Specialist, the Test", "45"],
    [54, "Mountain", "2"],
  ]);
});

test.afterAll(() => {
  sql(
    `DELETE FROM working_deck WHERE display_name LIKE '${DECK}%' AND owner_user_id = '${userId()}'`,
  );
  sql(`DELETE FROM card_printing WHERE artist LIKE '${MARK}%'`);
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? `'${switchedAt}'` : "NULL"} WHERE id = 1`,
  );
  if (slotWasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
});

const column = (page: Page) => page.locator(".pa-builder-deck:visible");
const line = (page: Page, name: string) =>
  column(page).locator(".pa-builder-line", {
    has: page.locator(".pa-builder-card", { hasText: new RegExp(`^${name}$`) }),
  });
const reasons = (page: Page) => column(page).locator(".pa-builder-reasons li");
const saved = (page: Page) => column(page).locator(".pa-builder-saved", { hasText: /^Saved$/ });

const shot = async (page: Page, name: string) => {
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

async function openDeck(page: Page, id: string, height = 1080) {
  await page.setViewportSize({ width: 1920, height });
  await signIn(page);
  await page.goto(`/deck-builder?deck=${id}`);
  await expect(column(page).locator(".pa-builder-line").first()).toBeVisible({ timeout: 60_000 });
}

/** Points at [name]'s line and clicks its button named [button] (the tip shows the name). */
async function lineButton(page: Page, name: string, button: string) {
  await line(page, name).first().hover();
  const target = line(page, name)
    .first()
    .locator(".pa-builder-line-btn", { has: page.locator(".pa-builder-tip", { hasText: button }) });
  await target.hover();
  await expect(target.locator(".pa-builder-tip")).toBeVisible();
  await target.click();
}

/** The column's words: none cut off or wrapped, lines 32 high, buttons inside the column, the picture beside it. */
async function nothingCut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const bad: string[] = [];
    const deck = document.querySelector(".pa-db-deck")!.getBoundingClientRect();
    const one = [
      ".pa-builder-head",
      ".pa-builder-group-head",
      ".pa-builder-fold",
      ".pa-builder-saved",
      ".pa-builder-put .pa-btn",
      ".pa-builder-tip",
      ".pa-builder-picture-cap",
      ".pa-builder-brought-words b",
    ];
    for (const el of document.querySelectorAll<HTMLElement>(one.join(","))) {
      const box = el.getBoundingClientRect();
      if (box.width === 0) continue;
      if (el.scrollWidth > el.clientWidth + 1) bad.push(`cut: ${el.className} "${el.textContent}"`);
      // Each piece of words on one line: a wrapped one has two boxes.
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1)
          bad.push(`wrapped: ${el.className} "${el.textContent}"`);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(".pa-builder-line")) {
      const box = el.getBoundingClientRect();
      if (Math.round(box.height) !== 32) bad.push(`line ${el.textContent} is ${box.height} high`);
      for (const b of el.querySelectorAll(".pa-builder-line-btn, .pa-builder-cost")) {
        const r = b.getBoundingClientRect();
        if (r.right > deck.right || r.top < box.top - 1 || r.bottom > box.bottom + 1)
          bad.push(`a button of ${el.textContent} is outside its line`);
      }
    }
    for (const el of document.querySelectorAll<HTMLElement>(".pa-builder-reasons li span")) {
      const r = el.getBoundingClientRect();
      if (r.right > deck.right) bad.push(`warning "${el.textContent}" runs outside the column`);
    }
    const picture = document.querySelector(".pa-builder-picture");
    if (picture) {
      const r = picture.getBoundingClientRect();
      if (r.right > deck.left - 19) bad.push("the picture covers the deck column");
      if (r.top < 0 || r.bottom > innerHeight) bad.push("the picture runs off the page");
    }
    if (deck.bottom > innerHeight) bad.push("the deck column runs below the window");
    if (document.documentElement.scrollHeight > innerHeight + 1) bad.push("the page scrolls");
    return bad;
  });
}

test("a 101-card deck is warned at once, and Put in Deck Depot refuses it in the same words", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openDeck(page, decks.big!);
  await expect(reasons(page)).toHaveText([SIZE]);
  await expect(reasons(page).first().locator(".pa-builder-mark-stop")).toBeVisible();
  await expect(column(page).locator(".pa-builder-head")).toHaveText("Main Deck101 of 100");
  await expect(column(page).locator(".pa-builder-head .pa-builder-bad")).toHaveCSS(
    "color",
    "rgb(240, 178, 168)",
  );
  await column(page).getByRole("button", { name: "Put in Deck Depot" }).click();
  await expect(column(page).locator(".pa-builder-refused")).toHaveText(
    `${DECK} 101 cards was not put in Deck Depot. It stays here, saved.`,
    { timeout: 60_000 },
  );
  // The refusal's reason is the warning already listed: the list stays the same.
  await expect(reasons(page)).toHaveText([SIZE]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "refused-deck");
  await page.reload();
  await expect(column(page).locator(".pa-builder-head")).toHaveText("Main Deck101 of 100", {
    timeout: 60_000,
  });
});

test("five Lightning Bolts: the red mark on its line", async ({ page }) => {
  await openDeck(page, decks.bolts!);
  await expect(reasons(page)).toHaveText([FIVE]);
  await expect(line(page, "Lightning Bolt").locator(".pa-builder-mark-stop")).toBeVisible();
  await expect(line(page, "Goblin Guide").locator(".pa-builder-mark")).toHaveCount(0);
  await expect(column(page).locator(".pa-builder-head")).toHaveText("Main Deck61");
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "warnings-with-marks");
});

test("two Krenkos only warn; Brisela, the Role sheet, the Goblin and five faces are brought", async ({
  page,
}) => {
  await openDeck(page, decks.brought!);
  const krenko = reasons(page).filter({ hasText: KRENKO });
  await expect(krenko).toHaveCount(1);
  await expect(krenko.locator(".pa-builder-mark-warn")).toBeVisible();
  await expect(line(page, "Krenko, Mob Boss").locator(".pa-builder-mark-warn")).toBeVisible();
  // The only stop is the made-up Specialize card the engine does not play: Krenko's warning stops nothing.
  await expect(reasons(page).filter({ has: page.locator(".pa-builder-mark-stop") })).toHaveText([
    /^Line 5, Zzyzx Specialist, the Test: /,
  ]);
  await column(page)
    .getByRole("button", { name: /Brought with the Deck/ })
    .click();
  const brought = column(page).locator(".pa-builder-brought");
  await expect(brought.locator(".pa-builder-brought-words")).toHaveText([
    "GoblinToken creature, from Krenko, Mob Boss",
    "Monster // SorcererRole sheet, from Monstrous Rage",
    "Brisela, Voice of NightmaresMeld result of Bruna and Gisela",
    ...["White", "Blue", "Black", "Red", "Green"].map(
      (colour) => `Zzyzx Specialist, the ${colour}Specialize face of Zzyzx Specialist`,
    ),
  ]);
  await expect(
    column(page).getByText(
      "Token cards go along for their pictures only. They don't count toward the deck's size.",
    ),
  ).toBeVisible();
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "brought-with-the-deck");

  // Spec 0294: the Goblin's picture, picked from the token's own two printings, still there on coming back.
  const change = brought.getByRole("button", { name: "Change Picture" });
  await expect(change).toHaveCount(1);
  await change.click();
  const win = page.locator(".pa-db-window");
  await expect(win.locator(".pa-db-printing")).toHaveCount(2);
  await shot(page, "change-picture-window");
  await win.locator(".pa-db-printing", { hasText: `${MARK} B` }).click();
  await win.getByRole("button", { name: "Use This Picture" }).click();
  await expect(win).toHaveCount(0);
  await expect
    .poll(() =>
      sql(
        `SELECT token_name || ' ' || set_code || ' ' || collector_number FROM working_deck_token WHERE working_deck_id = '${decks.brought!}'`,
      ),
    )
    .toBe("Goblin E75B t9");
  await page.reload();
  await column(page)
    .getByRole("button", { name: /Brought with the Deck/ })
    .click();
  await change.click();
  await expect(win.locator(".pa-db-printing.pa-db-on")).toContainText(`${MARK} B`);
});

test("each line button ends Saved; the sideboard bar opens and closes", async ({ page }) => {
  test.setTimeout(180_000);
  const id = decks.legal!;
  await openDeck(page, id);
  await expect(column(page).locator(".pa-builder-group-head")).toHaveText([
    "Creatures4",
    "Spells4",
    "Lands52",
  ]);
  await line(page, "Goblin Guide").hover();
  await expect(page.locator(".pa-builder-picture-cap")).toHaveText("E75A 10 · Goblin Guide");
  // Each button is named when pointed at.
  const change = line(page, "Goblin Guide").locator(".pa-builder-line-btn").nth(3);
  await change.hover();
  await expect(change.locator(".pa-builder-tip")).toHaveText("Change printing");
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "line-pointed-with-picture");
  await shot(page, "groups");

  const after = async (lines: string[]) => {
    await expect(saved(page)).toBeVisible({ timeout: 15_000 });
    await expect.poll(() => savedLines(id), { timeout: 15_000 }).toEqual(lines);
  };
  await lineButton(page, "Goblin Guide", "One more");
  await expect(line(page, "Goblin Guide").locator(".pa-builder-qty")).toHaveText("5");
  await after([
    "5 Goblin Guide E75A 10 main",
    "4 Lightning Bolt E75A 1 main",
    "52 Mountain E75A 2 main",
  ]);
  await lineButton(page, "Goblin Guide", "One fewer");
  await after([
    "4 Goblin Guide E75A 10 main",
    "4 Lightning Bolt E75A 1 main",
    "52 Mountain E75A 2 main",
  ]);

  await lineButton(page, "Goblin Guide", "Move to sideboard");
  await after([
    "4 Goblin Guide E75A 10 side",
    "4 Lightning Bolt E75A 1 main",
    "52 Mountain E75A 2 main",
  ]);
  await expect(column(page).locator(".pa-builder-head")).toHaveText("Main Deck56 of 60");
  const bar = column(page).getByRole("button", { name: /Sideboard/ });
  await expect(bar).toHaveText(/Sideboard\s*4$/);
  await bar.click();
  const drawer = column(page).locator(".pa-builder-drawer");
  await expect(drawer.locator(".pa-builder-card")).toHaveText(["Goblin Guide"]);
  expect(await nothingCut(page)).toEqual([]);
  await shot(page, "sideboard-open");
  await lineButton(page, "Goblin Guide", "Move to main deck");
  await after([
    "4 Goblin Guide E75A 10 main",
    "4 Lightning Bolt E75A 1 main",
    "52 Mountain E75A 2 main",
  ]);
  await drawer.getByRole("button", { name: /Sideboard/ }).click();
  await expect(drawer).toHaveCount(0);

  await lineButton(page, "Lightning Bolt", "Change printing");
  const win = page.locator(".pa-db-window");
  await expect(win.locator(".pa-db-window-title")).toHaveText("Lightning Bolt");
  await win.locator(".pa-db-printing", { hasText: `${MARK} B` }).click();
  await win.getByRole("button", { name: "Use This Printing" }).click();
  await expect(win).toHaveCount(0);
  await after([
    "4 Goblin Guide E75A 10 main",
    "4 Lightning Bolt E75B 1 main",
    "52 Mountain E75A 2 main",
  ]);

  await lineButton(page, "Lightning Bolt", "Remove");
  await expect(line(page, "Lightning Bolt")).toHaveCount(0);
  await after(["4 Goblin Guide E75A 10 main", "52 Mountain E75A 2 main"]);
});

for (const height of [1080, 947]) {
  test(`a 100-card deck scrolls under a top that stays, at 1920 x ${height}`, async ({ page }) => {
    await openDeck(page, decks.hundred!, height);
    await expect(reasons(page)).toHaveCount(0);
    await expect(column(page).locator(".pa-builder-head")).toHaveText("Main Deck100");
    const put = column(page).getByRole("button", { name: "Put in Deck Depot" });
    const before = await put.boundingBox();
    const scroller = column(page).locator(".pa-builder-scroll");
    const box = (await scroller.boundingBox())!;
    expect(await scroller.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.wheel(0, 300);
    await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
    expect(await put.boundingBox()).toEqual(before);
    // The group at the list's top (not yet scrolled past) keeps its heading at the list's top.
    const stuck = await column(page)
      .locator(".pa-builder-group")
      .evaluateAll((groups, top) => {
        const group = groups.find((g) => {
          const r = g.getBoundingClientRect();
          return r.top < top && r.bottom > top + 40;
        });
        const head = group?.querySelector(".pa-builder-group-head");
        return head ? [head.textContent, Math.round(head.getBoundingClientRect().top - top)] : null;
      }, box.y);
    expect(stuck?.[1]).toBe(0);
    expect(await nothingCut(page)).toEqual([]);
    await shot(page, height === 1080 ? "hundred-card-deck-scrolled" : "hundred-card-deck-947");
  });
}
