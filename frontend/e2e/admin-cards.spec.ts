// Spec 0268 (Canvas 73, Decision 144) -- Admin's "Cards and Pictures": the
// card list line in each state the canvas drew, on a 1920 x 1080 screen, and
// the red dot on the Admin menu word after three failed days. Spec 0270
// (Canvas 73 q3 A, Decision 147 q4 A): the Card pictures panel's lines in
// each state, and the dot when the copy stopped on the disk floor.
//
// The owner: "make sure the lines dont awkwardly cut to a second line". Each
// line is measured in the browser: drawn on one line, and all of it inside
// its panel. The states come from the card list's answer, given here (so
// every state can be drawn on demand); the words and the layout are
// the page's own. PROXIC_E2E_SHOTS names a folder for a picture of each.

import { test, expect, type Page } from "@playwright/test";
import { join } from "node:path";
import { signIn } from "./helpers";

test.use({ viewport: { width: 1920, height: 1080 } });

const today = new Date();
const on = (d: number, hour = 4) =>
  new Date(today.getFullYear(), today.getMonth(), today.getDate() + d, hour, 0).toISOString();

/** The card list's answer in each drawn state (q2 C), dated around today. */
const STATES: Record<string, Record<string, unknown>> = {
  "in-use": {
    on: true,
    listDate: on(0, 1),
    printings: 118467,
    lastCheckAt: on(0),
    lastCheck: "NEW_LIST",
    nextCheckAt: on(1),
  },
  failed: {
    on: true,
    listDate: on(-1, 1),
    printings: 118455,
    lastCheckAt: on(0),
    lastCheck: "FAILED",
    problem: "the download stopped at 61%",
    failingSince: on(0),
    failedAt: on(0),
    nextCheckAt: on(1),
  },
  checking: {
    on: true,
    listDate: on(-1, 1),
    printings: 118455,
    lastCheckAt: on(-1),
    lastCheck: "UNCHANGED",
    nextCheckAt: on(1),
    updating: true,
    step: "DOWNLOADING",
    percent: 34,
    newDate: on(0, 1),
  },
  "three-days": {
    on: true,
    listDate: on(-3, 1),
    printings: 118431,
    lastCheckAt: on(0),
    lastCheck: "FAILED",
    // The longest cause the server words today.
    problem: "the new list lacks Scryfall's planeswalker-types, keyword-abilities lists",
    failingSince: on(-2),
    failedAt: on(0),
    nextCheckAt: on(1),
  },
};

async function serveCardList(page: Page, state: Record<string, unknown>) {
  await page.unroute("**/api/admin/card-list");
  await page.route("**/api/admin/card-list", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) }),
  );
}

/** Every line of a panel ([part]: cards or pictures): one line high, and wholly inside the panel. */
/** The Card Pictures panel: Deck Pictures under it wears the same style (spec 0289). */
const CARD_PANEL = ".pa-admin-pictures:not(.pa-admin-deck-pictures)";

