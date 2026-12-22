// Spec 0177 (Decision 39) -- attackers stay private until sent, in a REAL
// game on the real server and worker (TEST-003, TEST-012): nothing faked.
//
// The host casts a Llanowar Elves, and on its next turn REALLY clicks it
// and then the guest's life: the page sends the attack to the game, which
// asks again ("anyone else?") -- the attack is chosen, not yet sent. At
// that moment the guest's socket is read: it HAS received the board since
// the host's attacker answer (the proof it is being sent boards while the
// host chooses), and in every one of those boards the Elves is not
// attacking and no attack is listed; the guest's page shows no attacking
// mark, no gem and no ring of selection on it. The host's own page shows
// its Elves attacking. Then the host presses Attack (the act button): the
// guest's board shows the Elves attacking.
//
// Uses the trample deck (protocol/fixtures/trample-deck), dealt (spec 0098).

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickIf,
  clickNow,
  discardIfAsked,
  matchPanel,
  passButton,
  PAYING,
  realClick,
  sharedDeck,
  startAMatch,
  SOON,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { WholeBoards } from "../src/delta";
import { kindOf } from "./game-kit";

test.describe.configure({ timeout: 900_000 });

type Frame = Record<string, unknown>;
const pkg = join(process.cwd(), "..", "Test Deck", "trample-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0177");
const ELVES = /^Llanowar Elves/;

/** Every whole board a page's socket received, in order, and every answer it sent. */
function recorder(page: Page) {
  const r = { boards: [] as Frame[], answers: [] as string[] };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws: WebSocketRoute) => {
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m === "string" && /"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          const full = whole.take(m);
          r.boards.push((JSON.parse(full) as { state: Frame }).state);
          ws.send(full);
          return;
        }
        ws.send(m);
      });
      ws.onMessage((m) => {
        if (typeof m === "string" && m.includes('"DECISION_RESPONSE"')) {
          const id = (JSON.parse(m) as { actionId?: string | null }).actionId;
          if (id) r.answers.push(id);
        }
        server.send(m);
      });
    })
    .then(() => r);
}

/** Does this board show [id] attacking: its flag, or a listed attack? */
function attacking(board: Frame, id: string): boolean {
  const card = ((board["battlefield"] as Frame[] | undefined) ?? []).find((c) => c["id"] === id);
  const combat = board["combat"] as { attackers?: { id: string }[] } | null | undefined;
  return !!card?.["attacking"] || !!combat?.attackers?.some((a) => a.id === id);
}

