// Trample over planeswalkers, in a real game -- spec 0162, AGENTS TEST-012.
//
// The host casts Thrasta, Tempest's Roar (7/7 trample, haste, trample over
// planeswalkers) for {1}{G}{G} after three Ornithopters the same turn, and
// REALLY attacks the guest's Liliana of the Veil (3 loyalty): a click on
// Thrasta, then on Liliana.
//
// 1. First combat, blocked: the guest REALLY blocks with a Grizzly Bears.
//    "Change split" stands under Thrasta on the host's page only; the host
//    REALLY clicks it and the damage window holds the Bears, then Liliana,
//    then the guest, filled in 2 / 3 / 2 (the planeswalker is in the split:
//    spec 0162). Done as filled in, then the act button: asked once, the
//    guest loses 2, the Bears and Liliana die.
// 2. Next combat, at the guest's second Liliana, UNBLOCKED: "Change split"
//    is there too (new in 0162). The host REALLY clicks it, the window opens
//    filled in 3 / 4, the host REALLY clicks − on the guest and + on Liliana
//    until all seven are on her, Done, the act button: the guest's life is
//    unchanged and the guest's page gets the report window ("... none
//    trampled over.").
//
// Every wait is on a state. The deck is protocol/fixtures/trample-walkers-deck;
// CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/trample-walkers-deck.zip" protocol/fixtures/trample-walkers-deck

import { test, expect, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  boardCards,
  cardCount,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  isAsked,
  lifeSettled,
  matchPanel,
  passButton,
  PAYING,
  realClick,
  sharedDeck,
  startAMatch,
  watchGame,
  SOON,
} from "./match-helpers";

test.describe.configure({ timeout: 1_200_000 });

const DAMAGE_KIND = '.gs-win.gs-tray[data-kind="assignCombatDamage"]';
const pkg = join(process.cwd(), "..", "Test Deck", "trample-walkers-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const THRASTA = /^Thrasta, Tempest's Roar/;
const LILIANA = /^Liliana of the Veil/;
const BEARS = /^Grizzly Bears/;

const inHand = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
const lifeOf = async (page: Page, side: "viewer" | "opponent") => {
  await lifeSettled(page);
  return Number(await page.locator(`.gs-seat-${side} .gs-life`).first().getAttribute("data-life"));
};
const kindOf = async (page: Page) =>
  (await matchPanel(page)
    .locator(".gs-combat")
    .getAttribute("data-kind", { timeout: 200 })
    .catch(() => null)) ?? "";
const reportText = async (page: Page) =>
  ((await page.locator(".gs-reveal").allTextContents()).join(" ") || "").replace(/\s+/g, " ");
const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step", SOON)
      .catch(() => null)) ?? ""
  ).trim();

