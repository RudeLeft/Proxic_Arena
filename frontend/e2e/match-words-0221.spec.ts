// Spec 0221 (Phase 12 Decision 95 S7) -- what a player sees of the two
// biggest word changes, in a REAL game on the real server and worker
// (TEST-003, TEST-012), with real clicks:
//
//  1. The attack refusal names the card and the rule. The host, dealt Mogg
//     Flunkies, clicks it and the guest's life, then Attack: the game refuses
//     it, and the page says "Mogg Flunkies can't attack alone. Choose another
//     attacker with it." (it was "That attack breaks a rule: ..."). The host
//     then adds Consecrated Sphinx, and the attack goes ahead.
//  2. A yes-or-no in our sentence for its kind. The guest draws on its turn;
//     the host's Consecrated Sphinx asks "Draw two cards?" with the buttons
//     "Draw two cards" and "Don't draw" (it was the engine's "Do you want to
//     draw 2 cards?" with "Yes, ..." / "No").
//
// Uses protocol/fixtures/words-0221-deck, dealt (spec 0098). Locally:
//   node scripts/make-ci-deck.mjs "Test Deck/words-0221-deck.zip" protocol/fixtures/words-0221-deck

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  discardIfAsked,
  matchPanel,
  passButton,
  realClick,
  sharedDeck,
  startAMatch,
  watchGame,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "words-0221-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0221");
const REFUSED = "Mogg Flunkies can't attack alone. Choose another attacker with it.";

const kindOf = async (page: Page) =>
  (await matchPanel(page)
    .locator(".gs-combat")
    .getAttribute("data-kind", { timeout: 200 })
    .catch(() => null)) ?? "";

test("0221: Mogg Flunkies' refusal names it; a may-draw asks in our words", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no words-0221 deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deck = await sharedDeck(host, guest, pkg);
    const lands = (n: number) =>
      Array.from({ length: n }, (_, i) => (i % 2 ? "Island" : "Mountain"));
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: lands(7),
          top: lands(10),
          battlefield: ["Mogg Flunkies", "Consecrated Sphinx"],
        },
        guest: { hand: lands(7), top: lands(10) },
      },
    });

    const seen = { refused: false, attacked: false, asked: false };
    const deadline = Date.now() + 720_000;
    const watch = watchGame([host, guest], () => seen);
    const mine = (page: Page, name: RegExp) =>
      page
        .locator(
          '.bf-cards button[data-controller="viewer"][data-choosable="true"]:not([data-zone="viewer:hand"])',
        )
        .filter({ hasText: name });

    while (!(seen.refused && seen.asked) && Date.now() < deadline) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        await page.mouse.move(0, 0);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;
        const close = page.locator(".gs-reveal .gs-reveal-close");
        if ((await close.count()) > 0) {
          await clickNow(close);
          continue;
        }

        // 2. The Sphinx's may-draw: our sentence, buttons that say what happens.
        const draw = panel.locator(".gs-win, .gs-bubble").filter({
          has: page.locator(".gs-win-title", { hasText: /^Draw two cards\?$/ }),
        });
        if (isHost && (await draw.count()) > 0) {
          const buttons = await draw.first().locator(".gs-win-actions > button").allTextContents();
          await page.waitForTimeout(400);
          await page.screenshot({ path: join(SHOTS, "yes-no-draw-two-cards.png") });
          expect(buttons).toContain("Draw two cards");
          expect(buttons).toContain("Don't draw");
          expect(buttons.some((b) => /^Yes\b/.test(b))).toBe(false);
          await realClick(page, draw.first().getByRole("button", { name: "Draw two cards" }));
          seen.asked = true;
          continue;
        }

        const kind = await kindOf(page);
        if (kind === "declareAttackers") {
          if (isHost && !seen.attacked) {
            const life = page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
            const act = panel.locator("button.gs-act-combat:not([disabled])");
            if (!seen.refused) {
              // 1. Mogg Flunkies alone: real clicks, the Flunkies, the guest's life, Attack.
              const flunkies = mine(page, /^Mogg Flunkies/);
              if ((await flunkies.count()) === 0) {
                await clickNow(act);
                continue;
              }
              await realClick(page, flunkies.first());
              if ((await life.count()) > 0) await realClick(page, life);
              await expect(act).toBeVisible({ timeout: 10_000 });
              await realClick(page, act);
              const said = page.getByText(REFUSED);
              await expect(
                said.first(),
                "the refusal names Mogg Flunkies and the rule",
              ).toBeVisible({
                timeout: 20_000,
              });
              await page.waitForTimeout(400);
              await page.screenshot({ path: join(SHOTS, "mogg-flunkies-refused.png") });
              await expect(page.getByText(/That attack breaks a rule/)).toHaveCount(0);
              seen.refused = true;
              // Close a refusal window if it has one, then add the Sphinx: the attack is legal.
              const ok = page.locator(".gs-win .gs-win-btn-main:not(:disabled)").filter({
                hasNotText: /Attack/,
              });
              if ((await ok.count()) > 0) await clickNow(ok.first());
              continue;
            }
            const sphinx = mine(page, /^Consecrated Sphinx/);
            if ((await sphinx.count()) > 0) {
              await realClick(page, sphinx.first());
              if ((await life.count()) > 0) await realClick(page, life);
            }
            await expect(act).toBeVisible({ timeout: 10_000 });
            await realClick(page, act);
            seen.attacked = true;
            continue;
          }
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        const listed = panel.locator(".gs-question li button, .gs-win li button");
        if ((await listed.count()) > 0) {
          await clickNow(listed.first());
          continue;
        }
        if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
      }
      await host.waitForTimeout(100);
    }

    console.log(`0221 words: ${JSON.stringify(seen)}`);
    expect(seen.refused, "Mogg Flunkies attacking alone was refused, in words naming it").toBe(
      true,
    );
    expect(seen.asked, "the Sphinx asked 'Draw two cards?'").toBe(true);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
