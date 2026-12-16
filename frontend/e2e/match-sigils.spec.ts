// Spec 0178 (Phase 12 Standard 6 step 1; Decisions 49-52) -- sigils on cards,
// in a real game page on the real server (TEST-003):
//
//  - every combat ability, printed or given, as a sigil in the left column in
//    the fixed order, rims by group, 23 px on a Normal card;
//  - a crowded side goes Compact and its sigils stay at least 20 px;
//  - too many fold into a "+N" at the column's top, and pointing at it (a
//    real mouse move) lists what folded; pointing at a sigil shows its note;
//  - attacking and blocking as state sigils in the middle strip, tapped as
//    one top-left mark (spec 0211),
//    side by side, and no word tag left on any card;
//  - haste where the zZz would be, on the turn it matters (`hasty`).
//
// What the worker sends was proven by its own tests (MarksTest: `hasty`) and
// the Mechanics Lab; the keywords are the fields it has always sent. Here a
// real game is started, and the board is said to both pages as the worker
// says it (routeWebSocket), with the guest's own cards put on the table.

import { expect, test, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0178");
const QUICK = { timeout: 5_000 };

/** The page still: cards landed, sigils settled. */
async function still(page: Page) {
  await page
    .waitForFunction(
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
      undefined,
      { timeout: 8_000 },
    )
    .catch(() => undefined);
  await page.waitForTimeout(400);
}

/** A picture once the page is still. */
async function shot(page: Page, name: string) {
  await still(page);
  await page.screenshot({ path: join(SHOTS, name) });
}

/** A page's socket, said again: its boards kept whole, its own boards held while [holding]. */
function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
    seat: 0,
    holding: false,
    send: (frame: Frame) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
          if (!r.holding) ws.send(r.lastSnap);
          return;
        }
        if (r.holding && /"(DECISION_|MATCH_ASKING)/.test(m)) return;
        ws.send(m);
      });
      ws.onMessage((m) => server.send(m));
    })
    .then(() => r);
}

