// Spec 0225 (Phase 12 Decision 98 S1 A) -- the four small speed fixes change
// nothing a player sees. In a REAL game on the real server and worker
// (TEST-003, TEST-012), with real clicks, the parts now drawn only when they
// show something still come the moment they are needed:
//
//  1. The tap mark: the host casts Llanowar Elves and REALLY clicks the Forest
//     to pay. The Forest wears the tap mark at its top-left corner, and the
//     mark turns with the card as it taps (an animation running on the tap
//     mark's own place while it is there). The guest sees it too.
//  2. A mark arriving: the host REALLY clicks Grizzly Bears, the guest's life
//     and Attack. In the very drawing that makes the Bears an attacker, the
//     middle strip is there with its attacking sigil (the strip is mounted
//     only for a card with a sigil to show since 0225); the Bears, tapped by
//     attacking, wear the tap mark.
//
// The renders themselves are counted in fixes0225.test.tsx and by the speed
// kit (ci/speed/measure.mjs). Dealt (spec 0098), the green deck
// (protocol/fixtures/green-deck); CI builds it. Locally:
//   node scripts/decks/make-ci-deck.mjs "Test Deck/green-deck.zip" protocol/fixtures/green-deck

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  discardIfAsked,
  matchPanel,
  PAYING,
  passButton,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { kindOf, lit, stepOf, still } from "./game-kit";
import { until } from "./waits";

const pkg = join(process.cwd(), "..", "Test Deck", "green-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0225");

const mine = (page: Page, name: RegExp) =>
  page
    .locator(
      '.bf-cards button[data-controller="viewer"][data-choosable="true"]:not([data-zone="viewer:hand"])',
    )
    .filter({ hasText: name });
const cardById = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
/** The tap mark beside a card (the card clips its edge): in the card's own place wrapper. */
const tapOf = (page: Page, id: string) =>
  cardById(page, id).locator("xpath=../*[contains(@class,'bf-tap')]");

/**
 * Watch one card from now on, in the page, every frame: whether its tap mark
 * was ever there while an animation ran on the tap mark or around it (the
 * card turning as it taps; a short one, so it is watched from before the
 * click), and the first strip seen in the drawing that made it an attacker.
 */
