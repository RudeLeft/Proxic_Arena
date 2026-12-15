// Take back one land tapped for mana, in a real game -- spec 0183
// (F-0183-A..E), AGENTS TEST-012. Phase 12 Decision 54, and two fixes.
//
// Dealt (spec 0098): the host holds Mountains and Abrade; the guest Islands,
// a Mountain and Raging Goblin (the deck of spec 0174's real-click game).
//
// 1. The guest plays Raging Goblin. The host REALLY clicks Abrade. With no
//    artifact anywhere only its damage mode is legal: the "Choose one"
//    window shows it as a button (fix a), and the act button's Cancel shows
//    its whole sentence, nothing cut off (fix b).
// 2. The host clicks that mode button and REALLY clicks the Goblin.
// 3. Paying {1}{R}: the host REALLY clicks a Mountain; it wears the TAP sign
//    and lights a symbol. The host REALLY clicks it again: it untaps and the
//    symbol goes dark (the symbols count back down). The Cancel's 0176
//    sentence ("What you tapped untaps...") is whole while a land is tapped.
// 4. The host pays with two Mountains: the Goblin dies.
// Spec 0210: no Mountain paying mana ever wears a numbered gem -- counted at
// once after every payment click, and once Abrade has resolved.
//
// Every wait is on a state, never an animation's length. The deck is
// protocol/fixtures/stack-hand-off-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/stack-hand-off-deck.zip" protocol/fixtures/stack-hand-off-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  boardCards,
  cardCount,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
  TARGETING,
  watchGame,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "stack-hand-off-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });
const choosableOn = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  onBoard(page, side, name).and(page.locator('[data-choosable="true"]'));
const untapped = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  cardCount(
    boardCards(page, side).and(page.locator('[data-tapped="false"]')).filter({ hasText: name }),
  );
const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => "")) ?? ""
  ).trim();
const stackCount = (page: Page) => page.locator('button[data-zone="stack"]').count();
const priorityHere = async (page: Page) =>
  (await matchPanel(page)
    .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
    .count()) > 0;
/** Once the page is still: the card back in the hand, the big card gone. */
const still = (page: Page) =>
  page
    .waitForFunction(
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
      undefined,
      { timeout: 4_000 },
    )
    .catch(() => undefined);

/** The act button's Cancel: its sentence, whether any of it is cut off, and what it overlaps. */
const cancelFit = (page: Page) =>
  matchPanel(page)
    .locator("button.gs-act-cancel")
    .first()
    .evaluate((button) => {
      const sub = button.querySelector<HTMLElement>(".gs-act-sub");
      const word = button.querySelector<HTMLElement>(".gs-act-word");
      const box = button.getBoundingClientRect();
      const overlaps = [...document.querySelectorAll<HTMLElement>(".gs-steps, .gs-tray, .gs-plate")]
        .filter((e) => !button.contains(e) && !e.contains(button))
        .map((e) => e.getBoundingClientRect())
        .filter(
          (r) =>
            r.width > 0 &&
            r.top < box.bottom - 1 &&
            r.bottom > box.top + 1 &&
            r.left < box.right &&
            r.right > box.left,
        ).length;
      return {
        sub: (sub?.textContent ?? "").trim(),
        subCut: sub ? sub.scrollHeight > sub.clientHeight + 1 : true,
        word: (word?.textContent ?? "").trim(),
        wordCut: word ? word.scrollHeight > word.clientHeight + 1 : true,
        top: Math.round(box.top),
        bottom: Math.round(box.bottom),
        height: Math.round(box.height),
        overlaps,
      };
    });
const paidPips = (page: Page) => page.locator(".gs-cast-cost .gs-cast-pip-paid").count();
const cardById = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
/** Spec 0210 -- the host's cards wearing a numbered gem. */
const gemsOnMine = (page: Page) =>
  page.locator('button.bf-card[data-controller="viewer"][data-gem]').count();

