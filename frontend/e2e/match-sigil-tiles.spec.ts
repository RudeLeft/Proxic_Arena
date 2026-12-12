// Spec 0193 (Phase 12 Decision 65; Canvas 20 v2) -- the sigils in the owner's
// tile style, in a real game page on the real server (TEST-003):
//
//  - every sigil on the table is a cut-corner tile whose rim light is its
//    group's token (ice, orange, the lose violet, bone; blocking blue), never
//    gold and never the other player's colour; the tiles' gradients are
//    written once and in use;
//  - on a card the emblem is at least 75% of the sigil, measured on the
//    screen; protection from red holds the red mana symbol;
//  - the close-up's "Sigils on this card" and a sigil's note draw the full
//    tile at 40 px; the plate's player sigils and the tray key are unchanged;
//  - pictures: the board, one card's column, the close-up, the note, the key.
//
// The board is said to both pages as the worker says it (routeWebSocket),
// with the guest's own cards put on the table (as match-sigils.spec.ts).

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, pointAt, realClick, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0193");
const QUICK = { timeout: 5_000 };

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

test("0193: sigil tiles -- group rims, no gold, emblem 80% on cards, full tiles large", async ({
  browser,
}) => {
  test.setTimeout(240_000);
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const hostContext = await browser.newContext({ viewport });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport });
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
    const NIGHTHAWK = "card:9601";
    const GUARDIAN = "card:9602";
    const RAIDER = "card:9603";
    const BLOCKER = "card:9701";
    const table: Frame[] = [
      creature(0, NIGHTHAWK, you, {
        name: "Vampire Nighthawk",
        keywords: ["Flying", "Deathtouch", "Lifelink"],
        attacking: true,
        tapped: true,
      }),
      creature(1, GUARDIAN, you, {
        name: "Elvish Guardian",
        keywords: ["Hexproof", "Protection from red", "Ward {2}"],
      }),
      creature(2, RAIDER, you, {
        name: "Goblin Raider",
        keywords: ["Menace", "Trample"],
        gained: ["Trample"],
        states: { goadedBy: [them] },
      }),
      creature(3, "card:9604", you, {
        name: "Serra Sentinel",
        keywords: ["Flying", "Indestructible"],
        states: { cantBlock: true },
      }),
      creature(4, "card:9605", you, {
        name: "Old Warden",
        keywords: ["Reach", "Defender"],
        tapped: true,
      }),
      creature(5, BLOCKER, them, {
        name: "Wall Guard",
        keywords: ["First Strike", "Vigilance", "Shroud"],
        blocking: true,
        blocks: NIGHTHAWK,
      }),
      creature(6, "card:9702", them, {
        name: "Swamp Stalker",
        keywords: ["Swampwalk", "Deathtouch", "Protection from white"],
      }),
      creature(7, "card:9703", them, {
        name: "Ember Duo",
        keywords: ["Double Strike", "Protection from red and from green"],
        states: { exerted: true },
      }),
    ];
    let revision = 3_300_000;
    const board = (r: typeof g) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = table;
      snap.state["phase"] = "COMBAT_DECLARE_BLOCKERS";
      snap.state["activeSeat"] = you;
      snap.state["priority"] = you;
      snap.state["combat"] = {
        attackers: [{ id: NIGHTHAWK, target: { player: them } }],
        blocks: [{ blocker: BLOCKER, attacker: NIGHTHAWK }],
      };
      // A player sigil on the host's plate, for the key (spec 0185, unchanged).
      snap.state["players"] = (snap.state["players"] as Frame[]).map((p) =>
        p["seat"] === them
          ? { ...p, states: [{ kind: "cantLose", from: "Angel's Grace", how: "eot" }] }
          : p,
      );
      r.send(snap);
    };
    board(g);
    board(h);
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    await expect(card(guest, GUARDIAN)).toBeVisible(QUICK);
    await expect(card(host, GUARDIAN)).toBeVisible(QUICK);
    await still(guest);

    // Every sigil on the table: the card tile, its rim light the group's token.
    const report = await guest.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const token = (n: string) => {
        const probe = document.createElement("span");
        probe.style.color = `var(--c-${n})`;
        document.body.append(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      };
      void root;
      const RIM: Record<string, string> = {
        ice: "ice",
        orange: "attack",
        crimson: "lose",
        violet: "lose",
        bone: "bone",
        block: "block",
        tapped: "grey-62",
      };
      const banned = ["gold", "gold-line", "gold-edge", "theirs", "theirs-ring"].map(token);
      const marks = [...document.querySelectorAll<HTMLElement>(".bf-card .bf-mark[data-sigil]")];
      const rows = marks.map((m) => {
        const tile = m.querySelector<SVGSVGElement>(":scope > svg.bf-tile[data-tile='card']");
        const rimEl = tile?.querySelector<SVGPathElement>(".bf-tile-rim");
        const stroke = rimEl ? getComputedStyle(rimEl).stroke : "";
        const emblem = tile?.querySelector<SVGGElement>(".bf-emblem");
        // In the tile's own pixels (a tapped or tilted card turns both alike).
        const ctm = emblem?.getCTM();
        const share = ctm && tile ? (Math.hypot(ctm.a, ctm.b) * 24) / tile.clientWidth : 0;
        const metal = tile?.querySelector(".bf-tile-metal");
        return {
          sigil: m.dataset["sigil"] ?? "",
          rim: m.dataset["rim"] ?? "",
          tile: !!tile,
          stroke,
          want: token(RIM[m.dataset["rim"] ?? ""] ?? "none"),
          share,
          size: m.offsetWidth,
          metalFill: metal ? getComputedStyle(metal).fill : "",
          circleKids: tile ? tile.querySelectorAll(":scope > circle").length : -1,
        };
      });
      return { rows, banned, defs: document.querySelectorAll("#bf-sigil-defs").length };
    });
    console.log(`0193 tiles: ${report.rows.length}`);
    expect(report.rows.length).toBeGreaterThanOrEqual(18);
    expect(report.defs).toBe(1);
    for (const r of report.rows) {
      expect(r.tile, r.sigil).toBe(true);
      expect(r.stroke, `${r.sigil} rim`).toBe(r.want);
      expect(report.banned, `${r.sigil} rim`).not.toContain(r.stroke);
      expect(r.share, `${r.sigil} emblem share`).toBeGreaterThanOrEqual(0.75);
      expect(r.size, `${r.sigil} size`).toBeGreaterThanOrEqual(20);
      expect(r.metalFill, `${r.sigil} metal`).toContain("url(");
      expect(r.circleKids, `${r.sigil} ring`).toBe(0);
    }
    const share = report.rows[0]!.share;
    console.log(`0193 on-card emblem share: ${(share * 100).toFixed(1)}%`);
    const rims = new Set(report.rows.map((r) => r.rim));
    for (const rim of ["ice", "orange", "bone", "block"]) expect(rims, rim).toContain(rim);
    // Protection from red holds the red mana symbol; two colours, both.
    const guardian = card(guest, GUARDIAN);
    await expect(guardian.locator(".bf-badge-more")).toHaveCount(0);
    await expect(
      guardian.locator('[data-sigil="protection"] .bf-pro-mana[data-mana="R"]'),
    ).not.toHaveCount(0);
    await expect(guardian.locator('[data-sigil="hexproof"]')).toHaveAttribute("data-rim", "ice");
    await expect(guardian.locator('[data-sigil="ward"]')).toHaveAttribute("data-rim", "ice");

    await guest.screenshot({ path: join(SHOTS, "1-board-guest.png") });
    await host.screenshot({ path: join(SHOTS, "1-board-host.png") });
    // One card's column, for a closer look (scaled 3x afterwards, real pixels).
    const col = (await guardian.locator(".bf-badges").boundingBox())!;
    const cardBox = (await guardian.boundingBox())!;
    await guest.screenshot({
      path: join(SHOTS, "2-guardian-column-1x.png"),
      clip: {
        x: cardBox.x - 4,
        y: cardBox.y - 4,
        width: cardBox.width + 8,
        height: cardBox.height + 8,
      },
    });
    expect(col.width).toBeGreaterThan(0);

    // A sigil's note: the full tile at 40 px.
    await pointAt(guest, guardian.locator('.bf-badge-at:has([data-sigil="hexproof"])'));
    const note = guest.locator(".gs-popouts .bf-sigil-note");
    await expect(note).toBeVisible(QUICK);
    await expect(note.locator("svg.bf-tile[data-tile='full']")).toHaveCount(1);
    const big = (await note.locator(".bf-sigil-big").boundingBox())!;
    expect(Math.round(big.width)).toBe(40);
    await still(guest);
    await guest.screenshot({ path: join(SHOTS, "3-hexproof-note.png") });
    await guest.mouse.move(960, 540);

    // The close-up: "Sigils on this card", full tiles at 40 px.
    const closeUp = guest.locator(".gs-inspect");
    await guardian.click({ button: "right" });
    await expect(closeUp).toBeVisible(QUICK);
    const pics = closeUp.locator(".gs-cu-sigil-pic");
    await expect(pics).toHaveCount(3);
    await expect(pics.locator("svg.bf-tile[data-tile='full']")).toHaveCount(3);
    const pic = (await pics.first().boundingBox())!;
    expect(Math.round(pic.width)).toBe(40);
    await still(guest);
    await guest.screenshot({ path: join(SHOTS, "4-closeup-sigils.png") });
    await guest.keyboard.press("Escape");
    await expect(closeUp).toHaveCount(0, QUICK);

    // The key: the host's plate lock opens the tray list (player sigils, unchanged).
    const lock = host.locator('.gs-seat-viewer [data-player-sigil="cantLose"]');
    await expect(lock).toBeVisible(QUICK);
    await realClick(host, lock);
    const list = host.locator(".gs-status-list");
    await expect(list).toBeVisible(QUICK);
    await expect(list.locator(".gs-sigil-key-row")).not.toHaveCount(0);
    await still(host);
    await host.screenshot({ path: join(SHOTS, "5-tray-key-host.png") });
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
