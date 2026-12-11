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
// Spec 0179 (F-0179-E, Standard 5 step 2) -- the same game, every painted
// frame of both pages from the Shock's payment to the Counterspell's landing:
// - one card, one journey: each casting card is ONE element (tagged in the
//   page) from its place to its stack card, never missing a frame between,
//   never jumping, and it ends on its stack card's box;
// - no fades over the stack: the casting card is solid while it travels, no
//   stack card is ever half-faded, and pointing the real mouse over the stack
//   while the guest aims fades nothing and brings nothing forward;
// - the answer case: the guest's own Counterspell waits beside the stack,
//   never over the Shock it answers or the line under it;
// - their back turns in place: on the host's page the Counterspell's back
//   turns face up where it waits, on the same element that then glides in.
// With PROXIC_STRIP set, a few screenshots of each hand-off from both seats
// go to PROXIC_STRIP (spec 0179's frame strip).
//
// Every wait is on a state, never an animation's length. The deck is
// protocol/fixtures/stack-hand-off-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/stack-hand-off-deck.zip" protocol/fixtures/stack-hand-off-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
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
// Spec 0179 -- every painted frame is the evidence here, and Playwright's
// trace snapshots stalled both pages for about 0.7 s at once (2026-12-11, stack
// B: no frame drawn through a whole glide). The game writes its own frames
// (0179-frames-*.json) and screenshots instead.
test.use({ trace: "off" });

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

/** One casting card as drawn in a frame: which element (tagged once), its box, how solid. */
type Cast = {
  el: number;
  card: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  leaving: boolean;
  back: boolean;
  turning: boolean;
};
/** One stack card as drawn: its object, box, opacity and z order. */
type Slot = { id: string; x: number; y: number; w: number; h: number; o: number; z: string };
type Frame = {
  t: number;
  /** Spec 0184c: the frame's own time (requestAnimationFrame's), what its boxes were drawn for. */
  ft?: number;
  flight: number | null;
  slots: number[];
  ring: boolean;
  casts: Cast[];
  stack: Slot[];
  caption: { x: number; y: number; w: number; h: number } | null;
};

/**
 * From now on, every painted frame: the flight's opacity, each stack slot's,
 * the ring (spec 0174); every casting card by element, with its box and
 * opacity, and every stack card (spec 0179).
 */
