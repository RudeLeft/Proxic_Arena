// Faults once found on the game screen, checked in one real game (AGENTS
// TEST-011 and TEST-012). Every act on the game is a real click or key.
//
//   G1   Ponder's order, one Done for several questions: the connection goes
//        as the second answer is sent. The question comes back, is
//        answered again, and no question is answered twice at the server.
//   G2   the 2 cards known on top of the library are shown whole.
//   G13  Bribery: the window says whose library is searched.
//   G12  Fact or Fiction: the window says the card's own words.
//   G3   Invasion of Zendikar, cast by the host: the host attacks it by
//        clicking a creature, then it.
//   G4   the guest is gone and the away window is up over the host's own
//        question: Enter ends nothing.
//
// The deck is protocol/fixtures/gate9-screen-deck; CI builds it; locally:
//
//   node ci/tests/ci-decks.mjs --only gate9-screen-deck.zip

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  boardCards,
  cardsAtRest,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  isAsked,
  matchPanel,
  passButton,
  pointAt,
  PAYING,
  realClick,
  sharedDeck,
  SOON,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import {
  deckZip,
  kindOf,
  lit,
  onBoard,
  priorityHere,
  shooter,
  stackCount,
  stepOf,
  still,
} from "./game-kit";

test.describe.configure({ timeout: 1_200_000 });

const pkg = deckZip("gate9-screen-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const SIEGE = /^Invasion of Zendikar/;
const BEARS = /^Grizzly Bears/;
const TRAY = ".gs-win.gs-tray";

/** The host's line: what it answered, what the server asked, and a cut on demand. */
type Wire = {
  /** Cut the connection instead of passing on the answer after the next one. */
  cutAfterNext: boolean;
  /** The question whose answer was lost, and whether it was asked again. */
  lost: number | null;
  askedAgain: boolean;
  /** Each answer that reached the server, by question. */
  reached: number[];
  refused: number;
};

async function hostLine(page: Page): Promise<Wire> {
  const wire: Wire = {
    cutAfterNext: false,
    lost: null,
    askedAgain: false,
    reached: [],
    refused: 0,
  };
  let passed = 0;
  await page.routeWebSocket("**/ws/matches/**", (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m === "string") {
        if (m.includes('"DECISION_REFUSED"')) wire.refused += 1;
        if (m.includes('"DECISION_REQUEST"') && wire.lost !== null)
          wire.askedAgain ||= (JSON.parse(m) as { decisionId: number }).decisionId === wire.lost;
        // As match-away.spec.ts: one minute to the away window, not ten.
        if (m.includes('"MATCH_PAUSED"')) {
          const paused = JSON.parse(m) as { since: number };
          ws.send(JSON.stringify({ ...paused, awayAt: paused.since + 60_000 }));
          return;
        }
        if (m.includes('"MATCH_HELLO"')) {
          ws.send(JSON.stringify({ ...(JSON.parse(m) as object), awayMinutes: 1 }));
          return;
        }
      }
      ws.send(m);
    });
    ws.onMessage((m) => {
      if (typeof m === "string" && m.includes('"DECISION_RESPONSE"')) {
        const { decisionId } = JSON.parse(m) as { decisionId: number };
        if (wire.cutAfterNext && (passed += 1) === 2) {
          wire.cutAfterNext = false;
          wire.lost = decisionId;
          void server.close();
          void ws.close({ code: 4001, reason: "the line went" });
          return;
        }
        wire.reached.push(decisionId);
      }
      server.send(m);
    });
  });
  return wire;
}

