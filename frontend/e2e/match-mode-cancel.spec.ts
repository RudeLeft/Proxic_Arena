// Cancel at a spell's mode step, in a real game -- spec 0180 (F-0180-B),
// AGENTS TEST-012. Phase 12 Decisions 54 and 55: no engine change.
//
// Dealt (spec 0098): the host holds Mountains and Abrade; the guest Islands,
// a Mountain and Raging Goblin (the deck of spec 0174's real-click game).
//
// 1. The guest plays Raging Goblin. The host REALLY clicks Abrade: its
//    "Choose one" is asked, and the act button reads "Cancel / Back to your
//    hand (Esc)", its note "Cancel Abrade" with "It goes back to your hand.
//    Nothing is spent." (spec 0255); no Pass beside it.
// 2. The host REALLY clicks that Cancel. Abrade is back in the hand and lit
//    (still castable), no Mountain is tapped, the stack is empty and the
//    Goblin is still there.
// 3. The host REALLY clicks Abrade again, picks the damage mode, the Goblin
//    and two Mountains: the Goblin dies (the Cancel left the game whole).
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
  cardCount,
  choices,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  MODES,
  passButton,
  passCombat,
  PAYING,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
  TARGETING,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import {
  choosableOn,
  lit,
  onBoard,
  priorityHere,
  stackCount,
  stepOf,
  still,
  untapped,
} from "./game-kit";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "stack-hand-off-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

/** Hand cards of [name] drawn on the page (not faded out while being cast). */
const drawnInHand = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"]')
    .filter({ hasText: name })
    .evaluateAll(
      (els) =>
        els.filter((e) => Number(getComputedStyle(e.closest(".bf-slot") ?? e).opacity) > 0.05)
          .length,
    );
test("Cancel at Abrade's Choose one: back in the hand, nothing tapped, cast again", async ({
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

  const st = {
    firstClicked: false,
    asked: null as null | {
      word: string;
      title: string;
      sub: string;
      passes: number;
      handAbrade: number;
      mountains: number;
    },
    cancelled: false,
    back: null as null | {
      handAbrade: number;
      lit: number;
      mountains: number;
      stack: number;
      goblin: number;
      question: number;
    },
    secondClicked: false,
    modePicked: false,
    aimed: false,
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

    const watch = driveGame([host, guest], { budgetMs: 800_000, stepMs: 90_000, seen: () => st });

    while (!st.done && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // --- Abrade's "Choose one".
        const modes = panel.locator('.gs-win[data-kind="chooseModeForAbility"]');
        if (isHost && (await modes.count()) > 0) {
          const cancel = panel.locator("button.gs-act-cancel");
          if (!st.cancelled) {
            await expect(cancel).toHaveCount(1, { timeout: 10_000 });
            await still(host, 4_000, 0);
            st.asked = {
              word: ((await cancel.textContent()) ?? "").trim(),
              title: (await cancel.getAttribute("data-hover-note")) ?? "",
              // Spec 0234: the game's own note carries the line, with "(Esc)" after it.
              sub: ((await cancel.getAttribute("data-hover-note-line")) ?? "").replace(
                / \(Esc\)$/,
                "",
              ),
              passes: await panel.locator("button.gs-pass").count(),
              // Drawn in the hand: the big casting card stands for it (spec 0174).
              handAbrade: await drawnInHand(host, /Abrade/),
              mountains: await untapped(host, "viewer", /^Mountain/),
            };
            await host.screenshot({ path: join(SHOTS, "0180-1-abrade-choose-one-cancel.png") });
            if (await realClick(host, cancel)) {
              st.cancelled = true;
              // Back in the hand, the question gone: read the board as it stands.
              await expect.poll(() => lit(host, /Abrade/).count(), { timeout: 15_000 }).toBe(1);
              await expect(modes).toHaveCount(0, { timeout: 10_000 });
              await still(host, 4_000, 0);
              // The card flown back lies over the hand's own until that one has faded in.
              await expect
                .poll(() => drawnInHand(host, /Abrade/), {
                  timeout: 10_000,
                  message: "Abrade is back in the hand",
                })
                .toBe(1);
              st.back = {
                handAbrade: await drawnInHand(host, /Abrade/),
                lit: await lit(host, /Abrade/).count(),
                mountains: await untapped(host, "viewer", /^Mountain/),
                stack: await stackCount(host),
                goblin: await onBoard(host, "opponent", /Raging Goblin/).count(),
                question: await modes.count(),
              };
              await host.screenshot({ path: join(SHOTS, "0180-2-abrade-back-in-hand.png") });
              await guest.screenshot({ path: join(SHOTS, "0180-2-guest-sees-nothing-cast.png") });
            }
            continue;
          }
          // The second cast: the damage mode (one can be chosen: no artifact).
          expect(await cancel.count(), "the second cast's Choose one may cancel too").toBe(1);
          const mode = (await choices(host)).filter({ hasText: /damage/i });
          if ((await mode.count()) > 0) {
            await clickNow(mode.first());
            st.modePicked = true;
          } else await host.waitForTimeout(200);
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

        // --- paying, with real clicks on Mountains.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const land = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            )
            .filter({ hasText: /^Mountain/ });
          if ((await land.count()) > 0) {
            await realClickIf(page, land.first(), PAYING);
            continue;
          }
        }

        // --- the end: Abrade resolved, the Goblin gone.
        if (st.aimed && (await stackCount(host)) === 0) {
          if ((await onBoard(host, "opponent", /Raging Goblin/).count()) === 0) {
            await still(host, 4_000, 0);
            await host.screenshot({ path: join(SHOTS, "0180-3-abrade-cast-again-resolved.png") });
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
          const unread = isHost ? MODES : TARGETING;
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
            (!st.firstClicked || (st.cancelled && !st.secondClicked)) &&
            (await untapped(host, "viewer", /^Mountain/)) >= 2 &&
            (await lit(page, /Abrade/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Abrade/))) {
              if (!st.firstClicked) st.firstClicked = true;
              else st.secondClicked = true;
              // Spec 0249 -- the box comes once the card is at its place.
              await expect(modes).toHaveCount(1, { timeout: 10_000 });
            }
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

    // 1. The question: Cancel with its words, no Pass.
    expect(st.asked, "Abrade asked Choose one").not.toBeNull();
    expect(st.asked!.word).toMatch(/^Cancel\s*Back to your hand \(Esc\)$/i);
    expect(st.asked!.title).toBe("Cancel Abrade");
    expect(st.asked!.sub).toBe("It goes back to your hand. Nothing is spent.");
    expect(st.asked!.passes, "no Pass beside the Cancel").toBe(0);
    expect(st.asked!.handAbrade, "the hand does not draw Abrade while it is cast").toBe(0);
    // 2. After the Cancel: back in the hand, nothing tapped, nothing cast.
    expect(st.back, "the Cancel was clicked").not.toBeNull();
    expect(st.back!.handAbrade, "Abrade is back in the hand").toBe(1);
    expect(st.back!.lit, "and can be cast again").toBe(1);
    expect(st.back!.mountains, "no Mountain tapped").toBe(st.asked!.mountains);
    expect(st.back!.stack, "nothing on the stack").toBe(0);
    expect(st.back!.goblin, "the Goblin untouched").toBe(1);
    expect(st.back!.question, "the question is gone").toBe(0);
    // 3. Cast again: the Goblin dies.
    expect(st.done, "Abrade cast again resolved: the Goblin is gone").toBe(true);
  } finally {
    console.log(`0180 game: ${JSON.stringify(st)}`);
    await host.screenshot({ path: join(SHOTS, "0180-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0180-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
