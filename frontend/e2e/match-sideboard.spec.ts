// The optional sideboard, in a real game -- spec 0215 (Phase 12 Decision 90), AGENTS TEST-012.
//
// Both seats bring protocol/fixtures/sideboard-deck (four Burning Wish and basic lands; a
// sideboard of Lurrus of the Dream-Den, Lava Axe, Flame Slash and Lightning Bolt).
//
// 1. Before the opening hands each seat REALLY answers the companion window: the host
//    "Use Lurrus of the Dream-Den", the guest "Not this game". The guest is then told
//    "RudeLeft's companion is Lurrus of the Dream-Den." and both pages show Lurrus as a
//    small face-up card beside the host's plate (S2 B); the guest's plate has none.
// 2. The host's plate has a Sideboard tile, the guest's view of it none (S3 A, R4); a real
//    click on it opens "Your sideboard" (nothing to choose).
// 3. The host REALLY casts Burning Wish: the choosing window "Choose a card from your
//    sideboard" offers Lava Axe and Flame Slash only (R6, S1 A) while the guest reads
//    "RudeLeft is choosing a card from outside the game"; the host takes Lava Axe, the
//    guest is shown it revealed, and the tile counts one fewer.
// 4. The host REALLY clicks Lurrus beside the plate: {3} is paid and Lurrus reaches the
//    hand; it leaves both plates.
// 5. "Leave them out": a deck whose sideboard nothing uses is sent; the answer says
//    "Sideboard left out: nothing in this deck uses it." and the deck has no sideboard.
//
// Every screen is shot from both seats (PROXIC_SHOTS, default test-results/seen/sideboard).
// The decks: CI builds them; locally, with real pictures (local only):
//
//   node scripts/make-ci-deck.mjs --pictures "Test Deck/Testing Deck/real_cards" \
//     local/group-decks/p0215/sideboard-deck.zip protocol/fixtures/sideboard-deck
//   PROXIC_SIDEBOARD_DECKS=<main checkout>/local/group-decks/p0215

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs, testUser, uploadPackage } from "./helpers";
import {
  clearEverything,
  clickNow,
  csrfOf,
  discardIfAsked,
  gameRunning,
  matchPanel,
  passButton,
  PAYING,
  realClick,
  settlePregame,
  sharedDeck,
  startAMatch,
  watchGame,
} from "./match-helpers";
import { freshDeck } from "./groups-driver";
import { reportText } from "./game-kit";

test.describe.configure({ timeout: 900_000 });

