// Four moves of a cast, watched frame by frame in a real game
// with real clicks:
//
//   1  a card cast from the hand is drawn once: no copy of it goes to the graveyard
//   2  cancelled, only the big card goes back to the hand
//   3  the box about the card shows once the card is at its place, while its
//      lands, its targets and Cancel answer before that
//   4  the mana orb leaves the land that was clicked and lands on the circle it
//      pays, also when the land is clicked while the card is still rising
//
// Both players use the stack hand-off deck; locally:
//
//   node ci/tests/ci-decks.mjs --only stack-hand-off-deck.zip

import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { choosableOn, deckZip, lit, onBoard, stackCount, still } from "./game-kit";
import { groupPregame } from "./groups-driver";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  matchPanel,
  PAYING,
  realClick,
  sharedDeck,
  startAMatch,
} from "./match-helpers";

const pkg = deckZip("stack-hand-off-deck.zip");

interface Spot {
  x: number;
  y: number;
  w: number;
}
interface Frame {
  t: number;
  /** Every picture of the watched card drawn now, wherever it is. */
  cards: Spot[];
  /** The big casting card, while it is being cast. */
  big: Spot | null;
  /** A question's box is on the screen. */
  box: boolean;
  orb: Spot | null;
  /** Where that orb's flight begins and ends, whichever frames of it are drawn. */
  flight: [Spot, Spot] | null;
  /** The circle the orb pays. */
  circle: Spot | null;
}

