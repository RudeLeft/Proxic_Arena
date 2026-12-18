// Many triggers at once, in the browser — PHASE_09 group 1 (W-04, W-05,
// W-06; owner 2026-10-30, "answer once for all the copies").
//
// The host builds a board of Goblins with Boggart Shenanigans out, then
// casts Pyroclasm: every Goblin dies at once, and Boggart Shenanigans
// triggers once for each. Copies of one trigger are not an order question;
// if a Goblin Arsonist died too, the order tray shows two cards, the
// Boggart copies as one. The first copy's target is asked in one window for
// all of them (spec 0172: "Choose each one" beside it, no tick box); the
// first yes offers "Yes to all N". After those clicks the page answers the rest itself, and
// the opponent loses a life for each copy.

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickNow,
  clickUnlessCombat,
  passCombat,
  matchPanel,
  sharedDeck,
  startAMatch,
  discardIfAsked,
  lifeSettled,
} from "./match-helpers";
import { driveGame } from "./game-driver";

/** The windows the loop reads first, by name; its catch-all never answers one. */
const READ_ABOVE = [
  '[role="dialog"][aria-label="Choose the order your triggers resolve in"]',
  '.gs-win[data-kind="chooseTargetsFor"]:has(button.gs-copies-each)',
  '.gs-win[data-kind="chooseTargetsFor"]:has(button.gs-win-decline)',
  ".gs-bubble:has(button.gs-win-btn-main)",
].join(", ");
const pkg = join(process.cwd(), "..", "Test Deck", "triggers-deck.zip");
// The Goblin makers and what each costs, played only when affordable
// (Mountains counted, as for WIPES below).
const MAKERS: [name: string, mana: number][] = [
  ["Dragon Fodder", 2],
  ["Krenko's Command", 2],
  ["Goblin Instigator", 2],
  ["Hordeling Outburst", 3],
  ["Goblin Rally", 5],
  ["Goblin Arsonist", 1],
];
// What each wipe costs, cheapest first: it is cast only when this many
// Mountains are untapped. Until 2026-11-05 the hand's "not enough mana"
// mark never showed on a card that could be clicked, so the hand filter
// below let an unaffordable wipe through (it now dims them, §7.54; the
// count stays, as a second check):
// CI 41978649343 clicked Sweltering Suns with 2 of 4 Mountains untapped,
// the cast went back to the hand, and with "cast" already set the host
// never tried again -- the Goblins lived for the rest of the game.
const WIPES: [name: string, mana: number][] = [
  ["Pyroclasm", 2],
  ["Sweltering Suns", 3],
];
const SEEN = "test-results/seen";
// The batch the test is about. Other cards' triggers can die alongside it
// with their own copies -- two Goblin Arsonists are their own "Yes to all
// 2" (triggers.ts autoAnswer: only the same card's copies are answered).
// CI 43517091646 threw "asked yes again" on exactly that: "Use Goblin
// Arsonist?" after Boggart Shenanigans' "Yes to all 17".
const BOGGART = "Boggart Shenanigans";

/**
 * The card a yes/no bubble asks about: its "from" line, "<name>: seven
 * copies on the stack" (spec 0113). Null when the bubble went before it was
 * read (it was there when counted): the loop looks again. Spec 0131: never
 * a 60 s wait on a window gone a few ms later (CI run 46824747098) -- a
 * window that should not have been drawn at all is the page's watcher's to
 * report (`watchBoggartWindows`).
 */
async function bubbleCard(page: Page): Promise<string | null> {
  const from = await page
    .locator(".gs-bubble .gs-win-from")
    .first()
    .textContent({ timeout: 2_000 })
    .catch(() => null);
  // Spec 0172 (Decision 32): "NAME · 4 triggers" / "NAME · trigger 1 of 4".
  return from === null
    ? null
    : from
        .replace(/(?:: \S+ cop(?:y|ies) on the stack| · \d+ triggers?| · trigger \d+ of \d+)$/i, "")
        .trim();
}

/** Spec 0131 -- what the page's watcher saw: a Boggart Shenanigans yes window drawn after Yes to all. */
type Blink = { how: "added" | "frame"; at: number; from: string };

