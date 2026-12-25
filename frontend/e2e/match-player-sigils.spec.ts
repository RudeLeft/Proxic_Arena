// Specs 0185 and 0250 (Phase 12 Standard 6 items 7, 10 and 11; Decisions 50
// D6 and 115) -- what cards do to a player, as rows on their plate, in a real game on the real server, played by
// real clicks (TEST-003):
//
//  - the host begins with Leyline of Sanctity: a "Can't be targeted" row on
//    the host's plate, on both pages; pointing at it (a real mouse move) says what it
//    means, "From Leyline of Sanctity, while it stays.";
//  - the host casts Angel's Grace: "Can't lose", "until end of turn", gone after;
//  - the host casts Teferi's Protection: "Life can't change", which stays through the
//    guest's turn and goes at the host's next turn, "until your next turn" on
//    the host's page and "until RudeLeft's next turn" on the guest's;
//  - a click on a row opens the player's list, with each card and how long.
//
// Dealt (spec 0098): the host holds the Leyline, Angel's Grace, Teferi's
// Protection and Plains; the guest Plains only. The deck is
// protocol/fixtures/player-sigils-deck; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/player-sigils-deck.zip" protocol/fixtures/player-sigils-deck

import { expect, test, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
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
  pointAt,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { lit, priorityHere, stackCount, stepOf } from "./game-kit";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "player-sigils-deck.zip");
const SHOTS = join(process.env.PROXIC_SHOTS ?? "test-results/seen", "0185");

const untappedPlains = (page: Page) =>
  cardCount(
    boardCards(page, "viewer")
      .and(page.locator('[data-tapped="false"]'))
      .filter({ hasText: /^Plains/ }),
  );
/** The host's plate as [page] draws it ("viewer" on the host's own page). */
const hostPlate = (page: Page, host: Page) =>
  page.locator(`.gs-seat-${page === host ? "viewer" : "opponent"}`);
const marksOn = (page: Page, host: Page) =>
  hostPlate(page, host)
    .locator("button.gs-mark[data-mark]")
    .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.mark ?? ""));
const hostsTurn = async (host: Page) =>
  (await host.locator(".gs-seat-viewer.gs-seat-active").count()) > 0;

/** A real mouse move onto a plate row, and the note it opens. */
async function sigilNote(page: Page, host: Page, id: string): Promise<string> {
  const sigil = hostPlate(page, host).locator(`.gs-mark[data-mark="${id}"]`);
  await pointAt(page, sigil);
  const note = page.locator(`.gs-popouts .gs-player-note[data-player-note="${id}"]`);
  await expect(note, `pointing at ${id} opens its note`).toBeVisible({ timeout: 5_000 });
  return ((await note.textContent()) ?? "").replace(/\s+/g, " ");
}
async function away(page: Page) {
  await page.mouse.move(400, 500, { steps: 3 });
}