const DECKS = process.env.PROXIC_SIDEBOARD_DECKS ?? join(process.cwd(), "..", "Test Deck");
const pkg = join(DECKS, "sideboard-deck.zip");
const unused = join(DECKS, "sideboard-unused-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen/sideboard";
const LURRUS = "Lurrus of the Dream-Den";

const shoot = async (page: Page, name: string) => {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};
const windowTitle = (page: Page) => page.locator(".gs-win .gs-win-title").first();
/**
 * Spec 0215 (S2 B, the overlap fix) -- what on [page]'s table meets a
 * companion block, as the browser draws it: every card (the table's, the
 * hands', the stack's, the pile fans'), and the
 * companion's own two lines outside its block. Empty when it is clear.
 */
const companionMeets = (page: Page) =>
  page.evaluate(() => {
    const out: string[] = [];
    const meet = (a: DOMRect, b: DOMRect) =>
      a.left < b.right - 0.5 &&
      b.left < a.right - 0.5 &&
      a.top < b.bottom - 0.5 &&
      b.top < a.bottom - 0.5;
    for (const block of document.querySelectorAll<HTMLElement>(".gs-companion")) {
      const c = block.getBoundingClientRect();
      const at = (r: DOMRect) =>
        [r.left, r.top, r.right, r.bottom].map((n) => Math.round(n)).join(",");
      for (const part of block.querySelectorAll<HTMLElement>(
        ".gs-companion-card, .gs-companion-key > *, .gs-companion-key",
      )) {
        const r = part.getBoundingClientRect();
        // 1.5 px for the browser's rounding: at 3840x2160 (zoom 2, the rail at
        // 1.2) the two 14-unit lines land a pixel past the 288 px block.
        if (r.left < c.left - 1.5 || r.right > c.right + 1.5 || r.bottom > c.bottom + 1.5)
          out.push(`its own ${part.className} [${at(r)}] outside the block [${at(c)}]`);
      }
      for (const el of document.querySelectorAll<HTMLElement>(".bf-board .bf-card")) {
        if (el.closest(".gs-companion")) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (getComputedStyle(el).visibility === "hidden") continue;
        if (meet(c, r))
          out.push(`${el.className.split(" ").slice(0, 2).join(".")} ${el.dataset.objectId ?? ""}`);
      }
    }
    return out;
  });

/** The companion window on [page], if it is up now. */
const companionWindow = (page: Page) =>
  page
    .locator(".gs-win")
    .filter({ has: page.locator(".gs-win-title", { hasText: "as your companion?" }) });

test("the optional sideboard: a companion chosen and paid for, the Sideboard tile, a wish, and a sideboard left out", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no sideboard deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  // Closed in the finally (a previous spec's open pages answer in the next game: CI-only failures).
  const hostContext = await browser.newContext({ viewport });
  const guestContext = await browser.newContext({ viewport });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await guestContext.newPage();
  try {
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);

    // 5 first (no game needed): a sideboard nothing uses is left out, and the sender told.
    if (existsSync(unused)) {
      const headers = { "X-CSRF-Token": await csrfOf(host) };
      const mine = (await (await host.request.get("/api/decks")).json()) as {
        mine: { deckId: string; displayName: string }[];
      };
      for (const deck of mine.mine.filter((d) => d.displayName === "sideboard-unused-deck")) {
        await host.request.delete(`/api/decks/${deck.deckId}`, { headers });
      }
      const sent = await uploadPackage(host, unused);
      expect(sent.status(), await sent.text()).toBe(201);
      const answer = (await sent.json()) as {
        deckId: string;
        notes: string[];
        sideboardCards: number;
      };
      expect(answer.notes).toEqual(["Sideboard left out: nothing in this deck uses it."]);
      expect(answer.sideboardCards).toBe(0);
      const detail = (await (await host.request.get(`/api/decks/${answer.deckId}`)).json()) as {
        entries: { cardName: string; sideboard?: boolean }[];
      };
      expect(detail.entries.filter((e) => e.sideboard)).toEqual([]);
    }

    // A new package (a changed fixture) replaces the stack's old copy of the deck.
    await host.goto("/decks");
    await freshDeck(host, pkg);
    const deck = await sharedDeck(host, guest, pkg);
    // The deck page: the sideboard is its own band, after the deck's.
    await host.goto("/decks");
    await host.locator("button.pa-deck-row").filter({ hasText: deck }).first().click();
    const band = host
      .locator(".pa-band-head")
      .filter({ has: host.locator(".pa-band-title", { hasText: /^Sideboard$/ }) });
    await expect(band.locator(".pa-band-count")).toHaveText("4", { timeout: 30_000 });
    await band.scrollIntoViewIfNeeded();
    await shoot(host, "00-deck-page-sideboard-band-host");

    const lands = (n: number, name: string) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      settle: false,
      deal: {
        host: {
          hand: ["Burning Wish", ...lands(3, "Mountain"), ...lands(3, "Plains")],
          // Spec 0215 (the overlap fix) -- your bottom-right corner held: a
          // long land row and noncreature permanents (enchantments and
          // artifacts), so the companion beside the plate has cards around
          // it. Dealt from the deck itself (Crusade, Bad Moon, Darksteel
          // Relic: mana value 2 or less, as Lurrus asks of every permanent).
          battlefield: [
            "Mountain",
            "Mountain",
            "Plains",
            "Swamp",
            "Plains",
            ...lands(8, "Plains"),
            ...lands(2, "Swamp"),
            "Crusade",
            "Darksteel Relic",
            "Bad Moon",
            "Darksteel Relic",
          ],
          top: lands(8, "Mountain"),
        },
        guest: { hand: [...lands(4, "Plains"), ...lands(3, "Swamp")], top: lands(8, "Plains") },
      },
    });

    // 1. The companion windows, each seat's own, before the opening hands.
    const answered = { host: false, guest: false };
    const deadline = Date.now() + 300_000;
    while (!(answered.host && answered.guest) && Date.now() < deadline) {
      for (const [page, who] of [
        [host, "host"],
        [guest, "guest"],
      ] as const) {
        if (answered[who] || (await companionWindow(page).count()) === 0) continue;
        const other = page === host ? guest : host;
        // The table's arrival burst first (spec 0065): the window is under it until then.
        for (const p of [page, other]) {
          await expect(p.locator(".gs-loading")).toHaveCount(0, { timeout: 15_000 });
        }
        await expect(windowTitle(page)).toHaveText(`Use ${LURRUS} as your companion?`);
        await shoot(page, `01-companion-window-${who}`);
        // The other seat waits, told only that a choice is being made.
        if ((await companionWindow(other).count()) === 0) {
          await shoot(other, `01-companion-window-${who}--other-seat-waiting`);
          // The window is the chooser's alone: the other seat is not shown it.
          expect(await other.locator("body").innerText()).not.toContain("as your companion?");
        }
        if (who === "host")
          await realClick(page, page.getByRole("button", { name: `Use ${LURRUS}` }));
        else await realClick(page, page.getByRole("button", { name: "Not this game" }));
        answered[who] = true;
      }
      await host.waitForTimeout(200);
    }
    expect(answered).toEqual({ host: true, guest: true });
    await settlePregame(host, guest);
    await expect(gameRunning(host)).toBeVisible({
      timeout: 600_000,
    });

    // The guest's report, and Lurrus beside the host's plate on both pages.
    await expect
      .poll(() => reportText(guest), { timeout: 60_000 })
      .toContain(`${testUser}'s companion is ${LURRUS}.`);
    // On the screen, not merely drawn: the first build put it past the rail's right edge.
    await expect(host.locator(".gs-seat-viewer .gs-companion-card")).toBeInViewport({ ratio: 1 });
    await expect(guest.locator(".gs-seat-opponent .gs-companion-card")).toBeInViewport({
      ratio: 1,
    });
    await expect(guest.locator(".gs-seat-viewer .gs-companion")).toHaveCount(0);
    expect(await reportText(host)).not.toContain("companion is");
    await shoot(guest, "02-companion-report-guest");
    await shoot(host, "02-companion-beside-plate-host");
    for (const page of [host, guest]) {
      const close = page.locator(".gs-reveal .gs-reveal-close");
      if ((await close.count()) > 0) await clickNow(close);
    }
    // Spec 0215 (the overlap fix) -- the companion's column is kept clear on
    // both pages, the corner held, at each supported size.
    for (const size of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
      { width: 3840, height: 2160 },
    ]) {
      for (const page of [host, guest]) await page.setViewportSize(size);
      for (const page of [host, guest]) {
        await expect(page.locator(".gs-companion")).toHaveCount(1);
        await expect(page.locator(".gs-companion-card")).toBeInViewport({ ratio: 1 });
        // The board settles after the resize (its moves are short).
        await page.waitForTimeout(1_500);
        expect(await companionMeets(page), `${size.width}x${size.height}`).toEqual([]);
      }
      await shoot(host, `02c-companion-corner-${size.width}x${size.height}-host`);
      await shoot(guest, `02c-companion-corner-${size.width}x${size.height}-guest`);
    }
    for (const page of [host, guest]) await page.setViewportSize(viewport);

    // 2. The Sideboard tile: on your own plate only.
    const tile = host.locator('[data-zone-tile="viewer:sideboard"]');
    await expect(tile).toBeVisible();
    await expect(tile.locator(".gs-zone-n")).toHaveText("3"); // Lurrus waits in the command zone
    await expect(host.locator(".gs-seat-opponent [data-zone-tile$=':sideboard']")).toHaveCount(0);
    await expect(guest.locator(".gs-seat-opponent [data-zone-tile$=':sideboard']")).toHaveCount(0);
    await expect(guest.locator('[data-zone-tile="viewer:sideboard"] .gs-zone-n')).toHaveText("4");
    await shoot(guest, "03-plates-guest");
    await realClick(host, tile);
    const look = host
      .locator("[data-window]")
      .filter({ has: host.locator(".gs-viewer-title", { hasText: "Your sideboard" }) });
    await expect(look).toBeVisible();
    await expect(look.locator(".gs-ztray-card")).toHaveCount(3);
    await shoot(host, "03-sideboard-look-host");
    await clickNow(look.locator(".gs-ztray-close"));

    // 3. Burning Wish, then 4. Lurrus for {3}.
    let wished = false;
    let paidLurrus = false;
    const watch = watchGame([host, guest], () => ({ wished, paidLurrus }));
    const until = Date.now() + 400_000;
    while (!(wished && paidLurrus) && Date.now() < until) {
      await watch.check();
      for (const page of [host, guest]) {
        if (page === guest) {
          if (await discardIfAsked(guest)) continue;
          const pass = passButton(guest);
          if ((await pass.count()) > 0 && (await pass.isEnabled().catch(() => false)))
            await clickNow(pass);
          continue;
        }
        if (await discardIfAsked(host)) continue;
        const close = host.locator(".gs-reveal .gs-reveal-close");
        if ((await close.count()) > 0) {
          await clickNow(close);
          continue;
        }
        if ((await host.locator(PAYING).count()) > 0) {
          // Pay with whatever the game offers first: the lands it lights. The mouse leaves
          // the hand first: resting there, it opens the next card's reading card over a land.
          await host.mouse.move(0, 0);
          const land = host
            .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
            .first();
          if ((await land.count()) > 0) await realClick(host, land);
          continue;
        }
        const wishWindow = host.locator(".gs-win").filter({
          has: host.locator(".gs-win-title", { hasText: "Choose a card from your sideboard" }),
        });
        if ((await wishWindow.count()) > 0) {
          const tiles = wishWindow.locator("button.gs-win-tile:not([disabled])");
          await expect(tiles).toHaveCount(2);
          const offered = (await tiles.allInnerTexts()).join(" ");
          expect(offered).not.toContain("Lightning Bolt");
          await shoot(host, "04-wish-window-host");
          // Spec 0255: too long for the act button's line ("Making a choice"); the
          // server's words in full are its hover note.
          const waiting = matchPanel(guest).locator(".gs-rail .gs-waiting");
          await expect(waiting).toHaveAttribute(
            "data-hover-note-line",
            /choosing a card from outside the game/i,
          );
          await shoot(guest, "04-wish-window--guest-waiting");
          const note = (await waiting.getAttribute("data-hover-note-line")) ?? "";
          for (const name of ["Flame Slash", "Lightning Bolt"]) {
            expect(await guest.locator("body").innerText()).not.toContain(name);
            expect(note).not.toContain(name);
          }
          await realClick(
            host,
            wishWindow.locator("button.gs-win-tile", { hasText: "Lava Axe" }).first(),
          );
          await expect
            .poll(async () => (await guest.locator("body").innerText()).includes("Lava Axe"), {
              timeout: 30_000,
            })
            .toBe(true);
          await shoot(guest, "05-wish-revealed-guest");
          await expect(tile.locator(".gs-zone-n")).toHaveText("2", { timeout: 30_000 });
          // Burning Wish has landed in exile and stopped moving: the shot is the
          // settled board, not the card in flight over the turn rail.
          await expect(
            host.locator('[data-zone-tile="viewer:exile"] .gs-zone-n:not(.gs-zone-was)'),
          ).toHaveText("1", { timeout: 30_000 });
          await host.waitForTimeout(1_500);
          await shoot(host, "05-wish-taken-host");
          wished = true;
          continue;
        }
        const wish = host
          .locator('.bf-cards [data-zone="viewer:hand"][data-choosable="true"]')
          .filter({ hasText: /^Burning Wish/ });
        if (!wished && (await wish.count()) > 0) {
          await realClick(host, wish.first());
          continue;
        }
        const lurrus = host.locator('.gs-seat-viewer .gs-companion-card[data-choosable="true"]');
        if (wished && !paidLurrus && (await lurrus.count()) > 0) {
          await shoot(host, "06-companion-castable-host");
          await realClick(host, lurrus);
          // {3}: paid by REALLY clicking the lands the payment lights, one each.
          const inHand = host
            .locator('.bf-cards [data-zone="viewer:hand"]')
            .filter({ hasText: /^Lurrus/ });
          const paidBy = Date.now() + 60_000;
          let shotPaying = false;
          while ((await inHand.count()) === 0 && Date.now() < paidBy) {
            if ((await host.locator(PAYING).count()) > 0) {
              if (!shotPaying) {
                await shoot(host, "06b-companion-paying-host");
                shotPaying = true;
              }
              await host.mouse.move(0, 0);
              const land = host
                .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
                .first();
              if ((await land.count()) > 0) await realClick(host, land);
            }
            await host.waitForTimeout(300);
          }
          await expect(inHand).toHaveCount(1);
          await expect(host.locator(".gs-companion")).toHaveCount(0);
          await expect(guest.locator(".gs-companion")).toHaveCount(0, { timeout: 30_000 });
          await shoot(host, "07-lurrus-in-hand-host");
          await shoot(guest, "07-lurrus-gone-guest");
          paidLurrus = true;
          continue;
        }
        // Nothing of ours to do here: on to the moment we can.
        const pass = passButton(host);
        if ((await pass.count()) > 0 && (await pass.isEnabled().catch(() => false)))
          await clickNow(pass);
        else await host.waitForTimeout(200);
      }
    }
    expect({ wished, paidLurrus }).toEqual({ wished: true, paidLurrus: true });
  } finally {
    await clearEverything(host);
    await clearEverything(guest);
    await hostContext.close();
    await guestContext.close();
  }
});
