// Big combats, in the browser — specs 0036 and 0037 (owner 2026-10-29),
// and Phase 9 W-14 (Amendment 11, owner 2026-11-03).
//
// Both players flood the board with identical 1/1 Goblin tokens (the swarm
// deck). They stack (0036). The host selects everything ("All attack") and
// points it at the guest. The guest clicks its own Goblin stack once per
// Goblin to select ("✓ 2"), then the attacking stack: one blocker on each
// (W-14, replacing 0037's "Block how many?" box). Each blocker then stands
// facing the attacker it blocks (Phase 10 A-12, replacing 0037's riding): no
// block lines.

import { test, expect, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { capitalNumber } from "../src/base/words";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  attackWithAll,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passCombat,
  passOrAct,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const pkg = join(process.cwd(), "..", "Test Deck", "swarm-deck.zip");
const SPELLS =
  /^(Goblin Rally|Hordeling Outburst|Beetleback Chief|Dragon Fodder|Krenko's Command|Goblin Instigator)/;

/**
 * A stack of untapped Goblins on one side, as `viewer` sees it: its size.
 * `able`: only a stack the viewer may choose now -- at declare attackers, one
 * that can attack (a summoning-sick stack is its own pile and is not offered).
 */
async function goblinStack(page: Page, side: "viewer" | "opponent", able = false): Promise<number> {
  const offered = able ? '[data-choosable="true"]' : "";
  const piles = await page
    .locator(
      `.bf-cards button[data-controller="${side}"][data-tapped="false"][data-pile]${offered}:not([data-blocking])`,
    )
    .filter({ hasText: "Goblin" })
    .evaluateAll((els) => els.map((el) => Number((el as HTMLElement).dataset["pile"] ?? 1)));
  return Math.max(0, ...piles);
}

test("a stack blocks a stack: select from the pile, point at theirs, and blockers face them", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no swarm deck package (CI builds it)");
  test.setTimeout(900_000);
  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    // Spec 0271 -- each seat's only spell is paid from its dealt Mountains on its
    // first turn: the host's Goblin Rally makes four Goblins, the guest's
    // Hordeling Outburst three. Every other card it sees is a Mountain.
    const mountains = (n: number) => Array.from({ length: n }, () => "Mountain");
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Goblin Rally", ...mountains(6)],
          top: mountains(6),
          battlefield: mountains(5),
        },
        guest: {
          hand: ["Hordeling Outburst", ...mountains(6)],
          top: mountains(6),
          battlefield: mountains(3),
        },
      },
    });

    let attacked = false;
    let blocked: number | null = null;
    const watch = driveGame([host, guest], {
      budgetMs: 780_000,
      stepMs: 390_000,
      seen: () => ({ blocked }),
    });
    while (blocked === null && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        const kind =
          (await panel
            .locator(".gs-combat")
            .getAttribute("data-kind", { timeout: 200 })
            .catch(() => null)) ?? "";

        if (kind === "declareAttackers") {
          // The host attacks once, with everything, when both swarms are up:
          // a stack that can attack now, not one made this turn (CI run
          // 45122241724: a sick stack of 4 counted, and "All attack" sent
          // two single Goblins, so there was no attacking stack to block).
          const ready =
            page === host &&
            !attacked &&
            (await goblinStack(host, "viewer", true)) >= 4 &&
            (await goblinStack(host, "opponent")) >= 3;
          if (ready && (await attackWithAll(page))) {
            await page.screenshot({ path: "test-results/seen/attack-pointed.png" });
            attacked = true;
          }
          await clickNow(panel.locator("button.gs-act-combat"));
          continue;
        }

        if (kind === "declareBlockers" && page === guest && attacked) {
          // W-14: our Goblin stack, once per Goblin, then theirs.
          const mine = page
            .locator('.bf-cards button[data-controller="viewer"][data-pile][data-choosable="true"]')
            .filter({ hasText: "Goblin" })
            .first();
          await expect(mine).toBeVisible();
          // The biggest attacking pile, read until it shows (up to 15 s), not
          // once: a single read could come before the attackers show as
          // attacking (a precaution, never seen on its own). (CI
          // run 45122241724's 0 was the attack itself, singles only: fixed in
          // 1dfcc956. A real no-pile still fails here, by name.)
          const attackingPile = async () =>
            Math.max(
              0,
              ...(await page
                .locator(
                  '.bf-cards button[data-controller="opponent"][data-attacking="true"][data-pile]',
                )
                .filter({ hasText: "Goblin" })
                .evaluateAll((els) =>
                  els.map((el) => Number((el as HTMLElement).dataset["pile"] ?? 1)),
                )),
            );
          await expect
            .poll(attackingPile, {
              timeout: 15_000,
              message: "a pile of attackers to block (the biggest attacking Goblin pile)",
            })
            .toBeGreaterThanOrEqual(2);
          const theirsCount = await attackingPile();
          const n = Math.min(theirsCount, Number(await mine.getAttribute("data-pile")));
          expect(n, "a pile of attackers and a pile to block with").toBeGreaterThanOrEqual(2);
          for (let i = 1; i <= n; i++) {
            await clickNow(mine);
            await expect(mine).toHaveAttribute("data-marked", String(i));
          }
          // The seal sits beside the card (the card clips what crosses its edge).
          const seal = mine.locator("xpath=..").locator(".bf-marked-n");
          await expect(seal).toHaveText(`${n}`);
          // Seen, not just there: the count's middle shows the count.
          await page.waitForTimeout(400);
          const count = await seal.locator("b").boundingBox();
          expect(count, "the count has a box").not.toBeNull();
          const shown = await page.evaluate(
            ({ x, y }) => {
              // The seal takes no clicks; let it be hit for this look only.
              const seals = [...document.querySelectorAll<HTMLElement>(".bf-marked-n")];
              seals.forEach((e) => (e.style.pointerEvents = "auto"));
              const hit = !!document.elementFromPoint(x, y)?.closest(".bf-marked-n");
              seals.forEach((e) => (e.style.pointerEvents = ""));
              return hit;
            },
            { x: count!.x + count!.width / 2, y: count!.y + count!.height / 2 },
          );
          expect(shown, "the seal's count is not clipped or covered").toBe(true);
          // Selected and not pointed: the button waits (owner: locked).
          await expect(panel.locator("button.gs-act-combat")).toBeDisabled();
          await expect(panel.locator("button.gs-act-combat")).toContainText(
            `${capitalNumber(n)} chosen`,
          );
          await page.screenshot({ path: "test-results/seen/block-selected.png" });
          const theirs = page
            .locator(
              '.bf-cards button[data-controller="opponent"][data-attacking="true"][data-pile][data-choosable="true"]',
            )
            .filter({ hasText: "Goblin" });
          await expect(theirs.first(), "the attackers to block are offered").toBeVisible({
            timeout: 15_000,
          });
          await clickNow(theirs);
          await expect(
            page.locator(".gs-win-title").filter({ hasText: "Block how many" }),
          ).toHaveCount(0);
          // Every block lands, each blocker standing facing its attacker.
          await expect
            .poll(
              async () =>
                (
                  await page
                    .locator(".bf-cards button[data-blocking][data-blocks]")
                    .evaluateAll((els) =>
                      els.map((el) => Number((el as HTMLElement).dataset["pile"] ?? 1)),
                    )
                ).reduce((a, b) => a + b, 0),
              { timeout: 60_000, message: `all ${n} blockers face their attackers` },
            )
            .toBe(n);
          // No shield lines for blockers facing their attackers.
          await expect(page.locator('[data-line="block"]')).toHaveCount(0);
          await page.screenshot({ path: "test-results/seen/block-many-riders.png" });
          blocked = n;
          break;
        }

        if (kind) {
          await passCombat(page);
          continue;
        }

        // Priority: a Mountain, else a Goblin-making spell, else pass.
        const act = panel.locator(
          "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
        );
        if ((await act.count()) > 0) {
          const hand = page.locator('[data-zone="viewer:hand"][data-choosable="true"]');
          const land = hand.filter({ hasText: "Mountain" });
          const spell = hand
            .filter({ hasText: SPELLS })
            .and(page.locator(':not([data-unpayable="true"])'));
          if ((await land.count()) > 0) await clickNow(land);
          else if ((await spell.count()) > 0) {
            await clickNow(spell);
            const popup = page.locator(".gs-popup .gs-option");
            if ((await popup.count()) > 0) await clickNow(popup);
          } else await clickNow(act);
          continue;
        }
        // Anything else: its first choice, a board choice, or pass.
        const listed = panel.locator(".gs-question li button, .gs-win li button");
        const board = panel.locator('.bf-cards button[data-choosable="true"]');
        if ((await listed.count()) > 0) await clickUnlessCombat(listed);
        else if ((await board.count()) > 0) await clickUnlessCombat(board);
        else await clickNow(passOrAct(page));
      }
      await host.waitForTimeout(100);
    }
    expect(attacked, "the host never had a swarm to attack with").toBe(true);
    expect(blocked, "the guest never blocked a stack with a stack").not.toBeNull();
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
