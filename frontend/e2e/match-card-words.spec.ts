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
//    boards as the server sent them carry `rulesText` on every card, pictured
//    or not (spec 0230, Decision 100: words for a picture that fails). A real right-click opens each close-up: the Elves' words where
//    the picture would be, the Knight's hexproof drawn large holding black.
// 2. Said as the worker says it (routeWebSocket, as match-sigil-tiles.spec):
//    two regeneration shields on Drudge Skeletons (S2 A: one sigil, a "2")
//    and a dungeon completed on the host's plate (S3 A: the map with "1",
//    its note naming Tomb of Annihilation), on both pages. A real game needs
//    a Swamp and two activations, and three ventures, for these; the Lab's
//    check-player-sigils and check-states hold the worker's fields.
//
// 3. Spec 0227 (Phase 12 Decision 98 S5 A, Canvas 41): Mountain Mover, dealt
//    with no picture, shows its long words at the table's size, cut after its
//    last whole line with "…" (no line cut part way down); Llanowar Elves'
//    short words have no "…"; the close-up shows Mountain Mover's words whole.
// 4. Spec 0227 (S4 A): on the host's turn the host foretells Doomskar by real
//    clicks (the hand card, Foretell, the two Plains that pay). It stands in
//    the host's fan face up and in the guest's as a back, each wearing the eye
//    on the mark tile with the bone rim (no gold square).
//
// Shots (PROXIC_SHOTS, default test-results/seen/0220) from both seats.
// The deck: CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/card-words-deck.zip" protocol/fixtures/card-words-deck "--no-picture=Llanowar Elves" "--no-picture=Mountain Mover"

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  clickIf,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  pointAt,
  realClick,
  sharedDeck,
  startAMatch,
} from "./match-helpers";
import { WholeBoards } from "../src/delta";

