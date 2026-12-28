// The card trays, in a real game, through the page -- PHASE_09 group 3
// (W-07..W-10, owner 2026-11-01, canvas
// https://claude.ai/artifact/YYJjyLHDPYwmv5cRyxCDSR).
//
//   order   Ponder, Impulse's rest, Brainstorm: the cards as pictures,
//           clicked in the order they go (a gold number each), Done.
//           Ponder's "Shuffle instead" and Done answer its shuffle
//           question too; Impulse's rest has "Any order". Brainstorm's
//           two are picked in the hand (gems, Done), then its order
//           window asks (spec 0264 item 3).
//   rows    Preordain, Opt: two rows (match-surveil.spec.ts tests them
//           fully); here only that they are the tray.
//   hidden  Demonic Tutor, Impulse, Evolving Wilds, Thoughtseize: one
//           picture per card, named without the game's numbers, the
//           tray naming the card asking -- never another card its words
//           contain (2026-11-01: "Sensei's Divining Top" on a search).
//   split   Fact or Fiction's split: a card clicked moves to pile 2, Done.
//   piles   The caster's choice: the two piles as pictures, Choose this pile.
//
// Both players use the card trays test deck (protocol/fixtures/
// card-trays-deck). CI builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/card-trays-deck.zip" protocol/fixtures/card-trays-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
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
import { shooter } from "./game-kit";

const pkg = join(process.cwd(), "..", "Test Deck", "card-trays-deck.zip");
const SPELLS =
  /^(Ponder|Brainstorm|Impulse|Preordain|Demonic Tutor|Fact or Fiction|Thoughtseize|Opt)/;
const TRAY = ".gs-win.gs-tray";
const click = clickNow;

/** The name of the spell or ability on top of the stack, as its bar says it ("" when only its picture shows). */
async function stackTop(page: Page): Promise<string> {
  return page
    .locator('[data-zone="stack"]')
    .evaluateAll((els) => els[0]?.querySelector(".bf-name")?.textContent?.trim() ?? "");
}

