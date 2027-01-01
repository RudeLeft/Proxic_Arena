// Shared end-to-end helpers.
//
// The accounts must exist before these run (ci/run/test-stack.sh makes them):
//
//   echo "<password>" | docker compose exec -T arena-server \
//     /app/bin/arena-admin create rudeleft@proxic.test --name RudeLeft --admin --password-stdin
//
// Credentials come from the environment, so no test file carries one.

import { expect, test, type APIResponse, type Locator, type Page } from "@playwright/test";
import { mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

/** The first account's display name; it signs in with [emailOf] it. */
export const testUser = process.env.PROXIC_E2E_USER ?? "RudeLeft";
export const testPassword = process.env.PROXIC_E2E_PASSWORD ?? "a perfectly fine local passphrase";

/**
 * The second account, for the two-user sharing tests.
 *
 * Created the same way as the first:
 *
 *   docker compose exec arena-server /app/bin/arena-admin create pat@proxic.test --name Pat
 */
export const secondUser = process.env.PROXIC_E2E_USER_2 ?? "Pat";

/** The computer opponent, by the name its seat shows; its account has no real address. */
export const theComputer = "The Computer";

/**
 * The email a test account signs in with: its display name in
 * lower case at proxic.test, as ci/run/test-stack.sh and CI make them (and
 * match-accounts.json lists them). An email is returned as it is. The live
 * check (scripts/upkeep/run-production-check.ps1) names its players' real emails in
 * PROXIC_E2E_EMAIL and PROXIC_E2E_EMAIL_2, for [testUser] and [secondUser].
 */
export function emailOf(name: string): string {
  if (name === testUser && process.env.PROXIC_E2E_EMAIL) return process.env.PROXIC_E2E_EMAIL;
  if (name === secondUser && process.env.PROXIC_E2E_EMAIL_2) return process.env.PROXIC_E2E_EMAIL_2;
  // "The Computer 2" too: a game for 4 may seat 3.
  if (name.startsWith(theComputer)) return name.toLowerCase().replaceAll(" ", "-");
  return name.includes("@") ? name : `${name.toLowerCase()}@proxic.test`;
}
export const secondPassword =
  process.env.PROXIC_E2E_PASSWORD_2 ?? "a perfectly ordinary player password";

/** Sign in as the test account [name] (a display name, or an email), by its email. */
export async function signInAs(page: Page, name: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email").fill(emailOf(name));
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign In" }).click();
  // Wait for sign-in to COMPLETE before the caller navigates.
  // Without this, a following page.goto aborts the login request in
  // flight, and the tests fail with "not signed in" while the same
  // flow works perfectly by hand.
  await expect(page).not.toHaveURL(/\/login/);
}

/** Sign in as the first account. */
export const signIn = (page: Page): Promise<void> => signInAs(page, testUser, testPassword);

/** The page's own CSRF token, which every request that changes something sends. */
export async function csrfOf(page: Page): Promise<string> {
  const cookies = await page.context().cookies();
  return cookies.find((c) => c.name === "proxicarena_csrf")?.value ?? "";
}

/** The signed-in player's own id. */
export async function myId(page: Page): Promise<string> {
  const me = (await (await page.request.get("/api/auth/me")).json()) as {
    user: { userId: string };
  };
  return me.user.userId;
}

/** The + beside the Deck Builder's tabs: New deck, From a list, or a deck that is put away. */
export async function fromPlus(page: Page, name: string | RegExp): Promise<void> {
  await page.locator(".pa-db-tab-plus").click();
  await page.locator(".pa-db-menu-plus").getByRole("button", { name, exact: true }).click();
}

/**
 * A new deck from the +, and that deck open. By the id the server gave it: the page may already
 * have an older "New Deck N" open, and its name and its tab look like the new one's.
 */
export async function openNewDeck(page: Page): Promise<void> {
  const made = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/working-decks",
  );
  await fromPlus(page, "New Deck");
  const { workingDeckId } = (await (await made).json()) as { workingDeckId: string };
  await expect(page).toHaveURL(new RegExp(workingDeckId));
}

/**
 * Four more players, for tests that need more than one match at
 * once. Read from match-accounts.json, which
 * CI also reads to create them, so the passwords live in one place.
 */
export const extraPlayers: { name: string; email: string; password: string }[] = (
  JSON.parse(
    readFileSync(fileURLToPath(new URL("match-accounts.json", import.meta.url)), "utf-8"),
  ) as {
    accounts: { name: string; email: string; password: string }[];
  }
).accounts;

/**
 * Share the deck open in the Deck Depot with the player called [name],
 * through the page's list of players.
 * The list shows display names only (no two players share one) and sends an id.
 */
export async function shareOpenDeckWith(page: Page, name: string): Promise<void> {
  const select = page.locator(".pa-share-form select");
  const option = select.locator("option", { hasText: new RegExp(`^${name}$`, "i") });
  await expect(option).toHaveCount(1);
  await select.selectOption((await option.getAttribute("value")) ?? "");
  await page.getByRole("button", { name: "Share", exact: true }).click();
}

/**
 * The Deck Depot has no upload box: decks come from the Deck
 * Builder page. A test sends a package through the import route with
 * the page's own session and CSRF token, so it still goes through the whole
 * import pipeline (the Forge resolution included) and not around it.
 */
export async function uploadPackage(page: Page, file: string, name?: string): Promise<APIResponse> {
  return page.request.post("/api/decks/import", {
    headers: { "X-CSRF-Token": await csrfOf(page) },
    multipart: {
      ...(name === undefined ? {} : { name }),
      package: { name: basename(file), mimeType: "application/zip", buffer: readFileSync(file) },
    },
    // Forge resolves every card in the list; on a cold stack that is minutes.
    timeout: 600_000,
  });
}

/** [uploadPackage], expecting the deck to be imported; the page is reloaded to show it. */
export async function importPackage(page: Page, file: string, name?: string): Promise<void> {
  const response = await uploadPackage(page, file, name);
  expect(response.status(), await response.text()).toBe(201);
  if (page.url().includes("/decks")) await page.reload();
}

/**
 * A notice card, top right of the page (or of the table in a
 * game), found by its words.
 */
export function noticeCard(page: Page, text: string | RegExp): Locator {
  return page.locator(".pa-notes [data-notice]").filter({ hasText: text });
}

/** [text] and nothing else, as a pattern. */
function exactly(text: string): RegExp {
  return new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
}

/** A deck's row in the Deck Depot's library, by the deck name it shows. */
export function deckRow(page: Page, name: string): Locator {
  return page.locator(".pa-deck-row").filter({ has: page.getByText(name, { exact: true }) });
}

/** A card's picture (the button that opens its close-up) in the open deck, by its caption. */
export function deckCard(page: Page, name: string): Locator {
  return page
    .locator("figure.pa-card")
    .filter({ has: page.locator("figcaption", { hasText: exactly(name) }) })
    .locator(".pa-card-art");
}

/**
 * A page section found by the heading a player reads on it: the innermost
 * `<section>` holding that heading.
 */
export function section(scope: Page | Locator, heading: string | RegExp, exact = false): Locator {
  const page = "page" in scope ? scope.page() : scope;
  return scope
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: heading, exact }) })
    .last();
}

/** A new empty folder for the files a test makes, in the test's own results:
 * Playwright empties those before every run. */
export function scratchFolder(): string {
  const results = test.info().outputDir;
  mkdirSync(results, { recursive: true });
  return mkdtempSync(join(results, "files-"));
}