test("player sigils: the shield, the lock and the heart on the plate, their notes, and the list", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no player-sigils deck package (CI builds it)");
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
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Leyline of Sanctity",
            "Plains",
            "Angel's Grace",
            "Plains",
            "Teferi's Protection",
            "Plains",
            "Plains",
          ],
          top: of("Plains", 12),
        },
        guest: { hand: of("Plains", 7), top: of("Plains", 12) },
      },
    });

    const st = {
      shield: null as null | { host: string; guest: string },
      graceClicked: false,
      lock: null as null | { guest: string; key: string[] },
      lockGone: false,
      teferiClicked: false,
      heart: null as null | { host: string; guest: string },
      heartOnGuestsTurn: false,
      heartGone: false,
    };
    const done = () => st.heartGone && st.lockGone;
    const watch = driveGame([host, guest], { budgetMs: 700_000, stepMs: 90_000, seen: () => st });

    while (!done() && watch.running()) {
      await watch.check();

      // --- what the plates show, read on both pages each round, and
      // whether it was the guest's turn the whole time they were read.
      const guestsTurnBefore = !(await hostsTurn(host));
      const onHost = await marksOn(host, host);
      const onGuest = await marksOn(guest, host);
      const guestsTurn = guestsTurnBefore && !(await hostsTurn(host));
      // The heart on the guest's page on the guest's turn: read in the round
      // it is seen, before the notes below. The host's own turn ends the
      // moment Teferi's Protection resolves (its lands phase out), so the
      // heart is first seen on the guest's turn -- and the guest, its land
      // played, passes on its own ("Nothing to play") well inside the ~3 s
      // the two notes take. Waiting for a later round missed the whole turn
      // (CI, specs 0189/0190: "heartOnGuestsTurn":false, the game to turn 108).
      // No extra screenshot before the notes (the turn is short): the guest's
      // note shot, taken this same round, is saved as shot 5 too.
      let heartShotDue = false;
      if (
        st.teferiClicked &&
        !st.heartOnGuestsTurn &&
        guestsTurn &&
        onGuest.includes("lifeCantChange")
      ) {
        st.heartOnGuestsTurn = true;
        if (st.heart) {
          await guest.screenshot({ path: join(SHOTS, "5-heart-stays-on-guests-turn-guest.png") });
        } else heartShotDue = true;
      }
      if (!st.shield && onHost.includes("target") && onGuest.includes("target")) {
        const guestNote = await sigilNote(guest, host, "target");
        await guest.screenshot({ path: join(SHOTS, "1-leyline-shield-note-guest.png") });
        await away(guest);
        const hostNote = await sigilNote(host, host, "target");
        await host.screenshot({ path: join(SHOTS, "1-leyline-shield-note-host.png") });
        await away(host);
        st.shield = { host: hostNote, guest: guestNote };
        continue;
      }
      if (
        st.graceClicked &&
        !st.lock &&
        onHost.includes("cantLose") &&
        onGuest.includes("cantLose")
      ) {
        const guestNote = await sigilNote(guest, host, "cantLose");
        await guest.screenshot({ path: join(SHOTS, "2-grace-lock-note-guest.png") });
        await away(guest);
        // A click on the row opens the host's list.
        await realClick(host, hostPlate(host, host).locator('.gs-mark[data-mark="cantLose"]'));
        const list = host.locator(".gs-status-list");
        await expect(list, "the row's click opens the list").toBeVisible({ timeout: 5_000 });
        const key = (await list.locator(".gs-status-mark").allTextContents()).map((t) =>
          t.replace(/\s+/g, " "),
        );
        await host.screenshot({ path: join(SHOTS, "3-tray-key-host.png") });
        await host.keyboard.press("Escape");
        st.lock = { guest: guestNote, key };
        continue;
      }
      if (
        st.lock &&
        !st.lockGone &&
        !onHost.includes("cantLose") &&
        !onGuest.includes("cantLose")
      ) {
        st.lockGone = true;
      }
      if (
        st.teferiClicked &&
        !st.heart &&
        onHost.includes("lifeCantChange") &&
        onGuest.includes("lifeCantChange")
      ) {
        const guestNote = await sigilNote(guest, host, "lifeCantChange");
        const shot = await guest.screenshot({ path: join(SHOTS, "4-teferi-heart-note-guest.png") });
        if (heartShotDue)
          writeFileSync(join(SHOTS, "5-heart-stays-on-guests-turn-guest.png"), shot);
        await away(guest);
        const hostNote = await sigilNote(host, host, "lifeCantChange");
        await host.screenshot({ path: join(SHOTS, "4-teferi-heart-note-host.png") });
        await away(host);
        st.heart = { host: hostNote, guest: guestNote };
        continue;
      }
      if (
        st.heart &&
        st.heartOnGuestsTurn &&
        !st.heartGone &&
        (await hostsTurn(host)) &&
        !onHost.includes("lifeCantChange") &&
        !onGuest.includes("lifeCantChange")
      ) {
        st.heartGone = true;
        await host.screenshot({ path: join(SHOTS, "6-heart-gone-host.png") });
        break;
      }

      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;
        // Paying: a real click on a Plains the page lights.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const land = page.locator(
            '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            { hasText: /^Plains/ },
          );
          if ((await land.count()) > 0) await realClickIf(page, land.first(), PAYING);
          continue;
        }
        if (await answerCardTray(page)) continue;
        if ((await panel.locator("button.gs-act-combat").count()) > 0) {
          await passCombat(page);
          continue;
        }
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed);
          else if ((await main.count()) > 0) await clickUnlessCombat(main);
          else if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }
        const main = /Main/.test(await stepOf(page));
        const empty = (await stackCount(page)) === 0;
        if (main && empty) {
          const land = lit(page, /^Plains/);
          // Spec 0276: Angel's Grace's lock lasts until end of turn, so it is cast with
          // the turn's land still in hand, and the host then holds its move (no land, no
          // pass) until both pages have shown the lock. Cast with nothing left to play
          // (CI 51548192570: Main 2 of turn 2, its land already played), the page passed
          // on its own the moment Grace resolved and the turn ended before the lock was
          // ever drawn.
          if (
            isHost &&
            st.shield &&
            !st.graceClicked &&
            (await land.count()) > 0 &&
            (await lit(page, /Angel's Grace/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Angel's Grace/).first())) st.graceClicked = true;
            continue;
          }
          if (isHost && st.graceClicked && !st.lock) continue;
          if ((await land.count()) > 0) {
            await realClick(page, land.first());
            continue;
          }
          if (
            isHost &&
            st.lockGone &&
            !st.teferiClicked &&
            (await untappedPlains(page)) >= 3 &&
            (await lit(page, /Teferi's Protection/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Teferi's Protection/).first()))
              st.teferiClicked = true;
            continue;
          }
        }
        await clickNow(passButton(page));
      }
    }

    console.log(`0185 game: ${JSON.stringify(st)}`);
    // The shield: both pages, the card and how long; the meaning for each.
    expect(st.shield, "the Leyline's shield was on both pages").not.toBeNull();
    expect(st.shield!.guest).toContain("Can't be targeted");
    expect(st.shield!.guest).toContain(
      `Spells and abilities you control can't target ${testUser}.`,
    );
    expect(st.shield!.guest).toContain("From Leyline of Sanctity, while it stays.");
    expect(st.shield!.host).toContain(
      "Spells and abilities your opponents control can't target you.",
    );
    // The lock: until end of turn, then gone; the key lists both with their cards.
    expect(st.lock, "Angel's Grace's lock was on both pages").not.toBeNull();
    expect(st.lock!.guest).toContain("From Angel's Grace, until end of turn.");
    expect(st.lock!.key.join(" | ")).toContain("From Leyline of Sanctity, while it stays.");
    expect(st.lock!.key.join(" | ")).toContain("From Angel's Grace, until end of turn.");
    expect(st.lockGone, "the lock went when the turn ended").toBe(true);
    // The heart: whose next turn, said to each; stays through the guest's turn; then gone.
    expect(st.heart, "Teferi's Protection's heart was on both pages").not.toBeNull();
    expect(st.heart!.host).toContain("From Teferi's Protection, until your next turn.");
    expect(st.heart!.guest).toContain(`From Teferi's Protection, until ${testUser}'s next turn.`);
    expect(st.heartOnGuestsTurn, "life can't change stayed through the guest's turn").toBe(true);
    expect(st.heartGone, "it went at the host's next turn, on both pages").toBe(true);
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});
