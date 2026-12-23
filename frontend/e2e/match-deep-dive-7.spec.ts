// Spec 0264 (Decision 131, deep dive 7) -- the fixes in one real game, by
// real clicks, on the real server (TEST-011).
//
//   item 1   The host's Saw It Coming in hand, nothing on the stack: its cast
//            row is greyed ("No spell to counter") beside Foretell. Both are
//            foretold. On the guest's turn the guest's Lightning Bolt goes on
//            the stack and the host casts a foretold Saw It Coming from
//            exile, through List choices, and counters it. Until then the
//            guest's page never names the face-down card (HID-003). On the
//            host's next turn, the stack empty, List choices shows the other
//            foretold copy greyed, with why.
//   item 3   Brainstorm: the act button says "Put 2 cards back"; Thoughtseize
//            and Mountain picked in the hand (gems), Done, then the order
//            window ("Put them back in order"): Thoughtseize 1, the top. The
//            host's next draw is that Thoughtseize.
//   item 2   Demonic Tutor: the search tray stands left of the stack card and
//            its badges, never over them.
//   5a       Escape closes List choices.
//   5b       Thoughtseize's hand choice: the act button says "Choose one to discard".
//
// Both players use protocol/fixtures/deep-dive-7-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/deep-dive-7-deck.zip" protocol/fixtures/deep-dive-7-deck

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passCombat,
  passOrAct,
  sharedDeck,
  startAMatch,
  SOON,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const pkg = join(process.cwd(), "..", "Test Deck", "deep-dive-7-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0264");
const TRAY = ".gs-win.gs-tray";
const LIVE_ACT = "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)";

const inHand = (page: Page, name: RegExp) =>
  page.locator('[data-zone="viewer:hand"]').filter({ hasText: name });
const choosable = (page: Page, name: RegExp) =>
  page.locator('[data-zone="viewer:hand"][data-choosable="true"]').filter({ hasText: name });
const actLine = (page: Page) =>
  matchPanel(page)
    .locator(".gs-rail .gs-waiting-sub")
    .first()
    .textContent(SOON)
    .catch(() => "");
const myTurn = async (page: Page) => (await page.locator(".gs-whose-mine").count()) > 0;
const stackNames = (page: Page) =>
  page
    .locator('[data-zone="stack"]')
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute("data-hover-note") ?? el.textContent ?? ""),
    );
