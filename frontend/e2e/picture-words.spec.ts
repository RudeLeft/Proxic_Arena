// Spec 0233 (owner 2026-12-18) -- words when a picture fails, outside the
// game: on the running stack, through the real import (Forge answers each
// card's type line and rules text), the real Deck Depot and the real Lobby.
//
// F-0233-E: card pictures held back (still loading) show pictures, never
//           words; blocked, the Deck Depot's cards and its close-up show each
//           card's name, rules text and type line; the Lobby asks for no card
//           picture at all, so nothing there can fail; let through, the
//           pictures load and the words are gone.
//
// The deck is spec 0230's halves deck (ci/tests/decks.json builds it): Bonecrusher
// Giant has rules text, Fire // Ice two halves of it, Hill Giant none.

import { test, expect, type Page } from "@playwright/test";
import { deckCard, deckRow, importPackage, signIn } from "./helpers";
import { deckZip } from "./game-kit";
import { chooseDeck, clearEverything, openRoom } from "./match-helpers";
import { existsSync } from "node:fs";

const DECK = deckZip("halves-deck.zip");
const NAME = "Picture Words 0233";
const PICTURES = "**/api/pictures/**";

async function clearDecks(page: Page) {
  const csrf =
    (await page.context().cookies()).find((cookie) => cookie.name === "proxicarena_csrf")?.value ??
    "";
  const library = (await (await page.request.get("/api/decks")).json()) as {
    mine: { deckId: string }[];
  };
  for (const deck of library.mine) {
    const response = await page.request.delete(`/api/decks/${deck.deckId}`, {
      headers: { "X-CSRF-Token": csrf },
    });
    expect(response.status(), "a deck could not be removed").toBe(204);
  }
}

async function openDeck(page: Page) {
  await page.goto("/decks");
  await deckRow(page, NAME).click();
  await expect(deckCard(page, "Bonecrusher Giant")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.skip(!existsSync(DECK), "the halves deck is built by ci/tests/decks.json");
  await signIn(page);
  await clearEverything(page);
  await clearDecks(page);
  await page.goto("/decks");
  await importPackage(page, DECK, NAME);
});

test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: "ignoreErrors" });
  await clearEverything(page);
  await clearDecks(page);
});

test("F-0233-E words when the Deck Depot's pictures fail, none while they load, none once they load; the Lobby has no card picture", async ({
  page,
}) => {
  test.setTimeout(180_000);

  // Still loading: every picture held back. The page draws pictures, no words.
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(PICTURES, async (route) => {
    await held;
    // Never let a held picture through: a loaded one would be served from the
    // browser's cache below, where every picture must fail.
    await route.abort().catch(() => {});
  });
  await openDeck(page);
  await expect(deckCard(page, "Bonecrusher Giant").locator("img")).toHaveCount(1);
  await page.waitForTimeout(1500);
  await expect(page.locator("[data-card-words]")).toHaveCount(0);
  release();
  await page.unroute(PICTURES);

  // Blocked: the words.
  await page.route(PICTURES, (route) => route.abort());
  await openDeck(page);
  const giant = deckCard(page, "Bonecrusher Giant").locator("[data-card-words]");
  await expect(giant).toBeVisible();
  await expect(giant.locator(".pa-card-words-name")).toHaveText("Bonecrusher Giant");
  await expect(giant.locator(".pa-card-words-type")).toHaveText("Creature - Giant");
  await expect(giant.locator("[data-rules-text]")).toContainText("Whenever Bonecrusher Giant");
  await expect(deckCard(page, "Bonecrusher Giant").locator("img")).toHaveCount(0);
  const split = deckCard(page, "Fire // Ice").locator("[data-card-words]");
  await expect(split).toContainText("Fire deals 2 damage");
  await expect(split.locator(".pa-card-words-type")).toContainText("Instant");
  // A vanilla creature: its name and type line, no rules text.
  const hill = deckCard(page, "Hill Giant").locator("[data-card-words]");
  await expect(hill.locator(".pa-card-words-type")).toHaveText("Creature - Giant");
  await expect(hill.locator("[data-rules-text]")).toHaveCount(0);
  // The close-up: every word.
  await deckCard(page, "Bonecrusher Giant").click();
  const zoom = page.locator(".pa-zoom");
  await expect(zoom.locator("[data-card-words] [data-rules-text]")).toContainText(
    "Stomp deals 2 damage to any target.",
  );
  await expect(zoom.locator("[data-cut]")).toHaveCount(0);
  await page.keyboard.press("Escape");

  // The Lobby with the deck chosen: no card picture is asked for or drawn there. The deck's page
  // is left first: its cards, asked for late, would count as the Lobby's.
  await page.goto("about:blank");
  const asked: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/pictures/")) asked.push(request.url());
  });
  await page.goto("/play");
  await openRoom(page, "Picture 0233");
  await chooseDeck(page, NAME);
  await page.waitForTimeout(1500);
  expect(asked, "the Lobby asks for no card picture").toEqual([]);
  expect(
    await page.evaluate(
      () =>
        [...document.querySelectorAll("img")].filter((i) => i.src.includes("/api/pictures/"))
          .length,
    ),
  ).toBe(0);
  await clearEverything(page);

  // Let through: the pictures load, the words are gone.
  await page.unroute(PICTURES);
  await page.reload();
  await openDeck(page);
  const img = deckCard(page, "Bonecrusher Giant").locator("img");
  await expect(img).toHaveCount(1);
  await expect
    .poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator("[data-card-words]")).toHaveCount(0);
});
