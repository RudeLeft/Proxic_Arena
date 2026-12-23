// Spec 0265 (Decisions 131-133, Canvases 63 and 64) -- no words over card
// pictures, and the trigger popup, in a real game page on the real server
// (TEST-012), read with the real mouse:
//
//  - a storm trigger and the other player's equip on the stack: their cards
//    are clean; resting the mouse on each opens its popup -- the heading
//    (TRIGGER, ABILITY), the name in its owner's colour, the game's words --
//    beside the card toward the table, its pointer 8 px (in 1080 units) clear,
//    over neither the card, the side column nor the Next label, gone when the
//    mouse leaves; at 1920 x 1080 and 2560 x 1440;
//  - the other player's Cryptic Command: no mode on its card; the Next label
//    names the two chosen modes;
//  - a storm copy's gold-rimmed copy mark up on the picture; the library's top
//    card with no name over it; a quest counter's badge, a number and a picture.
//
// The stack entries are in the shape the worker sends them (the Mechanics Lab
// proved the words: check-modes, the storm and equip scenarios); the guest's
// board is said again with them on it (routeWebSocket), its own boards held.
// Pictures are the guest's hand cards' (the CI deck's). Screenshots go to
// PROXIC_SHOTS (0265-*.png).

import { expect, test, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";
import { still } from "./game-kit";

type Frame = Record<string, unknown>;
const SHOTS = process.env.PROXIC_SHOTS ?? join(process.cwd(), "test-results", "seen");

const STORM =
  "Storm (When you cast this spell, copy it for each other spell that was cast before it this turn. You may choose new targets for the copies.)";
const MODES = [
  "Counter target spell.",
  "Return target permanent to its owner's hand.",
  "Tap all creatures your opponents control.",
  "Draw a card.",
];

/** The guest's socket, said again: its boards kept whole and held once [holding]. */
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

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The real mouse onto [card]'s middle; the popup drawn beside it, read as a player reads it. */
async function popupOn(page: Page, card: Locator) {
  const at = (await card.boundingBox())!;
  await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  const note = page.locator(".gs-notes .gs-card-note");
  await expect(note).toBeVisible({ timeout: 5_000 });
  await still(page, 2_000, 150);
  return {
    note,
    card: at,
    box: (await note.boundingBox())!,
    heading: (
      (await note
        .locator(".gs-card-note-kicker")
        .textContent()
        .catch(() => "")) ?? ""
    ).trim(),
    name: note.locator(".gs-card-note-name"),
    words: (await note.locator(".gs-card-note-said").allTextContents()).join(" "),
  };
}

test("0265: clean cards on the stack, the trigger popup, the Next label's modes, the smaller marks", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  mkdirSync(SHOTS, { recursive: true });
  const hostContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const g = await relay(guest);

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    await startAMatch(host, guest, deck);
    await expect.poll(() => g.seat > 0, { timeout: 120_000 }).toBe(true);
    g.holding = true;

    const snap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const you = g.seat;
    const them = 3 - you;
    const hand = snap.state["hand"] as Frame[];
    const art = hand.map((c) => c["art"] as string | undefined).find(Boolean);
    expect(art, "a hand card with a picture").toBeTruthy();
    // Well past any board the server sent before its boards were held.
    let revision = Number(snap.state["stateRevision"]) + 1000;
    const board = (over: Frame) =>
      g.send({ ...snap, state: { ...snap.state, ...over, stateRevision: ++revision } });
    const entry = (
      id: string,
      name: string,
      kind: string,
      controller: number,
      over: Frame = {},
    ) => ({
      id,
      source: null,
      name,
      description: name,
      kind,
      controller,
      owner: controller,
      targets: [],
      art,
      manaCost: null,
      ...over,
    });
    const stackCard = (id: string) =>
      guest.locator(`button[data-zone="stack"][data-object-id="${id}"]`);

    for (const [width, height] of [
      [1920, 1080],
      [2560, 1440],
    ] as const) {
      await guest.setViewportSize({ width, height });
      const k = height / 1080;
      // 1. Your Grapeshot and its storm trigger on top of it.
      board({
        stack: [
          entry("stack:9702", "Grapeshot", "trigger", you, {
            description: `Grapeshot -> ${STORM}`,
          }),
          entry("stack:9701", "Grapeshot", "spell", you, { manaCost: "{1}{R}" }),
        ],
      });
      const trigger = stackCard("stack:9702");
      await expect(trigger).toBeVisible();
      await still(guest);
      expect(await trigger.textContent(), "no words over the trigger's picture").toBe("");
      const p = await popupOn(guest, trigger);
      expect(p.heading).toBe("Trigger");
      await expect(p.name).toHaveText("Your Grapeshot's trigger");
      await expect(p.name).toHaveClass(/bf-said-mine/);
      expect(p.words).toBe(STORM);
      // Its pointer's tip 8 px (1080 units) from the card: the box stands the gap plus
      // the notch (8 root 2, drawn at the side column's scale) off the card's edge.
      const scale = height / 900;
      const gap = p.card.x - (p.box.x + p.box.width) - 8 * Math.SQRT2 * scale;
      expect(Math.abs(gap / k - 8), `tip gap ${gap / k}`).toBeLessThan(1.5);
      const rail = (await guest.locator(".bf-rail").boundingBox())!;
      const next = (await guest.locator(".gs-next").boundingBox())!;
      for (const [what, clear] of [
        ["the card", p.card],
        ["the side column", rail],
        ["the Next label", next],
      ] as const)
        expect(overlaps(p.box, clear), `over ${what}`).toBe(false);
      await guest.screenshot({ path: join(SHOTS, `0265-trigger-popup-${width}.png`) });
      await guest.mouse.move(5, height / 2);
      await expect(p.note).toHaveCount(0);

      // 2. Their Bonesplitter's equip.
      board({
        stack: [
          entry("stack:9703", "Bonesplitter", "ability", them, {
            description: "Equip {1}: Attach to target creature you control.",
          }),
        ],
      });
      const equip = stackCard("stack:9703");
      await expect(equip).toBeVisible();
      await still(guest);
      expect(await equip.textContent(), "no words over the ability's picture").toBe("");
      const a = await popupOn(guest, equip);
      expect(a.heading).toBe("Ability");
      await expect(a.name).toHaveText(/^.+'s Bonesplitter's ability$/);
      await expect(a.name).toHaveClass(/bf-said-theirs/);
      expect(await a.note.locator(".gs-card-note-said img").count(), "{1} as a mana symbol").toBe(
        1,
      );
      await guest.screenshot({ path: join(SHOTS, `0265-ability-popup-${width}.png`) });
      await guest.mouse.move(5, height / 2);
    }
    await guest.setViewportSize({ width: 1920, height: 1080 });

    // 3. Their Cryptic Command, two modes chosen: none on the card; the Next label names them.
    board({
      stack: [
        entry("stack:9704", "Cryptic Command", "spell", them, {
          manaCost: "{1}{U}{U}{U}",
          modes: MODES.map((text, i) => ({ text, chosen: i === 0 || i === 3 })),
        }),
      ],
    });
    const cryptic = stackCard("stack:9704");
    await expect(cryptic).toBeVisible();
    await still(guest);
    expect(await cryptic.textContent(), "no mode over the picture").toBe("");
    await expect(guest.locator(".gs-next")).toHaveText(
      /^Next.+'s Cryptic Command◆Counter target spell\.◆Draw a card\.$/,
    );
    await guest.screenshot({ path: join(SHOTS, "0265-next-modes.png") });

    // 4. Storm's copies (the copy mark), the library's top card, a quest counter.
    const wolf = {
      ...hand[0]!,
      id: "card:9710",
      name: "Young Wolf",
      seat: you,
      owner: you,
      kind: "creature",
      types: "Creature — Wolf",
      power: 1,
      toughness: 1,
      tapped: false,
      counters: [{ name: "QUEST", count: 3 }],
      keywords: [],
    };
    board({
      battlefield: [...((snap.state["battlefield"] as Frame[]) ?? []), wolf],
      libraryTop: [
        { ...hand[0]!, id: "card:9711", name: "Grapeshot", seat: you, owner: you, public: true },
      ],
      stack: [
        entry("stack:9706", "Grapeshot", "spell", you, { copy: true, count: 3 }),
        entry("stack:9705", "Grapeshot", "spell", you),
      ],
    });
    const copy = stackCard("stack:9706");
    await expect(copy.locator("[data-copy-mark]")).toBeVisible();
    await still(guest);
    const mark = (await copy.locator("[data-copy-mark]").boundingBox())!;
    const copyBox = (await copy.boundingBox())!;
    expect(mark.y + mark.height, "the copy mark up on the picture").toBeLessThan(
      copyBox.y + copyBox.height * 0.56,
    );
    const top = guest.locator("[data-library-top]");
    await expect(top).toBeVisible();
    expect(await top.textContent(), "no name over the top card's picture").toBe("");
    const t = await popupOn(guest, top);
    await expect(t.note).toHaveText("GrapeshotTop of your library");
    await guest.screenshot({ path: join(SHOTS, "0265-copy-library-top.png") });
    await guest.mouse.move(5, 540);
    const badge = guest.locator('[data-object-id="card:9710"] .bf-badge').first();
    await expect(badge).toHaveText("3");
    await expect(badge.locator("svg")).toHaveCount(1);
    await guest
      .locator('[data-object-id="card:9710"]')
      .first()
      .screenshot({
        path: join(SHOTS, "0265-quest-counter.png"),
      });

    // 5. The opening hand: a card put on the bottom, then a Leyline picked to start on the battlefield.
    const opening = hand
      .slice(0, 3)
      .map((c, i) => ({ ...c, id: `card:972${i}`, zone: "hand", name: c["name"] }));
    let decision = 700_000;
    const ask = (kind: string, prompt: string, options: Frame[]) =>
      g.send({
        type: "DECISION_REQUEST",
        decisionId: ++decision,
        actedForSeat: you,
        authorisedSeat: you,
        stateVersion: revision,
        mandatory: true,
        kind,
        prompt,
        options,
      });
    board({ turn: 0, phase: null, hand: opening, battlefield: [], stack: [], libraryTop: [] });
    ask(
      "tuckCardsViaMulligan",
      "Choose a card to put on the bottom (1 to go)",
      opening.map((c) => ({ actionId: `tuck:${c.id}`, objectId: c.id, label: String(c.name) })),
    );
    const openingCards = guest.locator(".gs-opening-card");
    await expect(openingCards).toHaveCount(3);
    await openingCards.nth(1).click();
    await expect(guest.locator(".gs-opening-bottom")).toHaveCount(1);
    await expect(openingCards.nth(1)).toHaveText("");
    await still(guest);
    await guest.screenshot({ path: join(SHOTS, "0265-opening-hand-bottom.png") });
    ask(
      "chooseSaToActivateFromOpeningHand",
      "Begin the game with any of these on the battlefield?",
      [{ actionId: `opening:${opening[0]!.id}`, objectId: opening[0]!.id, label: opening[0]!.id }],
    );
    await expect(guest.getByText("Which cards start on the battlefield?")).toBeVisible();
    await openingCards.nth(0).click();
    await expect(openingCards.nth(0).locator(".bf-gem")).toHaveCount(1);
    await expect(openingCards.nth(0)).toHaveText("");
    await still(guest);
    await guest.screenshot({ path: join(SHOTS, "0265-opening-hand-leyline.png") });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