test.describe.configure({ timeout: 900_000 });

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
  // Spec 0227 (S5 A) -- long words and no picture.
  "Mountain Mover",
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
        // Spec 0227 (S4 A) -- Doomskar to foretell, two Plains to pay for it.
        host: {
          hand: ["Doomskar", ...plains(6)],
          top: plains(12),
          battlefield: [...DEALT, "Plains", "Plains"],
        },
        guest: { hand: plains(7), top: plains(12) },
      },
    });
    await expect
      .poll(() => (h.lastSnap ? DEALT.every((n) => idOf(h, n)) : false), { timeout: 120_000 })
      .toBe(true);
    await expect.poll(() => (g.lastSnap ? !!idOf(g, "Llanowar Elves") : false)).toBe(true);
    const id = Object.fromEntries(DEALT.map((n) => [n, idOf(h, n)]));

    // --- 1. Nothing changed in transit ---------------------------------------
    // The boards as sent: spec 0230 (Decision 100) -- every card carries its
    // words, a pictured one too (shown only if its picture fails to load).
    for (const r of [h, g]) {
      const knight = tableOf(r).find((c) => c["name"] === "Knight of Grace")!;
      expect(knight["art"], "the Knight wears a picture").toBeTruthy();
      expect(String(knight["rulesText"])).toContain("First strike");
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

    // --- 3. Spec 0227 (S5 A): long words cut with "…", short ones whole -------
    for (const page of [host, guest]) {
      const mover = card(page, id["Mountain Mover"]!).locator(".bf-window .bf-window-words");
      await expect(mover).toHaveAttribute("data-cut", "true", QUICK);
      const cut = await mover.evaluate((el) => {
        const lines = [...el.querySelectorAll<HTMLElement>(".bf-rules-line")];
        const box = el.getBoundingClientRect();
        const pad = parseFloat(getComputedStyle(el).paddingBottom) || 0;
        return {
          last: lines.at(-1)?.textContent ?? "",
          // Every line whole: its foot inside the words' box (padding aside).
          whole: lines.every((l) => l.getBoundingClientRect().bottom <= box.bottom - pad + 0.5),
          fits: el.scrollHeight <= el.clientHeight + 0.5,
          text: lines.map((l) => l.textContent).join(" | "),
        };
      });
      expect(cut.last.endsWith("…"), cut.text).toBe(true);
      expect(cut.whole, cut.text).toBe(true);
      expect(cut.fits, cut.text).toBe(true);
      // The card's own words, in order, fewer than it has: a cut, never a change.
      const full = String(
        tableOf(page === host ? h : g).find((c) => c["name"] === "Mountain Mover")!["rulesText"],
      );
      const words = (s: string) => s.split(/\s+/).filter((w) => w && w !== "…" && w !== "|");
      const shownWords = words(cut.text);
      const fullWords = words(full);
      expect(shownWords.length, cut.text).toBeLessThan(fullWords.length);
      expect(shownWords, cut.text).toEqual(fullWords.slice(0, shownWords.length));
      const elves = card(page, id["Llanowar Elves"]!).locator(".bf-window .bf-window-words");
      await expect(elves).not.toContainText("…");
      await expect(elves).not.toHaveAttribute("data-cut", "true");
    }
    for (const [page, who] of [
      [host, "host"],
      [guest, "guest"],
    ] as const) {
      for (const [name, file] of [
        ["Mountain Mover", "8-words-mover"],
        ["Llanowar Elves", "8-words-elves"],
      ] as const) {
        await still(page);
        const box = (await card(page, id[name]!).boundingBox())!;
        await page.screenshot({
          path: join(SHOTS, `${file}-${who}.png`),
          clip: { x: box.x - 6, y: box.y - 6, width: box.width + 12, height: box.height + 12 },
        });
      }
    }
    // The close-up shows every word.
    expect(await realClick(guest, card(guest, id["Mountain Mover"]!), { button: "right" })).toBe(
      true,
    );
    await expect(closeUp).toBeVisible(QUICK);
    await expect(closeUp.locator(".bf-rules")).toContainText("Crew 3");
    await expect(closeUp.locator(".bf-rules")).not.toContainText("…");
    await shoot(guest, "9-closeup-mover-guest");
    await guest.keyboard.press("Escape");
    await expect(closeUp).toHaveCount(0, QUICK);

    // --- 4. Spec 0227 (S4 A): Doomskar foretold, its eye on the mark tile ----
    const fanMark = (page: Page) =>
      page.locator('[data-fan-card] .bf-fan-mark[data-square="foretold"]');
    const doomskar = host.locator(
      '.bf-cards [data-zone="viewer:hand"][data-choosable="true"]:has-text("Doomskar")',
    );
    const foretell = host.locator(".gs-popup button.gs-option").filter({ hasText: /Foretell/ });
    const deadline = Date.now() + 300_000;
    // What the host did, for a failure that has to explain itself.
    const did: string[] = [];
    let chose = false;
    while ((await fanMark(host).count()) === 0 && Date.now() < deadline) {
      let acted = false;
      for (const page of [host, guest]) {
        const panel = matchPanel(page);
        if (await discardIfAsked(page)) {
          acted = true;
          continue;
        }
        if ((await panel.locator("button.gs-act-combat").count()) > 0) {
          await passCombat(page);
          acted = true;
          continue;
        }
        if (page === host) {
          if ((await page.locator(PAYING).count()) > 0) {
            const tap = page.locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone="viewer:hand"])',
            );
            if ((await tap.count()) > 0) {
              did.push("pay: a land");
              await clickIf(tap.first(), PAYING);
              acted = true;
            } else did.push("pay: nothing to click");
            await page.waitForTimeout(300);
            continue;
          }
          if ((await foretell.count()) > 0) {
            acted = await realClick(page, foretell.first());
            did.push(`Foretell clicked: ${acted}`);
            chose = chose || acted;
            await page.waitForTimeout(500);
            continue;
          }
          // Once Foretell is chosen the card is being paid for: never clicked again.
          if (!chose && (await doomskar.count()) > 0) {
            acted = await realClick(page, doomskar.first());
            if (did.at(-1) !== `Doomskar clicked: ${acted}`) did.push(`Doomskar clicked: ${acted}`);
            await page.waitForTimeout(400);
            continue;
          }
          if (chose && (await page.locator(".gs-cast:not(.gs-cast-leaving)").count()) > 0) {
            did.push("casting card up, no payment asked");
            await page.waitForTimeout(400);
            continue;
          }
        }
        const pass = passButton(page);
        if ((await pass.count()) > 0) {
          await pass
            .first()
            .click({ timeout: 2_000 })
            .catch(() => undefined);
          acted = true;
        }
      }
      if (!acted) await host.waitForTimeout(250);
    }
    console.log(`[0227] the host's foretell: ${did.join(" / ")}`);
    for (const page of [host, guest]) {
      const mark = fanMark(page);
      await expect(mark, did.join(" / ")).toHaveCount(1, { timeout: 30_000 });
      const tile = mark.locator(".bf-mark.bf-sigil");
      await expect(tile).toHaveAttribute("data-sigil", "foretold");
      await expect(tile).toHaveAttribute("data-rim", "bone");
      await expect(page.locator(".bf-fan-square")).toHaveCount(0);
      // Never gold: the tile's rim light is the bone colour.
      const rim = await tile.evaluate((el) => {
        const style = getComputedStyle(el);
        return {
          rim: style.getPropertyValue("--rim").trim(),
          bone: style.getPropertyValue("--c-bone").trim(),
          gold: style.getPropertyValue("--c-gold").trim(),
        };
      });
      expect(rim.rim).toBe(rim.bone);
      expect(rim.rim).not.toBe(rim.gold);
    }
    // The host sees its own card by name; the guest a back.
    await expect(host.locator("[data-fan-card]").filter({ hasText: "Doomskar" })).toHaveCount(1);
    await expect(guest.locator('[data-fan-card] [data-face="down"]')).toHaveCount(1);
    await expect(guest.locator("[data-fan-card]")).not.toContainText("Doomskar");
    for (const [page, who] of [
      [host, "host"],
      [guest, "guest"],
    ] as const) {
      await shoot(page, `10-foretold-fan-${who}`);
      const box = (await page.locator("[data-fan-card]").first().boundingBox())!;
      await page.screenshot({
        path: join(SHOTS, `10a-foretold-mark-${who}.png`),
        clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 },
      });
    }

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
