// The casting card hands off to the stack, in a real game -- spec 0174
// (F-0174-F), AGENTS TEST-012.
//
// Dealt (spec 0098): the host holds Mountains, Shock and Abrade; the guest
// Islands, a Mountain, Raging Goblin and Counterspell.
//
// 1. The guest plays Raging Goblin. The host REALLY clicks Shock, the Goblin
//    and a Mountain. Every painted frame of both pages is read from then on
//    (requestAnimationFrame): once the flight is gone the stack card is drawn
//    solid at once (E0 0.1, no blank frame), and the host's countdown ring
//    shows only after the flight has landed and stays a whole 5 s (E0 0.2).
// 2. The guest REALLY clicks Counterspell, the Shock on the stack and two
//    Islands. While it pays, the host's stack is readable (not asked) and the
//    guest's card back waits beside it, never over the Shock (E0 0.3).
// 3. Shock is countered. The host REALLY clicks Abrade: from its mode
//    question on, the big casting card is drawn (E0 0.4) and the hand does not
//    draw it twice. The mode, the Goblin and two Mountains are real clicks.
//
// E0 0.5 (only choosable stack cards fade the big card) is a pointer rule
// held by the unit test F-0174-E; here the shots show the guest's
// Counterspell aiming at the Shock.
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
  choices,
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
const graveCount = async (page: Page, side: "viewer" | "opponent") =>
  Number(
    (await page.locator(`[data-zone-tile="${side}:graveyard"] .gs-zone-n`).allTextContents())[0] ??
      0,
  );

type Frame = { t: number; flight: number | null; slots: number[]; ring: boolean };

/** From now on, every painted frame: the flight's opacity, each stack slot's, the ring. */
const record = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { s0174: Frame[] };
    w.s0174 = [];
    const t0 = performance.now();
    const tick = () => {
      const flight = document.querySelector<HTMLElement>(".gs-cast-leaving");
      w.s0174.push({
        t: performance.now() - t0,
        flight: flight ? Number(getComputedStyle(flight).opacity) : null,
        slots: [...document.querySelectorAll<HTMLElement>(".bf-stack-slot")].map((s) =>
          Number(getComputedStyle(s).opacity),
        ),
        ring: !!document.querySelector(".bf-stack-clock"),
      });
      if (w.s0174.length < 4000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { s0174: Frame[] }).s0174 ?? []);

type HandOff = {
  /** The first frame after the flight was gone, from the first frame read. */
  landedAt: number | null;
  /** The lowest stack-card opacity in the 600 ms after the flight was gone. */
  weakest: number | null;
  /** Frames in that time with no flight and no stack card drawn at all. */
  blank: number;
  ringFrom: number | null;
  ringTo: number | null;
};
function handOff(seen: Frame[]): HandOff {
  const flew = seen.findIndex((f) => f.flight !== null);
  const gone = flew < 0 ? -1 : seen.findIndex((f, i) => i > flew && f.flight === null);
  const landedAt = gone < 0 ? null : seen[gone]!.t;
  let weakest: number | null = null;
  let blank = 0;
  if (landedAt !== null)
    for (const f of seen.slice(gone)) {
      if (f.t > landedAt + 600) break;
      const top = f.slots.length ? Math.max(...f.slots) : 0;
      if (top < 0.05) blank += 1;
      weakest = weakest === null ? top : Math.min(weakest, top);
    }
  const ringAt = seen.findIndex((f) => f.ring);
  const ringEnd = ringAt < 0 ? -1 : seen.findIndex((f, i) => i > ringAt && !f.ring);
  return {
    landedAt,
    weakest,
    blank,
    ringFrom: ringAt < 0 ? null : seen[ringAt]!.t,
    ringTo: ringEnd < 0 ? null : seen[ringEnd]!.t,
  };
}

type Box = { x: number; y: number; w: number; h: number };
/** The other player's waiting back and the stack's front card, as drawn. */
const backAndStack = (page: Page) =>
  page.evaluate(() => {
    const box = (el: Element | null) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const cast = document.querySelector(".gs-cast:not(.gs-cast-leaving)");
    return {
      back: cast?.querySelector(".gs-cast-back") ? box(cast) : null,
      stack: [...document.querySelectorAll('button[data-zone="stack"]')].map((b) => box(b)!),
    };
  });
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