test("gate 9: a lost answer is asked again, known cards are whole, your own Siege is attacked, Enter ends nothing", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no gate 9 screen deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const wire = await hostLine(host);
  const snap = shooter(SHOTS, { prefix: "0239-" });
  const seen: Record<string, unknown> = {};

  try {
    const deck = await sharedDeck(host, guest, pkg);
    const n = (name: string, many: number) => Array.from({ length: many }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Ponder",
            "Ponder",
            "Bribery",
            "Invasion of Zendikar",
            "Fact or Fiction",
            "Forest",
            "Island",
          ],
          top: ["Island", "Forest", "Island", "Forest", "Island", "Forest"],
          battlefield: [...n("Island", 6), ...n("Forest", 5), "Grizzly Bears"],
        },
        guest: { hand: n("Forest", 7), top: n("Forest", 10) },
      },
    });

    const panel = matchPanel(host);
    const watch = driveGame([host, guest], {
      budgetMs: 1_000_000,
      stepMs: 240_000,
      seen: () => JSON.stringify(seen),
    });
    let away = false;
    while (!away && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        await page.mouse.move(0, 0);
        if (await discardIfAsked(page)) continue;
        const close = page.locator(".gs-reveal .gs-reveal-close");
        if ((await close.count()) > 0) {
          await clickNow(close);
          continue;
        }
        const tray = matchPanel(page).locator(TRAY).first();
        const kind =
          (await tray.count()) > 0
            ? ((await tray.getAttribute("data-kind", SOON).catch(() => null)) ?? "")
            : await kindOf(page);
        const tiles = tray.locator("button.gs-win-tile:not(:disabled)");

        // A list of words in the same window (which of the Siege's effects applies first).
        const rows = tray.locator("li button.gs-option");
        if ((await rows.count()) > 0) {
          await realClick(page, rows.first());
          continue;
        }
        if (isHost && (await tray.count()) > 0) {
          const title = (await tray.locator(".gs-win-title").first().textContent()) ?? "";
          const said = (await tray.textContent()) ?? "";
          // Ponder's order: one Done, several answers.
          if (kind === "orderMoveToZoneList" || kind.startsWith("arrangeFor")) {
            if (seen["G1"] && seen["G3"]) {
              // G4: the last Ponder. The guest goes; Enter at the away window.
              await guestContext.close();
              // The pause's window first, then this one in its place.
              const gone = host.locator(".gs-away-win");
              await expect(
                gone.getByRole("button", { name: "End the game. You win." }),
              ).toBeVisible({ timeout: 150_000 });
              await host.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
              await host.keyboard.press("Enter");
              await host.waitForTimeout(1_500);
              await snap(host, "g4-enter-at-the-away-window");
              await expect(gone, "Enter pressed nothing").toBeVisible();
              await expect(host.locator(".gs-over")).toHaveCount(0);
              seen["G4"] = true;
              away = true;
              break;
            }
            const many = await tiles.count();
            for (let i = 0; i < many; i++) await realClick(host, tiles.nth(i));
            if (!seen["G1"]) {
              await snap(host, "g1-before-the-drop");
              wire.cutAfterNext = true;
              await realClick(host, tray.getByRole("button", { name: "Done" }));
              await expect.poll(() => wire.lost, { timeout: 10_000 }).not.toBeNull();
              await expect.poll(() => wire.askedAgain, { timeout: 30_000 }).toBe(true);
              // The question is on screen again, and its cards can be chosen.
              await expect(tiles.first(), "the question is back").toBeVisible({ timeout: 20_000 });
              await snap(host, "g1-asked-again");
              seen["G1"] = `question ${wire.lost} asked again`;
              continue;
            }
            await realClick(host, tray.getByRole("button", { name: "Done" }));
            continue;
          }
          if (
            /library/i.test(title) &&
            (await tray.locator(".gs-win-from").textContent())?.includes("Bribery")
          ) {
            await snap(host, "g13-bribery");
            seen["G13"] = title.trim();
            await realClick(host, tiles.first());
            const done = tray.getByRole("button", { name: "Done" });
            if ((await done.count()) > 0) await clickNow(done);
            continue;
          }
          if (kind === "chooseCardsPile") {
            await snap(host, "g12-choose-a-pile");
            seen["G12"] = said;
            await realClick(host, tray.getByRole("button", { name: "Choose This Pile" }).first());
            continue;
          }
          // Done first, and only cards not picked yet: a second click takes a card back.
          const unpicked = tray.locator("button.gs-win-tile:not(:disabled, .gs-win-tile-picked)");
          const done = tray.getByRole("button", { name: "Done" });
          if ((await done.count()) > 0) await clickNow(done);
          else if ((await unpicked.count()) > 0) await realClick(host, unpicked.first());
          continue;
        }
        if (!isHost && (await tray.count()) > 0) {
          const title = (await tray.locator(".gs-win-title").first().textContent()) ?? "";
          if (title === "Split These Into 2 Piles") {
            await page.screenshot({ path: join(SHOTS, "0239-g12-split.png") });
            seen["split"] = (await tray.textContent()) ?? "";
            await realClick(page, tiles.first());
          }
          await clickNow(tray.getByRole("button", { name: "Done" }));
          continue;
        }

        if (kind === "declareAttackers") {
          const siege = onBoard(host, "viewer", SIEGE);
          const bears = page
            .locator('.bf-cards button[data-controller="viewer"][data-choosable="true"]')
            .filter({ hasText: BEARS });
          if (isHost && !seen["G3"] && (await siege.count()) > 0 && (await bears.count()) > 0) {
            // What the card shows: its defense counters among its words.
            const defense = () => siege.first().textContent();
            const before = await defense();
            await realClick(host, bears.first());
            await expect(siege.first(), "your own Siege can be attacked: it glows").toHaveAttribute(
              "data-choosable",
              "true",
              { timeout: 10_000 },
            );
            await snap(host, "g3-your-own-siege-glows");
            await realClick(host, siege.first());
            await expect(
              page
                .locator('.bf-cards button[data-controller="viewer"][data-attacking="true"]')
                .filter({ hasText: BEARS }),
            ).not.toHaveCount(0, { timeout: 10_000 });
            await snap(host, "g3-attacking-it");
            await realClick(host, panel.locator("button.gs-act-combat:not([disabled])"));
            seen["attacking"] = before;
            continue;
          }
          await clickNow(matchPanel(page).locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          await clickNow(matchPanel(page).locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (seen["attacking"] && !seen["G3"]) {
          const now = await onBoard(host, "viewer", SIEGE).first().textContent();
          if (now !== seen["attacking"]) {
            await cardsAtRest(host);
            await snap(host, "g3-hit");
            seen["G3"] = [seen["attacking"], now];
          }
        }
        if (!(await isAsked(page))) continue;

        if (!(await priorityHere(page))) {
          const question = matchPanel(page);
          const listed = question.locator(".gs-question li button, .gs-win li button");
          const main = question.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          const them = question.locator(".gs-seat-opponent .gs-life.gs-choosable");
          const lands = page
            .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
            .filter({ hasText: /^(Forest|Island)/ });
          if ((await them.count()) > 0) await realClick(page, them.first());
          else if ((await listed.count()) > 0) await clickUnlessCombat(listed, TRAY);
          else if ((await main.count()) > 0) await clickUnlessCombat(main, TRAY);
          else if ((await lands.count()) > 0) await clickIf(lands, PAYING);
          else await clickNow(passButton(page));
          continue;
        }

        const main = isHost && /main/i.test(await stepOf(page)) && (await stackCount(page)) === 0;
        if (main && seen["G1"] && !seen["G2"]) {
          const known = host.locator(".gs-known-card");
          await still(host);
          await pointAt(host, host.locator('[data-zone-tile="viewer:library"]'), 8);
          await expect(known).toHaveCount(2, { timeout: 5_000 });
          await host.waitForTimeout(400);
          // Whole: nothing around a card cuts any of it off.
          const cut = await known.evaluateAll((cards) =>
            cards.map((card) => {
              const box = card.getBoundingClientRect();
              let most = 0;
              for (let up = card.parentElement; up; up = up.parentElement) {
                if (getComputedStyle(up).overflow === "visible") continue;
                const edge = up.getBoundingClientRect();
                most = Math.max(
                  most,
                  edge.left - box.left,
                  edge.top - box.top,
                  box.right - edge.right,
                  box.bottom - edge.bottom,
                );
              }
              return Math.round(most);
            }),
          );
          await snap(host, "g2-known-cards");
          expect(cut, "pixels of each known card cut off").toEqual([0, 0]);
          await expect(host.locator(".gs-control-note"), "no note over them").toHaveCount(0);
          seen["G2"] = "2 cards, none of either cut off";
          continue;
        }
        if (main) {
          const next = !seen["G1"]
            ? /^Ponder/
            : !seen["G13"]
              ? /^Bribery/
              : !seen["G12"]
                ? /^Fact or Fiction/
                : !seen["G3"]
                  ? SIEGE
                  : /^Ponder/;
          const land = lit(page, /^(Forest|Island)/);
          if ((await land.count()) > 0) {
            await realClick(page, land.first());
            continue;
          }
          const spell = lit(page, next);
          const siegeUp = (await boardCards(host, "viewer").filter({ hasText: SIEGE }).count()) > 0;
          if ((await spell.count()) > 0 && !(next === SIEGE && siegeUp)) {
            await realClick(page, spell.first());
            continue;
          }
        }
        await clickNow(passButton(page));
      }
    }

    console.log(`gate9-screen: ${JSON.stringify(seen)}`);
    expect(Object.keys(seen).sort()).toEqual(
      expect.arrayContaining(["G1", "G12", "G13", "G2", "G3", "G4"]),
    );
    expect(seen["G13"], "whose library: never yours").toMatch(/^Search .+'s library/i);
    expect(seen["G12"]).toContain("opponent separates those cards into two piles");
    expect(wire.reached.length, "no question was answered twice at the server").toBe(
      new Set(wire.reached).size,
    );
    expect(wire.refused, "and none was refused").toBe(0);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await guestContext.close().catch(() => undefined);
    await host.context().close();
  }
});
