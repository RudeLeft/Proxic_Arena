// Spec 0129 (F-0129-E, AGENTS TEST-012) -- a deck with a card that uses
// stickers is refused, in the owner's words (2026-11-29, Option A: "keep
// refusing sticker decks for now").
//
// 1. Deck import: a package holding _____ Goblin is refused with
//    "Line 2, _____ Goblin uses stickers, which aren't playable yet. Take
//    it out to play this deck." (through the import route with the
//    player's own session, as match-wording-pages.spec.ts does: the Deck
//    Depot has no upload box since spec 0022).
// 2. The room's deck check, after real clicks: a stored deck with the card
//    in it (put in the database, as a deck kept from before a rule change
//    would hold it) gets "Your deck needs attention" with
//    "_____ Goblin uses stickers, which aren't playable yet. Take it out to
//    play this deck."
//
// Run against a local stack, e.g. stack B:
//   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 \
//   PROXIC_E2E_STILLS=test-results/seen npx playwright test e2e/match-sticker-deck.spec.ts
// The decks: node scripts/make-ci-deck.mjs "Test Deck/ci-deck.zip"

import { test, expect, type Locator, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs, testUser, uploadPackage } from "./helpers";
import {
  chooseDeck,
  clearEverything,
  expectReady,
  inviteIn,
  openRoom,
  realClick,
  seatOf,
} from "./match-helpers";

test.describe.configure({ timeout: 600_000 });

const ciDeck = join(process.cwd(), "..", "Test Deck", "ci-deck.zip");
const STILLS = process.env.PROXIC_E2E_STILLS;
const container = process.env.PROXIC_E2E_CONTAINER;
const WORDS =
  "_____ Goblin uses stickers, which aren't playable yet. Take it out to play this deck.";

async function still(target: Locator | Page, file: string) {
  if (!STILLS) return;
  mkdirSync(STILLS, { recursive: true });
  await target.screenshot({ path: join(STILLS, file), timeout: 10_000 }).catch(() => undefined);
}

type Library = { mine: { deckId: string; displayName: string }[] };
const library = async (page: Page) =>
  (await (await page.request.get("/api/decks")).json()) as Library;

/** This player's deck named [name], imported from [pkg] when it has none. */
async function ownDeck(page: Page, pkg: string, name: string): Promise<string> {
  const find = async () => (await library(page)).mine.find((d) => d.displayName === name);
  if (!(await find())) {
    const sent = await uploadPackage(page, pkg);
    expect([201, 409], await sent.text()).toContain(sent.status());
  }
  await expect.poll(async () => (await find()) !== undefined, { timeout: 120_000 }).toBe(true);
  return (await find())!.deckId;
}

/** psql in the stack's database container. */
function sql(statement: string): string {
  const db = container!.replace("arena-server", "postgres");
  return execFileSync(
    "docker",
    ["exec", db, "sh", "-c", `psql -U "$POSTGRES_USER" -d proxic -Atc "${statement}"`],
    { encoding: "utf-8" },
  ).trim();
}

test("deck import refuses a card that uses stickers, naming it", async ({ page }) => {
  await signInAs(page, secondUser, secondPassword);
  await page.goto("/decks");
  const directory = mkdtempSync(join(tmpdir(), "proxic-e2e-0129-"));
  const list = join(directory, "Sticker Deck.txt");
  writeFileSync(list, "56 Mountain\n4 _____ Goblin\n");
  const pkg = join(directory, "sticker-deck.zip");
  execFileSync("node", [join(process.cwd(), "..", "scripts", "make-zip.mjs"), pkg, list]);
  const sent = await uploadPackage(page, pkg);
  expect(sent.status()).toBe(422);
  const body = (await sent.json()) as { errorCode: string; problems: string[] };
  console.log(`0129 import: ${JSON.stringify(body)}`);
  expect(body.errorCode, "the code is unchanged (PROTO-006)").toBe("CARDS_NOT_RESOLVED");
  expect(body.problems).toEqual([`Line 2, ${WORDS}`]);
  expect(JSON.stringify(body)).not.toMatch(/forge|USES_STICKERS/i);
});

test("the lobby refuses a deck with a card that uses stickers, after real clicks", async ({
  browser,
}) => {
  test.skip(!container, "PROXIC_E2E_CONTAINER not set: the sticker card is put in the database");
  test.skip(!existsSync(ciDeck), "no CI deck package built");

  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  let deckId = "";
  try {
    await host.goto("/decks");
    deckId = await ownDeck(host, ciDeck, "ci-deck");
    expect(deckId).toMatch(/^[0-9a-f-]{36}$/);
    // Four Mountains become four _____ Goblin (65 cards still).
    sql(
      `UPDATE deck_entry SET quantity = quantity - 4 WHERE deck_id = '${deckId}' AND card_name = 'Mountain'; ` +
        `INSERT INTO deck_entry (deck_id, line_number, quantity, card_name, source_text, resolution_status) ` +
        `VALUES ('${deckId}', 99, 4, '_____ Goblin', '4 _____ Goblin', 'RESOLVED')`,
    );
    await guest.goto("/decks");
    await ownDeck(guest, ciDeck, "ci-deck");

    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    await chooseDeck(host, "ci-deck");
    await chooseDeck(guest, "ci-deck");
    for (const [page, who, others] of [
      [host, testUser, [] as string[]],
      [guest, secondUser, [testUser]],
    ] as const) {
      for (const other of others) await expectReady(seatOf(page, other));
      const ready = page.getByRole("button", { name: "I'm ready" });
      expect(await realClick(page, ready), "the Ready button takes a real click").toBe(true);
      await expectReady(seatOf(page, who));
    }

    const start = host.getByRole("button", { name: "Start match" });
    await expect(start).toBeEnabled();
    expect(await realClick(host, start), "Start match takes a real click").toBe(true);

    const notice = host.getByRole("region", { name: "Notices" }).locator('[data-notice="setup"]');
    await expect(notice).toBeVisible({ timeout: 120_000 });
    const said = (await notice.innerText()).replace(/\s+/g, " ");
    console.log(`0129 lobby: ${said}`);
    await still(notice, "0129-sticker-deck-notice.png");
    await still(host, "0129-sticker-deck-lobby.png");
    expect(said).toContain("Your deck needs attention");
    expect(said).toContain(WORDS);
    expect(said).not.toMatch(/not supported yet|forge/i);
  } finally {
    if (deckId) {
      sql(
        `DELETE FROM deck_entry WHERE deck_id = '${deckId}' AND card_name = '_____ Goblin'; ` +
          `UPDATE deck_entry SET quantity = quantity + 4 WHERE deck_id = '${deckId}' AND card_name = 'Mountain'`,
      );
    }
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
  }
});
