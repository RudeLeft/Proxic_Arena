// The owner's choice: the game-screen fixes seen
// in a real game page on the real server, at the owner's sizes (TEST-003,
// TEST-011): the boards are said to the page as the worker says them (the
// harness of match-ordering.spec.ts), and what the page draws is measured.
//
//  - two of four lands tap: the untapped ones keep their places, the
//    tapped ones stand at the row's left;
//  - Tab walks the table's cards in screen order;
//  - Reanimate aiming at a card in a graveyard: it stands by the spell
//    at a table card's size, saying whose graveyard;
//  - an attacker that can be clicked keeps its orange ring;
//  - at 1280x720 at 150%, the first hand card clear of Chat & Log.
// Pictures go to PROXIC_SHOTS, else to test-results/seen/0258.

import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { geometry } from "../src/battlefield/board/geometry";
import { ciFixture } from "./game-kit";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch, relay } from "./match-helpers";

type Frame = Record<string, unknown>;
type Rect = { x: number; y: number; width: number; height: number };
const SHOTS = process.env.PROXIC_SHOTS ?? join(process.cwd(), "test-results", "seen", "0258");
const QUICK = { timeout: 5_000 };
const meets = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** A game between the two shared accounts, the guest's page at [size] and [scale]; its boards ours to say. */
async function game(browser: Browser, size: { width: number; height: number }, scale = 1) {
  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: size, deviceScaleFactor: scale });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const h = await relay(host);
  const g = await relay(guest);
  const deck = await sharedDeck(host, guest, ciFixture);
  // luck: the boards are faked over the socket; any basics in hand will do
  await startAMatch(host, guest, deck);
  await expect
    .poll(() => g.lastAsk !== "" && g.seat > 0 && h.seat > 0, { timeout: 120_000 })
    .toBe(true);
  g.catching = true;
  h.catching = true;
  let revision = 2_000_000;
  const say = (over: Record<string, unknown>) => {
    const snap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    snap.state["stateRevision"] = ++revision;
    snap.state["phase"] = "MAIN1";
    snap.state["activeSeat"] = g.seat;
    Object.assign(snap.state, over);
    g.send(snap);
  };
  // The game ended, as every game spec's does: this spec plays in "other", and a game left
  // running drops the next spec's sign-in straight into it.
  const close = async () => {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  };
  return { guest, g, h, say, close };
}

const land = (id: string, seat: number, name: string, tapped = false) => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "land",
  types: `Basic Land — ${name}`,
  tapped,
  faceDown: false,
  known: true,
  power: null,
  toughness: null,
  art: null,
});
const creature = (id: string, seat: number, name: string) => ({
  ...land(id, seat, name),
  kind: "creature",
  types: `Creature — ${name}`,
  power: 2,
  toughness: 2,
});
const boxOf = (page: Page, id: string) =>
  page.locator(`button.bf-card[data-object-id="${id}"]`).boundingBox();

