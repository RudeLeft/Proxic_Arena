// Unfinity's stickers, in a real game -- spec 0218 (Phase 12 Decision 92), AGENTS TEST-012.
//
// Both seats bring protocol/fixtures/stickers-deck (56 Mountain, four _____ Goblin): a deck
// with a card that uses stickers, so Arena gives it ten sheets and the game deals three.
//
// 1. The host REALLY casts _____ Goblin and REALLY says yes to its "may" trigger.
// 2. The sticker window (Q1 A): the three sheets as on paper, the name stickers glowing,
//    every other kind dimmed with its reason. Shot at 1920x1080 and at 3840x2160, all of
//    it on screen at both. The other seat is not shown it, and sees no sheet anywhere (Q4 C).
// 3. The host REALLY clicks a name sticker: the Goblin's blank is filled (no position
//    question), the word is drawn as a little sticker on its name bar on both pages, with
//    the bone Stickers sigil (Q5 A).
// 4. The guest is told in the standard report window ("RudeLeft · _____ Goblin" over "Put a
//    name sticker on _____ Goblin. It's now <word> Goblin."). The host is told nothing (Q6 A).
//
// Every screen is shot (PROXIC_SHOTS, default test-results/seen/stickers). The deck: CI
// builds it with scripts/make-ci-deck.mjs "Test Deck/stickers-deck.zip"
// protocol/fixtures/stickers-deck; PROXIC_STICKER_DECKS points elsewhere.

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
import {
  clearEverything,
  clickNow,
  discardIfAsked,
  matchPanel,
  passButton,
  PAYING,
  realClick,
  settlePregame,
  sharedDeck,
  startAMatch,
  watchGame,
} from "./match-helpers";
import { freshDeck } from "./groups-driver";

test.describe.configure({ timeout: 900_000 });

