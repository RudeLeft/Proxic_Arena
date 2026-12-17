// Spec 0220 (Phase 12 Decision 95 S1-S4, Canvas 40), in a real game on the
// real server (TEST-003, TEST-012):
//
// 1. Nothing changed in transit. Spec 0195's test deal puts Knight of Grace
//    (hexproof from black), Beloved Chaplain (protection from creatures),
//    Tel-Jilad Chosen (protection from artifacts), Progenitus (protection from
//    everything), Llanowar Elves (no picture in the deck) and Drudge
//    Skeletons on the host's battlefield (protocol/fixtures/card-words-deck).
//    On both pages: hexproof holds the black mana symbol, the three shields a
//    claw, a gear and a star (S1 A); the Elves show "{T}: Add {G}." with the
//    symbols in their picture's place, the pictured cards no words (S4 A); the
//    boards as the server sent them carry `rulesText` only on the card with no
//    picture. A real right-click opens each close-up: the Elves' words where
//    the picture would be, the Knight's hexproof drawn large holding black.
// 2. Said as the worker says it (routeWebSocket, as match-sigil-tiles.spec):
//    two regeneration shields on Drudge Skeletons (S2 A: one sigil, a "2")
//    and a dungeon completed on the host's plate (S3 A: the map with "1",
//    its note naming Tomb of Annihilation), on both pages. A real game needs
//    a Swamp and two activations, and three ventures, for these; the Lab's
//    check-player-sigils and check-states hold the worker's fields.
//
// Shots (PROXIC_SHOTS, default test-results/seen/0220) from both seats.
// The deck: CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/card-words-deck.zip" protocol/fixtures/card-words-deck "--no-picture=Llanowar Elves"

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, pointAt, realClick, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

test.describe.configure({ timeout: 600_000 });

type Frame = Record<string, unknown>;
const pkg = join(process.cwd(), "..", "Test Deck", "card-words-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? join("test-results", "seen", "0220");
const QUICK = { timeout: 10_000 };
const DEALT = [
  "Knight of Grace",
  "Beloved Chaplain",
  "Tel-Jilad Chosen",
  "Progenitus",
  "Llanowar Elves",
  "Drudge Skeletons",
];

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

/** The boards as the server sends them (whole), and a way to say one as the worker would. */
function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastSnap: "",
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

const stateOf = (r: { lastSnap: string }) =>
  (JSON.parse(r.lastSnap) as { state: Record<string, unknown> }).state;
const tableOf = (r: { lastSnap: string }) => (stateOf(r)["battlefield"] ?? []) as Frame[];
const idOf = (r: { lastSnap: string }, name: string) => {
  const id = tableOf(r).find((c) => c["name"] === name)?.["id"];
  return typeof id === "string" ? id : "";
};
const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);