/**
 * Spec 0131 (the "Yes to all" blink) -- from the click on "Yes to all", every
 * Boggart Shenanigans yes window the page draws is noted, frame by frame
 * (requestAnimationFrame) and as it is put in (a MutationObserver's records,
 * so one drawn and taken away between two frames is caught too). The window
 * clicked stays until the game takes the answer; any other one -- one added
 * after it, or one seen after it went -- is a window for a copy the page
 * answers itself, and must never be drawn.
 */
function watchBoggartWindows(card: string): void {
  const w = window as unknown as { boggartBlinks: Blink[] };
  const blinks: Blink[] = [];
  w.boggartBlinks = blinks;
  const asks = (el: Element) =>
    (el.querySelector(".gs-win-from")?.textContent ?? "").startsWith(card) &&
    el.querySelector("button.gs-win-btn-main") !== null;
  const windows = () => [...document.querySelectorAll(".gs-bubble")].filter(asks);
  const clicked = new WeakSet(windows());
  let gone = false;
  const frame = () => {
    const shown = windows();
    if (shown.length === 0) gone = true;
    for (const el of shown) {
      if (gone || !clicked.has(el)) {
        blinks.push({
          how: "frame",
          at: performance.now(),
          from: el.querySelector(".gs-win-from")?.textContent ?? "",
        });
      }
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        const found = [
          ...(node.matches(".gs-bubble") ? [node] : []),
          ...node.querySelectorAll(".gs-bubble"),
        ].filter(asks);
        for (const el of found) {
          if (clicked.has(el)) continue;
          blinks.push({
            how: "added",
            at: performance.now(),
            from: el.querySelector(".gs-win-from")?.textContent ?? "",
          });
        }
      }
    }
  }).observe(document.body, { subtree: true, childList: true });
}
async function boggartBlinks(page: Page | null): Promise<Blink[]> {
  return page
    ? page.evaluate(() => (window as unknown as { boggartBlinks?: Blink[] }).boggartBlinks ?? [])
    : [];
}

/** The host's untapped Mountains, piles counted. */
async function untappedMountains(page: Page): Promise<number> {
  const piles = await page
    .locator(
      '.bf-cards button[data-controller="viewer"][data-zone^="viewer:land"][data-tapped="false"]',
    )
    .filter({ hasText: "Mountain" })
    .evaluateAll((els) => els.map((el) => Number((el as HTMLElement).dataset["pile"] ?? 1)));
  return piles.reduce((a, b) => a + b, 0);
}

/** The host's Goblin creatures on the battlefield, piles counted. */
async function goblins(page: Page): Promise<number> {
  const piles = await page
    .locator('.bf-cards button[data-controller="viewer"][data-zone^="viewer:creature"]')
    .filter({ hasText: "Goblin" })
    .evaluateAll((els) => els.map((el) => Number((el as HTMLElement).dataset["pile"] ?? 1)));
  return piles.reduce((a, b) => a + b, 0);
}

async function life(page: Page, side: "opponent" | "viewer"): Promise<number> {
  await lifeSettled(page); // spec 0067: the plate steps with the fights
  return Number((await page.locator(`.gs-seat-${side} .gs-life-n`).first().textContent()) ?? NaN);
}
/** Spec 0113: "Yes to all seven"; spec 0172: "Yes to both", "Yes to all 17" (digits). */
const NUMBER_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const countIn = (text: string | null | undefined): number => {
  const last = (text ?? "").trim().split(/\s+/).pop() ?? "";
  // Spec 0172 (Decision 32): "Yes to both" for two.
  if (last.toLowerCase() === "both") return 2;
  const word = NUMBER_WORDS.indexOf(last.toLowerCase());
  return word >= 0 ? word : Number(/\d+/.exec(last)?.[0] ?? 0);
};