const DECKS = process.env.PROXIC_STICKER_DECKS ?? join(process.cwd(), "..", "Test Deck");
const pkg = join(DECKS, "stickers-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen/stickers";
const GOBLIN = "_____ Goblin";

const shoot = async (page: Page, name: string) => {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const reportText = async (page: Page) =>
  ((await page.locator(".gs-reveal").allTextContents()).join(" ") || "").replace(/\s+/g, " ");
const stickerWindow = (page: Page) =>
  page.locator(".gs-win").filter({ has: page.locator("[data-sticker-sheets]") });

test("stickers: _____ Goblin gets a name sticker from the sheets, and the other player is told", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no sticker deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  // Closed in the finally (a previous spec's open pages answer in the next game).
  const hostContext = await browser.newContext({ viewport });
  const guestContext = await browser.newContext({ viewport });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await guestContext.newPage();
  try {
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);

    await host.goto("/decks");
    await freshDeck(host, pkg);
    const deck = await sharedDeck(host, guest, pkg);
    const mountains = (n: number) => Array.from({ length: n }, () => "Mountain");
    await startAMatch(host, guest, deck, {
      settle: false,
      deal: {
        host: { hand: [GOBLIN, ...mountains(6)], battlefield: mountains(4), top: mountains(8) },
        guest: { hand: mountains(7), top: mountains(8) },
      },
    });
    await settlePregame(host, guest);
    await expect(matchPanel(host).getByText(/The game is running/)).toBeAttached({
      timeout: 600_000,
    });
    // Q4 C: no sheet anywhere on the table, either page.
    for (const page of [host, guest])
      await expect(page.locator("[data-sticker-sheets]")).toHaveCount(0);

    let stuck = false;
    let reported = false;
    let word = "";
    const watch = watchGame([host, guest], () => ({ stuck, reported }));
    const until = Date.now() + 400_000;
    while (!stuck && Date.now() < until) {
      await watch.check();
      if (await discardIfAsked(guest)) continue;
      const guestPass = passButton(guest);
      if ((await guestPass.count()) > 0 && (await guestPass.isEnabled().catch(() => false)))
        await clickNow(guestPass);
      if (await discardIfAsked(host)) continue;

      const window = stickerWindow(host);
      if ((await window.count()) > 0) {
        await expect(host.locator(".gs-loading")).toHaveCount(0, { timeout: 15_000 });
        await expect(window.locator(".gs-sticker-sheet")).toHaveCount(3);
        const offered = window.locator('button[data-sticker="offered"]');
        expect(await offered.count()).toBeGreaterThan(0);
        // Only name stickers glow: _____ Goblin puts only a name sticker.
        expect(await window.locator('button.gs-sticker-name[data-sticker="offered"]').count()).toBe(
          await offered.count(),
        );
        // A dimmed one says why on pointing.
        const dimmed = window.locator('button[data-sticker="dimmed"]').first();
        if ((await dimmed.count()) > 0) {
          await dimmed.hover();
          await expect(window.locator("[data-sticker-why]")).toContainText("only a name sticker");
          await host.waitForTimeout(300);
          await host.screenshot({ path: join(SHOTS, "02b-sticker-window-why-host-1920.png") });
        }
        // The other seat is not shown the sheets.
        await expect(guest.locator("[data-sticker-sheets]")).toHaveCount(0);
        await expect(guest.locator("body")).toContainText(/choosing a sticker/i);
        await shoot(guest, "02-sticker-window--guest-waiting");
        await shoot(host, "02-sticker-window-host-1920");
        for (const size of [
          { width: 3840, height: 2160 },
          { width: 1920, height: 1080 },
        ]) {
          await host.setViewportSize(size);
          await host.waitForTimeout(1_000);
          await expect(window).toBeInViewport({ ratio: 1 });
          await expect(window.locator("[data-sticker-sheets]")).toBeInViewport({ ratio: 1 });
          // Every sticker's words whole (the first build cut "Squishy" to "S..."):
          // nothing wider than its sticker, nothing clipped.
          const cut = await window.locator(".gs-sticker").evaluateAll((all) =>
            all
              .filter((el) => {
                const face = el.querySelector<HTMLElement>(".gs-sticker-face");
                if (!face) return false;
                const f = face.getBoundingClientRect();
                const b = el.getBoundingClientRect();
                return (
                  face.scrollWidth > face.clientWidth + 1 ||
                  f.left < b.left - 0.5 ||
                  f.right > b.right + 0.5
                );
              })
              .map((el) => el.getAttribute("aria-label")),
          );
          expect(cut, `${size.width}x${size.height}`).toEqual([]);
          // A name sticker's word on one line, never broken ("Contortion / ist").
          const broken = await window
            .locator(".gs-sticker-name .gs-sticker-face")
            .evaluateAll((all) =>
              all
                .filter((face) => {
                  const range = document.createRange();
                  range.selectNodeContents(face);
                  return (
                    new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1
                  );
                })
                .map((face) => face.textContent),
            );
          expect(broken, `${size.width}x${size.height}`).toEqual([]);
          if (size.width === 3840) await shoot(host, "03-sticker-window-host-3840");
        }
        const label = (await offered.first().getAttribute("aria-label")) ?? "";
        word = label.replace(/, name sticker.*$/, "").trim();
        expect(word).not.toBe("");
        await realClick(host, offered.first());
        stuck = true;
        continue;
      }
      // The "may" trigger: really say yes.
      const confirm = host
        .locator(".gs-win")
        .filter({ hasText: GOBLIN })
        .locator(".gs-win-btn-main");
      if (
        (await confirm.count()) > 0 &&
        (await host.locator("[data-sticker-sheets]").count()) === 0
      ) {
        await shoot(host, "01-goblin-trigger-host");
        await realClick(host, confirm.first());
        continue;
      }
      if ((await host.locator(PAYING).count()) > 0) {
        const land = host
          .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
          .first();
        if ((await land.count()) > 0) await realClick(host, land);
        continue;
      }
      const goblin = host
        .locator('.bf-cards [data-zone="viewer:hand"][data-choosable="true"]')
        .filter({ hasText: /Goblin/ });
      if ((await goblin.count()) > 0) {
        await realClick(host, goblin.first());
        continue;
      }
      const pass = passButton(host);
      if ((await pass.count()) > 0 && (await pass.isEnabled().catch(() => false)))
        await clickNow(pass);
      else await host.waitForTimeout(200);
    }
    expect(stuck).toBe(true);

    // 4. The guest's report; the host is told nothing.
    // The standard report: WHO · CARD above, the game's sentence below.
    const said = `Put a name sticker on ${GOBLIN}. It's now ${word} Goblin.`;
    await expect.poll(() => reportText(guest), { timeout: 60_000 }).toContain(said);
    expect(await reportText(guest)).toContain(`${testUser} · ${GOBLIN}`);
    reported = true;
    await shoot(guest, "04-sticker-report-guest");
    expect(await reportText(host)).not.toContain("put a name sticker");

    // 3. The name bar's little sticker and the bone sigil, on both pages.
    for (const page of [host, guest]) {
      const close = page.locator(".gs-reveal .gs-reveal-close");
      if ((await close.count()) > 0) await clickNow(close);
      await expect(page.locator("[data-name-sticker]").first()).toHaveText(word, {
        timeout: 30_000,
      });
    }
    await host.waitForTimeout(1_500);
    await shoot(host, "05-goblin-stickered-host");
    await shoot(guest, "05-goblin-stickered-guest");
  } finally {
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
  }
});