async function linesFit(page: Page, part = "cards") {
  const lines = part === "cards" ? "cards" : "pictures";
  const within = part === "pictures" ? CARD_PANEL : `.pa-admin-${part}`;
  return page.evaluate(
    ([within, words]) => {
      const panel = document.querySelector(within!)!.getBoundingClientRect();
      const lines = [
        ...document.querySelectorAll(
          `.pa-panel-head > *, p.pa-admin-${words}-line:not(.pa-notice), .pa-admin-${words}-line .pa-notice-text, .pa-admin-${words}-next`
            .split(", ")
            .map((s) => `${within} ${s}`)
            .join(", "),
        ),
      ].filter((el) => (el.textContent ?? "").trim() !== "");
      return lines.map((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        const tops = new Set(rects.map((r) => Math.round(r.top)));
        const box = range.getBoundingClientRect();
        return {
          text: (el.textContent ?? "").trim(),
          rows: tops.size,
          inside: box.left >= panel.left - 0.5 && box.right <= panel.right + 0.5,
          clipped: (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1,
        };
      });
    },
    [within, lines],
  );
}

test("each card list line fits on one line at 1920 x 1080", async ({ page }) => {
  await signIn(page);
  for (const [name, state] of Object.entries(STATES)) {
    await serveCardList(page, state);
    await page.goto("/admin?tab=cards");
    await expect(page.locator(".pa-admin-cards .pa-panel-title")).toHaveText("Card List");
    await expect(page.locator(".pa-admin-cards-next")).toBeVisible();
    const measured = await linesFit(page);
    expect(measured.length).toBeGreaterThan(3);
    for (const line of measured) {
      expect(line.rows, `${name}: "${line.text}" is on ${line.rows} lines`).toBeLessThanOrEqual(1);
      expect(line.inside, `${name}: "${line.text}" runs out of its panel`).toBe(true);
      expect(line.clipped, `${name}: "${line.text}" is cut off`).toBe(false);
    }
    if (process.env.PROXIC_E2E_SHOTS)
      await page.screenshot({ path: join(process.env.PROXIC_E2E_SHOTS, `cards-${name}.png`) });
  }
  // What each state says, as drawn on the canvas.
  await serveCardList(page, STATES["three-days"]!);
  await page.goto("/admin?tab=cards");
  await expect(page.locator(".pa-admin-cards .pa-status-word")).toHaveText(
    "Check failed 3 days running",
  );
  await expect(page.getByRole("button", { name: "Check Now" })).toBeEnabled();
  await serveCardList(page, STATES["checking"]!);
  await page.goto("/admin?tab=cards");
  await expect(page.locator(".pa-admin-cards-line")).toHaveText(
    /^Step 2 of 3: Downloading the .+ card list…$/i,
  );
  await expect(page.getByRole("button", { name: "Check Now" })).toBeDisabled();
});

test("three failed days put a red dot on the Admin menu word; a good check takes it away", async ({
  page,
}) => {
  await serveCardList(page, STATES["three-days"]!);
  await signIn(page);
  await page.goto("/play");
  const dot = page.locator(".pa-nav .pa-tab-alert");
  // The header reads a few seconds after the page opens.
  await expect(dot).toBeVisible({ timeout: 15_000 });
  await expect(dot).toHaveAttribute(
    "title",
    /^Card list check failed 3 days running \(.+\)\. Open Admin to see it\.$/,
  );
  const box = await dot.boundingBox();
  expect(box?.width).toBe(12);
  if (process.env.PROXIC_E2E_SHOTS)
    await page.screenshot({
      path: join(process.env.PROXIC_E2E_SHOTS, "menu-dot.png"),
      clip: { x: 0, y: 0, width: 1920, height: 160 },
    });
  // Its click goes straight to Cards and Pictures, whose name carries the dot too.
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin\?tab=cards$/);
  await expect(page.locator(".pa-admin-tab-on .pa-admin-tab-alert")).toBeVisible();
  // The Admin page's own read of a good check clears both.
  await serveCardList(page, STATES["in-use"]!);
  await page.reload();
  await expect(page.locator(".pa-admin-cards .pa-status-word")).toHaveText("In use");
  await expect(dot).toHaveCount(0);
  await expect(page.locator(".pa-admin-tab-alert")).toHaveCount(0);
});