test("seven Goblins die: no order question for copies, one target, one yes to all", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no triggers deck package (CI builds it)");
  test.setTimeout(900_000);
  mkdirSync(SEEN, { recursive: true });
  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    // DEALT (spec 0098; P11 test sweep, habit 2). Undealt, the host had to
    // draw Boggart Shenanigans, three Goblins and a wipe (4 of 60 each) by
    // luck inside 13 minutes. The host opens with the lands, Boggart
    // Shenanigans, two Goblin makers and Pyroclasm, and draws more lands, a
    // third maker and a second wipe; the guest, who only passes, holds lands.
    const mountains = (n: number) => Array.from({ length: n }, () => "Mountain");
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Mountain",
            "Mountain",
            "Boggart Shenanigans",
            "Dragon Fodder",
            "Mountain",
            "Krenko's Command",
            "Pyroclasm",
          ],
          top: ["Mountain", "Hordeling Outburst", "Mountain", "Pyroclasm", "Mountain", "Mountain"],
        },
        guest: { hand: mountains(7), top: mountains(6) },
      },
    });

    // A wipe was put on the stack with the Goblins on the table; they died
    // when the Goblin count then fell to none.
    let cast = false;
    let died = false;
    let copies = 0;
    let yesToAll = 0;
    // Every card whose copies were answered with "Yes to all": none may ask yes again.
    const yesFor = new Set<string>();
    let lifeBefore = NaN;
    let actPage: Page | null = null;
    // After "Yes to all", both players go on passing priority (each may
    // respond between the triggers) until every copy has hit, or the
    // opponent is dead; the page must not ask yes again.
    const settled = async () =>
      yesToAll > 0 &&
      ((await host.locator(".gs-over").count()) > 0 ||
        (await life(host, "opponent")) <= lifeBefore - Math.min(copies, lifeBefore));
    // A game that has ended shows nothing more: stop and say how it ended,
    // instead of watching a finished table until the deadline (as dee3667
    // and 87103a2 did for the other game specs).
    const ended = async () =>
      [
        ...(await host.locator("#gs-over-text").allTextContents()),
        ...(await guest.locator("#gs-over-text").allTextContents()),
      ].join(" ");
    const watch = driveGame([host, guest], { budgetMs: 780_000, stepMs: 210_000 });
    while (watch.running() && !(await settled())) {
      if (await ended()) break;
      await watch.check();
      // Spec 0131 -- a blink fails at once, with what was drawn.
      const blinked = await boggartBlinks(actPage);
      expect(blinked, "a Boggart Shenanigans yes window was drawn after Yes to all").toEqual([]);
      if (cast && !died && (await goblins(host)) === 0) died = true;
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;

        // W-05: the order tray -- click its cards in order, then Done.
        const tray = page.getByRole("dialog", {
          name: "Choose the order your triggers resolve in",
        });
        if ((await tray.count()) > 0) {
          const tiles = tray.locator("button.gs-win-tile");
          const n = await tiles.count();
          await page.screenshot({ path: `${SEEN}/order-tray.png` });
          // Copies of Boggart Shenanigans are one card, "×N".
          const names = await tiles.evaluateAll((els) =>
            els.map((el) => el.getAttribute("aria-label")),
          );
          expect(
            names.filter((name) => name?.startsWith("Boggart Shenanigans")).length,
          ).toBeLessThanOrEqual(1);
          for (let i = 0; i < n - 1; i++) await clickNow(tiles.nth(i));
          await clickNow(tray.getByRole("button", { name: "Done" }));
          continue;
        }

        // W-06: the first copy's target -- spec 0172 (Decision 32): one window
        // for all of them ("BOGGART SHENANIGANS · 7 TRIGGERS", "Deal 1 damage,
        // 7 times"), "Choose each one" beside it, no tick box.
        const target = page.locator(
          '.gs-win[data-kind="chooseTargetsFor"]:has(button.gs-copies-each)',
        );
        if ((await target.count()) > 0) {
          // Another card's target (a Goblin Arsonist's): the opponent, unrecorded.
          const name = (await target.first().getAttribute("aria-label")) ?? "";
          if (!name.startsWith(`${BOGGART}:`)) {
            await clickNow(
              target.locator("button.gs-win-chip").filter({ hasNotText: /\(you\)|^You$/ }),
            );
            continue;
          }
          await page.screenshot({ path: `${SEEN}/copy-target.png` });
          await expect(target.getByRole("checkbox")).toHaveCount(0);
          const from = (await target.locator(".gs-win-from").textContent()) ?? "";
          copies = Number(/(\d+) triggers/i.exec(from)?.[1] ?? 0);
          lifeBefore = await life(page, "opponent");
          await clickNow(
            target.locator("button.gs-win-chip").filter({ hasNotText: /\(you\)|^You$/ }),
          );
          continue;
        }

        // A lone trigger's own target window (one Goblin Arsonist dying on its
        // own: no copies, so no "choose a target" window above): its "Don't".
        // Never the copies window's "Don't": since spec 0172 it declines every
        // copy, and that window can open between the look above and this one
        // (the turn-108 run of 2026-12-10: all four declined, never asked yes).
        const lone = panel.locator(
          '.gs-win[data-kind="chooseTargetsFor"]:not(:has(button.gs-copies-each)) button.gs-win-decline',
        );
        if ((await lone.count()) > 0) {
          await clickNow(lone);
          continue;
        }

        // W-04: the yes -- "Yes to all N" when it is one of N copies.
        const all = page.getByRole("button", { name: /^Yes to (both|all \w+)$/ });
        if ((await all.count()) > 0) {
          const card = await bubbleCard(page);
          if (card === null) continue;
          if (yesFor.has(card)) throw new Error(`asked yes again after Yes to all (${card})`);
          yesFor.add(card);
          if (card !== BOGGART) {
            await clickNow(all);
            continue;
          }
          await page.screenshot({ path: `${SEEN}/yes-to-all.png` });
          yesToAll = countIn(await all.textContent());
          // Spec 0058, item 5 -- from here the page answers the copies: the
          // act button's words, every one shown, are recorded as they change.
          await page.evaluate(() => {
            const seen: string[] = [];
            (window as unknown as { actWords: string[] }).actWords = seen;
            const rail = document.querySelector(".gs-rail");
            const look = () => {
              const el = rail?.querySelector(".gs-act, .gs-waiting");
              const words = el?.textContent?.trim() ?? "";
              if (words && seen[seen.length - 1] !== words) seen.push(words);
            };
            look();
            if (rail) {
              new MutationObserver(look).observe(rail, {
                subtree: true,
                childList: true,
                characterData: true,
              });
            }
          });
          await page.evaluate(watchBoggartWindows, BOGGART);
          actPage = page;
          await clickNow(all);
          continue;
        }
        // Never a "Yes to all" (also the main button): its window can open
        // between W-04's look above and this one, and W-04 records it.
        const yes = page
          .locator(".gs-bubble button.gs-win-btn-main")
          .filter({ hasNotText: /^Yes to (both|all)/ });
        if ((await yes.count()) > 0) {
          const card = await bubbleCard(page);
          if (card === null) continue;
          if (yesFor.has(card)) throw new Error(`asked yes again after Yes to all (${card})`);
          // After a batch of copies, a plain "Yes" means the bubble missed them.
          if (card === BOGGART && (copies > 1 || yesToAll > 0)) {
            await page.screenshot({ path: `${SEEN}/plain-yes.png` });
            throw new Error(`a yes for one of ${copies} copies offered no "Yes to all"`);
          }
          await clickNow(yes);
          continue;
        }

        const kind =
          (await panel
            .locator(".gs-combat")
            .getAttribute("data-kind", { timeout: 200 })
            .catch(() => null)) ?? "";
        if (kind) {
          await passCombat(page);
          continue;
        }

        // Priority: the host plays a Mountain, Boggart Shenanigans, Goblins,
        // then Pyroclasm; the guest only passes.
        const act = panel.locator(
          "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
        );
        if ((await act.count()) > 0) {
          const hand = page.locator(
            '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
          );
          const playing = async (name: RegExp | string) => {
            const card = hand.filter({ hasText: name });
            if ((await card.count()) === 0) return false;
            await clickNow(card);
            // Sweltering Suns offers its cast and its cycling: the cast.
            const popup = page.locator(".gs-popup .gs-option");
            const castIt = popup.filter({ hasNotText: /cycling/i });
            if ((await castIt.count()) > 0) await clickNow(castIt);
            else if ((await popup.count()) > 0) await clickNow(popup);
            return true;
          };
          if (page === guest) {
            if (!(await playing("Mountain"))) await clickNow(act);
            continue;
          }
          const boggart = await page
            .locator('.bf-cards button[data-controller="viewer"]:not([data-zone="viewer:hand"])')
            .filter({ hasText: "Boggart Shenanigans" })
            .count();
          if (await playing("Mountain")) continue;
          if (!boggart && (await playing("Boggart Shenanigans"))) continue;
          // The wipe, once the Goblins are out and only when it can be paid
          // for. Until they have died it may be cast again: a cast that
          // went back to the hand killed nothing.
          if (boggart && !died && (await goblins(page)) >= 3) {
            const mana = await untappedMountains(page);
            let wiped = false;
            for (const [name, cost] of WIPES) {
              if (mana >= cost && (await playing(new RegExp(`^${name}`)))) {
                wiped = true;
                break;
              }
            }
            if (wiped) {
              cast = true;
              continue;
            }
          }
          if (!cast) {
            const mana = await untappedMountains(page);
            let made = false;
            for (const [name, cost] of MAKERS) {
              if (mana >= cost && (await playing(new RegExp(`^${name}`)))) {
                made = true;
                break;
              }
            }
            if (made) continue;
          }
          await clickNow(act);
          continue;
        }
        // Anything else: its first choice, a board choice, or pass.
        const listed = panel.locator(".gs-question li button, .gs-win li button");
        const board = panel.locator('.bf-cards button[data-choosable="true"]');
        // Never a window read above (W-04/05/06, the lone target): each can
        // open between those looks and these clicks, and a board click then
        // aims a copy at a creature unrecorded.
        if ((await listed.count()) > 0) await clickUnlessCombat(listed, READ_ABOVE);
        else if ((await board.count()) > 0) await clickUnlessCombat(board, READ_ABOVE);
        else {
          // Never the Cancel act button: a question that opened after the
          // checks above (a copy's target window) shows it, and clicking it
          // declines the question. Loop round and answer the window instead.
          const pass = panel.locator(
            "button.gs-pass, button.gs-act:not(.gs-act-discard):not(.gs-act-cancel)",
          );
          if ((await pass.count()) > 0) await clickNow(pass);
        }
      }
      await host.waitForTimeout(100);
    }
    const why = (await ended()) ? ` (the game ended: ${await ended()})` : "";
    expect(cast, `the host never cast Pyroclasm over its Goblins${why}`).toBe(true);
    expect(
      copies,
      `the first copy's target was asked for all of them` +
        `${died ? " (the Goblins died)" : " (the Goblins never died)"}${why}`,
    ).toBeGreaterThan(1);
    expect(yesToAll, "the first yes offered Yes to all").toBe(copies);
    // The page answered the rest: every copy hit the opponent (or killed them).
    expect(await settled(), "every copy dealt 1 after one Yes to all").toBe(true);
    // Spec 0131 -- not one frame of a copy's yes window after Yes to all.
    const blinks = await boggartBlinks(actPage);
    console.log(`Boggart windows drawn after Yes to all: ${JSON.stringify(blinks)}`);
    expect(blinks, "a Boggart Shenanigans yes window was drawn after Yes to all").toEqual([]);
    await host.screenshot({ path: `${SEEN}/after-yes-to-all.png` });
    // Spec 0058, item 5 -- while the copies went on the stack the button
    // said so, rather than cycling through each question's own words.
    const words = actPage
      ? await actPage.evaluate(() => (window as unknown as { actWords?: string[] }).actWords ?? [])
      : [];
    console.log(`act button after Yes to all: ${JSON.stringify(words)}`);
    expect(
      words.some((w) => w.includes("Putting triggers on the stack")),
      `the button said "Putting triggers on the stack": ${JSON.stringify(words)}`,
    ).toBe(true);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
