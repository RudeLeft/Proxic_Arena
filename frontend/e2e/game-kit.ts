// The small reads and paths the game specs had each copied
// (the owner's choice: the test and check-run tidy).
//
// Each lived as an identical private copy in several match-*.spec.ts files
// (stepOf in 11, priorityHere in 12, lit in 16 under two names, still in 8 in
// two timings, the deck paths in 12, ...). One definition each now, word for
// word the copies' own, so a spec that imports one reads exactly what it read
// before. A spec whose copy differed (stepOf with .first(), onBoard by
// aria-label, a still that takes a screenshot) keeps its own: that is a
// different read, not a copy.
//
// The bounded game loop the long specs share is next door, in game-driver.ts.

import type { Locator, Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { importPackage } from "./helpers";
import { boardCards, cardCount, matchPanel } from "./match-helpers";
import { motionOver } from "./waits";

// --- deck packages ---------------------------------------------------------

/** A deck package in Test Deck/ (ci/tests/decks.json builds the CI ones; the specs run from frontend/). */
export const deckZip = (name: string) => join(process.cwd(), "..", "Test Deck", name);
/** The owner's real Deck Builder export: gitignored (Wizards artwork), so absent on CI. */
export const realExport = deckZip("Basic_Mono_Red_65_Card_Deck.zip");
/** CI's stand-in for it: 65 basics (ci/tests/decks.json's gate deck). */
export const ciFixture = deckZip("ci-deck.zip");

/** The names of [page]'s player's own decks, at least one: a small deck is imported when there is none. */
export async function ownDecks(page: Page): Promise<string[]> {
  const names = async () =>
    (
      (await (await page.request.get("/api/decks")).json()) as { mine: { displayName: string }[] }
    ).mine.map((deck) => deck.displayName);
  const mine = await names();
  if (mine.length > 0) return mine;
  await importPackage(page, existsSync(ciFixture) ? ciFixture : realExport);
  return names();
}

// --- the board -------------------------------------------------------------

/** A card in the viewer's hand that can be played and paid for now (lit), by name. */
export const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });

/** One side's cards on the table, by name. */
export const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });

/** One side's cards on the table, by name, that can be clicked now. */
export const choosableOn = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  onBoard(page, side, name).and(page.locator('[data-choosable="true"]'));

/** How many of one side's cards of this name are untapped. */
export const untapped = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  cardCount(
    boardCards(page, side).and(page.locator('[data-tapped="false"]')).filter({ hasText: name }),
  );

/** How many cards are on the stack. */
export const stackCount = (page: Page) => page.locator('button[data-zone="stack"]').count();

/**
 * The step the turn bar shows ("" when there is none, or more than one bar).
 * A bar not there is "" in a second, not after the whole action timeout.
 */
export const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step", { timeout: 1_000 })
      .catch(() => "")) ?? ""
  ).trim();

/** This page holds priority: an act button that is not combat's, a cancel or a discard. */
export const priorityHere = async (page: Page) =>
  (await matchPanel(page)
    .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
    .count()) > 0;

/**
 * Resolve what is on the stack, and nothing else: pressed only while the act button's own words
 * say so ("Resolve", "Resolves in 3"), read in the page at the press. A Pass sent a moment after
 * the last of the stack resolved would leave the step instead.
 */
export const resolveNow = (page: Page) =>
  matchPanel(page)
    .locator("button.gs-act")
    .filter({ has: page.locator(".gs-act-word", { hasText: /^Resolve/ }) })
    .first()
    .evaluate(
      (e) => {
        const word = e.querySelector(".gs-act-word")?.textContent.trim() ?? "";
        if (word.startsWith("Resolve")) (e as HTMLElement).click();
      },
      undefined,
      { timeout: 500 },
    )
    .catch(() => undefined);

// --- combat and reports ----------------------------------------------------

/** The window that asks how combat damage is dealt. */
export const DAMAGE_KIND = '.gs-win[data-kind="assignCombatDamage"]:has(.gs-deal-left)';

/** What the combat bar is asking ("" when none). */
export const kindOf = async (page: Page) =>
  (await matchPanel(page)
    .locator(".gs-combat")
    .getAttribute("data-kind", { timeout: 200 })
    .catch(() => null)) ?? "";

/** Every report window's words, as one line. */
export const reportText = async (page: Page) =>
  ((await page.locator(".gs-reveal").allTextContents()).join(" ") || "").replace(/\s+/g, " ");

// --- waiting ---------------------------------------------------------------

/**
 * Until nothing on the page has moved for [rest] ms (at most [timeout] ms,
 * then on regardless).
 */
export async function still(page: Page, timeout = 8_000, rest = 400) {
  await motionOver(page, timeout, rest);
}

/** A picture of the page once it is [still], saved as [path]. */
export async function shot(page: Page, path: string) {
  await still(page);
  await page.screenshot({ path });
}

/**
 * One way to keep pictures of a test: `const snap = shooter(SHOTS, { prefix: "0267-" })`, then
 * `await snap(page, "their-cast")` writes SHOTS/0267-their-cast.png (Playwright makes the folder).
 * No folder: it does nothing. A picture may be of a page or of one thing on it.
 */
export function shooter(
  dir: string | null | undefined,
  {
    prefix = "",
    settled = false,
    pointerAt,
    once = false,
    fullPage = false,
    lenientMs,
  }: {
    prefix?: string;
    /** The page is [still] first. */
    settled?: boolean;
    /** The pointer is moved here first, off what is pictured. */
    pointerAt?: [number, number];
    /** Each name is pictured the first time only. */
    once?: boolean;
    fullPage?: boolean;
    /** For looking at only: given up after this long, and never fails the test. */
    lenientMs?: number;
  } = {},
) {
  const taken = new Set<string>();
  return async (target: Page | Locator, name: string): Promise<void> => {
    if (!dir || (once && taken.has(name))) return;
    taken.add(name);
    const page = "page" in target ? target.page() : target;
    if (pointerAt) await page.mouse.move(...pointerAt);
    if (settled) await still(page);
    const path = join(dir, `${prefix}${name}${name.endsWith(".png") ? "" : ".png"}`);
    const options = { path, ...(lenientMs === undefined ? {} : { timeout: lenientMs }) };
    const took =
      "page" in target ? target.screenshot(options) : target.screenshot({ ...options, fullPage });
    await (lenientMs === undefined ? took : took.catch(() => undefined));
  };
}