/** Records the card named [name] on every frame, until `stop`. */
const watch = (page: Page, name: string) =>
  page.evaluate((name) => {
    const frames: Frame[] = [];
    const start = performance.now();
    const spot = (el: Element): Spot => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
    };
    const drawn = (el: Element) => {
      let solid = 1;
      for (let at: Element | null = el; at; at = at.parentElement)
        solid *= Number(getComputedStyle(at).opacity);
      return solid > 0.15;
    };
    const w = window as unknown as { stopWatch: () => Frame[] };
    let on = true;
    w.stopWatch = () => {
      on = false;
      return frames;
    };
    let id: string | undefined;
    const flights = new Map<Element, [Spot, Spot]>();
    const flightOf = (el: Element): [Spot, Spot] | null => {
      const known = flights.get(el);
      const run = el.getAnimations()[0];
      if (known || !run) return known ?? null;
      const now = run.currentTime;
      const { delay, endTime } = run.effect!.getComputedTiming();
      const at = (time: number) => {
        run.currentTime = time;
        return spot(el);
      };
      const ends: [Spot, Spot] = [at(Number(delay)), at(Number(endTime) - 1)];
      run.currentTime = now;
      flights.set(el, ends);
      return ends;
    };
    const tick = () => {
      if (!on) return;
      const big = document.querySelector<HTMLElement>(".gs-cast");
      id ??= big?.dataset.objectId;
      // A leaving card's ghost says whose it is; the rest are the card's own buttons.
      const cards = [
        ...document.querySelectorAll(
          `.gs-cast, .bf-cards [data-object-id="${id}"], [data-ghost-of="${id}"] > .bf-card`,
        ),
        ...[...document.querySelectorAll('button[data-zone="stack"]')].filter((b) =>
          // Its name on its bar, or its hover note (a whole card; the owner's choice).
          (
            b.querySelector(".bf-name")?.textContent ??
            b.getAttribute("data-hover-note") ??
            ""
          ).includes(name),
        ),
      ];
      const orbs = [...document.querySelectorAll(".gs-ball")].filter(
        (o) => drawn(o) && o.getBoundingClientRect().width > 12,
      );
      const circle = document.querySelector(".gs-cast-pip[data-ball]");
      frames.push({
        t: performance.now() - start,
        cards: id ? [...new Set(cards)].filter(drawn).map(spot) : [],
        big: big && !big.dataset.journey ? spot(big) : null,
        box: document.querySelector(".gs-win") !== null,
        orb: orbs[0] ? spot(orbs[0]) : null,
        flight: orbs[0] ? flightOf(orbs[0]) : null,
        circle: circle ? spot(circle) : null,
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, name);
const stop = (page: Page) =>
  page.evaluate(() => (window as unknown as { stopWatch: () => Frame[] }).stopWatch());

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const round = (s: Spot) => `(${Math.round(s.x)},${Math.round(s.y)}) ${Math.round(s.w)} wide`;

/** Frames with two pictures of the card in two places. */
const twice = (frames: Frame[]) =>
  frames
    .filter((f) => f.cards.some((a) => f.cards.some((b) => apart(a, b) > 12)))
    .map((f) => `${Math.round(f.t)} ms: ${f.cards.map(round).join(" and ")}`);

/** The box came, and never before the big card was at its place and its size. */
function boxAfterCard(frames: Frame[]) {
  const rest = frames.filter((f) => f.big).at(-1)!.big!;
  const first = frames.find((f) => f.box);
  expect(first, "the box comes").toBeTruthy();
  expect(apart(first!.big!, rest), "the card is at its place when the box comes").toBeLessThan(8);
  expect(Math.abs(first!.big!.w - rest.w), "and its size").toBeLessThan(8);
}

const centreOf = async (card: Locator): Promise<Spot> => {
  const b = (await card.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width };
};

/** The orb is seen flying, from [land] to its circle. */
function orbFrom(frames: Frame[], land: Spot) {
  const orb = frames.filter((f) => f.orb);
  expect(orb.length, "the orb flies").toBeGreaterThan(5);
  const [first, end] = [orb[0]!, orb.at(-1)!];
  expect(apart(first.flight![0], land), "it leaves the land that was clicked").toBeLessThan(40);
  expect(apart(end.flight![1], end.circle!), "it lands on its circle").toBeLessThan(12);
}

for (const height of [1080, 1440])
  test(`a cast, a cancel and a payment move as one card, at ${height}`, async ({ browser }) => {
    test.skip(!existsSync(pkg), "no stack hand-off deck package (CI builds it)");
    const viewport = { width: (height * 16) / 9, height };
    const host = await (await browser.newContext({ viewport })).newPage();
    const guest = await (await browser.newContext({ viewport })).newPage();
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    try {
      const deck = await sharedDeck(host, guest, pkg);
      await startAMatch(host, guest, deck, {
        settle: false,
        deal: {
          host: {
            hand: ["Shock", "Raging Goblin", "Raging Goblin", ...Array<string>(4).fill("Island")],
            battlefield: Array<string>(5).fill("Mountain"),
          },
          guest: { hand: Array<string>(7).fill("Island"), battlefield: [] },
        },
      });
      await groupPregame(host, guest);
      const cancel = matchPanel(host).locator("button.gs-act-cancel");
      const mountain = choosableOn(host, "viewer", /^Mountain/);
      const shock = lit(host, /^Shock/);
      await expect(shock).toBeVisible({ timeout: 60_000 });
      await still(host);

      // Shock rises, asks for its target, and is cancelled.
      await watch(host, "Shock");
      expect(await realClick(host, shock)).toBe(true);
      await expect(matchPanel(host).locator('.gs-win[data-kind="chooseTargetsFor"]')).toBeVisible();
      await still(host);
      expect(await realClick(host, cancel)).toBe(true);
      await expect(host.locator(".gs-cast")).toHaveCount(0);
      await expect(shock).toBeVisible();
      await still(host);
      const cancelled = await stop(host);
      expect(twice(cancelled), "Shock is drawn once").toEqual([]);
      boxAfterCard(cancelled);
      const journey = cancelled.filter((f) => !f.big && f.cards.length > 0);
      expect(journey.length, "the big card flies back").toBeGreaterThan(5);

      // Raging Goblin, its land clicked once its cost is asked: paying opens no box (the owner's choice).
      await still(host);
      await watch(host, "Raging Goblin");
      expect(await realClick(host, lit(host, /^Raging Goblin/))).toBe(true);
      await expect(matchPanel(host).locator(PAYING).first()).toBeVisible();
      await still(host);
      const land = await centreOf(mountain.first());
      await host.mouse.click(land.x, land.y);
      await expect.poll(() => stackCount(host)).toBe(1);
      await still(host);
      const paid = await stop(host);
      expect(twice(paid), "Raging Goblin is drawn once").toEqual([]);
      expect(paid.filter((f) => f.box).length, "paying opens no box").toBe(0);
      orbFrom(paid, land);

      // The second one, its land clicked as soon as the game takes it: the
      // card is still on its way up.
      await expect(onBoard(host, "viewer", /^Raging Goblin/)).toBeVisible({ timeout: 60_000 });
      await still(host);
      const next = await centreOf(mountain.first());
      await watch(host, "Raging Goblin");
      expect(await realClick(host, lit(host, /^Raging Goblin/))).toBe(true);
      await expect(cancel).toBeVisible();
      await host.mouse.click(next.x, next.y);
      await expect.poll(() => stackCount(host)).toBe(1);
      await still(host);
      const quick = await stop(host);
      expect(twice(quick), "Raging Goblin is drawn once").toEqual([]);
      orbFrom(quick, next);
    } finally {
      await clearEverything(host).catch(() => undefined);
      await host.context().close();
      await guest.context().close();
    }
  });