test("the cast card lands solid, the countdown starts on landing, their back waits beside the readable stack, a modal spell is the big card from its mode question", async ({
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
    shockClicked: false,
    shockAimed: false,
    recording: false,
    shockLanded: null as null | { host: HandOff; guest: HandOff },
    counterClicked: false,
    counterAimed: false,
    islandsPaid: 0,
    backSeen: null as null | { back: Box | null; stack: Box[] },
    countered: false,
    abradeClicked: false,
    modeSeen: null as null | {
      label: string;
      handAbrade: number;
      reading: number;
      over: number;
      picture: string;
      handPicture: string;
      cast: Box | null;
    },
    modePicked: false,
    abradeAimed: false,
    done: false,
  };
  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: ["Mountain", "Mountain", "Shock", "Mountain", "Abrade", "Mountain", "Mountain"],
          top: of("Mountain", 10),
        },
        guest: {
          hand: [
            "Mountain",
            "Island",
            "Raging Goblin",
            "Island",
            "Counterspell",
            "Island",
            "Island",
          ],
          top: of("Island", 10),
        },
      },
    });

    const deadline = Date.now() + 800_000;
    const watch = watchGame([host, guest], () => ({ ...st, shockLanded: !!st.shockLanded }));

    while (!st.done && Date.now() < deadline) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // --- the Shock's hand-off: read once the flight has gone and the ring did its 5 s.
        if (st.recording && !st.shockLanded) {
          const h = handOff(await frames(host));
          if (h.ringTo !== null || (await stackCount(guest)) > 1 || st.counterClicked) {
            st.shockLanded = { host: h, guest: handOff(await frames(guest)) };
          }
        }

        // --- the mode question: Abrade's big card from here on.
        const modes = panel.locator('.gs-win[data-kind="chooseModeForAbility"]');
        if (isHost && st.abradeClicked && !st.modePicked && (await modes.count()) > 0) {
          if (!st.modeSeen) {
            await expect
              // Pat's Counterspell, resolved, first turns face up where it
              // waited (about 2 s); Abrade's big card rises there after it.
              .poll(
                () =>
                  host
                    .locator('.gs-cast:not(.gs-cast-leaving)[aria-label="Being cast: Abrade"]')
                    .count(),
                { timeout: 10_000 },
              )
              .toBeGreaterThan(0)
              .catch(() => undefined);
            await host.waitForTimeout(700);
            const cast = host.locator(".gs-cast:not(.gs-cast-leaving)");
            const handAbrade = await host
              .locator('[data-zone="viewer:hand"]')
              .filter({ hasText: /Abrade/ })
              .evaluateAll(
                (els) =>
                  els.filter(
                    (e) => Number(getComputedStyle(e.closest(".bf-slot") ?? e).opacity) > 0.05,
                  ).length,
              );
            st.modeSeen = {
              label: (await cast.count()) ? ((await cast.getAttribute("aria-label")) ?? "") : "",
              handAbrade,
              // The pointer is still where the hand's Abrade was clicked.
              reading: await host.locator(".bf-read").count(),
              // Nothing else at its place: the Counterspell before it, turning
              // face up there, was drawn over it (its picture on "Abrade").
              over: await host.locator(".gs-cast-leaving").count(),
              picture:
                (await cast
                  .locator("img.gs-cast-picture")
                  .getAttribute("src", { timeout: 2_000 })
                  .catch(() => null)) ?? "",
              handPicture:
                (await host
                  .locator('[data-zone="viewer:hand"]')
                  .filter({ hasText: /Abrade/ })
                  .locator('img[src^="/api/pictures/"]')
                  .first()
                  .getAttribute("src")
                  .catch(() => null)) ?? "",
              cast: (await cast.count())
                ? await cast.evaluate((e) => {
                    const r = e.getBoundingClientRect();
                    return { x: r.x, y: r.y, w: r.width, h: r.height };
                  })
                : null,
            };
            await host.screenshot({ path: join(SHOTS, "0174-4-abrade-mode-host.png") });
            await guest.screenshot({ path: join(SHOTS, "0174-4-abrade-mode-guest.png") });
          }
          // One mode can be chosen (no artifact to destroy): it is in "List choices".
          const mode = (await choices(host)).filter({ hasText: /damage/i });
          if ((await mode.count()) > 0) {
            await clickNow(mode.first());
            st.modePicked = true;
          } else await host.waitForTimeout(200);
          continue;
        }

        // --- targets: real clicks on the Goblin (Shock, Abrade) or the Shock (Counterspell).
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if ((await targeting.count()) > 0) {
          const from = (await targeting.allTextContents()).join(" ");
          if (isHost && /Shock/.test(from) && !st.shockAimed) {
            const pick = choosableOn(host, "opponent", /Raging Goblin/);
            if ((await pick.count()) > 0 && (await realClick(host, pick.first()))) {
              st.shockAimed = true;
              continue;
            }
          }
          if (isHost && /Abrade/.test(from) && !st.abradeAimed) {
            const pick = choosableOn(host, "opponent", /Raging Goblin/);
            if ((await pick.count()) > 0 && (await realClick(host, pick.first()))) {
              st.abradeAimed = true;
              continue;
            }
          }
          // The Goblin's target light can come a moment after the window: wait, never back out.
          if (isHost && /Shock|Abrade/.test(from)) {
            await host.waitForTimeout(200);
            continue;
          }
          if (!isHost && /Counterspell/.test(from) && !st.counterAimed) {
            const pick = guest.locator('button[data-zone="stack"][data-choosable="true"]');
            if ((await pick.count()) > 0) {
              await guest.waitForTimeout(500);
              await guest.screenshot({ path: join(SHOTS, "0174-3-counterspell-aims-guest.png") });
              await host.screenshot({ path: join(SHOTS, "0174-3-counterspell-aims-host.png") });
              if (await realClick(guest, pick.first())) st.counterAimed = true;
              continue;
            }
          }
          const cancel = panel.locator("button.gs-act-cancel");
          if ((await cancel.count()) > 0) {
            console.log(`0174: backed out of an unplanned target question: ${from.slice(0, 80)}`);
            await clickNow(cancel);
            continue;
          }
        }

        // --- paying, with real clicks on the right lands.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const name = isHost ? /^Mountain/ : st.counterAimed ? /^Island/ : /^Mountain/;
          const land = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            )
            .filter({ hasText: name });
          if ((await land.count()) > 0) {
            if (isHost && st.shockAimed && !st.recording) {
              await record(host);
              await record(guest);
              st.recording = true;
            }
            if (!isHost && st.counterAimed && st.islandsPaid === 1 && !st.backSeen) {
              await host.waitForTimeout(600);
              st.backSeen = await backAndStack(host);
              await host.screenshot({ path: join(SHOTS, "0174-2-their-back-beside-host.png") });
              await guest.screenshot({ path: join(SHOTS, "0174-2-their-back-beside-guest.png") });
            }
            if (await realClickIf(page, land.first(), PAYING)) {
              if (!isHost && st.counterAimed) st.islandsPaid += 1;
            }
            continue;
          }
        }

        // --- Shock countered: back in the host's graveyard, the Goblin alive.
        if (st.counterAimed && !st.countered && (await stackCount(host)) === 0) {
          if ((await graveCount(host, "viewer")) >= 1 && (await graveCount(host, "opponent")) >= 1)
            st.countered = true;
        }
        if (st.shockAimed && !st.countered && (await stackCount(host)) === 0) {
          // The Shock resolved without its answer: say so now, not after 120 s.
          if ((await onBoard(host, "opponent", /Raging Goblin/).count()) === 0)
            throw new Error("the Shock resolved before the guest's Counterspell was cast");
        }
        // --- the end: Abrade resolved, the Goblin gone.
        if (st.abradeAimed && (await stackCount(host)) === 0) {
          if ((await onBoard(host, "opponent", /Raging Goblin/).count()) === 0) {
            await host.screenshot({ path: join(SHOTS, "0174-5-abrade-resolved-host.png") });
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
        const unread = isHost ? undefined : TARGETING;
        // While the Shock waits for its answer, nobody presses anything but
        // the planned clicks. (Run 12 of 2026-12-11: the guest's move arrived
        // between this look at the act button and the next one, and the
        // catch-all below passed it 46 ms after it came; the Shock resolved
        // and the game went on to turn 84 without its Goblin.)
        if (st.shockAimed && !st.counterAimed && (await stackCount(page)) > 0) {
          if (isHost && st.shockLanded && (await priorityHere(page)))
            await clickNow(passButton(page));
          else if (!isHost && st.shockLanded && (await lit(guest, /Counterspell/).count()) > 0) {
            if (await realClick(guest, lit(guest, /Counterspell/))) st.counterClicked = true;
          } else await page.waitForTimeout(200);
          continue;
        }
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, unread);
          else if ((await main.count()) > 0) await clickUnlessCombat(main, unread);
          else if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }

        // --- the guest answers the Shock with Counterspell.
        if (
          !isHost &&
          st.shockAimed &&
          !st.counterClicked &&
          (await stackCount(guest)) === 1 &&
          (await lit(guest, /Counterspell/).count()) > 0
        ) {
          // Let the host's whole countdown run first (E0 0.2's evidence).
          if (!st.shockLanded) {
            await guest.waitForTimeout(200);
            continue;
          }
          if (await realClick(guest, lit(guest, /Counterspell/))) st.counterClicked = true;
          continue;
        }
        if (st.shockAimed && !st.countered && (await stackCount(page)) > 0) {
          // The host lets its own countdown pass the Shock (never a click: the
          // ring's whole 5 s is the evidence), then passes on Counterspell.
          if (isHost && st.shockLanded) await clickNow(passButton(page));
          else await page.waitForTimeout(200);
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
            !st.shockClicked &&
            goblin &&
            (await untapped(host, "opponent", /^Island/)) >= 2 &&
            (await lit(page, /Shock/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Shock/))) st.shockClicked = true;
            continue;
          } else if (
            st.countered &&
            !st.abradeClicked &&
            goblin &&
            (await untapped(host, "viewer", /^Mountain/)) >= 2 &&
            (await lit(page, /Abrade/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Abrade/))) st.abradeClicked = true;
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

    // 1. The Shock's hand-off, on both pages.
    expect(st.shockLanded, "the Shock flew to the stack and was read").not.toBeNull();
    for (const seat of ["host", "guest"] as const) {
      const h = st.shockLanded![seat];
      expect(h.landedAt, `${seat}: the flight landed`).not.toBeNull();
      expect(h.blank, `${seat}: no frame with neither the flight nor the stack card`).toBe(0);
      expect(
        h.weakest!,
        `${seat}: the stack card solid from the flight's last frame`,
      ).toBeGreaterThan(0.95);
    }
    const h = st.shockLanded!.host;
    expect(h.ringFrom, "the host's countdown ring showed").not.toBeNull();
    expect(h.ringFrom!, "the ring only after the flight landed").toBeGreaterThanOrEqual(
      h.landedAt!,
    );
    expect(h.ringTo! - h.ringFrom!, "a whole 5 s countdown after landing").toBeGreaterThan(4_500);
    // 2. The guest's back beside the host's readable stack.
    expect(st.backSeen, "the guest's Counterspell was paid while the host looked").not.toBeNull();
    const seen = st.backSeen!;
    expect(seen.back, "the host sees the guest's card back").not.toBeNull();
    expect(seen.stack.length, "the Shock on the stack").toBe(1);
    expect(overlap(seen.back!, seen.stack[0]!), "the back never over the Shock").toBe(0);
    expect(
      seen.stack[0]!.w,
      "the host's stack is readable (not asked): wider than the big card",
    ).toBeGreaterThan(seen.back!.w);
    // 3. Abrade's mode question: the big casting card, the hand not drawing it twice.
    expect(st.modeSeen, "Abrade asked for its mode").not.toBeNull();
    expect(st.modeSeen!.label).toBe("Being cast: Abrade");
    expect(st.modeSeen!.handAbrade, "the hand's Abrade is not drawn as well").toBe(0);
    expect(st.modeSeen!.reading, "no reading card of it over the hand either").toBe(0);
    expect(st.modeSeen!.over, "no other card turning over at its place").toBe(0);
    expect(st.modeSeen!.handPicture, "the hand's Abrade has a picture").not.toBe("");
    expect(st.modeSeen!.picture, "the big card shows Abrade's own picture").toBe(
      `${st.modeSeen!.handPicture}?size=full`,
    );
    expect(st.done, "Abrade resolved: the Goblin is gone").toBe(true);
  } finally {
    console.log(`0174 game: ${JSON.stringify(st)}`);
    await host.screenshot({ path: join(SHOTS, "0174-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0174-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