test("lands on a tap, the Tab order and graveyard targets, at 1920x1080", async ({ browser }) => {
  test.setTimeout(300_000);
  mkdirSync(SHOTS, { recursive: true });
  const { guest, g, h, say, close } = await game(browser, { width: 1920, height: 1080 });
  try {
    const me = g.seat;
    const names = ["Island", "Mountain", "Forest", "Plains"];
    const lands = (tapped: number[]) =>
      names.map((n, i) => land(`card:96${i}`, me, n, tapped.includes(i)));
    const bears = [
      creature("card:970", me, "Grizzly Bears"),
      creature("card:971", me, "Hill Giant"),
    ];
    const theirs = [creature("card:980", h.seat, "Craw Wurm")];

    // Two of four lands tap.
    say({ battlefield: [...lands([]), ...bears, ...theirs] });
    await expect(guest.locator('button.bf-card[data-object-id="card:963"]')).toBeVisible(QUICK);
    await guest.waitForTimeout(1_200);
    const before = await Promise.all(names.map((_, i) => boxOf(guest, `card:96${i}`)));
    say({ battlefield: [...lands([2, 3]), ...bears, ...theirs] });
    await guest.waitForTimeout(1_500);
    const after = await Promise.all(names.map((_, i) => boxOf(guest, `card:96${i}`)));
    for (const i of [0, 1]) {
      expect.soft(Math.abs(after[i]!.x - before[i]!.x), `${names[i]} stays`).toBeLessThan(0.5);
      expect.soft(Math.abs(after[i]!.y - before[i]!.y), `${names[i]} stays`).toBeLessThan(0.5);
    }
    const leftmost = Math.min(after[0]!.x, after[1]!.x);
    for (const i of [2, 3])
      expect.soft(after[i]!.x, `${names[i]} tapped, at the left`).toBeLessThan(leftmost);
    await guest.screenshot({ path: join(SHOTS, "24-two-of-four-tapped-1920.png") });

    // Tab walks the cards as they stand: top row (theirs) first, then left to right.
    await guest.locator('button.bf-card[data-object-id="card:980"]').focus();
    const order: string[] = [];
    for (let i = 0; i < 7; i++) {
      order.push(
        await guest.evaluate(() => document.activeElement?.getAttribute("data-object-id") ?? ""),
      );
      await guest.keyboard.press("Tab");
    }
    const seen = await Promise.all(
      order
        .filter((id) => id.startsWith("card:"))
        .map(async (id) => ({ id, box: (await boxOf(guest, id))! })),
    );
    for (let i = 1; i < seen.length; i++) {
      const [a, b] = [seen[i - 1]!.box, seen[i]!.box];
      const sameRow = Math.abs(a.y - b.y) < a.height / 2;
      expect
        .soft(sameRow ? b.x > a.x : b.y > a.y, `${seen[i - 1]!.id} then ${seen[i]!.id}`)
        .toBe(true);
    }
    expect.soft(seen.length, "every card reached").toBe(7);

    // Reanimate aiming at a card in the guest's graveyard.
    const dead = { ...creature("card:990", me, "Llanowar Elves"), power: 1, toughness: 1 };
    say({
      battlefield: [...lands([2, 3]), ...bears, ...theirs],
      graveyard: [dead],
      stack: [
        {
          id: "stack:77",
          kind: "spell",
          card: "card:991",
          controller: h.seat,
          name: "Reanimate",
          description:
            "Put target creature card from a graveyard onto the battlefield under your control.",
          targets: [{ object: "card:990" }],
        },
      ],
    });
    const peek = guest.locator('[data-peek-of="card:990"]');
    await expect(peek).toBeVisible(QUICK);
    await guest.waitForTimeout(1_200);
    const peekBox = (await peek.boundingBox())!;
    // The table's own cards may be bigger than Normal while there is room; a peek is Normal.
    const normal = geometry({ width: 1920, height: 1080 });
    expect.soft(Math.abs(peekBox.width - normal.cardW), "a Normal card's width").toBeLessThan(1);
    expect.soft(Math.abs(peekBox.height - normal.cardH), "a Normal card's height").toBeLessThan(1);
    await expect.soft(peek.locator(".bf-peek-whose")).toHaveText("Your graveyard");
    for (const id of [...names.map((_, i) => `card:96${i}`), "card:970", "card:971", "card:980"])
      expect.soft(meets(peekBox, (await boxOf(guest, id))!), `over ${id}`).toBe(false);
    await guest.screenshot({ path: join(SHOTS, "06-graveyard-target-with-spell-1920.png") });

    // An attacker you can click keeps its orange ring under the gold breath.
    say({
      battlefield: [
        ...lands([2, 3]),
        { ...bears[0]!, attacking: true, tapped: true },
        bears[1]!,
        ...theirs,
      ],
      graveyard: [],
      stack: [],
      phase: "COMBAT_DECLARE_BLOCKERS",
    });
    g.send({
      ...(JSON.parse(g.lastAsk) as Frame),
      type: "DECISION_REQUEST",
      decisionId: 990_001,
      actedForSeat: me,
      authorisedSeat: me,
      mandatory: false,
      kind: "chooseTargetsFor",
      prompt: "Choose a creature.",
      about: { name: "Giant Growth", kind: "spell", from: "hand" },
      options: [
        { actionId: "target:card:970", label: "Grizzly Bears", objectId: "card:970" },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    const attacker = guest.locator('button.bf-card[data-object-id="card:970"]');
    await expect(attacker).toHaveClass(/bf-breathes/, QUICK);
    const ring = await attacker.evaluate((el) => ({
      shadow: getComputedStyle(el).boxShadow,
      orange: getComputedStyle(el).getPropertyValue("--c-attack-glow-rgb").trim(),
      breath: !!el.parentElement?.querySelector(".bf-breath"),
    }));
    const [r, gr, b] = ring.orange.split(/[\s,/]+/);
    expect.soft(ring.shadow, "the orange ring").toContain(`rgba(${r}, ${gr}, ${b}`);
    expect.soft(ring.breath, "the gold breath beside it").toBe(true);
    await attacker.screenshot({ path: join(SHOTS, "14-attacker-both-rings-1920.png") });
  } finally {
    await close();
  }
});

test("at 1280x720 at 150% the hand starts clear of Chat & Log", async ({ browser }) => {
  test.setTimeout(300_000);
  mkdirSync(SHOTS, { recursive: true });
  const { guest, close } = await game(browser, { width: 853, height: 480 }, 1.5);
  try {
    const chat = guest.locator(".gs-chat-button");
    const hand = guest.locator('[data-zone="viewer:hand"]');
    await expect(chat).toBeVisible(QUICK);
    await expect(hand.first()).toBeVisible(QUICK);
    await guest.waitForTimeout(1_500);
    const c = (await chat.boundingBox())!;
    const boxes = await Promise.all(
      (await hand.all()).map(async (card) => (await card.boundingBox())!),
    );
    const first = boxes.reduce((a, b) => (b.x < a.x ? b : a));
    expect(
      meets(c, first),
      `Chat & Log ${JSON.stringify(c)} / first hand card ${JSON.stringify(first)}`,
    ).toBe(false);
    await guest.screenshot({ path: join(SHOTS, "15-hand-clear-of-chat-1280x720-150.png") });
  } finally {
    await close();
  }
});