test("the card trays: order, rows, a hidden zone, the split and the piles, answered by clicking", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no card trays deck package (CI builds it)");
  test.setTimeout(900_000);
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  const seen = new Set<string>();
  const snap = shooter("test-results/seen", { prefix: "trays-", once: true });
  const trayShot = async (page: Page, key: string) => {
    // The cast card's flight to the stack (spec 0044) is over in a moment:
    // the tray is shown settled, and a cast card that stays is a fault.
    await expect(page.locator(".gs-cast"), "no cast card left beside the stack").toHaveCount(0, {
      timeout: 3_000,
    });
    await snap(page, key);
  };
  /** Questions the trays should have answered: never shown. */
  const askedAgain: string[] = [];
  const lastCast = new Map<Page, string>();

  try {
    const deck = await sharedDeck(host, guest, pkg);
    // DEALT (spec 0098; P11 test sweep, habit 2). Undealt, all five trays
    // had to come from whatever the bots drew inside 13 minutes. Each seat
    // opens with lands of both colours, Ponder, Preordain, Demonic Tutor and
    // Brainstorm, and draws lands, Fact or Fiction (the split and the piles)
    // and Impulse.
    const dealt = {
      hand: ["Island", "Island", "Swamp", "Ponder", "Preordain", "Demonic Tutor", "Brainstorm"],
      top: ["Island", "Fact or Fiction", "Island", "Impulse", "Swamp", "Island"],
    };
    await startAMatch(host, guest, deck, { deal: { host: dealt, guest: dealt } });
    const required = ["order", "rows", "hidden", "split", "piles"];

    const watch = driveGame([host, guest], {
      budgetMs: 780_000,
      stepMs: 90_000,
      seen: () => [...seen],
    });
    while (!required.every((k) => seen.has(k)) && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-over").count()) > 0) break;
        // The old scry box is gone for good.
        await expect(panel.locator(".gs-question-looking")).toHaveCount(0);

        const tray = panel.locator(TRAY).first();
        if ((await tray.count()) > 0) {
          // Bounded (P11 test sweep, habit 4): the tray can close after its count.
          const kind = (await tray.getAttribute("data-kind", SOON).catch(() => null)) ?? "";
          const title = ((await tray.locator(".gs-win-title").allTextContents())[0] ?? "").trim();
          const tiles = tray.locator("button.gs-win-tile");

          if ((await tray.locator(".gs-win-rows").count()) > 0) {
            seen.add("rows");
            await trayShot(page, "rows");
            await click(tray.getByRole("button", { name: "Done" }));
            continue;
          }
          if (kind === "chooseCardsPile") {
            await expect(tray.locator(".gs-win-pile"), "two piles").toHaveCount(2);
            seen.add("piles");
            await trayShot(page, "piles");
            await click(tray.getByRole("button", { name: "Choose This Pile" }).last());
            continue;
          }
          if (title === "Split These Into 2 Piles") {
            const pile = (n: number) =>
              tray
                .locator(".gs-win-pile")
                .filter({ has: page.locator(".gs-win-row-name", { hasText: `Pile ${n}:` }) })
                .locator("button.gs-win-tile");
            const one = pile(1);
            const n = await one.count();
            await click(one.first());
            await expect(pile(2), "the card moved to pile 2").toHaveCount(1);
            await expect(one).toHaveCount(n - 1);
            seen.add("split");
            await trayShot(page, "split");
            await click(tray.getByRole("button", { name: "Done" }));
            continue;
          }
          if (kind === "orderMoveToZoneList" || kind.startsWith("arrangeFor")) {
            const shuffle = tray.getByRole("button", { name: "Shuffle Instead" });
            const anyOrder = tray.getByRole("button", { name: "Any Order" });
            // Brainstorm's is the order with neither (Ponder has Shuffle
            // instead, Impulse's rest Any order): spec 0264 item 3, asked
            // here after its put-back, ordered as any other.
            if (
              lastCast.get(page) === "Brainstorm" &&
              (await shuffle.count()) === 0 &&
              (await anyOrder.count()) === 0
            ) {
              seen.add("brainstorm");
              await trayShot(page, "brainstorm-order");
            }
            if ((await shuffle.count()) > 0 && seen.has("order") && !seen.has("shuffle")) {
              seen.add("shuffle");
              await click(shuffle);
              continue;
            }
            if ((await anyOrder.count()) > 0 && !seen.has("bottom")) {
              seen.add("bottom");
              await trayShot(page, "bottom");
              await click(anyOrder);
              continue;
            }
            // Clicked in reverse: each gets the next gold gem. Spec 0177
            // (Decision 42): the last one is clicked too, and Done waits for it.
            const count = await tiles.count();
            for (let i = count - 1; i >= 1; i--) await click(tiles.nth(i));
            await expect(tray.getByRole("button", { name: "Done" }), "not yet").toBeDisabled();
            await click(tiles.nth(0));
            await expect(tray.locator(".gs-win-tile .bf-gem"), "every card numbered").toHaveCount(
              count,
            );
            seen.add("order");
            await trayShot(page, "order");
            await click(tray.getByRole("button", { name: "Done" }));
            continue;
          }
          // A hidden zone: named without the game's numbers, the card asking named.
          const labels = await tiles.allTextContents();
          expect(
            labels.filter((l) => /\(\d+\)/.test(l)),
            "no internal numbers",
          ).toEqual([]);
          const asking = await stackTop(page);
          if (asking) {
            await expect(tray.locator(".gs-win-from"), "the card asking is named").toContainText(
              asking,
            );
          }
          seen.add("hidden");
          seen.add(`hidden-${kind}`);
          await trayShot(page, `hidden-${asking.replace(/[^a-z]+/gi, "_") || kind}`);
          // A pick can be taken back (spec 0264 item 3), so only a card without its gem is
          // picked: in the window, else in the hand (Brainstorm's put-back); then Done.
          const pick = tray.locator("button.gs-win-tile:not(:disabled):not(:has(.bf-gem))");
          const inHand = page.locator(
            '[data-zone="viewer:hand"][data-choosable="true"]:not([data-gem])',
          );
          const done = tray.locator("button.gs-win-btn-main:not(:disabled)");
          if ((await pick.count()) > 0) await click(pick.first());
          else if ((await done.count()) > 0) await click(done.first());
          else if ((await inHand.count()) > 0) await click(inHand.first());
          else await click(tray.locator("button.gs-win-btn-second:not(.gs-peek-btn)"));
          continue;
        }

        // Ponder's shuffle question: Done and Shuffle instead answered it.
        const bubble = panel.locator(".gs-win");
        if ((await bubble.count()) > 0) {
          const words = (
            (await bubble
              .first()
              .textContent(SOON)
              .catch(() => "")) ?? ""
          ).toLowerCase();
          if (words.includes("shuffle the library")) askedAgain.push("Ponder's shuffle");
        }

        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          const listed = panel.locator(
            ".gs-question li button, .gs-win li button, .gs-win button.gs-win-btn-main",
          );
          // Thoughtseize: the opponent, not yourself, when both are offered.
          const them = panel.locator(".gs-seat-opponent .gs-life.gs-choosable");
          const board = page.locator(
            '[data-zone="viewer:hand"][data-choosable="true"], .bf-cards button[data-choosable="true"], .gs-life.gs-choosable',
          );
          // Never a tray: each is read above, and one can open between that
          // look and these clicks (its main button is its Done).
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, TRAY);
          else if ((await them.count()) > 0) await clickUnlessCombat(them, TRAY);
          else if ((await board.count()) > 0) await clickUnlessCombat(board, TRAY);
          else await click(passOrAct(page));
          continue;
        }

        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const land = hand.filter({ hasText: /^(Island|Swamp|Evolving Wilds)/ });
        if ((await land.count()) > 0) {
          await click(land);
          continue;
        }
        const wilds = page
          .locator('.bf-cards button[data-choosable="true"]')
          .filter({ hasText: /^Evolving Wilds/ });
        if ((await wilds.count()) > 0 && !seen.has("hidden-chooseSingleEntityForEffect")) {
          await click(wilds);
          const popup = page.locator(".gs-popup .gs-option");
          if ((await popup.count()) > 0) await click(popup);
          continue;
        }
        const spell = hand.filter({ hasText: SPELLS });
        if ((await spell.count()) > 0) {
          const name =
            (
              (await spell
                .first()
                .textContent(SOON)
                .catch(() => "")) ?? ""
            ).match(SPELLS)?.[1] ?? "";
          lastCast.set(page, name);
          await click(spell);
          const popup = page.locator(".gs-popup .gs-option");
          if ((await popup.count()) > 0) await click(popup);
          continue;
        }
        await click(
          panel.locator(
            "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
          ),
        );
      }
      await host.waitForTimeout(100);
    }
    expect(
      [...seen].filter((k) => required.includes(k)).sort(),
      "every tray seen and answered",
    ).toEqual([...required].sort());
    expect(askedAgain, "what a tray answered is never asked again").toEqual([]);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
