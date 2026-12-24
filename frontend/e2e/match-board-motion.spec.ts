// Flying and summoning sickness, seen on the table -- owner 2026-11-01,
// item 3 (demo https://claude.ai/artifact/UwpQUYqiEzL3nTFrr484Yc, approved).
//
//   flying   an untapped flyer hovers: lifted, bobbing slowly with a little
//            tilt (only bobbing in a crowded row), a shadow under it;
//            tapped, it rests at the board's 5-degree tilt.
//   sick     a creature that came in this turn has black-outlined z's
//            drifting up from its left side; gone on its controller's
//            next turn.
//
// Uses the landing test deck (protocol/fixtures/landing-deck): Birds of
// Paradise flies (and makes mana, so it gets tapped).

import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  passCombat,
  matchPanel,
  passButton,
  sharedDeck,
  startAMatch,
  discardIfAsked,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const pkg = join(process.cwd(), "..", "Test Deck", "landing-deck.zip");
const CREATURES =
  /^(Birds of Paradise|Grizzly Bears|Llanowar Elves|Elvish Mystic|Centaur Courser|Giant Spider|Craw Wurm|Kalonian Tusker|Leatherback Baloth)/;

/** Each of this player's creatures: flying motion, the z's, tapped. */
async function creatures(page: Page) {
  return page
    .locator(
      '.bf-cards button[data-controller="viewer"][data-object-id]:not([data-zone="viewer:hand"])',
    )
    .evaluateAll((els) =>
      els
        .filter((el) => /creature/.test(el.getAttribute("data-zone") ?? ""))
        .map((el) => {
          // Spec 0108: a flyer bobs as one piece, its wrapper (.bf-flight).
          const flight = el.closest(".bf-flight");
          return {
            id: el.getAttribute("data-object-id") ?? "",
            name: el.querySelector(".bf-name")?.textContent?.trim() ?? "",
            tapped: el.getAttribute("data-tapped") === "true",
            fly: el.classList.contains("bf-fly") && flight !== null,
            moving: flight !== null && getComputedStyle(flight).animationName.includes("bf-fly"),
            shadow: !!el.closest(".bf-slot")?.querySelector(":scope > .bf-fly-shadow"),
            zz: el.querySelectorAll(".bf-zz i").length,
          };
        }),
    );
}

test("flyers hover, tapped ones rest; a creature that just came in shows its z's for one turn", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no landing deck package (CI builds it)");
  test.setTimeout(900_000);
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deck = await sharedDeck(host, guest, pkg);
    // Dealt (spec 0271): each seat starts with Birds of Paradise and a Forest on
    // the battlefield, and a Forest and Grizzly Bears in hand, so whoever plays
    // first casts the Bears on turn 1, paying with the Birds.
    const seat = {
      battlefield: ["Forest", "Birds of Paradise"],
      hand: ["Forest", "Grizzly Bears"],
    };
    await startAMatch(host, guest, deck, { deal: { host: seat, guest: seat } });
    const seen = new Set<string>();
    /** Creatures seen with their z's, by id: they must lose them next turn. */
    const sickOn = new Map<string, { page: Page; turn: string }>();
    const done = () => ["fly", "rest", "zz", "zz-gone"].every((k) => seen.has(k));
    const watch = driveGame([host, guest], { budgetMs: 780_000, stepMs: 600_000 });
    while (!done() && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-over").count()) > 0) break;
        const turn = (
          (await page.locator(".gs-turn-value").first().allTextContents())[0] ?? ""
        ).trim();

        // A card read on the pass it first shows can still be landing (P11
        // test sweep, habit 3): its look is polled by id, a few seconds,
        // before it is checked. Gone or tapped meanwhile counts as settled.
        const again = async (id: string) => (await creatures(page)).find((n) => n.id === id);
        for (const first of await creatures(page)) {
          let c = first;
          if (c.name === "Birds of Paradise" && !c.tapped) {
            await expect
              .poll(
                async () => {
                  const n = await again(c.id);
                  return !n || n.tapped || (n.fly && n.moving && n.shadow);
                },
                { timeout: 5_000 },
              )
              .toBe(true)
              .catch(() => undefined);
            c = (await again(c.id)) ?? c;
          }
          if (c.zz > 0 && c.zz !== 3) {
            await expect
              .poll(async () => [0, 3].includes((await again(c.id))?.zz ?? 0), { timeout: 5_000 })
              .toBe(true)
              .catch(() => undefined);
            c = (await again(c.id)) ?? c;
          }
          if (c.name === "Birds of Paradise" && !c.tapped) {
            expect(
              c.fly && c.moving && c.shadow,
              `an untapped flyer hovers: ${JSON.stringify(c)}`,
            ).toBe(true);
            if (!seen.has("fly")) {
              seen.add("fly");
              await page.waitForTimeout(800);
              await page.screenshot({ path: "test-results/seen/motion-flying.png" });
            }
          }
          if (c.name === "Birds of Paradise" && c.tapped) {
            expect(c.fly || c.shadow, "a tapped flyer rests").toBe(false);
            seen.add("rest");
          }
          if (c.zz > 0) {
            expect(c.zz).toBe(3);
            if (!sickOn.has(c.id)) sickOn.set(c.id, { page, turn });
            if (!seen.has("zz")) {
              seen.add("zz");
              await page.waitForTimeout(600);
              await page.screenshot({ path: "test-results/seen/motion-sick.png" });
            }
          }
        }
        // Two turns later (its controller's next), the z's are gone.
        for (const [id, at] of sickOn) {
          if (at.page !== page || !turn || !at.turn || Number(turn) < Number(at.turn) + 2) continue;
          // The z's fading out, waited for (habit 3).
          await expect
            .poll(async () => (await creatures(page)).find((c) => c.id === id)?.zz ?? 0, {
              timeout: 5_000,
            })
            .toBe(0)
            .catch(() => undefined);
          const now = (await creatures(page)).find((c) => c.id === id);
          if (now) {
            expect(now.zz, `${now.name} still sick on its controller's next turn`).toBe(0);
            seen.add("zz-gone");
          }
          sickOn.delete(id);
        }

        if (await answerCardTray(page)) continue;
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
          // Paying: Birds first, so a flyer gets tapped.
          const mana = page.locator(
            '.bf-cards button[data-choosable="true"]:not([data-zone="viewer:hand"])',
          );
          const birds = mana.filter({ hasText: "Birds of Paradise" });
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          if ((await birds.count()) > 0) await clickUnlessCombat(birds);
          else if ((await mana.count()) > 0) await clickUnlessCombat(mana);
          else if ((await listed.count()) > 0) await clickUnlessCombat(listed);
          else await clickNow(passButton(page));
          continue;
        }
        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const pick = [hand.filter({ hasText: /^Forest/ }), hand.filter({ hasText: CREATURES })];
        let acted = false;
        for (const p of pick) {
          if ((await p.count()) > 0) {
            await clickNow(p);
            acted = true;
            break;
          }
        }
        if (!acted) {
          await clickNow(
            panel.locator(
              "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
            ),
          );
        }
      }
      await host.waitForTimeout(120);
    }
    expect([...seen].sort(), "flying, resting, sick and recovered were all seen").toEqual(
      ["fly", "rest", "zz", "zz-gone"].sort(),
    );
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