const record = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { s0174: Frame[]; s0179ids?: WeakMap<Element, number> };
    w.s0174 = [];
    const ids = (w.s0179ids ??= new WeakMap<Element, number>());
    let next = 0;
    const idOf = (el: Element) => {
      let id = ids.get(el);
      if (id === undefined) {
        next += 1;
        id = next;
        ids.set(el, id);
      }
      return id;
    };
    const t0 = performance.now();
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const tick = (frameTime: number) => {
      const flight = document.querySelector<HTMLElement>(".gs-cast-leaving");
      const slotEls = [...document.querySelectorAll<HTMLElement>(".bf-stack-slot")];
      const caption = document.querySelector(".bf-stack-caption");
      w.s0174.push({
        t: performance.now() - t0,
        ft: frameTime - t0,
        flight: flight ? Number(getComputedStyle(flight).opacity) : null,
        slots: slotEls.map((s) => Number(getComputedStyle(s).opacity)),
        // Spec 0181: the countdown ring is the plaque's.
        ring: !!document.querySelector(".bf-stack-move-ring"),
        casts: [...document.querySelectorAll<HTMLElement>(".gs-cast")].map((el) => ({
          el: idOf(el),
          card: el.dataset["objectId"] ?? el.dataset["card"] ?? "",
          ...rect(el),
          opacity: Number(getComputedStyle(el).opacity),
          leaving: el.classList.contains("gs-cast-leaving"),
          back: !!el.querySelector(".gs-cast-back"),
          // Turning: its two leaves (back, face) with one part-way folded.
          turning: (() => {
            const leaves = [...el.querySelectorAll<HTMLElement>(".gs-cast-turn")];
            const scaleX = (e: HTMLElement) => {
              const m = /matrix\(([^,]+),/.exec(getComputedStyle(e).transform);
              return m ? Math.abs(Number(m[1])) : 1;
            };
            return (
              leaves.length === 2 && leaves.some((l) => scaleX(l) > 0.001 && scaleX(l) < 0.999)
            );
          })(),
        })),
        stack: slotEls.flatMap((s) => {
          const b = s.querySelector<HTMLElement>('button[data-zone="stack"]');
          return b
            ? [
                {
                  id: b.dataset["objectId"] ?? "",
                  ...rect(b),
                  o: Number(getComputedStyle(s).opacity),
                  z: s.style.zIndex,
                },
              ]
            : [];
        }),
        caption: caption ? rect(caption) : null,
      });
      if (w.s0174.length < 12000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { s0174: Frame[] }).s0174 ?? []);

type Journey = {
  card: string;
  /** Distinct elements that drew this card. */
  elements: number;
  /** Frames between its first and last with it missing. */
  gaps: number;
  /**
   * Spec 0184c -- the biggest move of its centre between two frames, px, per
   * 60 Hz frame: a step across a longer frame counts for its share of one
   * (47 px over 33 ms is 24 px a frame, the glide's own speed). A snap still
   * shows: it is far more than a frame's worth at any frame time.
   */
  jump: number;
  /** That step as drawn (px) and the frame time it took (ms), for the log. */
  jumpPx: number;
  jumpMs: number;
  /** The biggest change of its width between two frames, as a share. */
  grow: number;
  /** The weakest it was drawn while not rising in (after its first solid frame). */
  weakest: number;
  /** Its last box against the stack card that took over (px, worst edge). */
  landing: number | null;
  /** Frames it was turning face up, and how far its centre moved meanwhile. */
  turnFrames: number;
  turnMove: number;
  /** Frames drawn while it travelled, between its waiting place and its stack card. */
  travelFrames: number;
  /** Frames the page drew more than STALL_MS apart while it was on screen (the browser, not the card). */
  stalls: number;
};
/**
 * Two frames this far apart are a stalled page (Playwright, the machine), not
 * the card's motion: a jump is read only between frames drawn closer.
 */
const STALL_MS = 60;
/** Spec 0184c -- one frame at 60 Hz, ms: [Journey.jump] is per this long. */
const FRAME_MS = 1000 / 60;
/**
 * Spec 0179 -- a casting card's journey through the frames: by the card's id
 * on the casting element ([card]), until it is gone, ending on [stackId].
 */
function journeyOf(seen: Frame[], card: string): Journey | null {
  const at = seen.map((f) => f.casts.find((c) => c.card === card) ?? null);
  const first = at.findIndex((c) => c !== null);
  if (first < 0) return null;
  let last = first;
  at.forEach((c, i) => {
    if (c) last = i;
  });
  const elements = new Set(at.flatMap((c) => (c ? [c.el] : []))).size;
  // Moves are read from the last frame it waited at its place (its rise from
  // the hand is a Glide of its own, spec 0042): the hand-off and the journey.
  const set = at.findIndex((c) => c?.leaving);
  const from = Math.max(first, set > 0 ? set - 1 : last);
  let gaps = 0;
  let jump = 0;
  let jumpPx = 0;
  let jumpMs = 0;
  let grow = 0;
  let weakest = 1;
  let solid = false;
  let turnFrames = 0;
  let turnFrom: Cast | null = null;
  let turnMove = 0;
  let stalls = 0;
  for (let i = first; i <= last; i += 1) {
    const c = at[i];
    if (!c) {
      gaps += 1;
      continue;
    }
    if (c.opacity > 0.99) solid = true;
    if (solid && i >= from) weakest = Math.min(weakest, c.opacity);
    const p = at[i - 1];
    if (i > from && p && seen[i]!.t - seen[i - 1]!.t > STALL_MS) stalls += 1;
    else if (i > from && p) {
      const px = Math.hypot(c.x + c.w / 2 - p.x - p.w / 2, c.y + c.h / 2 - p.y - p.h / 2);
      const f = seen[i]!;
      const q = seen[i - 1]!;
      const ms = f.ft !== undefined && q.ft !== undefined ? f.ft - q.ft : f.t - q.t;
      const perFrame = (px * FRAME_MS) / Math.max(ms, FRAME_MS);
      if (perFrame > jump) [jump, jumpPx, jumpMs] = [perFrame, px, ms];
      grow = Math.max(grow, Math.abs(c.w - p.w) / p.w);
    }
    if (c.turning && c.back) {
      turnFrames += 1;
      turnFrom ??= c;
      turnMove = Math.max(
        turnMove,
        Math.hypot(
          c.x + c.w / 2 - turnFrom.x - turnFrom.w / 2,
          c.y + c.h / 2 - turnFrom.y - turnFrom.h / 2,
        ),
      );
    }
  }
  const end = at[last]!;
  const off = (s: Slot) =>
    Math.max(
      Math.abs(s.x - end.x),
      Math.abs(s.y - end.y),
      Math.abs(s.x + s.w - end.x - end.w),
      Math.abs(s.y + s.h - end.y - end.h),
    );
  // The stack card that took over: the nearest one drawn solid the frame after.
  const after = (seen[last + 1]?.stack ?? []).filter((s) => s.o > 0.95);
  const landing = after.length ? Math.min(...after.map(off)) : null;
  const still = at[from];
  const travelFrames = at
    .slice(from, last + 1)
    .filter(
      (c) =>
        c &&
        still &&
        c.leaving &&
        Math.max(Math.abs(c.x - still.x), Math.abs(c.y - still.y), Math.abs(c.w - still.w)) > 2 &&
        Math.max(Math.abs(c.x - end.x), Math.abs(c.y - end.y), Math.abs(c.w - end.w)) > 2,
    ).length;
  return {
    card,
    elements,
    gaps,
    jump,
    jumpPx,
    jumpMs,
    grow,
    weakest,
    landing,
    turnFrames,
    turnMove,
    travelFrames,
    stalls,
  };
}
/** Any stack card drawn half-faded (between 5% and 95%) in these frames: the fades Standard 5 removed. */
const halfFaded = (seen: Frame[]) =>
  seen.flatMap((f) =>
    f.stack.filter((s) => s.o > 0.05 && s.o < 0.95).map((s) => `${s.id}@${Math.round(f.t)}`),
  );

/** Spec 0179 -- a few screenshots of both pages over [ms], for the frame strip. */
async function strip(pages: [Page, string][], name: string, ms: number) {
  const dir = process.env.PROXIC_STRIP;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  await Promise.all(
    pages.map(async ([page, seat]) => {
      let n = 0;
      while (Date.now() - t0 < ms) {
        const at = Date.now() - t0;
        await page
          .screenshot({
            path: join(dir, `${name}-${seat}-${String(at).padStart(4, "0")}.jpg`),
            type: "jpeg",
            quality: 70,
          })
          .catch(() => undefined);
        n += 1;
      }
      return n;
    }),
  );
}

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
    // Spec 0179.
    shockStrip: false,
    counterStrip: false,
    aimSeen: null as null | {
      own: Box | null;
      shock: Box | null;
      caption: Box | null;
      opacity: number;
    },
    hover: null as null | { opacities: number[]; seeThrough: boolean; z: string[] },
    journeys: null as null | Record<string, Journey | null>,
    faded: null as null | string[],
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
              // Spec 0179 -- the answer case: its own card beside the stack.
              const own = guest.locator(".gs-cast:not(.gs-cast-leaving)");
              const boxOf = async (l: ReturnType<Page["locator"]>) =>
                (await l.count())
                  ? await l.first().evaluate((e) => {
                      const r = e.getBoundingClientRect();
                      return { x: r.x, y: r.y, w: r.width, h: r.height };
                    })
                  : null;
              st.aimSeen = {
                own: await boxOf(own),
                shock: await boxOf(pick),
                caption: await boxOf(guest.locator(".bf-stack-caption")),
                opacity: (await own.count())
                  ? await own.first().evaluate((e) => Number(getComputedStyle(e).opacity))
                  : 0,
              };
              // Spec 0179 (E2 B) -- the real mouse over its card, the stack, and back:
              // nothing fades, nothing comes forward.
              const opacities: number[] = [];
              const z: string[] = [];
              let seeThrough = false;
              const look = async () => {
                if (await own.count()) {
                  opacities.push(
                    await own.first().evaluate((e) => Number(getComputedStyle(e).opacity)),
                  );
                  if ((await own.first().getAttribute("data-see-through")) === "true")
                    seeThrough = true;
                }
                z.push(
                  (await guest
                    .locator(".bf-stack-slot")
                    .evaluateAll((els) =>
                      els.map((e) => (e as HTMLElement).style.zIndex).join(","),
                    )) ?? "",
                );
              };
              for (const target of [own, pick, own, pick]) {
                const at = st.aimSeen && (await boxOf(target));
                if (!at) continue;
                await guest.mouse.move(at.x + at.w / 2, at.y + at.h / 2, { steps: 8 });
                await guest.waitForTimeout(250);
                await look();
              }
              st.hover = { opacities, seeThrough, z };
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
              // Spec 0179 -- the frame strip (PROXIC_STRIP only).
              if (isHost && st.shockAimed && !st.shockStrip) {
                st.shockStrip = true;
                await strip(
                  [
                    [host, "host"],
                    [guest, "guest"],
                  ],
                  "shock",
                  4_000,
                );
              }
              if (!isHost && st.islandsPaid === 2 && !st.counterStrip) {
                st.counterStrip = true;
                await strip(
                  [
                    [guest, "guest"],
                    [host, "host"],
                  ],
                  "counterspell",
                  4_500,
                );
              }
            }
            continue;
          }
        }

        // --- Shock countered: back in the host's graveyard, the Goblin alive.
        if (st.counterAimed && !st.countered && (await stackCount(host)) === 0) {
          if (
            (await graveCount(host, "viewer")) >= 1 &&
            (await graveCount(host, "opponent")) >= 1
          ) {
            st.countered = true;
            // Spec 0179 -- both journeys, from both seats' frames.
            const [h, g] = [await frames(host), await frames(guest)];
            const ids = (seen: Frame[]) => [
              ...new Set(seen.flatMap((f) => f.casts.map((c) => c.card))),
            ];
            const named = (seen: Frame[], seat: string) =>
              Object.fromEntries(
                ids(seen).map((id, i) => [
                  `${seat}:${i === 0 ? "shock" : "counterspell"}`,
                  journeyOf(seen, id),
                ]),
              );
            st.journeys = { ...named(h, "host"), ...named(g, "guest") };
            st.faded = [...halfFaded(h), ...halfFaded(g)];
            writeFileSync(join(SHOTS, "0179-frames-host.json"), JSON.stringify(h));
            writeFileSync(join(SHOTS, "0179-frames-guest.json"), JSON.stringify(g));
          }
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
        // Spec 0179 -- the Counterspell's planned exchange: no catch-all
        // either (its card must land before anyone passes). The guest's own
        // countdown passes for it; the host passes once its card has landed.
        if (st.counterAimed && !st.countered && (await stackCount(page)) > 0) {
          if (
            isHost &&
            (await priorityHere(page)) &&
            (await page.locator(".gs-cast").count()) === 0
          )
            await clickNow(passButton(page));
          else await page.waitForTimeout(200);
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
    // 4. Spec 0179 -- one card, one journey; no fades; the answer case; their back turns in place.
    const journeys = st.journeys;
    expect(journeys, "both journeys read from both pages").not.toBeNull();
    for (const key of ["host:shock", "guest:shock", "host:counterspell", "guest:counterspell"]) {
      const j = journeys![key];
      expect(j, `${key}: its casting card was drawn`).not.toBeNull();
      expect(j!.elements, `${key}: one element all the way`).toBe(1);
      expect(j!.gaps, `${key}: no frame without it until it landed`).toBe(0);
      expect(j!.jump, `${key}: no jump between frames (px per 60 Hz frame)`).toBeLessThan(40);
      expect(j!.grow, `${key}: no sudden size change between frames`).toBeLessThan(0.12);
      expect(j!.weakest, `${key}: solid as it travels`).toBeGreaterThan(0.99);
      expect(j!.travelFrames, `${key}: seen travelling, frame by frame`).toBeGreaterThan(8);
      expect(j!.landing, `${key}: it ends on the stack card that takes over (px)`).not.toBeNull();
      expect(j!.landing!, `${key}: it ends on the stack card that takes over (px)`).toBeLessThan(4);
    }
    // The other player's back turns face up where it waits, on that same element.
    for (const key of ["host:counterspell", "guest:shock"]) {
      expect(journeys![key]!.turnFrames, `${key}: seen turning`).toBeGreaterThan(0);
      expect(journeys![key]!.turnMove, `${key}: turned in place (px)`).toBeLessThan(2);
    }
    expect(st.faded, "no stack card half-faded in any frame").toEqual([]);
    // The answer case, on the guest's own screen.
    const aim = st.aimSeen;
    expect(aim?.own, "the guest's own Counterspell card while it aims").toBeTruthy();
    expect(aim!.shock, "the Shock it answers").toBeTruthy();
    expect(overlap(aim!.own!, aim!.shock!), "its card never over the Shock").toBe(0);
    if (aim!.caption)
      expect(overlap(aim!.own!, aim!.caption), "nor over the line under it").toBe(0);
    expect(aim!.shock!.w, "the guest's stack readable while it aims (one size)").toBeGreaterThan(
      aim!.own!.w,
    );
    expect(aim!.opacity).toBeGreaterThan(0.99);
    // Pointing over the stack: nothing fades, nothing comes forward.
    expect(st.hover?.seeThrough, "never see-through over the stack").toBe(false);
    expect(Math.min(...st.hover!.opacities)).toBeGreaterThan(0.99);
    expect(new Set(st.hover!.z).size, "the stack's order unchanged while pointed at").toBe(1);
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
    console.log(`0179 journeys: ${JSON.stringify(st.journeys)}`);
    await host.screenshot({ path: join(SHOTS, "0174-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0174-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
