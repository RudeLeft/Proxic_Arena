// The response window, in the browser — spec 0005 (owner 2026-10-23),
// Phase 8 Amendment 4, spec 0035 (owner 2026-10-29: 5 s, a click resolves).
//
// Your own spell on top of the stack, with something left to respond with:
// the act button counts down "Resolves in 5" and, if you let it run out,
// your page passes and the spell resolves. Clicking the countdown resolves
// it at once. scripts/lab/check-stops.py proves the worker half (only your own
// spell, only when you could respond).

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  clickUnless,
  discardIfAsked,
  lifeSettled,
  matchPanel,
  passOrAct,
  PRIORITY,
  sharedDeck,
  startAMatch,
  SOON,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const pkg = join(process.cwd(), "..", "Test Deck", "interaction-deck.zip");
const BURN = /^(Shock|Lightning Bolt|Lightning Strike)/;
const click = clickNow;

/** The tab sent behind others, or brought back in front (as the browser says it). */
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((h) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => (h ? "hidden" : "visible"),
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

const opponentLife = async (page: Page) => {
  await lifeSettled(page); // spec 0067: the plate steps with the fights
  return Number((await page.locator(".gs-seat-opponent .gs-life").first().textContent()) ?? "0");
};

test("your own spell counts down from 5 and resolves; a click on the countdown resolves it now", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no interaction deck package (CI builds it)");
  test.setTimeout(900_000);
  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  // Closed whatever happens: a page left open follows its player into the
  // next spec's game, a second tab there (CI run 46043095260).
  try {
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const deck = await sharedDeck(host, guest, pkg);
    // DEALT (spec 0098; P11 test sweep, habit 2). Undealt, each of the four
    // windows needed two burn spells in hand and three untapped Mountains by
    // luck, and once the opponent died on turn 37 before the next step (the
    // note below). The host opens with four Mountains and three Shocks and
    // draws lands and more burn: four Shocks, a Bolt and a Strike are 14 damage, so the
    // opponent outlives all four windows. The guest holds only Mountains.
    const mountains = (n: number) => Array.from({ length: n }, () => "Mountain");
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Mountain", "Mountain", "Shock", "Mountain", "Shock", "Mountain", "Shock"],
          top: [
            "Mountain",
            "Shock",
            "Mountain",
            "Lightning Bolt",
            "Mountain",
            "Lightning Strike",
            "Mountain",
          ],
        },
        guest: { hand: mountains(7), top: mountains(7) },
      },
    });

    // Spec 0004's Hold button is gone (F-0005-D).
    await expect(matchPanel(host).locator("button.gs-hold")).toHaveCount(0);

    let ranOut = false;
    let clicked = false;
    // Amendment 13 (item 1): the circle pauses; nothing resolves until asked.
    let paused = false;
    // Owner 2026-11-04: only the tab in front counts down.
    let hiddenTab = false;
    // The opponent may still pass after us before the spell resolves, so the
    // life total is checked as the game goes on.
    let ranOutFrom: number | null = null;
    let clickedFrom: number | null = null;
    const watch = driveGame([host, guest], {
      budgetMs: 780_000,
      stepMs: 90_000,
      seen: () => ({ ranOut, clicked, paused, hiddenTab }),
    });
    while (!(ranOut && clicked && paused && hiddenTab) && watch.running()) {
      await watch.check();
      const life = await opponentLife(host);
      if (ranOutFrom !== null && life < ranOutFrom) [ranOut, ranOutFrom] = [true, null];
      if (clickedFrom !== null && life < clickedFrom) [clicked, clickedFrom] = [true, null];
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        const windowButton = panel.locator("button.gs-act-window");

        if (page === host && (await windowButton.count()) > 0) {
          if (!ranOut && ranOutFrom === null) {
            // "Still counting after 2.5 s" is 2.5 s after the window was seen,
            // measured (P11 test sweep, habit 1): the life read, the checks
            // and the picture before it took part of a fixed 2.5 s wait on a
            // slow runner, and the window could run out under the test.
            const seenAt = Date.now();
            // F-0005-B: let it run out -- no click at all.
            ranOutFrom = await opponentLife(page);
            // F-0035-H: it starts from 5, and is still counting past 2 s.
            await expect(windowButton).toContainText(/Resolves in [45]/);
            // Spec 0255: the short line on the button, the sentence in its note.
            await expect(windowButton).toContainText("Click to resolve now");
            await expect(windowButton).toHaveAttribute(
              "data-hover-note-line",
              /Choose it to resolve it now\.$/,
            );
            await page.waitForTimeout(Math.max(0, seenAt + 2_500 - Date.now()));
            await expect(windowButton, "still counting after 2.5 s").toHaveCount(1);
            await host.screenshot({ path: "test-results/seen/window-counting.png" });
            await expect(windowButton, "the countdown ends by itself").toHaveCount(0, {
              timeout: 6_000,
            });
          } else if (ranOut && !clicked && clickedFrom === null) {
            // F-0035-H: a click on the countdown resolves it now -- an ordinary Pass.
            clickedFrom = await opponentLife(page);
            // The time it had left, read off the window itself (habit 1): "in
            // N" is more than N - 1 seconds, so going within N - 1 s of the
            // click is before it would have run out. Was a fixed 3.5 s.
            const left = Number(
              /Resolves in (\d)/.exec(
                (await windowButton.textContent(SOON).catch(() => "")) ?? "",
              )?.[1] ?? 5,
            );
            const before = Date.now();
            await click(windowButton);
            await expect(windowButton, "a click resolves at once").toHaveCount(0, {
              timeout: 3_000,
            });
            expect(left, "clicked with time left on the countdown").toBeGreaterThanOrEqual(2);
            expect(Date.now() - before, "well before the countdown ran out").toBeLessThan(
              (left - 1) * 1_000,
            );
          } else if (ranOut && clicked && !paused) {
            // Amendment 13 (item 1): the pause in the circle stops the
            // countdown; it waits past when it would have run out, then a
            // click resolves it.
            await click(panel.locator("button.gs-act-pause"));
            await expect(windowButton).toContainText("Paused");
            await host.screenshot({ path: "test-results/seen/window-paused.png" });
            await page.waitForTimeout(6_000);
            await expect(windowButton, "still paused after the countdown's 5 s").toContainText(
              "Paused",
            );
            await click(windowButton);
            await expect(windowButton, "resolved when asked").toHaveCount(0, { timeout: 3_000 });
            paused = true;
          } else if (ranOut && clicked && paused && !hiddenTab) {
            // Owner 2026-11-04: a tab that is not in front never resolves
            // anything; back in front, it counts again from 5.
            await expect(windowButton).toContainText(/Resolves in [45]/);
            await setHidden(page, true);
            await page.waitForTimeout(6_000);
            await expect(
              page.locator('[data-zone="stack"]').first(),
              "still on the stack after 6 s in a hidden tab",
            ).toBeAttached();
            await setHidden(page, false);
            await expect(windowButton, "back in front, it counts from 5 again").toContainText(
              /Resolves in [45]/,
            );
            await click(windowButton);
            await expect(windowButton, "resolved when asked").toHaveCount(0, { timeout: 3_000 });
            hiddenTab = true;
          } else {
            // An earlier window's spell is still on its way: let this one run out.
            await expect(windowButton).toHaveCount(0, { timeout: 8_000 });
          }
          continue;
        }

        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        const hand = page.locator('[data-zone="viewer:hand"][data-choosable="true"]');
        if (!priority) {
          // Targets go to the opponent; anything else: first choice or pass.
          const face = page.locator(".gs-seat-opponent .gs-life.gs-choosable");
          const listed = panel.locator(
            ".gs-question li button, .gs-win li button, .gs-combat li button",
          );
          const board = panel.locator('.bf-cards button[data-choosable="true"]');
          // Spec 0266 item 7: while the spell flies the act button waits to offer the window,
          // and cards stay choosable because they can be played: nothing is asked, so nothing
          // is clicked.
          const asked = (await panel.locator(".gs-win, .gs-question, .gs-combat").count()) > 0;
          if (!asked && (await face.count()) === 0) continue;
          if ((await face.count()) > 0) await click(face);
          else if ((await listed.count()) > 0) await clickUnless(listed, PRIORITY);
          else if ((await board.count()) > 0) await clickUnless(board, PRIORITY);
          else await click(passOrAct(page));
          continue;
        }
        // Spec 0174 (E0 0.2, Decision 47): the countdown, and with it the
        // window button, starts when the spell's card has landed on the
        // stack, a second or two after the cast. Nothing is pressed while it
        // flies: a card clicked then pauses the window (spec 0005), and CI
        // run 48804820899 cast the next Shock there and found it "Paused".
        if (page === host && (await page.locator('[data-zone="stack"]').count()) > 0) {
          const landed = await windowButton.waitFor({ timeout: 5_000 }).then(
            () => true,
            () => false,
          );
          if (landed) continue;
        }
        const land = hand.filter({ hasText: "Mountain" });
        if ((await land.count()) > 0) {
          await click(land);
          continue;
        }
        if (page === host) {
          // Cast burn while holding another: with a spare Mountain there is
          // something to respond with, and the worker makes it a window.
          const burn = hand
            .filter({ hasText: BURN })
            .and(page.locator(':not([data-unpayable="true"])'));
          // ...and only with a Mountain to spare after paying (Lightning Strike
          // costs two): a cast with none opens no window and only burns the
          // opponent. CI run 44908509595 did that six times, from one or two
          // Mountains, and the opponent died on turn 37 before the next step.
          const untapped = await page
            .locator(
              '.bf-cards button[data-controller="viewer"][data-tapped="false"]:not([data-zone="viewer:hand"])',
            )
            .filter({ has: page.locator(".bf-name", { hasText: /^Mountain/ }) })
            .evaluateAll((els) =>
              els.reduce((n, el) => n + Number(el.getAttribute("data-pile") ?? "1"), 0),
            );
          if ((await burn.count()) >= 2 && untapped >= 3) {
            await click(burn);
            const popup = page.locator(".gs-popup .gs-option");
            if ((await popup.count()) > 0) await click(popup);
            continue;
          }
        }
        await click(
          panel.locator(
            "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
          ),
        );
      }
    }
    expect(ranOut, "a response window ran out and the spell resolved").toBe(true);
    expect(clicked, "a clicked response window resolved the spell").toBe(true);
    expect(paused, "a paused response window waited, then resolved when asked").toBe(true);
    expect(hiddenTab, "a hidden tab's window waited, and counted again in front").toBe(true);
  } finally {
    // The game ended here, not left running for the next spec (P11 test sweep, habit 5).
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    // Closed, or a page left signed in follows the player into the next
    // test's game and answers for them there.
    await host.context().close();
    await guest.context().close();
  }
});