test("0177: the attacker chosen and not yet sent is not on the other player's board", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no trample deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const h = await recorder(host);
  const g = await recorder(guest);

  try {
    const deck = await sharedDeck(host, guest, pkg);
    const forests = (n: number) => Array.from({ length: n }, () => "Forest");
    await startAMatch(host, guest, deck, {
      deal: {
        host: { hand: ["Forest", "Llanowar Elves", ...forests(5)], top: forests(10) },
        guest: { hand: forests(7), top: forests(10) },
      },
    });

    let cast = false;
    let proven: {
      elf: string;
      boardsWhileChoosing: number;
      shownWhileChoosing: number;
      hostSees: boolean;
      seenAfter?: boolean;
    } | null = null;
    const watch = driveGame([host, guest], {
      budgetMs: 720_000,
      stepMs: 90_000,
      seen: () => ({ cast, proven }),
    });
    const inHand = (page: Page, name: RegExp) =>
      page
        .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
        .filter({ hasText: name });

    while (!proven?.seenAfter && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        await page.mouse.move(0, 0);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;
        const close = page.locator(".gs-reveal .gs-reveal-close");
        if ((await close.count()) > 0) {
          await clickNow(close);
          continue;
        }
        const kind = await kindOf(page);
        if (kind === "declareAttackers") {
          const elf = page
            .locator('.bf-cards button[data-controller="viewer"][data-choosable="true"]')
            .filter({ hasText: ELVES });
          if (isHost && !proven && (await elf.count()) > 0) {
            const id = (await elf.first().getAttribute("data-object-id")) ?? "";
            const theirs = guest.locator(`.bf-cards button[data-object-id="${id}"]`);
            // Spec 0260 item 5 (C-19): where the guest sees it standing before the host chooses.
            const resting = await theirs.boundingBox();
            // REAL clicks: the Elves, then the guest's life -- the attack is sent to the game.
            await realClick(page, elf.first());
            const life = page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
            await expect(life).toBeVisible({ timeout: 5_000 });
            const before = g.boards.length;
            const answered = h.answers.length;
            await realClick(page, life);
            await expect
              .poll(() => h.answers.slice(answered).some((a) => a === `attacker:${id}`), {
                timeout: 10_000,
                message: "the attack was sent to the game",
              })
              .toBe(true);
            // The game asks again (anyone else?): the host's own board shows the Elves attacking.
            await expect(
              page.locator(`.bf-cards button[data-object-id="${id}"][data-attacking="true"]`),
            ).toHaveCount(1, { timeout: 10_000 });
            await expect(panel.locator("button.gs-act-combat:not([disabled])")).toBeVisible({
              timeout: 10_000,
            });
            // The guest HAS been sent boards since -- and none shows the attack.
            await expect
              .poll(() => g.boards.length - before, {
                timeout: 10_000,
                message: "the guest receives the board while the host chooses",
              })
              .toBeGreaterThan(0);
            const since = g.boards.slice(before);
            proven = {
              elf: id,
              boardsWhileChoosing: since.length,
              shownWhileChoosing: since.filter((b) => attacking(b, id)).length,
              hostSees: true,
            };
            await expect(theirs).toHaveCount(1);
            // What the guest sees: the Elves has not stepped forward.
            const now = await theirs.boundingBox();
            expect(resting, "the guest's page draws the Elves").not.toBeNull();
            expect(
              Math.abs(now!.y - resting!.y),
              "the Elves stepped forward on the guest's page",
            ).toBeLessThan(2);
            await expect(theirs).not.toHaveAttribute("data-attacking", "true");
            await expect(theirs).not.toHaveClass(/bf-marked|bf-gem-chosen/);
            await expect(guest.locator(".bf-gem")).toHaveCount(0);
            await guest.waitForTimeout(400);
            await guest.screenshot({ path: join(SHOTS, "6a-guest-while-host-chooses.png") });
            await host.screenshot({ path: join(SHOTS, "6b-host-attack-chosen-not-sent.png") });
            // Sent: Attack.
            await realClick(page, panel.locator("button.gs-act-combat:not([disabled])"));
            await expect(theirs).toHaveAttribute("data-attacking", "true", { timeout: 20_000 });
            await expect
              .poll(async () => Math.abs((await theirs.boundingBox())!.y - resting!.y), {
                timeout: 10_000,
                message: "once sent, the Elves steps forward on the guest's page",
              })
              .toBeGreaterThan(4);
            await guest.waitForTimeout(400);
            await guest.screenshot({ path: join(SHOTS, "6c-guest-after-attack-sent.png") });
            proven.seenAfter = true;
            break;
          }
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        if (kind === "declareBlockers") {
          await clickNow(panel.locator("button.gs-act-combat:not([disabled])"));
          continue;
        }
        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          // Paying for the Elves: a Forest.
          const tap = page.locator(
            '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone="viewer:hand"])',
          );
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickNow(listed);
          else if ((await tap.filter({ hasText: /^Forest/ }).count()) > 0)
            await clickIf(tap.filter({ hasText: /^Forest/ }), PAYING);
          else if ((await main.count()) > 0) await clickNow(main);
          else await clickNow(passButton(page));
          continue;
        }
        const step = (
          (await page
            .locator(".gs-steps")
            .getAttribute("data-step", SOON)
            .catch(() => null)) ?? ""
        ).trim();
        let pick = null;
        if (/main/i.test(step) && (await page.locator('button[data-zone="stack"]').count()) === 0) {
          if ((await inHand(page, /^Forest/).count()) > 0) pick = inHand(page, /^Forest/);
          else if (isHost && !cast && (await inHand(page, ELVES).count()) > 0)
            pick = inHand(page, ELVES);
        }
        if (pick && (await pick.count()) > 0) {
          const what =
            (await pick
              .first()
              .textContent(SOON)
              .catch(() => null)) ?? "";
          if ((await realClick(page, pick.first())) && ELVES.test(what)) cast = true;
        } else await clickNow(passButton(page));
      }
      await host.waitForTimeout(100);
    }

    console.log(`private attack: ${JSON.stringify(proven)}`);
    expect(proven, "the host attacked with its Elves").not.toBeNull();
    expect(
      proven!.boardsWhileChoosing,
      "boards sent to the guest while the host chose",
    ).toBeGreaterThan(0);
    expect(proven!.shownWhileChoosing, "none of them showed the attack").toBe(0);
    expect(proven!.seenAfter, "once sent, the guest sees it").toBe(true);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
