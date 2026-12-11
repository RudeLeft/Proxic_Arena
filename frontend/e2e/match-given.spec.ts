// Spec 0182 (Phase 12 Standard 6 step (b); Decision 50 D3 and D4) -- given
// abilities and the size on the card, in a real game page on the real
// server (TEST-003):
//
//  - a given sigil wears the plain "+" corner; its note says where it came
//    from ("From Rancor, while attached.");
//  - pointing at it (a real mouse move) lights the card that gives it: the
//    Aura's tab (Rancor), or the card itself when there is no tab (Goblin
//    King); pointing at a tab (Bonesplitter) lights what it gives;
//  - a 7/7 with 2 damage reads "7/5", the 5 orange; at cleanup the damage
//    goes and it reads 7/7, nothing coloured;
//  - a rare counter kind says its word; a battle's defense is its bottom
//    bar's number; a flying counter shows once, on the flying sigil.
//
// What the worker sends (`givenBy`, from Forge's own records) was proven on
// real cards by the Mechanics Lab (check-marks.py "given": Rancor, Bonesplitter
// and Goblin King, both seats) and MarksTest; the entries below are in the
// shape the worker sent there. Here a real game is started, and the board is
// said to the pages (routeWebSocket), with the guest's own cards on the table.

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0182");
const QUICK = { timeout: 5_000 };

/** The page still: cards landed, numbers settled. */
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