const GB = 1e9;
const PICTURES_BASE = {
  on: true,
  listReady: true,
  done: 61204,
  total: 118305,
  usedBytes: 18.2 * GB,
  freeBytes: 231 * GB,
  floorBytes: 50 * GB,
  copiedOnLook: 6,
  noPicture: 162,
  noPictureArtSeries: 162,
};
/** The picture copy's answer in each drawn state (Canvas 73 q3 A), the longest numbers each can show. */
const PICTURES: Record<string, Record<string, unknown>> = {
  "first-fill": { ...PICTURES_BASE, running: true, secondsLeft: 7400 },
  stopped: { ...PICTURES_BASE, stoppedBy: "ADMIN", stoppedAt: on(0, 14) },
  "disk-floor": {
    ...PICTURES_BASE,
    stoppedBy: "DISK_FLOOR",
    stoppedAt: on(0, 2),
    freeAtStop: 49.6 * GB,
    freeBytes: 49.6 * GB,
  },
  "top-up": {
    ...PICTURES_BASE,
    running: true,
    topUp: true,
    done: 117890,
    runDone: 212,
    runTotal: 415,
    runListDate: on(-2, 9),
    usedBytes: 35.4 * GB,
    freeBytes: 196 * GB,
    fillDone: true,
    topUpListDate: on(-3, 9),
    topUpNew: 412,
    topUpReplaced: 3,
  },
  complete: {
    ...PICTURES_BASE,
    done: 118305,
    usedBytes: 35.4 * GB,
    freeBytes: 196 * GB,
    fillDone: true,
    topUpListDate: on(-2, 9),
    topUpNew: 412,
    topUpReplaced: 3,
  },
  failures: {
    ...PICTURES_BASE,
    failed: 1234,
    problem: "Scryfall answered with an error (HTTP 503)",
    retryAt: on(0, 15),
  },
};

async function pictures(page: Page, state: Record<string, unknown>) {
  await page.unroute("**/api/admin/pictures*");
  await page.route("**/api/admin/pictures*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) }),
  );
}

test("each Card pictures line fits on one line at 1920 x 1080", async ({ page }) => {
  await serveCardList(page, STATES["in-use"]!);
  await signIn(page);
  for (const [name, state] of Object.entries(PICTURES)) {
    await pictures(page, state);
    await page.goto("/admin?tab=cards");
    await expect(page.locator(`${CARD_PANEL} .pa-panel-title`)).toHaveText("Card Pictures");
    await expect(page.locator(`${CARD_PANEL} .pa-admin-pictures-line`).last()).toBeVisible();
    const measured = await linesFit(page, "pictures");
    expect(measured.length).toBeGreaterThan(4);
    for (const line of measured) {
      expect(line.rows, `${name}: "${line.text}" is on ${line.rows} lines`).toBeLessThanOrEqual(1);
      expect(line.inside, `${name}: "${line.text}" runs out of its panel`).toBe(true);
      expect(line.clipped, `${name}: "${line.text}" is cut off`).toBe(false);
    }
    if (process.env.PROXIC_E2E_SHOTS)
      await page.screenshot({ path: join(process.env.PROXIC_E2E_SHOTS, `pictures-${name}.png`) });
  }
  // Decision 147 q4 A, worded as Decision 157: the lines under the bar, in order.
  await pictures(page, PICTURES["complete"]!);
  await page.goto("/admin?tab=cards");
  await expect(page.locator(`${CARD_PANEL} .pa-admin-pictures-line`)).toHaveText(
    /^All 118,305 card images copied · /i,
  );
  await expect(page.locator(".pa-picture-percent")).toHaveText("100%");
  await expect(page.locator(`${CARD_PANEL} .pa-admin-pictures-next`)).toHaveText([
    "Scryfall has no images available for 162 additional printings, all of them Art Series cards.",
    /^Copied after the .+ card list update: 412 new printings, 3 pictures Scryfall replaced$/i,
    "6 images copied on demand today when cards were opened.",
  ]);
  await expect(page.locator(`${CARD_PANEL} .pa-status-word`)).toHaveText("Complete");
  await expect(page.locator(`${CARD_PANEL} button`)).toHaveCount(0);
});

