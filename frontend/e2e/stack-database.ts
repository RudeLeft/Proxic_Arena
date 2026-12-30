// The stack's own database, for the specs that put something in it: psql in
// its container (PROXIC_E2E_CONTAINER names the server's), and the card list,
// which a local stack and CI do not hold.
//
// A spec that needs cards opens the card list, adds its own printings, marked
// by their artist, and in the end deletes them by that mark and closes the
// list, which puts back what was there before.

import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { emailOf, testUser } from "./helpers";

/** The server's container; the database's has the same name with "postgres" in it. */
export const container = process.env.PROXIC_E2E_CONTAINER;

/** psql in the stack's database: the answer's rows, "|" between columns. */
export function sql(statement: string): string {
  return execFileSync(
    "docker",
    [
      "exec",
      container!.replace("arena-server", "postgres"),
      "sh",
      "-c",
      `psql -U "$POSTGRES_USER" -d proxic -Atc "${statement.replace(/"/g, '\\"')}"`,
    ],
    { encoding: "utf-8" },
  ).trim();
}

/** [text] as SQL writes it. */
export const q = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** The id of the test account [name]. */
export const userId = (name = testUser) =>
  sql(`SELECT user_id FROM app_user WHERE email = '${emailOf(name)}'`);

/** How the card list stood before this spec. */
let before: { wasEmpty: boolean; switchedAt: string } | null = null;

/** Makes the card list live when the stack holds none, and remembers how it was. */
export function openCardList() {
  const [empty, switchedAt] = sql(
    "SELECT live_slot IS NULL, coalesce(switched_at::text, '') FROM card_list_state WHERE id = 1",
  ).split("|");
  before = { wasEmpty: empty === "t", switchedAt: switchedAt ?? "" };
  if (before.wasEmpty) sql("UPDATE card_list_state SET live_slot = 1 WHERE id = 1");
}

/** A new search file (its address names the switch's time, so a new time each run). */
export function newSearchFile() {
  sql("UPDATE card_list_state SET switched_at = clock_timestamp() WHERE id = 1");
}

/** The card list as [openCardList] found it. The spec's own printings are deleted first. */
export function closeCardList() {
  if (!before) return;
  const { wasEmpty, switchedAt } = before;
  sql(
    `UPDATE card_list_state SET switched_at = ${switchedAt ? q(switchedAt) : "NULL"} WHERE id = 1`,
  );
  if (wasEmpty) sql("UPDATE card_list_state SET live_slot = NULL WHERE id = 1");
  before = null;
}

/** The colors of a mask: W 1, U 2, B 4, R 8, G 16. */
const letters = (mask: number) =>
  ["W", "U", "B", "R", "G"].filter((_, i) => mask & (1 << i)).join(",");

const orNull = (text: string | null) => (text === null ? "NULL" : q(text));

export interface Printing {
  name: string;
  set: string;
  number: string;
  /** Whose printing this is: the spec deletes its own by the artist. */
  artist: string;
  id?: string;
  cost?: string;
  cmc?: number;
  type?: string;
  text?: string;
  /** Power and toughness; null as the card list keeps a card that has none. */
  stats?: [string, string] | null;
  /** Its colors, and the mana it makes: W 1, U 2, B 4, R 8, G 16. */
  colors?: number;
  makes?: number;
  whitePips?: number;
  redPips?: number;
  rarity?: string | null;
  setName?: string | null;
  setType?: string | null;
  released?: string;
  picture?: string | null;
  /** Scryfall's word for the picture ("missing": it has none). */
  pictureStatus?: string | null;
  keywords?: string[];
  /** The cards it goes with (a token it makes, a meld's other half), and its faces. */
  parts?: object[];
  faces?: object[];
  layout?: string | null;
  kind?: string;
}

/** One printing in the live card list, a red card unless told otherwise; its id. */
export function addPrinting({
  name,
  set,
  number,
  artist,
  id = randomUUID(),
  cost = "",
  cmc = 0,
  type = "Instant",
  text = "",
  stats = ["", ""],
  colors = 8,
  makes = 0,
  whitePips = 0,
  redPips = 0,
  rarity = "rare",
  setName = "Test Set",
  setType = "expansion",
  released = "2030-02-02",
  picture = `https://cards.invalid/${set}.png`,
  pictureStatus = null,
  keywords = [],
  parts = [],
  faces = [],
  layout = "normal",
  kind = "card",
}: Printing): string {
  const values: Record<string, string> = {
    slot: "(SELECT live_slot FROM card_list_state WHERE id = 1)",
    id: q(id),
    name: q(name),
    name_search: `lower(${q(name)})`,
    mana_cost: q(cost),
    cmc: `${cmc}`,
    type_line: q(type),
    raw_type_line: q(type),
    oracle_text: q(text),
    oracle_text_search: `lower(${q(text)})`,
    colors: q(letters(colors)),
    color_identity: q(letters(colors)),
    produced_mana: q(letters(makes)),
    color_indicator: "''",
    power: orNull(stats && stats[0]),
    toughness: orNull(stats && stats[1]),
    rarity: orNull(rarity),
    set_code: q(set),
    set_name: orNull(setName),
    set_type: orNull(setType),
    collector_number: q(number),
    lang: "'en'",
    released_at: q(released),
    paper: "true",
    games: "'paper'",
    promo: "false",
    promo_types: "'[]'",
    frame_effects: "'[]'",
    finishes: "'[]'",
    artist: q(artist),
    reserved: "false",
    full_art: "false",
    game_changer: "false",
    image_png: orNull(picture),
    image_status: orNull(pictureStatus),
    legalities: "'{}'",
    keywords: q(JSON.stringify(keywords)),
    related_parts: q(JSON.stringify(parts)),
    card_faces: q(JSON.stringify(faces)),
    layout: orNull(layout),
    content_kind: q(kind),
    colors_mask: `${colors}`,
    identity_mask: `${colors}`,
    produced_mask: `${makes}`,
    trait_flags: "0",
    pips_w: `${whitePips}`,
    pips_u: "0",
    pips_b: "0",
    pips_r: `${redPips}`,
    pips_g: "0",
    pips_c: "0",
    back_mana_cost: "''",
  };
  sql(
    `INSERT INTO card_printing (${Object.keys(values).join(", ")}) ` +
      `VALUES (${Object.values(values).join(", ")})`,
  );
  return id;
}
