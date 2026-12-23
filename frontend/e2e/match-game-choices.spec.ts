// Spec 0245 (Phase 12 Decision 107 S8 to S10) -- the game choices of Canvas 45, as the two
// players see them. Real clicks and a real mouse wheel, 1920x1080, AGENTS TEST-011 and TEST-012.
//
//   S8   18 spells and abilities on the stack: the wheel, a drag and the arrow marks roll the
//        name strips, the card in front never moves, no frame jumps; the mark turns gold while
//        one out of sight can be chosen, and Counterspell takes the one at the bottom.
//   S9   Peek, then Battering Craghorn face down: card backs, and the list as it was seen.
//   S10  Fact or Fiction's piles told to the player who splits them; "Choosing who goes first";
//        a rebalanced card's real name and the line in its window.
//
// The deck is protocol/fixtures/game-choices-deck; CI builds it; locally:
//
//   node ci/ci-decks.mjs --only game-choices-deck.zip
//
// PROXIC_GAME_CHOICES_DECK: another package of the same list (real pictures, local only).

import { test, expect, type Browser, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { deckZip, stackCount, still } from "./game-kit";
import {
  askedKind,
  clearAll,
  groupPregame,
  playLive,
  routine,
  type Pages,
  type Step,
} from "./groups-driver";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  realClick,
  type SeatDeal,
  seenText,
  sharedDeck,
  stackCard,
  startAMatch,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const pkg = process.env.PROXIC_GAME_CHOICES_DECK ?? deckZip("game-choices-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

/** One dealt game between two browsers, played by [play]; [look] sees them before it begins. */
async function game(
  browser: Browser,
  { host, guest, look }: { host: SeatDeal; guest: SeatDeal; look?: (p: Pages) => Promise<void> },
  played: (p: Pages) => Promise<void>,
) {
  mkdirSync(SHOTS, { recursive: true });
  const open = async () =>
    (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  const p = { 1: await open(), 2: await open() };
  try {
    await signIn(p[1]);
    await clearAll(p[1]);
    await signInAs(p[2], secondUser, secondPassword);
    await clearAll(p[2]);
    const deck = await sharedDeck(p[1], p[2], pkg);
    await startAMatch(p[1], p[2], deck, { deal: { host, guest }, settle: false });
    await look?.(p);
    await groupPregame(p[1], p[2], 1);
    await played(p);
  } finally {
    await clearAll(p[1]).catch(() => undefined);
    for (const page of [p[1], p[2]]) await page.context().close();
  }
}
const play = (pages: Pages, steps: Step[]) =>
  playLive(pages, { group: "0245", card: "", screen: "live", steps, witness: {} }, "0245", {});
/** [page] pays for what it is casting (and passes nothing), until [seen] shows [n] on the stack. */
const paid = (page: Page, seen: Page, n: number) =>
  expect
    .poll(
      async () => {
        if (!(await answerCardTray(page)) && (await askedKind(page)) !== "chooseSpellAbilityToPlay")
          await routine(page, false);
        return stackCount(seen);
      },
      { timeout: 60_000 },
    )
    .toBe(n);
const shot = async (page: Page, name: string) => {
  await still(page);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

// --- S8 -------------------------------------------------------------------------------------

const SEEN = ".bf-stack-slot:not([data-rolled])";
const mark = (page: Page, side: "above" | "below") =>
  page.locator(`[data-stack-more][data-stack-side="${side}"]`);
const markSays = async (page: Page, side: "above" | "below") =>
  (await mark(page, side).count()) === 0
    ? 0
    : Number(await mark(page, side).getAttribute("data-stack-more"));
/** The numbers on the strips in sight, front first. */
const numbers = (page: Page) =>
  page
    .locator(`${SEEN} [data-order]`)
    .evaluateAll((els) =>
      els.map((e) => Number(e.getAttribute("data-order"))).sort((a, b) => a - b),
    );
async function overTheStrips(page: Page) {
  const box = (await page.locator(`${SEEN} button[data-zone="stack"]`).last().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 14, { steps: 4 });
  return { x: box.x + box.width / 2, y: box.y + 14 };
}

type Frame = { t: number; at: Record<string, [number, number]> };
/** Where every stack card is, each frame, while [act] happens. */
async function frames(page: Page, act: () => Promise<void>): Promise<Frame[]> {
  await page.evaluate(() => {
    const w = window as unknown as { __f: Frame[]; __on: boolean };
    type Frame = { t: number; at: Record<string, [number, number]> };
    w.__f = [];
    w.__on = true;
    const look = (t: number) => {
      if (!w.__on) return;
      const at: Frame["at"] = {};
      for (const el of document.querySelectorAll('.bf-stack-slot button[data-zone="stack"]')) {
        const r = el.getBoundingClientRect();
        at[el.getAttribute("data-object-id")!] = [r.x, r.y];
      }
      w.__f.push({ t, at });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await act();
  await still(page, 4_000, 100);
  return page.evaluate(() => {
    const w = window as unknown as { __f: Frame[]; __on: boolean };
    w.__on = false;
    return w.__f;
  });
}
/** The farthest any card went between two frames no more than 40 ms apart, and how far the front card strayed. */
function moves(seen: Frame[], front: string) {
  let most = 0;
  let strayed = 0;
  let travelled = 0;
  for (let i = 1; i < seen.length; i += 1) {
    const [a, b] = [seen[i - 1]!, seen[i]!];
    for (const [id, [x, y]] of Object.entries(b.at)) {
      const was = a.at[id];
      if (!was) continue;
      const far = Math.hypot(x - was[0], y - was[1]);
      if (id === front) strayed = Math.max(strayed, far);
      travelled += far;
      if (b.t - a.t <= 40) most = Math.max(most, far);
    }
  }
  return { most, strayed, travelled, frames: seen.length };
}

test("S8: a stack longer than fits is rolled, and the one at the bottom is countered", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no game choices deck package (CI builds it)");
  const spells = [
    "Teferi's Protection",
    "Opt",
    "Brainstorm",
    "Fog",
    "Renewed Faith",
    "Think Twice",
  ];
  const lands = (n: number, name: string) => Array.from({ length: n }, () => name);
  await game(
    browser,
    {
      host: {
        hand: spells,
        battlefield: [
          "Guttersnipe",
          "Chrome Host Seedshark",
          ...lands(10, "Island"),
          ...lands(8, "Plains"),
          ...lands(3, "Forest"),
        ],
      },
      guest: { hand: ["Counterspell"], battlefield: lands(3, "Island") },
    },
    async (p) => {
      const [host, guest] = [p[1], p[2]];
      await play(
        p,
        spells.map((cast) => ({ cast })),
      );
      // The last one is still being paid for.
      await paid(host, host, 18);
      await guest.mouse.move(960, 540);
      await still(guest);

      // At rest: the next to happen in front, numbered 1; the mark counts the rest, and is not gold.
      const fit = (await numbers(guest)).length;
      expect(await numbers(guest)).toEqual(Array.from({ length: fit }, (_, i) => i + 1));
      expect(fit + (await markSays(guest, "above"))).toBe(18);
      expect(await markSays(guest, "below")).toBe(0);
      await expect(mark(guest, "above")).not.toHaveClass(/bf-stack-more-pick/);
      await shot(guest, "s8-1-at-rest");
      const front = (await guest
        .locator(`${SEEN} button[data-zone="stack"]`)
        .first()
        .getAttribute("data-object-id"))!;
      const strip = await guest.locator(SEEN).evaluateAll((els) => {
        const ys = els.map((e) => e.getBoundingClientRect().y).sort((a, b) => a - b);
        return ys[1]! - ys[0]!;
      });

      // The wheel, three notches: one strip each, gliding; the front card stays where it is.
      await overTheStrips(guest);
      const rolled = await frames(guest, async () => {
        for (let i = 0; i < 3; i += 1) {
          await guest.mouse.wheel(0, -100);
          await guest.waitForTimeout(120);
        }
      });
      const went = moves(rolled, front);
      console.log("S8 wheel", JSON.stringify({ ...went, strip }));
      expect(went.strayed).toBeLessThanOrEqual(0.5);
      expect(went.travelled).toBeGreaterThan(strip);
      expect(went.most, "no card jumps a whole strip in one frame").toBeLessThan(strip * 0.75);
      expect(await numbers(guest)).toEqual([
        1,
        ...Array.from({ length: fit - 1 }, (_, i) => i + 5),
      ]);
      expect(await markSays(guest, "below")).toBe(3);
      await shot(guest, "s8-2-rolled-halfway");

      // A drag down goes on, and lets go without choosing or opening anything.
      const at = await overTheStrips(guest);
      await guest.mouse.down();
      const dragged = await frames(guest, () =>
        guest.mouse.move(at.x, at.y + strip * 2.2, { steps: 12 }),
      );
      await guest.mouse.up();
      expect(moves(dragged, front).strayed).toBeLessThanOrEqual(0.5);
      expect(await markSays(guest, "below")).toBeGreaterThan(3);
      await expect(guest.locator(".gs-inspect")).toHaveCount(0);

      // The marks: a click on "N more" rolls on, to the very end; the last one is in sight there.
      while ((await mark(guest, "above").count()) > 0) {
        await realClick(guest, mark(guest, "above"));
        await still(guest, 4_000, 60);
      }
      expect((await numbers(guest)).at(-1)).toBe(18);
      expect(await markSays(guest, "below")).toBe(18 - fit);
      await guest.mouse.move(960, 900);
      await shot(guest, "s8-3-rolled-to-the-end");

      // Counterspell aims at something out of sight: something new is being cast, so back to rest, and gold.
      const act = host.locator("button.gs-act").first();
      await realClick(host, act);
      await expect
        .poll(() => askedKind(guest), { timeout: 30_000 })
        .toBe("chooseSpellAbilityToPlay");
      // (The host rolled away from rest meanwhile: what is added rolls it back, gliding.)
      await overTheStrips(host);
      for (let i = 0; i < 4; i += 1) await host.mouse.wheel(0, -100);
      await expect.poll(() => markSays(host, "below")).toBe(4);
      await realClick(
        guest,
        guest.locator('[data-zone="viewer:hand"]').filter({ hasText: "Counterspell" }).first(),
      );
      await expect.poll(() => askedKind(guest), { timeout: 30_000 }).toBe("chooseTargetsFor");
      await still(guest);
      while ((await mark(guest, "below").count()) > 0) {
        await realClick(guest, mark(guest, "below"));
        await still(guest, 4_000, 60);
      }
      await guest.mouse.move(960, 900);
      await expect(mark(guest, "above")).toHaveClass(/bf-stack-more-pick/);
      await shot(guest, "s8-4-choosable-and-gold");
      await overTheStrips(guest);
      while ((await mark(guest, "above").count()) > 0) {
        await guest.mouse.wheel(0, -100);
        await guest.waitForTimeout(60);
      }
      await still(guest);
      await shot(guest, "s8-5-rolled-to-the-one-it-can-counter");
      // Decision 110: the card being cast stands clear of the mark.
      const cast = (await guest.locator(".gs-cast").first().boundingBox())!;
      expect(cast.x + cast.width).toBeLessThan((await mark(guest, "below").boundingBox())!.x);
      const bottom = stackCard(guest, "Teferi's Protection");
      await expect(bottom).toHaveAttribute("data-choosable", "true");
      const back = await frames(host, async () => {
        // On its name strip: the rest of the card is behind the ones in front.
        const strip18 = await overTheStrips(guest);
        await guest.mouse.click(strip18.x, strip18.y);
        await expect.poll(() => askedKind(guest), { timeout: 30_000 }).not.toBe("chooseTargetsFor");
        await paid(guest, host, 19);
        await guest.screenshot({ path: `${SHOTS}/s8-6-countering-it.png` });
        expect(await markSays(host, "below"), "something was added: back to rest").toBe(0);
      });
      console.log("S8 rolls back", JSON.stringify(moves(back, "")));
      // The stack resolves from the front, so the one at the bottom leaves first only when it is countered.
      await expect
        .poll(
          async () => {
            for (const q of [guest, host])
              if (
                (await stackCount(q)) === 19 &&
                (await askedKind(q)) === "chooseSpellAbilityToPlay"
              )
                await realClick(q, q.locator("button.gs-act").first());
            return bottom.count();
          },
          { timeout: 60_000, intervals: [500] },
        )
        .toBe(0);
      expect(await stackCount(guest)).toBeGreaterThan(1);
      await shot(guest, "s8-7-countered");
    },
  );
});

// --- S9 -------------------------------------------------------------------------------------

test("S9: a hand you have seen, then a card played face down from it", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no game choices deck package (CI builds it)");
  await game(
    browser,
    {
      host: { hand: ["Peek"], battlefield: ["Island", "Island"] },
      guest: {
        hand: ["Battering Craghorn", "Willbender", "Opt", "Fog", "Island", "Mountain", "Plains"],
        battlefield: ["Island", "Island", "Mountain", "Mountain"],
      },
    },
    async (p) => {
      const [host, guest] = [p[1], p[2]];
      const theirs = host.locator('.bf-cards [data-zone="opponent:hand"]');
      await play(p, [{ cast: "Peek" }]);
      // By the test's own hand: [playLive] answers a target it waits for with the first one offered.
      const life = host.locator(".gs-seat-opponent .gs-life.gs-choosable");
      await expect(life).toBeVisible({ timeout: 30_000 });
      await realClick(host, life);
      await expect.poll(() => askedKind(host), { timeout: 30_000 }).not.toBe("chooseTargetsFor");
      await play(p, [{ pass: "resolved" }]);
      const close = host.locator(".gs-reveal").getByRole("button", { name: "Close", exact: true });
      if ((await close.count()) > 0) await realClick(host, close);
      await shot(host, "s9-1-after-peek");
      await play(p, [
        { pass: "turn" },
        // Its morph row (spec 0267 item 18: "Morph {1}{R}{R}", no bracketed reminder).
        { seat: 2, activate: "Battering Craghorn", contains: "Morph" },
      ]);
      await paid(guest, host, 1);
      await shot(host, "s9-2-face-down-on-the-stack");
      await play(p, [{ pass: "resolved" }]);
      await still(host);
      // Every card of the hand is a back again, and nothing on the page says which one left.
      await expect(theirs.filter({ hasText: /Willbender|Craghorn|Opt|Fog/ })).toHaveCount(0);
      // Spec 0260 item 5 (C-19): nor anywhere else the host can read, but the
      // host's own cards (the deck is shared).
      const own = '[data-controller="viewer"], [data-zone="viewer:hand"]';
      expect(await seenText(host, own)).not.toMatch(
        /Willbender|Battering Craghorn|\bOpt\b|\bFog\b/,
      );
      await shot(host, "s9-3-backs");
      await realClick(host, theirs.first());
      const list = host.locator(".gs-ztray");
      await expect(list).toContainText("hand, as you saw it");
      await expect(list).toContainText("You looked on turn 1");
      await expect(list.locator(".gs-ztray-cards img"), "all 7, as they were seen").toHaveCount(7);
      await expect(list.locator(".gs-ztray-since")).toContainText(
        "1 card played face down. It could be one of these, or a card drawn later.",
      );
      await shot(host, "s9-4-the-list");
      // Reconnecting changes nothing.
      await host.reload();
      await expect(host.locator(".gs-seat-viewer")).toBeVisible({ timeout: 60_000 });
      await still(host);
      await realClick(host, theirs.first());
      await expect(list.locator(".gs-ztray-since")).toContainText("1 card played face down.");
      await shot(host, "s9-5-after-a-reload");
      await host.keyboard.press("Escape");
    },
  );
});

// --- S10 ------------------------------------------------------------------------------------

test("S10: who goes first, the piles, and a rebalanced card", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no game choices deck package (CI builds it)");
  await game(
    browser,
    {
      host: {
        hand: ["Fact or Fiction", "A-Cauldron Familiar"],
        battlefield: ["Island", "Island", "Island", "Island", "Swamp", "A-Cauldron Familiar"],
        top: ["Opt", "Fog", "Peek", "Island", "Mountain", "Plains"],
      },
      guest: { battlefield: ["Forest"] },
      look: async (pages) => {
        // Whoever is not asked reads what is being chosen: the act button's note (spec
        // 0255: "Making a choice" on the button, the server's words in full in its note).
        const said = async (q: Page) =>
          (await q
            .locator(".gs-rail .gs-waiting")
            .getAttribute("data-hover-note-line", { timeout: 1_000 })
            .catch(() => null)) ?? "";
        const words = async () => (await Promise.all([pages[1], pages[2]].map(said))).join(" ");
        await expect.poll(words, { timeout: 120_000 }).toContain("Choosing who goes first");
        const waiting = (await said(pages[1])).includes("Choosing who goes first")
          ? pages[1]
          : pages[2];
        await shot(waiting, "s10-1-choosing-who-goes-first");
      },
    },
    async (p) => {
      const [host, guest] = [p[1], p[2]];
      for (const q of [host, guest])
        await expect(q.locator("body")).not.toContainText("A-Cauldron");
      // Its window.
      const cat = host
        .locator(".bf-cards button.bf-card")
        .filter({ hasText: "Cauldron Familiar" })
        .first();
      await cat.click({ button: "right" });
      await expect(host.locator("[data-rebalanced]")).toHaveText(
        "MTG Arena's rebalanced version of this card",
      );
      await shot(host, "s10-2-rebalanced");
      await host.keyboard.press("Escape");
      await play(p, [{ cast: "Fact or Fiction" }]);
      await paid(host, host, 1);
      await expect
        .poll(
          async () => {
            for (const q of [host, guest]) {
              const kind = await askedKind(q);
              if (kind === "chooseSpellAbilityToPlay")
                await realClick(q, q.locator("button.gs-act").first());
              else if (kind === "chooseTargetsFor" || kind === "chooseSingleEntityForEffect") {
                const life = q.locator(".gs-seat-opponent .gs-life.gs-choosable");
                if ((await life.count()) > 0) await realClick(q, life.first());
              }
            }
            return guest
              .locator(".gs-win")
              .allInnerTexts()
              .then((t) => t.join(" "));
          },
          { timeout: 60_000, intervals: [400] },
        )
        .toMatch(/puts one pile into their hand and the other into their graveyard/);
      await shot(guest, "s10-3-piles-for-the-splitter");
    },
  );
});