test("0178: sigils in the left column, the +N, the middle strip, haste; no words across cards", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const h = await relay(host);
  const g = await relay(guest);

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    await startAMatch(host, guest, deck);
    await expect.poll(() => g.seat > 0 && h.seat > 0, { timeout: 120_000 }).toBe(true);
    g.holding = true;
    h.holding = true;

    // The guest's own cards (pictures and all), as creatures with the
    // abilities and states under test.
    const gSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const hand = gSnap.state["hand"] as Frame[];
    const base = (i: number) => hand[i % hand.length]!;
    const creature = (i: number, id: string, seat: number, over: Frame): Frame => ({
      ...base(i),
      id,
      seat,
      owner: seat,
      known: true,
      faceDown: false,
      kind: "creature",
      types: "Creature — Test",
      power: 2 + (i % 5),
      toughness: 2 + (i % 3),
      damage: 0,
      tapped: false,
      attacking: false,
      blocking: false,
      sick: false,
      counters: [],
      keywords: [],
      ...over,
    });
    const you = g.seat;
    const them = h.seat;
    const ATTACKER = "card:9201";
    const BLOCKER = "card:9301";
    const HASTY = "card:9203";
    const CROWDED = "card:9204";
    const TAPPED = "card:9205";
    // Decision 49 D1's own example: an attacking Vampire Nighthawk.
    const NIGHTHAWK = ["Flying", "Deathtouch", "Lifelink"];
    const COMPACT_ATTACKER = "card:9480";
    const table: Frame[] = [
      creature(0, ATTACKER, you, {
        name: "Vampire Nighthawk",
        keywords: NIGHTHAWK,
        attacking: true,
        tapped: true,
      }),
      creature(1, "card:9202", you, { keywords: ["Hexproof", "Trample"], gained: ["Trample"] }),
      creature(2, HASTY, you, { keywords: ["Haste", "Menace"], hasty: true }),
      creature(3, CROWDED, you, {
        keywords: [
          "Hexproof",
          "Protection from red",
          "Ward {2}",
          "Flying",
          "Menace",
          "First Strike",
          "Trample",
          "Lifelink",
          "Vigilance",
          "Prowess",
          "Exalted",
        ],
        counters: [{ name: "P1P1", count: 2 }],
      }),
      creature(4, TAPPED, you, { keywords: ["Reach", "Defender"], tapped: true }),
      // The other side: one blocker and enough creatures to go Compact.
      creature(5, BLOCKER, them, {
        keywords: ["First Strike", "Vigilance"],
        blocking: true,
        blocks: ATTACKER,
      }),
      ...Array.from({ length: 80 }, (_, n) =>
        creature(6 + n, `card:${9400 + n}`, them, {
          power: 1 + n,
          keywords: [["Flying"], ["Deathtouch", "Reach"], ["Trample"], ["Menace", "Haste"]][n % 4],
          tapped: n % 3 === 0,
        }),
      ),
      // The same three on the Compact side, attacking and tapped (a look only:
      // what a Compact attacker's column holds).
      creature(86, COMPACT_ATTACKER, them, { keywords: NIGHTHAWK, attacking: true, tapped: true }),
    ];
    let revision = 2_000_000;
    const board = (r: typeof g) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = table;
      snap.state["phase"] = "COMBAT_DECLARE_BLOCKERS";
      snap.state["activeSeat"] = you;
      snap.state["priority"] = you;
      snap.state["combat"] = {
        // As the worker sends combat: each attacker {id, target} (spec 0186
        // found {attacker, defender} here, a shape the page drops).
        attackers: [{ id: ATTACKER, target: { player: them } }],
        blocks: [{ blocker: BLOCKER, attacker: ATTACKER }],
      };
      r.send(snap);
    };
    board(g);
    board(h);
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    await expect(card(guest, ATTACKER)).toBeVisible(QUICK);
    await expect(card(host, ATTACKER)).toBeVisible(QUICK);

    // No word tag across any card, on either page.
    for (const page of [guest, host]) {
      await expect(page.locator(".bf-state, .bf-zone")).toHaveCount(0);
      await expect(page.locator(".bf-badges[title]")).toHaveCount(0);
    }

    // The attacking, tapped Nighthawk (Decision 49 D1): flying, deathtouch and
    // lifelink up the column, no "+N"; the strip: attacking and tapped side
    // by side, moved right to clear the column.
    const attacker = card(guest, ATTACKER);
    await expect(attacker.locator(".bf-badges [data-sigil]")).toHaveCount(3);
    expect(
      await attacker
        .locator(".bf-badges [data-sigil]")
        .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.sigil)),
    ).toEqual(["flying", "deathtouch", "lifelink"]);
    await expect(attacker.locator(".bf-badge-more")).toHaveCount(0);
    // Spec 0178: ONE left column on every card, never a second.
    for (const page of [guest, host])
      expect(
        await page
          .locator(".bf-badges")
          .evaluateAll((els) =>
            Math.max(0, ...els.map((e) => e.querySelectorAll(".bf-badge-col").length)),
          ),
      ).toBe(1);
    // The tap mark is drawn beside the card button (the card clips its edge),
    // in the same place wrapper.
    const tapOf = (c: Locator) => c.locator("xpath=../*[contains(@class,'bf-tap')]");
    // Spec 0211 (Decision 85): tapped is one mark on the top-left corner; the
    // strip holds attacking and blocking only.
    await expect(attacker.locator(".bf-strip")).toHaveAttribute("data-strip", "attacking");
    await expect(tapOf(attacker)).toHaveCount(1);
    await expect(card(guest, TAPPED).locator(".bf-strip")).toHaveCount(0);
    await expect(tapOf(card(guest, TAPPED))).toHaveAttribute("data-tap-at", "corner");
    await expect(card(host, BLOCKER).locator(".bf-strip")).toHaveAttribute(
      "data-strip",
      "blocking",
    );

    // Normal: 23 px (0.17 of the card); the rims by group.
    const size = async (page: Page, id: string) =>
      card(page, id)
        .locator(".bf-badges .bf-mark")
        .first()
        .evaluate((e) => e.getBoundingClientRect().height);
    await still(guest);
    await still(host);
    const normal = await size(guest, CROWDED);
    console.log(`0178 Normal sigil: ${normal.toFixed(1)} px`);
    expect(normal).toBeGreaterThanOrEqual(20);
    await expect(attacker.locator('[data-sigil="flying"]')).toHaveAttribute("data-rim", "orange");
    await expect(card(guest, CROWDED).locator('[data-sigil="hexproof"]')).toHaveAttribute(
      "data-rim",
      "ice",
    );

    // Haste where the zZz would be.
    await expect(card(guest, HASTY).locator(".bf-haste [data-sigil='haste']")).toHaveCount(1);
    await expect(card(guest, HASTY).locator(".bf-zz")).toHaveCount(0);

    // "+N" on the crowded card, at the column's top; the protections kept.
    const crowded = card(guest, CROWDED);
    const more = crowded.locator(".bf-badge-more");
    await expect(more).toHaveCount(1);
    await expect(more.locator(".bf-badge-n")).toHaveText(/^\+\d+$/);
    await expect(crowded.locator(".bf-badge-col")).toHaveCount(1);
    expect(
      await crowded
        .locator(".bf-badge-at")
        .last()
        .evaluate((e) => !!e.querySelector(".bf-badge-more")),
    ).toBe(true);
    await expect(crowded.locator('[data-sigil="hexproof"]')).toHaveCount(1);
    // The counter never folds: the column's foot.
    expect(
      await crowded
        .locator(".bf-badge-at")
        .first()
        .evaluate((e) => !!e.querySelector('[data-counter="P1P1"]')),
    ).toBe(true);
    // Nothing in the column under the strip, on any card, on either page --
    // measured in the card's own frame (layout offsets), as a tapped card's
    // tilt would grow its screen boxes into each other.
    for (const page of [guest, host])
      expect(
        await page.locator("button.bf-card").evaluateAll((cards) =>
          cards.flatMap((c) => {
            const strip = c.querySelector<HTMLElement>(".bf-strip");
            if (!strip) return [];
            const box = (el: HTMLElement) => {
              let l = 0;
              let t = 0;
              for (let e: HTMLElement | null = el; e && e !== c;) {
                l += e.offsetLeft;
                t += e.offsetTop;
                e = e.offsetParent as HTMLElement | null;
              }
              return { l, t, r: l + el.offsetWidth, b: t + el.offsetHeight };
            };
            const s = box(strip);
            // The strip stands at translateY(-50%).
            s.t -= strip.offsetHeight / 2;
            s.b -= strip.offsetHeight / 2;
            return [...c.querySelectorAll<HTMLElement>(".bf-badge-at")].flatMap((at) => {
              const b = box(at);
              const apart =
                b.r <= s.l + 0.5 || b.l >= s.r - 0.5 || b.b <= s.t + 0.5 || b.t >= s.b - 0.5;
              return apart ? [] : [c.getAttribute("data-object-id")];
            });
          }),
        ),
      ).toEqual([]);
    await shot(guest, "1-guest-normal-sigils-strip-haste.png");

    // Pointing at the "+N" (a real mouse move): the note lists what folded.
    const moreBox = (await more.boundingBox())!;
    await guest.mouse.move(moreBox.x + moreBox.width / 2, moreBox.y + moreBox.height / 2);
    const note = guest.locator(".bf-sigil-note");
    await expect(note).toBeVisible(QUICK);
    await expect(note).toContainText("more");
    await shot(guest, "2-guest-plus-n-note.png");

    // Pointing at the attacker's deathtouch: its own note.
    const dt = (await attacker.locator('[data-sigil="deathtouch"]').boundingBox())!;
    await guest.mouse.move(dt.x + dt.width / 2, dt.y + dt.height / 2);
    await expect(note).toContainText("Deathtouch", QUICK);
    await expect(note).toContainText("destroys it");
    await shot(guest, "3-guest-deathtouch-note.png");
    await guest.mouse.move(5, 5);
    await expect(note).toHaveCount(0, QUICK);

    // The host's crowded side is Compact; its sigils stay at least 20 px.
    const compactId = "card:9401";
    await expect(card(host, compactId)).toBeVisible(QUICK);
    const compact = await size(host, compactId);
    const cardH = async (page: Page, id: string) => (await card(page, id).boundingBox())!.height;
    const normalCard = await cardH(guest, CROWDED);
    const compactCard = await cardH(host, compactId);
    console.log(
      `0178 Compact sigil: ${compact.toFixed(1)} px on a ${compactCard.toFixed(0)} px card (Normal ${normalCard.toFixed(0)} px)`,
    );
    // Compact: the crowded side's cards are smaller than the Normal ones.
    expect(compactCard).toBeLessThan(normalCard * 0.9);
    expect(compact).toBeGreaterThanOrEqual(19.5);
    // What a Compact attacker's column holds (reported, Decision 49 D1): the
    // Compact side's attacker, in the combat lane at its side's size, seen
    // by the guest.
    const ca = card(guest, COMPACT_ATTACKER);
    await expect(ca.locator(".bf-strip")).toHaveAttribute("data-strip", "attacking");
    await expect(tapOf(ca)).toHaveCount(1);
    const held = await ca
      .locator(".bf-badge-at")
      .evaluateAll((els) =>
        els.map(
          (e) =>
            e.querySelector<HTMLElement>("[data-sigil]")?.dataset.sigil ?? e.textContent?.trim(),
        ),
      );
    console.log(
      `0178 Compact attacker (${(await cardH(guest, COMPACT_ATTACKER)).toFixed(0)} px card): ${held.join(", ")}`,
    );
    expect(await cardH(guest, COMPACT_ATTACKER)).toBeLessThan(normalCard * 0.9);
    expect(held).toEqual(["flying", "deathtouch", "lifelink"]);
    await shot(host, "4-host-compact-side.png");
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