/** Point at [el]'s middle with the real mouse. */
async function point(page: Page, el: ReturnType<Page["locator"]>) {
  const box = (await el.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
}

test("0182: the + corner, pointing lights the source, 7/5 in orange and its cleanup, words and defense", async ({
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

    const gSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const hand = gSnap.state["hand"] as Frame[];
    const base = (i: number) => hand[i % hand.length]!;
    const you = g.seat;
    const permanent = (i: number, id: string, over: Frame): Frame => ({
      ...base(i),
      id,
      seat: you,
      owner: you,
      known: true,
      faceDown: false,
      kind: "creature",
      types: "Creature — Test",
      power: 2,
      toughness: 2,
      damage: 0,
      tapped: false,
      attacking: false,
      blocking: false,
      sick: false,
      counters: [],
      keywords: [],
      ...over,
    });
    const BEARS = "card:9501";
    const RANCOR = "card:9502";
    const SPLITTER = "card:9503";
    const KING = "card:9504";
    const GOBLIN = "card:9505";
    const PRIDEMATE = "card:9506";
    const QUESTER = "card:9507";
    const BATTLE = "card:9508";
    const FLYER = "card:9509";
    const table = (pridemateDamage: number): Frame[] => [
      permanent(0, BEARS, {
        name: "Grizzly Bears",
        power: 6,
        toughness: 2,
        keywords: ["Trample"],
        gained: ["Trample"],
        // As the worker sent it in the Lab's game (check-marks.py "given").
        givenBy: [
          { id: RANCOR, name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
          { id: SPLITTER, name: "Bonesplitter", attached: true, power: 2 },
        ],
      }),
      permanent(1, RANCOR, {
        name: "Rancor",
        kind: "enchantment",
        types: "Enchantment — Aura",
        power: null,
        toughness: null,
        attachedTo: BEARS,
      }),
      permanent(2, SPLITTER, {
        name: "Bonesplitter",
        kind: "artifact",
        types: "Artifact — Equipment",
        power: null,
        toughness: null,
        attachedTo: BEARS,
      }),
      permanent(3, KING, { name: "Goblin King", types: "Creature — Goblin" }),
      permanent(4, GOBLIN, {
        name: "Raging Goblin",
        types: "Creature — Goblin Berserker",
        keywords: ["Haste", "Mountainwalk"],
        gained: ["Mountainwalk"],
        givenBy: [
          { id: KING, name: "Goblin King", keywords: ["Mountainwalk"], power: 1, toughness: 1 },
        ],
      }),
      permanent(5, PRIDEMATE, {
        name: "Ajani's Pridemate",
        types: "Creature — Cat Soldier",
        power: 7,
        toughness: 7,
        basePower: 2,
        baseToughness: 2,
        damage: pridemateDamage,
        counters: [{ name: "P1P1", count: 5 }],
      }),
      permanent(6, QUESTER, {
        name: "Beastmaster Ascension",
        kind: "enchantment",
        types: "Enchantment",
        power: null,
        toughness: null,
        counters: [{ name: "QUEST", count: 4 }],
      }),
      permanent(7, BATTLE, {
        name: "Invasion of Tarkir",
        kind: "battle",
        types: "Battle — Siege",
        power: null,
        toughness: null,
        counters: [{ name: "DEFENSE", count: 5 }],
      }),
      permanent(8, FLYER, {
        name: "Grizzly Bears",
        keywords: ["Flying"],
        gained: ["Flying"],
        counters: [{ name: "Flying", count: 1 }],
      }),
    ];
    let revision = 3_000_000;
    const board = (r: typeof g, damage: number, phase: string) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = table(damage);
      snap.state["phase"] = phase;
      snap.state["activeSeat"] = you;
      snap.state["priority"] = you;
      r.send(snap);
    };
    board(g, 2, "MAIN2");
    board(h, 2, "MAIN2");
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    const tab = (page: Page, id: string) => page.locator(`.bf-tag[data-object-id="${id}"]`);
    await expect(card(guest, BEARS)).toBeVisible(QUICK);
    await expect(tab(guest, RANCOR)).toBeVisible(QUICK);
    await still(guest);

    // The "+" corner: on the given sigils only.
    const trample = card(guest, BEARS).locator("[data-sigil='trample']");
    await expect(trample).toHaveAttribute("data-given", "true");
    await expect(card(guest, GOBLIN).locator("[data-sigil='mountainwalk']")).toHaveAttribute(
      "data-given",
      "true",
    );
    // The plus: two bars drawn in the corner's round.
    const plus = await trample.evaluate((e) => getComputedStyle(e, "::after").backgroundImage);
    expect(plus.match(/linear-gradient/g)).toHaveLength(2);

    // Pointing at Rancor's trample lights Rancor's tab (and nothing else).
    await point(guest, trample);
    const note = guest.locator(".bf-sigil-note");
    await expect(note).toContainText("From Rancor, while attached.", QUICK);
    await expect(tab(guest, RANCOR)).toHaveAttribute("data-lit", "source");
    await expect(guest.locator("[data-lit]")).toHaveCount(1);
    await shot(guest, "1-rancor-trample-lights-its-tab.png");

    // Pointing at Bonesplitter's tab lights what it gives: the Bears' number.
    await point(guest, tab(guest, SPLITTER));
    await expect(card(guest, BEARS).locator(".bf-pt")).toHaveAttribute("data-lit", "given");
    await expect(trample).not.toHaveAttribute("data-lit", /./);
    await shot(guest, "2-bonesplitter-tab-lights-the-number.png");
    // Rancor's tab: the trample and the number.
    await point(guest, tab(guest, RANCOR));
    await expect(trample).toHaveAttribute("data-lit", "given");
    await expect(card(guest, BEARS).locator(".bf-pt")).toHaveAttribute("data-lit", "given");
    await shot(guest, "3-rancor-tab-lights-trample-and-number.png");

    // Goblin King gives mountainwalk with no tab: the King itself lights.
    await point(guest, card(guest, GOBLIN).locator("[data-sigil='mountainwalk']"));
    await expect(note).toContainText("From Goblin King.", QUICK);
    await expect(card(guest, KING)).toHaveAttribute("data-lit", "source");
    await expect(guest.locator("[data-lit]")).toHaveCount(1);
    await shot(guest, "4-goblin-king-lights-itself.png");
    await guest.mouse.move(5, 5);
    await expect(guest.locator("[data-lit]")).toHaveCount(0, QUICK);

    // The Pridemate: 7/7 with 2 damage reads 7/5, the 5 orange.
    const pt = card(guest, PRIDEMATE).locator(".bf-pt");
    await expect(pt).toHaveText("7/5");
    await expect(pt.locator(".dmg")).toHaveText("5");
    const orange = await pt.locator(".dmg").evaluate((e) => getComputedStyle(e).color);
    expect(orange).toBe("rgb(255, 106, 42)");
    await expect(pt).toHaveAttribute("title", "7/7 with 2 damage");
    // A rare kind's word; the battle's defense in its bar; the flying counter once.
    await expect(card(guest, QUESTER).locator(".bf-badge-word")).toHaveText("quest");
    await expect(card(guest, BATTLE).locator(".bf-pt")).toHaveText("5");
    await expect(card(guest, BATTLE).locator("[data-counter='DEFENSE']")).toHaveCount(0);
    await expect(card(guest, FLYER).locator("[data-counter='Flying']")).toHaveCount(0);
    await expect(card(guest, FLYER).locator("[data-sigil='flying']")).toHaveAttribute(
      "data-kw-counter",
      "Flying",
    );
    await shot(guest, "5-pridemate-7-5-orange-quest-defense-flying-counter.png");
    console.log(
      `0182 Pridemate 7/5: ${await pt.textContent()} (${orange}); Pridemate card ${(await card(guest, PRIDEMATE).boundingBox())!.height.toFixed(0)} px`,
    );

    // Cleanup: the damage goes; 7/7, nothing coloured.
    board(g, 0, "CLEANUP");
    await expect(pt).toHaveText("7/7", { timeout: 8_000 });
    await still(guest);
    await expect(pt.locator(".dmg")).toHaveCount(0);
    await expect(pt).toHaveAttribute("title", "7/7");
    expect(await pt.evaluate((e) => e.querySelectorAll("span").length)).toBe(0);
    await shot(guest, "6-pridemate-after-cleanup-7-7.png");

    // The host's page shows the same sources (the board is public).
    await expect(card(host, BEARS).locator("[data-sigil='trample']")).toHaveAttribute(
      "data-given",
      "true",
    );
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