async function shoot(page: Page, name: string) {
  await still(page);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

test("0220: sigils hold what they name, a shield count, dungeons on the plate, words for a card with no picture", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no card-words deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const hostContext = await browser.newContext({ viewport });
  const guestContext = await browser.newContext({ viewport });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    const h = await relay(host);
    const g = await relay(guest);
    const deck = await sharedDeck(host, guest, pkg);
    const plains = (n: number) => Array.from({ length: n }, () => "Plains");
    await startAMatch(host, guest, deck, {
      deal: {
        host: { hand: plains(7), top: plains(12), battlefield: DEALT },
        guest: { hand: plains(7), top: plains(12) },
      },
    });
    await expect
      .poll(() => (h.lastSnap ? DEALT.every((n) => idOf(h, n)) : false), { timeout: 120_000 })
      .toBe(true);
    await expect.poll(() => (g.lastSnap ? !!idOf(g, "Llanowar Elves") : false)).toBe(true);
    const id = Object.fromEntries(DEALT.map((n) => [n, idOf(h, n)]));

    // --- 1. Nothing changed in transit ---------------------------------------
    // The boards as sent: words only on the card with no picture (S4 A's lean send).
    for (const r of [h, g]) {
      for (const c of tableOf(r)) {
        if (c["art"])
          expect(c["rulesText"], `${String(c["name"])} wears a picture`).toBeUndefined();
      }
      const elves = tableOf(r).find((c) => c["name"] === "Llanowar Elves")!;
      expect(elves["art"]).toBeUndefined();
      expect(String(elves["rulesText"])).toContain("{T}: Add {G}.");
    }
    for (const page of [host, guest]) {
      const knight = card(page, id["Knight of Grace"]!);
      await expect(knight).toBeVisible(QUICK);
      // S1 A: hexproof from black holds the black symbol.
      await expect(
        knight.locator('[data-sigil="hexproof"] .bf-emblem .bf-pro-mana[data-mana="B"]'),
      ).not.toHaveCount(0);
      await expect(
        card(page, id["Beloved Chaplain"]!).locator(
          '[data-sigil="protection"] .bf-emblem [data-holds="creatures"]',
        ),
      ).not.toHaveCount(0);
      await expect(
        card(page, id["Tel-Jilad Chosen"]!).locator(
          '[data-sigil="protection"] .bf-emblem [data-holds="artifacts"]',
        ),
      ).not.toHaveCount(0);
      await expect(
        card(page, id["Progenitus"]!).locator(
          '[data-sigil="protection"] .bf-emblem [data-holds="everything"]',
        ),
      ).not.toHaveCount(0);
      // S4 A: the Elves' words in the picture's place, the symbols drawn.
      const words = card(page, id["Llanowar Elves"]!).locator(".bf-window .bf-window-words");
      await expect(words).toHaveCount(1);
      await expect(words).toContainText("Add");
      await expect(words.locator(".bf-mana-inline img.bf-pip")).not.toHaveCount(0);
      // A card with a picture is unchanged.
      await expect(knight.locator(".bf-window-words")).toHaveCount(0);
      await expect(knight.locator(".bf-art, .bf-crop")).toHaveCount(1);
    }
    await shoot(host, "1-table-host");
    await shoot(guest, "1-table-guest");
    // A closer look at the four sigils and the Elves (the guest's page).
    for (const [name, file] of [
      ["Knight of Grace", "1a-knight"],
      ["Beloved Chaplain", "1b-chaplain"],
      ["Tel-Jilad Chosen", "1c-chosen"],
      ["Progenitus", "1d-progenitus"],
      ["Llanowar Elves", "1e-elves"],
    ] as const) {
      const box = (await card(guest, id[name]!).boundingBox())!;
      await guest.screenshot({
        path: join(SHOTS, `${file}-guest.png`),
        clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 },
      });
    }

    // The close-up, by a real right-click: the Elves' words where the picture would be.
    const closeUp = guest.locator(".gs-inspect");
    expect(await realClick(guest, card(guest, id["Llanowar Elves"]!), { button: "right" })).toBe(
      true,
    );
    await expect(closeUp).toBeVisible(QUICK);
    const art = closeUp.locator(".gs-inspect-art.gs-inspect-words");
    await expect(art.locator(".gs-inspect-words-name")).toHaveText("Llanowar Elves");
    await expect(art.locator(".gs-inspect-words-type")).toContainText("Creature");
    await expect(art.locator(".bf-rules")).toContainText("Add");
    await expect(art.locator(".bf-mana-inline")).toHaveCount(2);
    await expect(art).not.toContainText("No picture");
    await shoot(guest, "2-closeup-elves-guest");
    await guest.keyboard.press("Escape");
    await expect(closeUp).toHaveCount(0, QUICK);

    // The Knight's close-up: hexproof drawn large, the black symbol over the emboss.
    expect(await realClick(guest, card(guest, id["Knight of Grace"]!), { button: "right" })).toBe(
      true,
    );
    await expect(closeUp).toBeVisible(QUICK);
    await expect(
      closeUp.locator('[data-sigil="hexproof"] .bf-emblem-mana [data-mana="B"]'),
    ).toHaveCount(1);
    await shoot(guest, "3-closeup-knight-guest");
    await guest.keyboard.press("Escape");
    await expect(closeUp).toHaveCount(0, QUICK);

    // The Chaplain's protection note, pointed at: the claw drawn large.
    await pointAt(
      host,
      card(host, id["Beloved Chaplain"]!).locator('.bf-badge-at:has([data-sigil="protection"])'),
    );
    const note = host.locator(".gs-popouts .bf-sigil-note");
    await expect(note).toBeVisible(QUICK);
    await expect(note.locator('[data-holds="creatures"]')).toHaveCount(1);
    await expect(note).toContainText("Protection from creature");
    await shoot(host, "4-note-chaplain-host");
    await host.mouse.move(960, 540);

    // --- 2. Said as the worker says it: two shields, a dungeon completed ------
    h.holding = true;
    g.holding = true;
    let revision = 4_400_000;
    const say = (r: typeof h) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      const hostSeat = Number(tableOf(r).find((c) => c["name"] === "Llanowar Elves")!["seat"]);
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = tableOf(r).map((c) =>
        c["name"] === "Drudge Skeletons" ? { ...c, shields: 2 } : c,
      );
      snap.state["players"] = (snap.state["players"] as Frame[]).map((p) =>
        p["seat"] === hostSeat ? { ...p, dungeonsCompleted: ["Tomb of Annihilation"] } : p,
      );
      r.send(snap);
    };
    say(h);
    say(g);
    for (const [page, plate] of [
      [host, ".gs-seat-viewer"],
      [guest, ".gs-seat-opponent"],
    ] as const) {
      const regen = card(page, id["Drudge Skeletons"]!).locator('[data-sigil="regen"]');
      await expect(regen).toHaveCount(1, QUICK);
      await expect(regen.locator(".bf-sigil-n")).toHaveText("2");
      const map = page.locator(`${plate} [data-player-sigil="dungeons"]`);
      await expect(map).toHaveCount(1, QUICK);
      await expect(map.locator(".gs-psigil-n")).toHaveText("1");
    }
    await shoot(host, "5-shields-dungeon-host");
    await shoot(guest, "5-shields-dungeon-guest");
    await pointAt(guest, guest.locator('.gs-seat-opponent [data-player-sigil="dungeons"]'));
    const plateNote = guest.locator('.gs-popouts .gs-player-note[data-player-note="dungeons"]');
    await expect(plateNote).toBeVisible(QUICK);
    await expect(plateNote).toContainText("Dungeons completed: one");
    await expect(plateNote).toContainText("completed Tomb of Annihilation.");
    await shoot(guest, "6-dungeon-note-guest");
    await pointAt(
      host,
      card(host, id["Drudge Skeletons"]!).locator('.bf-badge-at:has([data-sigil="regen"])'),
    );
    await expect(host.locator(".gs-popouts .bf-sigil-note")).toContainText(
      "Two regeneration shields",
    );
    await shoot(host, "7-shields-note-host");
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
