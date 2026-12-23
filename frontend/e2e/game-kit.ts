// The small reads and paths the game specs had each copied (spec 0228, Phase 12
// Decision 99: the test and check-run tidy).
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

import type { Page } from "@playwright/test";
import { join } from "node:path";
import { boardCards, cardCount, matchPanel } from "./match-helpers";

// --- deck packages ---------------------------------------------------------

/** A deck package in Test Deck/ (ci/decks.json builds the CI ones; the specs run from frontend/). */
export const deckZip = (name: string) => join(process.cwd(), "..", "Test Deck", name);
/** The owner's real Deck Builder export: gitignored (Wizards artwork), so absent on CI. */
export const realExport = deckZip("Basic_Mono_Red_65_Card_Deck.zip");
/** CI's stand-in for it: 65 basics (ci/decks.json's gate deck). */
export const ciFixture = deckZip("ci-deck.zip");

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
 * The step the turn bar shows ("" when there is none, or more than one bar). Spec 0260
 * item 7: a bar not there is "" in a second, not after the whole action timeout.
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
 * Until no animation runs on the page (at most [timeout] ms, then on
 * regardless), then [rest] ms more. The specs' two copies: 8 s and 400 ms
 * (the default), and 4 s with no rest.
 */
export async function still(page: Page, timeout = 8_000, rest = 400) {
  await page
    .waitForFunction(
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
      undefined,
      { timeout },
    )
    .catch(() => undefined);
  if (rest > 0) await page.waitForTimeout(rest);
}

/** Spec 0267 (B-18) -- a picture of the page once it is [still], saved as [path]. */
export async function shot(page: Page, path: string) {
  await still(page);
  await page.screenshot({ path });
}
