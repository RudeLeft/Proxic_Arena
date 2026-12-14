// Phase 12 Gate 9 (Decisions 8, 66, 67) -- each behaviour group of one batch, seen.
//
//   PROXIC_GROUP_BATCH=3 [PROXIC_GROUP_ONLY=EF-SCRY,...] \
//   PROXIC_GROUP_SHOTS=<main checkout>/local/notes/phase-12/shots/gate-9-groups \
//   PROXIC_GROUP_MOMENTS=<the traces folder check-groups.py wrote> \
//   PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 \
//   [PROXIC_GROUP_DECKS=<main checkout>/local/group-decks] \
//   npx playwright test e2e/match-groups.spec.ts
//
// One real game per recipe (scripts/phase12/recipes/groups-N.json), both seats bringing
// the batch's deck (protocol/fixtures/groups-N, built by
//   node scripts/make-ci-deck.mjs "Test Deck/groups-N-deck.zip" protocol/fixtures/groups-N)
// and dealt the recipe's hand, top and battlefield (specs 0098, 0195: the stack must run
// with PROXIC_TEST_DEALS). Live recipes are played by real clicks (groups-driver.ts);
// replay recipes push their Lab boards into the real game page. Every shot has a sidecar;
// the batch ends with contact sheets of the crops. Each shot is then READ and its line
// written into the evidence (TEST-011) -- this spec takes the pictures, it does not judge them.
//
// With no PROXIC_GROUP_BATCH there are no tests here (nothing is skipped): CI runs the
// groups' machine half in the Mechanics Lab (groups-1..5); the shots are local.

import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { matchPanel, sharedDeck, startAMatch } from "./match-helpers";
import {
  contactSheet,
  dealOf,
  clearAll,
  freshDeck,
  groupPregame,
  loadSteps,
  playLive,
  playReplay,
  recipesOf,
  relay,
  type Relay,
  type Recipe,
  SHOTS,
  type Shot,
} from "./groups-driver";

const BATCH = process.env.PROXIC_GROUP_BATCH ?? "";
const ONLY = (process.env.PROXIC_GROUP_ONLY ?? "").split(",").filter(Boolean);
const recipes = BATCH
  ? recipesOf(BATCH).filter((r) => ONLY.length === 0 || ONLY.includes(r.group))
  : [];
// PROXIC_GROUP_DECKS: the folder holding groups-N-pictures.zip, a package built with real
// pictures (make-ci-deck.mjs --pictures, local only: docs/testing/GATE_9_REAL_PICTURES.md).
// Its own name, because sharedDeck reuses a deck the host already has by name, and a
// stack that ran the batch before holds "groups-N-deck" with colour blocks.
// Off by default: the CI-built package in Test Deck/.
// A recipe's "fixture" (groups-5b) names a second deck, for a batch whose cards do not fit one.
const pkgOf = (recipe: Recipe) => {
  const fixture = recipe.fixture ?? `groups-${BATCH}`;
  return process.env.PROXIC_GROUP_DECKS
    ? join(process.env.PROXIC_GROUP_DECKS, `${fixture}-pictures.zip`)
    : join(process.cwd(), "..", "Test Deck", `${fixture}-deck.zip`);
};
const taken: Shot[] = [];

// One test per group and not serial: a group that fails (a stuck step, a flaky room) is
// that group's failure, and the groups after it still run.
test.describe.configure({ timeout: 900_000 });

type Table = {
  contexts: BrowserContext[];
  pages: { 1: Page; 2: Page };
  relays: { 1: Relay; 2: Relay } | null;
};

/**
 * Two signed-in pages in a room, the recipe's deal queued and the match started, seat 1
 * (the host) playing first. Room setup on a busy local stack sometimes misses (an empty
 * /api/rooms/current, no pa-room-mine, the deck select not ready): everything is then
 * cleared and it is tried again, up to three times. Once the game runs it is never retried.
 */
async function sitDown(browser: Browser, recipe: Recipe): Promise<Table> {
  let last: unknown = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const contexts = [
      await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
      await browser.newContext({ viewport: { width: 1920, height: 1080 } }),
    ];
    const host = await contexts[0]!.newPage();
    const guest = await contexts[1]!.newPage();
    try {
      await signIn(host);
      await clearAll(host);
      await signInAs(guest, secondUser, secondPassword);
      await clearAll(guest);
      const relays =
        recipe.screen === "replay" ? { 1: await relay(host), 2: await relay(guest) } : null;
      await freshDeck(host, pkgOf(recipe));
      const deckName = await sharedDeck(host, guest, pkgOf(recipe));
      await startAMatch(host, guest, deckName, { deal: dealOf(recipe), settle: false });
      await groupPregame(host, guest, recipe.first ?? 1);
      await expect(matchPanel(guest).getByText(/The game is running/)).toBeAttached({
        timeout: 120_000,
      });
      return { contexts, pages: { 1: host, 2: guest }, relays };
    } catch (e) {
      last = e;
      console.log(`gate 9 ${recipe.group}: room setup failed (attempt ${attempt}): ${String(e)}`);
      for (const c of contexts) await c.close().catch(() => undefined);
      // A match that failed at startup fails the same way again: said at once.
      if (String(e).includes("startup:")) break;
      await new Promise((r) => setTimeout(r, 2_000 * attempt));
    }
  }
  throw last;
}

for (const recipe of recipes) {
  test(`group ${recipe.group}: ${recipe.card} (${recipe.screen ?? "live"})`, async ({
    browser,
  }) => {
    const pkg = pkgOf(recipe);
    if (!existsSync(pkg)) throw new Error(`no deck package ${pkg}: build it with make-ci-deck.mjs`);
    const custom = await loadSteps(BATCH);
    const table = await sitDown(browser, recipe);
    try {
      const shots = table.relays
        ? await playReplay(table.pages, table.relays, recipe, BATCH)
        : await playLive(table.pages, recipe, BATCH, custom);
      taken.push(...shots);
      for (const s of shots)
        console.log(`gate 9 shot ${s.groups.join("+")} seat ${s.seat} ${s.kind}: ${s.file}`);
    } finally {
      for (const c of table.contexts) await c.close();
    }
  });
}

if (recipes.length > 0)
  test.afterAll(async ({ browser }) => {
    if (taken.length === 0) return;
    const page = await (await browser.newContext()).newPage();
    const dir = join(SHOTS, "sheets");
    mkdirSync(dir, { recursive: true });
    const sheets: string[] = [];
    for (let i = 0; i < taken.length; i += 12) {
      const part = taken.slice(i, i + 12);
      const file = join(dir, `batch-${BATCH}-${String(i / 12 + 1).padStart(2, "0")}.png`);
      sheets.push(
        await contactSheet(page, part, file, `Gate 9 batch ${BATCH}, sheet ${i / 12 + 1}`),
      );
    }
    writeFileSync(
      join(SHOTS, `batch-${BATCH}-shots.json`),
      JSON.stringify({ shots: taken, sheets }, null, 1),
    );
    await page.close();
  });
