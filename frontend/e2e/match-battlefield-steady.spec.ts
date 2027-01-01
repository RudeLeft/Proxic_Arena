// The battlefield holds still, in a real game on the real server,
// played by real clicks at 1920 x 1080, both pages' places recorded every frame:
//
//  - tapping lands to pay moves no other permanent (item 2);
//  - one of three piled Prodigal Sorcerers taps: the pile stays, it steps out beside it (7);
//  - a click while a countdown ring runs takes no time off it (8);
//  - the window changes size while the attackers step forward: they carry on, no snap (9);
//  - an equipped attacker wears the same attack ring as another (10);
//  - two blockers of one attacker keep their order when one is pumped (11);
//  - a flyer that dies leaves from where it floats (14);
//  - an attack leaves the other flyers' sway as it was (18).
//
// Dealt. The deck is protocol/fixtures/steady-deck; locally:
//
//   node ci/tests/ci-decks.mjs --only steady-deck.zip

import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { deckZip, shooter, still } from "./game-kit";
import {
  freshDeck,
  groupPregame,
  playLive,
  tableCard,
  type Recipe,
  type StepHandler,
} from "./groups-driver";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { cardsAtRest, clearEverything, sharedDeck, startAMatch, tableCards } from "./match-helpers";
import { until } from "./waits";

const SHOTS = join(process.env.PROXIC_SHOTS ?? "test-results/seen", "0256");
const FULL = { width: 1920, height: 1080 };

const recipe = {
  group: "steady",
  card: "Craw Giant",
  seat1: {
    hand: ["Concentrate", "Lightning Bolt", "Giant Growth", "Raging Goblin", "Faerie Macabre"],
    battlefield: [
      ...["Island", "Island", "Island", "Forest", "Forest", "Forest"],
      ...["Mountain", "Mountain", "Mountain", "Plains", "Plains", "Swamp", "Swamp", "Wastes"],
      ...["Sol Ring", "Millstone", "Mind Stone", "Fellwar Stone"],
      ...["Rod of Ruin", "Jayemdae Tome", "Icy Manipulator", "Aladdin's Ring", "Bonesplitter"],
      ...["Prodigal Sorcerer", "Craw Giant", "Prodigal Sorcerer", "Prodigal Sorcerer"],
      ...["Wind Drake", "Serra Angel", "Air Elemental"],
    ],
  },
  seat2: {
    hand: ["Plains", "Plains", "Plains"],
    battlefield: ["Plains", "Plains", "Hill Giant", "Hill Giant", "Storm Crow"],
  },
  steps: [
    { custom: "record" },
    { cast: "Concentrate" },
    { pass: "resolved" },
    { custom: "onlyLandsMoved" },
    { activate: "Prodigal Sorcerer" },
    { target: "opponent" },
    { custom: "ringKept" },
    { pass: "resolved" },
    { custom: "pileKept" },
    { custom: "record" },
    { cast: "Lightning Bolt" },
    { target: "Storm Crow" },
    { pass: "resolved" },
    { custom: "crowLeaves" },
    { activate: "Bonesplitter" },
    { target: "Craw Giant" },
    { pass: "resolved" },
    { cast: "Raging Goblin" },
    { pass: "resolved" },
    { custom: "armResize" },
    { attack: ["Craw Giant", "Wind Drake", "Raging Goblin"] },
    { custom: "resized" },
    { custom: "attacking" },
    { seat: 2, block: ["Hill Giant", "Hill Giant", "Craw Giant"] },
    { custom: "blocked" },
    { cast: "Giant Growth" },
    { target: "Hill Giant" },
    { pass: "resolved" },
    { custom: "blockersKept" },
  ],
  witness: {},
} as unknown as Recipe;

type Spot = { name: string; zone: string; x: number; y: number; sway: number };
type Frame = {
  ms: number;
  width: number;
  cards: Record<string, Spot>;
  leaving: Record<string, Spot>;
};