test("take back one Mountain tapped for Abrade; every mode a button; Cancel says it all", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no stack hand-off deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  type Fit = Awaited<ReturnType<typeof cancelFit>>;
  const st = {
    clicked: false,
    modes: null as null | { buttons: string[]; fit: Fit },
    modePicked: false,
    aimed: false,
    wrong: null as null | string,
    tapped: null as null | { sign: string | null; pips: number; fit: Fit },
    back: null as null | { tapped: string | null; sign: string | null; pips: number },
    gems: 0,
    done: false,
  };
  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Mountain", "Mountain", "Abrade", "Mountain", "Mountain", "Mountain", "Mountain"],
          top: of("Mountain", 10),
        },
        guest: {
          hand: ["Mountain", "Island", "Raging Goblin", "Island", "Island", "Island", "Island"],
          top: of("Island", 10),
        },
      },
    });

    const deadline = Date.now() + 800_000;
    const watch = watchGame([host, guest], () => st);

    while (!st.done && Date.now() < deadline) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // --- Abrade's "Choose one": one legal mode, a button (fix a); the whole Cancel (fix b).
        const modes = panel.locator('.gs-win[data-kind="chooseModeForAbility"]');
        if (isHost && (await modes.count()) > 0) {
          const listed = modes.locator("li button");
          await expect(panel.locator("button.gs-act-cancel")).toHaveCount(1, { timeout: 10_000 });
          await still(host);
          if (!st.modes) {
            st.modes = {
              buttons: (await listed.allTextContents()).map((t) => t.trim()),
              fit: await cancelFit(host),
            };
            await host.screenshot({
              path: join(SHOTS, "0183-1-one-mode-a-button-whole-cancel.png"),
            });
          }
          const mode = listed.filter({ hasText: /damage/i });
          if ((await mode.count()) > 0 && (await realClick(host, mode.first())))
            st.modePicked = true;
          else await host.waitForTimeout(200);
          continue;
        }

        // --- the target: a real click on the Goblin.
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if (isHost && (await targeting.count()) > 0) {
          const pick = choosableOn(host, "opponent", /Raging Goblin/);
          if ((await pick.count()) > 0 && (await realClick(host, pick.first()))) st.aimed = true;
          else await host.waitForTimeout(200);
          continue;
        }

        // --- paying: a wrong Mountain, taken back, then two Mountains.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const land = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            )
            .filter({ hasText: /^Mountain/ });
          if (isHost && st.aimed && !st.wrong && (await land.count()) > 0) {
            const id = await land.first().getAttribute("data-object-id");
            if (id && (await realClickIf(host, land.first(), PAYING))) {
              st.wrong = id;
              const wrong = cardById(host, id);
              await expect(wrong).toHaveAttribute("data-pay-picked", "TAP", { timeout: 15_000 });
              st.gems = Math.max(st.gems, await gemsOnMine(host));
              await still(host);
              st.tapped = {
                sign: await wrong.getAttribute("data-pay-picked"),
                pips: await paidPips(host),
                fit: await cancelFit(host),
              };
              await host.screenshot({ path: join(SHOTS, "0183-2-wrong-mountain-tapped.png") });
              await guest.screenshot({ path: join(SHOTS, "0183-2-guest-sees-it-paid.png") });
              // The take-back: a real click on the same Mountain.
              await realClick(host, wrong);
              await expect(wrong).toHaveAttribute("data-tapped", "false", { timeout: 15_000 });
              await expect.poll(() => paidPips(host), { timeout: 15_000 }).toBe(0);
              await still(host);
              st.back = {
                tapped: await wrong.getAttribute("data-tapped"),
                sign: await wrong.getAttribute("data-pay-picked"),
                pips: await paidPips(host),
              };
              await host.screenshot({ path: join(SHOTS, "0183-3-mountain-taken-back.png") });
              await guest.screenshot({ path: join(SHOTS, "0183-3-guest-sees-it-back.png") });
            }
            continue;
          }
          if ((await land.count()) > 0) {
            if ((await realClickIf(page, land.first(), PAYING)) && isHost)
              st.gems = Math.max(st.gems, await gemsOnMine(host));
            continue;
          }
        }

        // --- the end: Abrade resolved, the Goblin gone.
        if (st.back && (await stackCount(host)) === 0) {
          if ((await onBoard(host, "opponent", /Raging Goblin/).count()) === 0) {
            st.gems = Math.max(st.gems, await gemsOnMine(host));
            await still(host);
            await host.screenshot({ path: join(SHOTS, "0183-4-abrade-resolved.png") });
            st.done = true;
            break;
          }
        }

        if (await answerCardTray(page)) continue;
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          const unread = isHost ? undefined : TARGETING;
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, unread);
          else if ((await main.count()) > 0) await clickUnlessCombat(main, unread);
          else if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }

        const main = /Main/.test(await stepOf(page));
        const empty = (await stackCount(page)) === 0;
        let pick = null as null | ReturnType<typeof lit>;
        if (main && empty && isHost) {
          const goblin = (await onBoard(host, "opponent", /Raging Goblin/).count()) > 0;
          const land = lit(page, /Mountain/);
          if ((await land.count()) > 0) pick = land;
          else if (
            goblin &&
            !st.clicked &&
            (await untapped(host, "viewer", /^Mountain/)) >= 3 &&
            (await lit(page, /Abrade/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Abrade/))) st.clicked = true;
            continue;
          }
        }
        if (main && empty && !isHost) {
          const mountains = await cardCount(onBoard(page, "viewer", /^Mountain/));
          const land = lit(page, mountains === 0 ? /Mountain/ : /Island/);
          if ((await land.count()) > 0) pick = land;
          else if ((await lit(page, /Raging Goblin/).count()) > 0)
            pick = lit(page, /Raging Goblin/);
        }
        if (pick && (await pick.count()) > 0) await realClick(page, pick.first());
        else await clickNow(passButton(page));
      }
    }

    // 1. One legal mode, a button; the whole Cancel sentence on the act button.
    expect(st.modes, "Abrade asked Choose one").not.toBeNull();
    expect(st.modes!.buttons.length, "the one legal mode is a button").toBe(1);
    expect(st.modes!.buttons[0]).toMatch(/damage/i);
    expect(st.modes!.fit.sub).toBe("It goes back to your hand. Nothing is spent. (Esc)");
    expect(st.modes!.fit.subCut, "no word of the sentence cut off").toBe(false);
    expect(st.modes!.fit.wordCut, "Cancel Abrade whole").toBe(false);
    expect(st.modes!.fit.overlaps, "the grown button covers nothing").toBe(0);
    // 2-3. The wrong Mountain: TAP, a symbol lit; taken back: untapped, the symbol dark.
    expect(st.tapped, "a Mountain was tapped for Abrade").not.toBeNull();
    expect(st.tapped!.sign).toBe("TAP");
    expect(st.tapped!.pips, "its mana lit a symbol").toBe(1);
    expect(st.tapped!.fit.subCut, "the 0176 sentence whole").toBe(false);
    expect(st.tapped!.fit.overlaps).toBe(0);
    expect(st.back, "the Mountain was taken back").not.toBeNull();
    expect(st.back!.tapped).toBe("false");
    expect(st.back!.sign, "no TAP sign once taken back").toBeNull();
    expect(st.back!.pips, "the symbols count back down").toBe(0);
    // 4. Paid again: the Goblin dies.
    expect(st.done, "Abrade resolved: the Goblin is gone").toBe(true);
    // Spec 0210: no numbered gem on a Mountain paying mana, during or after.
    expect(st.gems, "no gem on the host's lands paying mana").toBe(0);
  } finally {
    console.log(`0183 game: ${JSON.stringify(st)}`);
    await host.screenshot({ path: join(SHOTS, "0183-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0183-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
