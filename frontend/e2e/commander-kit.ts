// The cards and decks the Commander tests play, made in the stack's database: a
// stack without a card list gets these few cards, a stack with one uses its own.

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
import { csrfOf, uploadPackage, signIn } from "./helpers";
import { ciFixture } from "./game-kit";

const MARK = "Commander spec";
export const KRENKO = "Krenko, Mob Boss";
export const TYMNA = "Tymna the Weaver";
export const THRASIOS = "Thrasios, Triton Hero";
export const MINE = "Commander spec: Krenko";
export const THEIRS = "Commander spec: Partners";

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
  { name: "Raging Goblin", set: "m10", number: "953", type: "Creature — Goblin", colors: 8 },
  { name: "Goblin Piker", set: "m10", number: "939", type: "Creature — Goblin", colors: 8 },
  { name: "Coral Merfolk", set: "m10", number: "947", type: "Creature — Merfolk", colors: 2 },
  { name: "Horned Turtle", set: "m10", number: "955", type: "Creature — Turtle", colors: 2 },
  { name: "Mountain", set: "m10", number: "942", type: "Basic Land — Mountain", colors: 8 },
  { name: "Island", set: "m10", number: "934", type: "Basic Land — Island", colors: 2 },
];
const printingOf = (name: string) => {
  const { set, number } = CARDS.find((c) => c.name === name)!;
  return { setCode: set, collectorNumber: number };
};

/** A Commander deck in [name]'s Deck Depot, put there from the Deck Builder. */
export async function depotDeck(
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

export async function clearCommanderDecks(page: Page, owner: string) {
  const mine = `owner_user_id = '${userId(owner)}' AND display_name LIKE '${MARK}%'`;
  sql(`DELETE FROM working_deck WHERE ${mine}`);
  const headers = { "X-CSRF-Token": await csrfOf(page) };
  for (const deck of sql(`SELECT deck_id FROM imported_deck WHERE ${mine}`).split("\n"))
    if (deck)
      expect((await page.request.delete(`/api/decks/${deck}`, { headers })).ok()).toBe(true);
}

/** Call once, at the top of a test file. */
export function commanderCards() {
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
    sql(
      `DELETE FROM card_picture WHERE printing_id IN (SELECT id FROM card_printing WHERE ${ours})`,
    );
    sql(`DELETE FROM card_printing WHERE ${ours}`);
    closeCardList();
  });
}