type R = { x: number; y: number; width: number; height: number };
const meets = (a: R, b: R) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("0264: a foretold counterspell, Brainstorm's put-back and order, the search tray beside the stack", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no deep dive 7 deck package (CI builds it)");
  test.setTimeout(900_000);
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  const seen = new Set<string>();
  const shot = async (page: Page, key: string) => {
    if (seen.has(`shot-${key}`)) return;
    seen.add(`shot-${key}`);
    await page.screenshot({ path: join(SHOTS, `${key}.png`) });
  };
  // HID-003: the guest's page, read whole, before the host casts it.
  const guestNamesIt = () =>
    guest.evaluate(() => document.documentElement.outerHTML.includes("Saw It Coming"));

  try {
    const deck = await sharedDeck(host, guest, pkg);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Saw It Coming",
            "Saw It Coming",
            "Brainstorm",
            "Demonic Tutor",
            "Island",
            "Mountain",
            "Thoughtseize",
          ],
          // Enough to foretell twice and Brainstorm on turn 1 and still hold {1}{U} for the
          // guest's turn (lands untap only on the host's own turn).
          battlefield: [
            "Island",
            "Island",
            "Island",
            "Island",
            "Island",
            "Island",
            "Island",
            "Swamp",
            "Swamp",
          ],
          top: ["Island", "Opt", "Island", "Swamp", "Island", "Island", "Island", "Island"],
        },
        guest: {
          hand: [
            "Lightning Bolt",
            "Lightning Bolt",
            "Mountain",
            "Mountain",
            "Island",
            "Opt",
            "Island",
          ],
          battlefield: ["Mountain", "Mountain"],
          top: ["Mountain", "Island", "Mountain", "Island", "Mountain", "Island"],
        },
      },
    });
    const required = [
      "greyed-hand",
      "foretold-2",
      "putback-line",
      "order-window",
      "countered",
      "greyed-list",
      "esc",
      "drew-thoughtseize",
      "tutor-beside",
      "discard-line",
    ];
    let foretold = 0;
    let brainstormed = false;
    let bolted = false;
    let tutored = false;
    let seized = false;
    let hostTurns = 0;
    let lastTurn = "";

    const watch = driveGame([host, guest], {
      budgetMs: 780_000,
      stepMs: 90_000,
      seen: () => [...seen].filter((k) => !k.startsWith("shot-")),
    });
    while (!required.every((k) => seen.has(k)) && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (!seen.has("countered"))
          expect(await guestNamesIt(), "the guest never sees the foretold name").toBe(false);

        if (isHost) {
          const turn =
            (await page
              .locator(".gs-turn")
              .getAttribute("data-turn")
              .catch(() => "")) ?? "";
          if (turn !== lastTurn && (await myTurn(page))) {
            lastTurn = turn;
            hostTurns += 1;
          }
        }

        // --- Brainstorm's put-back: picks in the hand, then Done (before the windows: its
        // window is a tray whose tiles the generic branch below would click) -------------
        if (isHost && brainstormed && !seen.has("order-window")) {
          const line = await actLine(page);
          if (line === "Put 2 cards back") {
            seen.add("putback-line");
            const pickable = page.locator(
              // A pick can be taken back, so a picked card (its gem on) stays choosable.
              '[data-zone="viewer:hand"][data-choosable="true"]:not([data-gem])',
            );
            const seize = pickable.filter({ hasText: /^Thoughtseize/ });
            const mountain = pickable.filter({ hasText: /^Mountain/ });
            if ((await seize.count()) > 0) {
              await clickNow(seize);
              continue;
            }
            if ((await mountain.count()) > 0) {
              await clickNow(mountain);
              // Both picks held, in the hand (each with its gem) and in the window.
              await expect(page.locator('[data-zone="viewer:hand"][data-gem]')).toHaveCount(
                2,
                SOON,
              );
              await shot(page, "item3-putback-picked");
              continue;
            }
            await clickNow(panel.getByRole("button", { name: "Done" }));
            continue;
          }
        }

        // --- the windows --------------------------------------------------------------
        const tray = panel.locator(TRAY).first();
        if ((await tray.count()) > 0) {
          const kind = (await tray.getAttribute("data-kind", SOON).catch(() => null)) ?? "";
          const title = ((await tray.locator(".gs-win-title").allTextContents())[0] ?? "").trim();
          const tiles = tray.locator("button.gs-win-tile:not(:disabled)");
          if (isHost && kind === "orderMoveToZoneList" && title === "Put them back in order") {
            // Item 3: Thoughtseize 1 (the top), then Mountain, then Done.
            const count = Number(
              (
                (await tray
                  .locator(".gs-pick-count")
                  .textContent(SOON)
                  .catch(() => "")) ?? ""
              ).split(" ")[0] ?? "0",
            );
            if (count === 0) {
              seen.add("order-window");
              await shot(page, "item3-order-window");
              await clickNow(tiles.filter({ hasText: /Thoughtseize/ }));
              continue;
            }
            if (count === 1) {
              await clickNow(tiles.filter({ hasNotText: /Thoughtseize/ }));
              continue;
            }
            await clickNow(tray.getByRole("button", { name: "Done" }));
            continue;
          }
          if (isHost && /^Search your library/.test(title) && !seen.has("tutor-beside")) {
            // Item 2: clear of the stack card and its badges.
            const box = (await tray.boundingBox())!;
            const stack = await page.locator(".bf-stack-slot, .bf-stack-tag").evaluateAll((els) =>
              els.map((el) => {
                const r = el.getBoundingClientRect();
                return { x: r.x, y: r.y, width: r.width, height: r.height };
              }),
            );
            expect(stack.length, "the Tutor on the stack").toBeGreaterThan(0);
            for (const r of stack) expect(meets(box, r), "the tray over the stack").toBe(false);
            seen.add("tutor-beside");
            await shot(page, "item2-search-beside-stack");
            await clickNow(tiles.first());
            continue;
          }
          if (isHost && /hand$/.test(title) && kind === "chooseEntitiesForEffect") {
            // 5b: the act button says what the window asks.
            expect(await actLine(page)).toBe("Choose one to discard");
            seen.add("discard-line");
            await shot(page, "item5b-discard-line");
            await clickNow(tiles.first());
            continue;
          }
          if ((await tiles.count()) > 0) await clickNow(tiles.first());
          else
            await clickNow(
              tray
                .locator("button.gs-win-btn-main, button.gs-win-btn-second:not(.gs-peek-btn)")
                .first(),
            );
          continue;
        }

        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        const priority = (await panel.locator(LIVE_ACT).count()) > 0;
        if (!priority) {
          // Targets and payments: the guest aims at the host; the host's
          // counterspell at the Bolt (the only spell there).
          const them = panel.locator(".gs-seat-opponent .gs-life.gs-choosable");
          // Spec 0266 item 7: while the other player's spell is still arriving the act button
          // waits to offer Resolve, and the hand's cards are choosable because they can be
          // cast: nothing is asked, so nothing is clicked (a Bolt was cast there).
          const asked = (await panel.locator(".gs-win, .gs-question").count()) > 0;
          if (!asked && (await them.count()) === 0) continue;
          const listed = panel.locator(
            ".gs-question li button, .gs-win li button, .gs-win button.gs-win-btn-main",
          );
          const board = page.locator(
            '[data-zone="viewer:hand"][data-choosable="true"], .bf-cards button[data-choosable="true"], [data-zone="stack"][data-choosable="true"], .gs-life.gs-choosable',
          );
          if ((await them.count()) > 0) await clickUnlessCombat(them, TRAY);
          else if ((await listed.count()) > 0) await clickUnlessCombat(listed, TRAY);
          else if ((await board.count()) > 0) await clickUnlessCombat(board, TRAY);
          else await clickNow(passOrAct(page));
          continue;
        }

        const stack = await stackNames(page);
        if (isHost) {
          // On the guest's turn: the Bolt on the stack, countered from exile through List choices.
          if (
            !(await myTurn(page)) &&
            stack.some((s) => /Lightning Bolt/.test(s)) &&
            !seen.has("countered")
          ) {
            await clickNow(panel.locator(".gs-list-choices"));
            const live = panel
              .locator("button.gs-win-option")
              .filter({ hasText: /Counter target spell/ });
            await expect(live, "the foretold Saw It Coming offered live").not.toHaveCount(0, SOON);
            await shot(page, "item1-offered-live");
            await clickNow(live);
            seen.add("countered");
            continue;
          }
          if (await myTurn(page)) {
            const land = choosable(page, /^(Island|Swamp)/);
            if ((await land.count()) > 0) {
              await clickNow(land);
              continue;
            }
            if (
              stack.length === 0 &&
              foretold < 2 &&
              (await choosable(page, /^Saw It Coming/).count()) > 0
            ) {
              await clickNow(choosable(page, /^Saw It Coming/));
              const popup = page.locator(".gs-popup");
              await expect(popup).toBeVisible(SOON);
              const greyed = popup.locator(".gs-ab-no").filter({ hasText: "No spell to counter" });
              await expect(greyed, "the cast row greyed, with why").toHaveCount(1, SOON);
              seen.add("greyed-hand");
              await shot(page, "item1-hand-greyed");
              await clickNow(popup.locator("button.gs-option").filter({ hasText: /Foretell/ }));
              foretold += 1;
              if (foretold === 2) seen.add("foretold-2");
              continue;
            }
            if (
              stack.length === 0 &&
              foretold >= 2 &&
              !brainstormed &&
              (await choosable(page, /^Brainstorm/).count()) > 0
            ) {
              await clickNow(choosable(page, /^Brainstorm/));
              brainstormed = true;
              continue;
            }
            if (stack.length === 0 && seen.has("countered") && hostTurns >= 2) {
              if (!seen.has("drew-thoughtseize")) {
                await expect(
                  inHand(page, /^Thoughtseize/),
                  "Brainstorm's top card drawn",
                ).toHaveCount(1, SOON);
                seen.add("drew-thoughtseize");
                // The Bolt was countered: the host's life is still 20.
                await expect(page.locator(".gs-seat-viewer .gs-life").first()).toContainText(
                  "20",
                  SOON,
                );
              }
              if (!seen.has("esc")) {
                await clickNow(panel.locator(".gs-list-choices"));
                const greyed = panel
                  .locator(".gs-win-option-no")
                  .filter({ hasText: "No spell to counter" });
                await expect(greyed, "the other foretold copy greyed, with why").toHaveCount(
                  1,
                  SOON,
                );
                seen.add("greyed-list");
                await shot(page, "item1-list-greyed");
                await page.keyboard.press("Escape");
                await expect(panel.locator(".gs-win-groups")).toHaveCount(0, SOON);
                seen.add("esc");
                continue;
              }
              if (!tutored && (await choosable(page, /^Demonic Tutor/).count()) > 0) {
                tutored = true;
                await clickNow(choosable(page, /^Demonic Tutor/));
                continue;
              }
              if (tutored && !seized && (await choosable(page, /^Thoughtseize/).count()) > 0) {
                seized = true;
                await clickNow(choosable(page, /^Thoughtseize/));
                continue;
              }
            }
          }
        } else if ((await myTurn(page)) && stack.length === 0 && seen.has("foretold-2")) {
          const land = choosable(page, /^Mountain/);
          if ((await land.count()) > 0) {
            await clickNow(land);
            continue;
          }
          if (!bolted && (await choosable(page, /^Lightning Bolt/).count()) > 0) {
            bolted = true;
            await clickNow(choosable(page, /^Lightning Bolt/));
            continue;
          }
        }
        await clickNow(panel.locator(LIVE_ACT));
      }
      await host.waitForTimeout(100);
    }
    expect(
      [...seen].filter((k) => required.includes(k)).sort(),
      "every fix seen in the game",
    ).toEqual([...required].sort());
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