test("trample over planeswalkers: the planeswalker is in the split, and Change split is there when unblocked too", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no trample-walkers deck package (CI builds it)");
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
    const lands = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            ...lands("Forest", 3),
            "Ornithopter",
            "Ornithopter",
            "Ornithopter",
            "Thrasta, Tempest's Roar",
          ],
          top: lands("Forest", 10),
        },
        guest: {
          hand: [
            "Swamp",
            "Swamp",
            "Forest",
            "Swamp",
            "Liliana of the Veil",
            "Liliana of the Veil",
            "Grizzly Bears",
          ],
          top: [...lands("Swamp", 5), ...lands("Forest", 5)],
        },
      },
    });

    // Each combat at Liliana: blocked (the first) or not, and what it showed.
    const combats: {
      blocked: boolean;
      trayFilled?: string[];
      lifeBefore: number;
      lifeAfter?: number;
      told?: string;
      stops: number;
    }[] = [];
    let cast = false;
    let attacking = false;
    let atStop = false;
    const deadline = Date.now() + 1_000_000;
    const done = () => combats.length >= 2 && combats[1]!.lifeAfter !== undefined;
    const watch = watchGame([host, guest], () => ({ cast, combats }));

    while (!done() && Date.now() < deadline) {
      await watch.check();
      const now = combats[combats.length - 1];
      if (now && now.lifeAfter === undefined && attacking && !atStop) {
        const step = await stepOf(host);
        const guestStep = await stepOf(guest);
        if (
          step !== "" &&
          !/combat/i.test(step) &&
          guestStep !== "" &&
          !/combat/i.test(guestStep)
        ) {
          now.lifeAfter = await lifeOf(guest, "viewer");
          if (!now.blocked) {
            await expect
              .poll(() => reportText(guest), { timeout: 20_000 })
              .toContain("trampled over");
            now.told = await reportText(guest);
            await guest.screenshot({ path: join(SHOTS, "p0162-unblocked-guest-report.png") });
          } else {
            now.told = await reportText(guest);
            await host.screenshot({ path: join(SHOTS, "p0162-blocked-host-after.png") });
          }
          attacking = false;
        }
      }
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        await page.mouse.move(0, 0);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;
        const close = page.locator(".gs-reveal .gs-reveal-close");
        if ((await close.count()) > 0) {
          if (!isHost && combats.some((c) => !c.blocked && !c.told)) continue;
          await clickNow(close);
          continue;
        }
        const kind = await kindOf(page);
        if (kind === "declareAttackers") {
          const liliana = boardCards(page, "opponent").filter({ hasText: LILIANA });
          const bears = boardCards(page, "opponent").filter({ hasText: BEARS });
          const ready = page
            .locator('.bf-cards button[data-controller="viewer"][data-choosable="true"]')
            .filter({ hasText: THRASTA });
          // The first combat waits for the Bears to block; the second for Liliana alone.
          const wanted = combats.length === 0 ? (await bears.count()) > 0 : true;
          if (
            isHost &&
            !attacking &&
            combats.length < 2 &&
            (await ready.count()) > 0 &&
            (await liliana.count()) > 0 &&
            wanted
          ) {
            // A real click on Thrasta, then on Liliana: the attack.
            await realClick(page, ready.first());
            const target = page
              .locator('.bf-cards button[data-controller="opponent"][data-choosable="true"]')
              .filter({ hasText: LILIANA });
            await expect(target).not.toHaveCount(0, { timeout: 10_000 });
            await realClick(page, target.first());
            await expect(
              page
                .locator('.bf-cards button[data-controller="viewer"][data-attacking="true"]')
                .filter({ hasText: THRASTA }),
            ).not.toHaveCount(0, { timeout: 10_000 });
            attacking = true;
            combats.push({
              blocked: combats.length === 0,
              lifeBefore: await lifeOf(guest, "viewer"),
              stops: 0,
            });
          }
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          const current = combats[combats.length - 1];
          if (
            !isHost &&
            attacking &&
            current?.blocked &&
            (await page.locator(".bf-cards button[data-blocking]").count()) === 0
          ) {
            const bear = page
              .locator('.bf-cards button[data-controller="viewer"][data-choosable="true"]')
              .filter({ hasText: BEARS });
            const attacker = page
              .locator('.bf-cards button[data-controller="opponent"][data-attacking="true"]')
              .filter({ hasText: THRASTA });
            if ((await bear.count()) > 0 && (await attacker.count()) > 0) {
              await realClick(page, bear.first());
              await page.waitForTimeout(200);
              await realClick(page, attacker.first());
              await expect(page.locator(".bf-cards button[data-blocking]")).not.toHaveCount(0, {
                timeout: 10_000,
              });
            }
          }
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        const tray = panel.locator(DAMAGE_KIND);
        if ((await tray.count()) > 0) {
          const current = combats[combats.length - 1]!;
          const values = async () => tray.locator(".gs-win-stepper b").allTextContents();
          if (current.trayFilled !== undefined) {
            // Asked a second time (at damage): recorded, answered as filled in.
            current.stops += 100;
            await clickNow(tray.locator(".gs-win-btn-main:not(:disabled)"));
            continue;
          }
          current.trayFilled = await values();
          const tag = current.blocked ? "blocked" : "unblocked";
          await host.screenshot({ path: join(SHOTS, `p0162-${tag}-window.png`) });
          if (!current.blocked) {
            const walker = tray.locator(".gs-win-damage-one[data-object-id^='card:']").first();
            const player = tray.locator('.gs-win-damage-one[data-object-id="player"]');
            for (
              let i = 0;
              i < 10 &&
              (await player
                .locator(".gs-win-stepper b")
                .textContent(SOON)
                .catch(() => "0")) !== "0";
              i++
            )
              await realClick(page, player.getByRole("button", { name: "One less" }));
            for (let i = 0; i < 10; i++) {
              const more = walker.getByRole("button", { name: "One more" });
              if (await more.isDisabled(SOON).catch(() => true)) break;
              await realClick(page, more);
            }
            await expect(tray.locator(".gs-win-left")).toHaveText("Damage left: 0");
            await host.screenshot({ path: join(SHOTS, "p0162-unblocked-window-changed.png") });
          }
          await realClick(page, tray.getByRole("button", { name: "Done" }));
          await expect(tray).toHaveCount(0, { timeout: 20_000 });
          continue;
        }
        if (!(await isAsked(page))) continue;
        // The stop: "Change split" under Thrasta, the host's page only.
        const split = page.locator(".bf-split");
        if (isHost && attacking && (await split.count()) > 0) {
          atStop = true;
          const current = combats[combats.length - 1]!;
          current.stops += 1;
          expect(await guest.locator(".bf-split").count(), "never on the defender's page").toBe(0);
          if (current.trayFilled === undefined) {
            const tag = current.blocked ? "blocked" : "unblocked";
            await page.screenshot({ path: join(SHOTS, `p0162-${tag}-stop.png`) });
            expect(await realClick(page, split), "Change split can be really clicked").toBe(true);
            await expect(panel.locator(DAMAGE_KIND)).toHaveCount(1, { timeout: 20_000 });
            continue;
          }
          await realClick(page, passButton(page));
          atStop = false;
          continue;
        }
        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          const tap = page.locator(
            '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone="viewer:hand"])',
          );
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, DAMAGE_KIND);
          else if ((await tap.filter({ hasText: /^(Forest|Swamp)/ }).count()) > 0)
            await clickIf(tap.filter({ hasText: /^(Forest|Swamp)/ }), PAYING);
          else if ((await main.count()) > 0) await clickUnlessCombat(main, DAMAGE_KIND);
          else await clickNow(passButton(page));
          continue;
        }
        let pick: Locator | null = null;
        if (
          (await page.locator('button[data-zone="stack"]').count()) === 0 &&
          /main/i.test(await stepOf(page))
        ) {
          const theirs = (name: RegExp) =>
            boardCards(page, "opponent").filter({ hasText: name }).count();
          const mine = (name: RegExp) =>
            boardCards(page, "viewer").filter({ hasText: name }).count();
          if ((await inHand(page, /^(Forest|Swamp)/).count()) > 0)
            pick = inHand(page, /^(Forest|Swamp)/);
          else if (isHost && !cast) {
            // All in one turn, once the guest has Liliana and the Bears and three Forests stand.
            const readyToGo =
              (await theirs(LILIANA)) > 0 &&
              (await theirs(BEARS)) > 0 &&
              (await cardCount(boardCards(page, "viewer").filter({ hasText: /^Forest/ }))) >= 3;
            if (readyToGo && (await inHand(page, /^Ornithopter/).count()) > 0)
              pick = inHand(page, /^Ornithopter/);
            else if (readyToGo && (await inHand(page, THRASTA).count()) > 0)
              pick = inHand(page, THRASTA);
          } else if (!isHost) {
            if ((await mine(LILIANA)) === 0 && (await inHand(page, LILIANA).count()) > 0)
              pick = inHand(page, LILIANA);
            else if (
              combats.length === 0 &&
              (await mine(BEARS)) === 0 &&
              (await inHand(page, BEARS).count()) > 0
            )
              pick = inHand(page, BEARS);
          }
        }
        if (pick && (await pick.count()) > 0) {
          const what =
            (await pick
              .first()
              .textContent(SOON)
              .catch(() => null)) ?? "";
          if ((await realClick(page, pick.first())) && THRASTA.test(what)) cast = true;
        } else await clickNow(passButton(page));
      }
    }

    console.log(`trample-walkers combats: ${JSON.stringify(combats)}`);
    expect(combats.length, "two combats at Liliana").toBe(2);
    const [blocked, unblocked] = combats as [(typeof combats)[number], (typeof combats)[number]];
    // 1. Blocked: the window holds the Bears, Liliana, the guest: 2 / 3 / 2; asked once.
    expect(blocked.trayFilled, "the Bears 2, Liliana 3, the guest 2").toEqual(["2", "3", "2"]);
    expect(blocked.stops, "asked once: no damage window again at damage").toBeLessThan(100);
    expect(blocked.lifeAfter, "the usual split: two past Liliana").toBe(blocked.lifeBefore - 2);
    // 2. Unblocked: Change split there, filled in 3 / 4, all seven moved onto Liliana.
    expect(unblocked.trayFilled, "Liliana 3, the guest 4").toEqual(["3", "4"]);
    expect(unblocked.stops, "asked once").toBeLessThan(100);
    expect(unblocked.lifeAfter, "all on Liliana: the guest's life is unchanged").toBe(
      unblocked.lifeBefore,
    );
    // Spec 0172 (Decision 30): who and the card on the WHO line, the sentence without the name.
    expect(unblocked.told).toMatch(/\S+ · Thrasta, Tempest's Roar/);
    expect(unblocked.told).toContain("Put all seven on your Liliana of the Veil");
    expect(unblocked.told).toContain("none trampled over.");
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
