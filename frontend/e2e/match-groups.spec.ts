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

import { test } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import {
  contactSheet,
  dealOf,
  loadSteps,
  playLive,
  playReplay,
  recipesOf,
  relay,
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
const pkg = process.env.PROXIC_GROUP_DECKS
  ? join(process.env.PROXIC_GROUP_DECKS, `groups-${BATCH}-pictures.zip`)
  : join(process.cwd(), "..", "Test Deck", `groups-${BATCH}-deck.zip`);
const taken: Shot[] = [];

test.describe.configure({ timeout: 900_000, mode: "serial" });

for (const recipe of recipes) {
  test(`group ${recipe.group}: ${recipe.card} (${recipe.screen ?? "live"})`, async ({
    browser,
  }) => {
    if (!existsSync(pkg)) throw new Error(`no deck package ${pkg}: build it with make-ci-deck.mjs`);
    const custom = await loadSteps(BATCH);
    const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const host = await hostContext.newPage();
    const guest = await guestContext.newPage();
    try {
      await signIn(host);
      await clearEverything(host);
      await signInAs(guest, secondUser, secondPassword);
      await clearEverything(guest);
      const replay = recipe.screen === "replay";
      const relays = replay ? { 1: await relay(host), 2: await relay(guest) } : null;
      const deckName = await sharedDeck(host, guest, pkg);
      await startAMatch(host, guest, deckName, { deal: dealOf(recipe) });
      const pages = { 1: host, 2: guest } as const;
      const shots = relays
        ? await playReplay(pages, relays, recipe, BATCH)
        : await playLive(pages, recipe, BATCH, custom);
      taken.push(...shots);
      for (const s of shots)
        console.log(`gate 9 shot ${s.groups.join("+")} seat ${s.seat} ${s.kind}: ${s.file}`);
    } finally {
      await hostContext.close();
      await guestContext.close();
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