/** Every frame: where each card's place is, and how far its picture floats off it. */
function recorder() {
  const page = window as unknown as { steady: Frame[] | null };
  page.steady = null;
  const spot = (slot: HTMLElement, card: HTMLElement): Spot => {
    const [s, c] = [slot.getBoundingClientRect(), card.getBoundingClientRect()];
    return {
      name: card.querySelector(".bf-name")?.textContent ?? "",
      zone: card.dataset["zone"] ?? "",
      x: s.x + s.width / 2,
      y: s.y + s.height / 2,
      sway: c.y + c.height / 2 - (s.y + s.height / 2),
    };
  };
  const tick = () => {
    if (page.steady) {
      const frame: Frame = {
        ms: performance.now(),
        width: innerWidth,
        cards: {},
        leaving: {},
      };
      for (const slot of document.querySelectorAll<HTMLElement>(".bf-cards .bf-slot")) {
        const card = slot.querySelector<HTMLElement>(".bf-card[data-object-id]");
        if (card) frame.cards[card.dataset["objectId"]!] = spot(slot, card);
      }
      for (const ghost of document.querySelectorAll<HTMLElement>("[data-ghost-of]")) {
        const card = ghost.querySelector<HTMLElement>(".bf-card");
        if (card) frame.leaving[ghost.dataset["ghostOf"]!] = spot(ghost, card);
      }
      page.steady.push(frame);
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const record = (page: Page) =>
  page.evaluate(() => void ((window as unknown as { steady: Frame[] }).steady = []));
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { steady: Frame[] }).steady);

/** Cards of [name] on a page's table, left to right: how many each pile holds, and where. */
const piles = (page: Page, name: string) =>
  tableCards(page, name).evaluateAll((cards) =>
    cards
      .map((card) => ({
        count: Number((card as HTMLElement).dataset["pile"] ?? 1),
        tapped: (card as HTMLElement).dataset["tapped"] === "true",
        x: Math.round(card.closest(".bf-slot")!.getBoundingClientRect().x),
      }))
      .sort((a, b) => a.x - b.x),
  );
const shadow = (card: Locator) => card.evaluate((el) => getComputedStyle(el).boxShadow);

const snap = shooter(SHOTS);

/** The first countdown ring on the page: how much of it is left as drawn (0 to 1), and its whole time. */
const ringLeft = (page: Page) =>
  page.evaluate(() => {
    for (const ring of document.querySelectorAll(".gs-coin-ring")) {
      const run = ring.getAnimations().find((a) => a.playState === "running");
      const time = run?.effect?.getComputedTiming();
      if (time) return { left: 1 - (time.progress ?? 1), whole: Number(time.duration) };
    }
    return null;
  });

const STEPS: Record<string, StepHandler> = {
  async record({ pages }) {
    // A turn that has just begun may still be giving the cards their new size.
    for (const page of [pages[1], pages[2]]) await cardsAtRest(page);
    await record(pages[1]);
    await record(pages[2]);
    return true;
  },

  async onlyLandsMoved({ pages }) {
    const all = await frames(pages[1]);
    const lands = await pages[1]
      .locator('.bf-cards button[data-zone^="viewer:land"][data-tapped="true"]')
      .count();
    expect(lands, "lands were tapped to pay").toBeGreaterThan(0);
    const first = all[0]!.cards;
    const others = Object.keys(first).filter((id) =>
      /^viewer:(other|creature)/.test(first[id]!.zone),
    );
    expect(others.length).toBeGreaterThan(12);
    const moved = others.filter((id) =>
      all.some(({ cards }) => {
        const now = cards[id];
        return now && Math.hypot(now.x - first[id]!.x, now.y - first[id]!.y) >= 1;
      }),
    );
    expect(
      moved.map((id) => first[id]!.name),
      "nothing but the lands moved while they were tapped",
    ).toEqual([]);
    await snap(pages[1], "2-lands-tapped");
    return true;
  },

  async ringKept({ pages, mark }) {
    // Once the ability is on the stack, the ring is waited for here, frame by
    // frame. Saying "not yet" handed the turn back to the driver, whose routine answers
    // the act button -- and while the ability rests, that button's "Resolves in" is
    // "choose it to resolve it now": on CI 51548192570 it was clicked 50 ms after the
    // ring came, between two of this step's looks, and the ability resolved at once.
    if ((await pages[1].locator('[data-zone="stack"]').count()) > 0) {
      await pages[1]
        .waitForFunction(
          () =>
            [...document.querySelectorAll(".gs-coin-ring")].some((ring) =>
              ring.getAnimations().some((run) => {
                const time = run.effect?.getComputedTiming();
                return run.playState === "running" && 1 - (time?.progress ?? 1) >= 0.2;
              }),
            ),
          null,
          { polling: "raf", timeout: 5_000 },
        )
        .catch(() => undefined);
    }
    for (const page of [pages[1], pages[2]]) {
      const before = await ringLeft(page);
      if (!before || before.left < 0.2) continue;
      const pressed = Date.now();
      await page.mouse.click(700, 780); // bare table
      // A fifth of a second later by the ring's own clock (a hurried ring is there at once).
      const gone = 1 - before.left + 200 / before.whole;
      await until(async () => 1 - ((await ringLeft(page))?.left ?? 0) >= gone, 3_000, 50);
      const after = await ringLeft(page);
      const share = (Date.now() - pressed) / before.whole;
      // A hurried ring is over a tenth of a second later,
      // so a ring gone after the click is a failure, never a 0 that may pass.
      if (!after) return "the countdown ring was gone after a click on the bare table";
      expect(after.left, "the ring lost only the time that went by").toBeGreaterThan(
        before.left - share - 0.1,
      );
      return true;
    }
    // C-17 d, e: the ability not on the stack yet is "not yet"; on it with no ring for
    // 5 s, or gone before a ring was caught, ends the game at once with the reason.
    if ((await pages[1].locator('[data-zone="stack"]').count()) > 0) {
      mark["ringWait"] ??= Date.now();
      return Date.now() - (mark["ringWait"] as number) > 5_000
        ? "the ability waited on the stack with no countdown ring"
        : false;
    }
    return mark["ringWait"] ? "the ability resolved before its countdown ring was caught" : false;
  },

  async pileKept({ pages }) {
    const sorcerers = await piles(pages[1], "Prodigal Sorcerer");
    const [giant] = await piles(pages[1], "Craw Giant");
    await snap(pages[1], "7-pile-kept");
    expect(sorcerers.map(({ count, tapped }) => ({ count, tapped }))).toEqual([
      { count: 2, tapped: false },
      { count: 1, tapped: true },
    ]);
    // The pile first, as before; the one that tapped right beside it, then the Giant.
    expect(sorcerers[1]!.x).toBeLessThan(giant!.x);
    return true;
  },

  async crowLeaves({ pages }) {
    for (const page of [pages[1], pages[2]]) {
      const crow = (await frames(page))[0]!.cards;
      const id = Object.keys(crow).find((c) => crow[c]!.name === "Storm Crow")!;
      // The spell is off one page's stack before the other page has drawn the Crow's death.
      const leftAt = async () => (await frames(page)).findIndex((frame) => frame.leaving[id]);
      await expect
        .poll(leftAt, { message: "it was seen leaving", timeout: 10_000 })
        .toBeGreaterThan(0);
      const all = await frames(page);
      const at = all.findIndex((frame) => frame.leaving[id]);
      const [last, first] = [all[at - 1]!.cards[id]!, all[at]!.leaving[id]!];
      expect(last.sway, "it was floating").toBeLessThan(-3);
      expect(Math.abs(first.x - last.x), "it sets off from where it was").toBeLessThan(2.5);
      expect(
        Math.abs(first.y + first.sway - (last.y + last.sway)),
        "it sets off from where it floated",
      ).toBeLessThan(2.5);
    }
    return true;
  },

  /** The first card that steps forward on the host's page is slowed, so the window can change under it. */
  async armResize({ pages }) {
    await record(pages[1]);
    await record(pages[2]);
    await pages[1].evaluate((wide) => {
      const look = () => {
        if (innerWidth !== wide) return;
        const moving = [...document.querySelectorAll<HTMLElement>(".bf-cards .bf-slot.bf-moving")];
        const slot = moving.find((s) => s.querySelector('.bf-card[data-attacking="true"]'));
        for (const run of slot?.getAnimations() ?? []) run.playbackRate = 0.05;
        const card = slot?.querySelector<HTMLElement>(".bf-card")?.dataset["objectId"];
        if (card) document.body.dataset["stepping"] = card;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    }, FULL.width);
    return true;
  },

  async resized({ pages }) {
    const [page] = [pages[1]];
    const id = await page.evaluate(() => document.body.dataset["stepping"] ?? null);
    if (!id) {
      // Missed: an attacker stands at its place before one was caught moving.
      const attacking = await page.locator('.bf-card[data-attacking="true"]').count();
      const moving = await page.locator(".bf-cards .bf-slot.bf-moving").count();
      expect(attacking === 0 || moving > 0, "no attacker was caught stepping forward").toBe(true);
      return false;
    }
    // On its way: 0.4 s drawn since it set off, then half a second drawn at the new size.
    const drawnFor = async (width?: number) => {
      const seen = (await frames(page)).filter((frame) => !width || frame.width === width);
      return seen.length < 3 ? 0 : seen.at(-1)!.ms - seen[0]!.ms;
    };
    const setOff = await drawnFor();
    await until(async () => (await drawnFor()) >= setOff + 400, 5_000, 20);
    await page.setViewportSize({ width: 1600, height: 900 });
    await until(async () => (await drawnFor(1600)) >= 500, 5_000, 20);
    const all = await frames(page);
    // Just before the change, and half a second after it.
    const at = all.findIndex((frame) => frame.width === 1600);
    expect(at).toBeGreaterThan(0);
    const [before, after] = [all[at - 2]!.cards[id]!, all.at(-1)!.cards[id]!];
    // The end of its movement, and its place once that is over.
    const [end, rest] = await page.locator(`.bf-card[data-object-id="${id}"]`).evaluate((card) => {
      const slot = card.closest<HTMLElement>(".bf-slot")!;
      const middle = () => {
        const r = slot.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      };
      const runs = slot.getAnimations();
      for (const run of runs) run.currentTime = Number(run.effect!.getComputedTiming().endTime) - 1;
      const last = middle();
      for (const run of runs) run.finish();
      return [last, middle()] as const;
    });
    const far = Math.hypot(rest.x - before.x, rest.y - before.y);
    expect(far, "it was still on its way").toBeGreaterThan(40);
    expect(
      Math.hypot(after.x - before.x, after.y - before.y),
      "it went on from where it was, not straight to its place",
    ).toBeLessThan(far * 0.4);
    expect(
      Math.hypot(end.x - rest.x, end.y - rest.y),
      "it lands at its place in the new size, with no leap",
    ).toBeLessThan(2);
    await page.setViewportSize(FULL);
    return true;
  },

  async attacking({ pages }) {
    const page = pages[1];
    const giant = tableCard(page, "Craw Giant");
    if ((await giant.getAttribute("data-attacking")) !== "true") return false;
    const goblin = tableCard(page, "Raging Goblin");
    // C-17 b: the Goblin wears a ring at all, or two "none"s would compare equal.
    await expect
      .poll(() => shadow(goblin), {
        message: "the attacking Goblin wears the attack ring",
      })
      .not.toBe("none");
    // At rest: rings compared as they stay. Both are read each time: the window has just gone back
    // to its full size (`resized`), and the two cards need not have grown with it yet.
    await expect(async () => {
      const ring = await shadow(goblin);
      expect(await shadow(giant), "the equipped Giant wears the attack ring").toContain(ring);
    }).toPass({ timeout: 15_000 });
    // Attacking the turn it came: no zZz.
    await expect(tableCard(page, "Raging Goblin").locator(".bf-zz")).toHaveCount(0);
    await snap(page, "4-10-attacking");
    // On the other page, the flyers that stayed home sway on, never hopping.
    for (const name of ["Serra Angel", "Air Elemental"]) {
      const sways = (all: Frame[]) =>
        all.slice(1).flatMap((now, i) => {
          const was = all[i]!;
          const id = Object.keys(now.cards).find((c) => now.cards[c]!.name === name);
          if (!id || !was.cards[id] || now.ms - was.ms > 60) return [];
          return [Math.abs(now.cards[id]!.sway - was.cards[id].sway)];
        });
      // A slow machine draws few frames: looked at until there are enough to judge by.
      let hops: number[] = [];
      await until(async () => (hops = sways(await frames(pages[2]))).length > 50, 20_000, 200);
      expect(hops.length, `${name} was seen swaying`).toBeGreaterThan(50);
      expect(Math.max(...hops), `${name}'s sway never hops`).toBeLessThan(1.5);
    }
    return true;
  },

  async blocked({ pages }) {
    const page = pages[1];
    if ((await page.locator('.bf-card[data-blocking="true"]').count()) < 2) return false;
    for (const each of [pages[1], pages[2]]) {
      await cardsAtRest(each);
      await record(each);
    }
    // C-17 a: Change split is drawn for the doubly blocked Giant, or this step fails.
    const split = page.locator(".bf-split");
    await expect(split, "Change split is drawn").toHaveCount(1, { timeout: 10_000 });
    await still(page);
    const over = await split.evaluate((button) => {
      const b = button.getBoundingClientRect();
      return [...document.querySelectorAll(".bf-cards :is(.bf-name, .bf-tag-name)")]
        .filter((name) => {
          const n = name.getBoundingClientRect();
          return n.left < b.right && n.right > b.left && n.top < b.bottom && n.bottom > b.top;
        })
        .map((name) => name.textContent);
    });
    await snap(page, "17-change-split");
    expect(over, "Change split covers no card's name").toEqual([]);
    return true;
  },

  async blockersKept({ pages }) {
    await snap(pages[1], "11-blockers");
    for (const page of [pages[1], pages[2]]) {
      await expect(tableCard(page, "6/6"), "one of them is pumped").toBeVisible();
      const all = await frames(page);
      const orders = all.map(({ cards }) =>
        Object.keys(cards)
          .filter((id) => cards[id]!.name === "Hill Giant" && /creature/.test(cards[id]!.zone))
          .sort((a, b) => cards[a]!.x - cards[b]!.x)
          .join(" "),
      );
      expect(orders[0]!.split(" "), "two blockers side by side").toHaveLength(2);
      expect([...new Set(orders)], "they never swapped").toHaveLength(1);
    }
    return true;
  },
};

test("the battlefield holds still while lands tap, piles split, flyers die and creatures fight", async ({
  browser,
}) => {
  mkdirSync(SHOTS, { recursive: true });
  const open = async () => {
    const context = await browser.newContext({ viewport: FULL });
    await context.addInitScript(recorder);
    return context.newPage();
  };
  const host = await open();
  await signIn(host);
  await clearEverything(host);
  const guest = await open();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  try {
    await freshDeck(host, deckZip("steady-deck.zip"));
    const deck = await sharedDeck(host, guest, deckZip("steady-deck.zip"));
    await startAMatch(host, guest, deck, {
      deal: { host: recipe.seat1!, guest: recipe.seat2! },
      settle: false,
    });
    await groupPregame(host, guest, 1);
    await playLive({ 1: host, 2: guest }, recipe, "0256", STEPS, 300_000);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