async function watchCard(page: Page, id: string) {
  await page.evaluate((id) => {
    const w = window as unknown as { __p0225: Record<string, unknown> };
    const seen = (w.__p0225 = w.__p0225 ?? {});
    // Spec 0276: frames and the last data-attacking read, so a strip never caught says
    // whether this watch ran (CI 50494433528: guestStrip null, seen once, not reproduced).
    seen[id] = { turning: false, attackStrip: null as string | null, frames: 0, attacking: null };
    const tick = () => {
      const s = seen[id] as {
        turning: boolean;
        attackStrip: string | null;
        frames: number;
        attacking: string | null;
      };
      s.frames += 1;
      const card = document.querySelector<HTMLElement>(`button.bf-card[data-object-id="${id}"]`);
      const tap = card?.parentElement?.querySelector<HTMLElement>(":scope > .bf-tap");
      if (tap && !s.turning)
        s.turning = document
          .getAnimations()
          .some(
            (a) =>
              a.playState === "running" &&
              a.effect instanceof KeyframeEffect &&
              a.effect.target instanceof Element &&
              a.effect.target.contains(tap),
          );
      s.attacking = card ? (card.dataset["attacking"] ?? "unset") : "no card";
      if (card?.dataset["attacking"] === "true" && s.attackStrip === null)
        s.attackStrip = card.querySelector<HTMLElement>(".bf-strip")?.dataset["strip"] ?? "none";
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, id);
}
const seenOn = (page: Page, id: string) =>
  page.evaluate(
    (id) =>
      (
        window as unknown as {
          __p0225: Record<
            string,
            {
              turning: boolean;
              attackStrip: string | null;
              frames: number;
              attacking: string | null;
            }
          >;
        }
      ).__p0225[id]!,
    id,
  );

test("0225: the tap mark comes and turns with its land; the attack strip comes with the attack", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no green deck package (CI builds it)");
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
    const forests = (n: number) => Array.from({ length: n }, () => "Forest");
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Llanowar Elves", ...forests(6)],
          top: forests(10),
          battlefield: ["Grizzly Bears", "Forest"],
        },
        guest: { hand: forests(7), top: forests(10) },
      },
    });

    const st = {
      cast: false,
      forest: "",
      tapped: null as null | { turning: boolean; guestSees: number },
      bears: "",
      attacked: null as null | {
        strip: string | null;
        tap: number;
        guestStrip: string | null;
        guestSeen: string;
      },
    };
    const watch = driveGame([host, guest], {
      budgetMs: 240_000,
      everyMs: 100,
      stepMs: 90_000,
      seen: () => st,
    });

    while (!st.attacked && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        await page.mouse.move(0, 0);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // 1. Paying for the Elves: a real click on the Forest; its tap mark comes and turns.
        if (isHost && (await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const forest = mine(page, /^Forest/);
          if ((await forest.count()) === 0) continue;
          const id = (await forest.first().getAttribute("data-object-id"))!;
          await watchCard(host, id);
          await watchCard(guest, id);
          if (await realClickIf(host, forest.first(), PAYING)) {
            st.forest = id;
            await expect(tapOf(host, id)).toHaveCount(1, { timeout: 15_000 });
            await expect(cardById(host, id)).toHaveAttribute("data-tapped", "true", {
              timeout: 15_000,
            });
            await expect(tapOf(guest, id)).toHaveCount(1, { timeout: 15_000 });
            await expect
              .poll(async () => (await seenOn(host, id)).turning, { timeout: 5_000 })
              .toBe(true);
            await still(page);
            await host.screenshot({ path: join(SHOTS, "0225-1-forest-tap-mark-host.png") });
            await guest.screenshot({ path: join(SHOTS, "0225-1-forest-tap-mark-guest.png") });
            st.tapped = {
              turning: (await seenOn(host, id)).turning,
              guestSees: await tapOf(guest, id).count(),
            };
          }
          continue;
        }

        // 2. The attack: real clicks on the Bears, the guest's life and Attack.
        const kind = await kindOf(page);
        if (kind === "declareAttackers") {
          if (isHost && st.tapped) {
            const bears = mine(page, /^Grizzly Bears/);
            if ((await bears.count()) === 0) continue;
            const id = (await bears.first().getAttribute("data-object-id"))!;
            st.bears = id;
            await watchCard(host, id);
            await watchCard(guest, id);
            await realClick(host, bears.first());
            const life = host.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
            if ((await life.count()) > 0) await realClick(host, life);
            const act = panel.locator("button.gs-act-combat:not([disabled])");
            await expect(act).toBeVisible({ timeout: 10_000 });
            await realClick(host, act);
            await expect(cardById(host, id)).toHaveAttribute("data-attacking", "true", {
              timeout: 30_000,
            });
            // By the guest's watch, which reads every frame: with nobody to block or answer, the
            // whole combat can be over before its page is looked at.
            await expect
              .poll(async () => (await seenOn(guest, id)).attackStrip, { timeout: 30_000 })
              .toBe("attacking");
            await expect(tapOf(host, id)).toHaveCount(1, { timeout: 15_000 });
            // Each page's watch notes the strip as it draws: until both have.
            await until(
              async () =>
                (await seenOn(host, id)).attackStrip !== null &&
                (await seenOn(guest, id)).attackStrip !== null,
              10_000,
            );
            await still(page);
            await host.screenshot({ path: join(SHOTS, "0225-2-bears-attack-host.png") });
            await guest.screenshot({ path: join(SHOTS, "0225-2-bears-attack-guest.png") });
            st.attacked = {
              strip: (await seenOn(host, id)).attackStrip,
              tap: await tapOf(host, id).count(),
              guestStrip: (await seenOn(guest, id)).attackStrip,
              guestSeen: JSON.stringify(await seenOn(guest, id)),
            };
            break;
          }
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }

        // The host's first main phase, the stack empty: cast the Elves (a real click).
        if (
          isHost &&
          !st.cast &&
          /Main/.test(await stepOf(page)) &&
          (await page.locator('button[data-zone="stack"]').count()) === 0 &&
          (await lit(page, /Llanowar Elves/).count()) > 0
        ) {
          if (await realClick(page, lit(page, /Llanowar Elves/).first())) st.cast = true;
          continue;
        }
        const listed = panel.locator(".gs-question li button, .gs-win li button");
        if ((await listed.count()) > 0) {
          await clickNow(listed.first());
          continue;
        }
        if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
      }
    }

    console.log(`0225: ${JSON.stringify(st)}`);
    // 1. The tap mark: there at once, on the corner, turning with the land; the guest sees it.
    expect(st.tapped, "the host paid for the Elves with the Forest").not.toBeNull();
    expect(st.tapped!.turning, "the tap mark turned with its land").toBe(true);
    expect(st.tapped!.guestSees).toBe(1);
    // 2. The attack: the strip in the same drawing as the attack, the tap mark on the Bears.
    expect(st.attacked, "the Bears attacked").not.toBeNull();
    expect(st.attacked!.strip, "the strip came with the attack, in the same drawing").toBe(
      "attacking",
    );
    expect(st.attacked!.guestStrip, `the guest's watch: ${st.attacked!.guestSeen}`).toBe(
      "attacking",
    );
    expect(st.attacked!.tap).toBe(1);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