test("the picture copy stopped on the disk floor puts the red dot on Admin; Resume takes it away", async ({
  page,
}) => {
  await serveCardList(page, STATES["in-use"]!);
  await pictures(page, PICTURES["disk-floor"]!);
  await signIn(page);
  await page.goto("/play");
  const dot = page.locator(".pa-nav .pa-tab-alert");
  await expect(dot).toBeVisible({ timeout: 15_000 });
  await expect(dot).toHaveAttribute(
    "title",
    "Card pictures stopped: the disk is nearly full (49.6 GB free). Open Admin to see and resume.",
  );
  await page.getByRole("link", { name: "Admin" }).click();
  await expect(page).toHaveURL(/\/admin\?tab=cards$/);
  await expect(page.locator(".pa-admin-tab-on .pa-admin-tab-alert")).toBeVisible();
  await expect(page.locator(`${CARD_PANEL} .pa-notice-text`)).toHaveText(
    /^Stopped by itself at 2:00 AM: only 49\.6 GB free on the server's data disk \(it stops below 50 GB\)\. Free some space, then press Resume\.$/,
  );
  // Resume: the server answers the running copy (and says so when read again), and the dot goes.
  await pictures(page, PICTURES["first-fill"]!);
  await page.route("**/api/admin/pictures/resume", (route) =>
    route.fulfill({
      status: 202,
      contentType: "application/json",
      body: JSON.stringify(PICTURES["first-fill"]),
    }),
  );
  await page.locator(CARD_PANEL).getByRole("button", { name: "Resume" }).click();
  await expect(page.locator(`${CARD_PANEL} .pa-status-word`)).toHaveText("First fill running");
  await expect(dot).toHaveCount(0);
  await expect(page.locator(".pa-admin-tab-alert")).toHaveCount(0);
});

/** The Deck Pictures panel's answer in each state (spec 0289, Canvas 90), with long names. */
const DECKS = [
  {
    name: "Rakdos Goblins",
    player: "Pat",
    pictures: 32,
    replaced: 32,
    notes: [
      "Mogg Fanatic (PMEI 1) has no picture. It becomes Mogg Fanatic (DDN 44), the newest English printing that has one.",
    ],
    done: true,
  },
  {
    name: "Green Stompy With a Rather Long Name",
    player: "TwelveLetter",
    pictures: 30,
    replaced: 28,
    notes: [
      "2 cards keep the pictures they have now, because this deck names no printing for them: Forest, Llanowar Elves.",
    ],
    done: false,
  },
];
const DECK_BASE = {
  ready: true,
  at: on(0, 16),
  depotDecks: 14,
  decks: DECKS,
  swapped: 1,
  waiting: [],
};
const DECK_STATES: Record<string, Record<string, unknown>> = {
  new: { ...DECK_BASE, state: "NEW", decks: [], swapped: 0 },
  checked: { ...DECK_BASE, state: "CHECKED" },
  working: { ...DECK_BASE, state: "WORKING", now: "Blue Fliers", waiting: [DECKS[1]!.name] },
  stopped: {
    ...DECK_BASE,
    state: "STOPPED",
    problem: `Not done yet: ${DECKS[1]!.name}. Something went wrong, so nothing in it changed.`,
    oldBytes: 40e6,
  },
  done: { ...DECK_BASE, state: "DONE", oldBytes: 96e6 },
};

test("each Deck Pictures line fits on one line at 1920 x 1080", async ({ page }) => {
  await serveCardList(page, STATES["in-use"]!);
  await pictures(page, PICTURES["complete"]!);
  await signIn(page);
  for (const [name, state] of Object.entries(DECK_STATES)) {
    await page.unroute("**/api/admin/deck-pictures");
    await page.route("**/api/admin/deck-pictures", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(state) }),
    );
    await page.goto("/admin?tab=cards");
    await expect(page.locator(".pa-admin-deck-pictures .pa-admin-pictures-line")).toBeVisible();
    const measured = await linesFit(page, "deck-pictures");
    expect(measured.length).toBeGreaterThan(2);
    for (const line of measured) {
      expect(line.rows, `${name}: "${line.text}" is on ${line.rows} lines`).toBeLessThanOrEqual(1);
      expect(line.inside, `${name}: "${line.text}" runs out of its panel`).toBe(true);
      expect(line.clipped, `${name}: "${line.text}" is cut off`).toBe(false);
    }
    if (process.env.PROXIC_E2E_SHOTS)
      await page.locator(".pa-admin-deck-pictures").screenshot({
        path: join(process.env.PROXIC_E2E_SHOTS, `decks-${name}.png`),
      });
  }
});
