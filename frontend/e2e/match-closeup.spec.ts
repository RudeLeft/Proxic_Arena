// Spec 0187 (Phase 12 Standard 6 step (c); Decision 50 D5, Decision 49 D7
// and D8) -- the close-up, reworked, in a real game page on the real server
// (TEST-003), opened with a real right-click:
//
//  - "Power and toughness": printed, one line per source (Bonesplitter,
//    Rancor, the pair), a total; the Pridemate's counters, Giant Growth
//    "until end of turn", the total, then damage on its own orange line and
//    the toughness left;
//  - printed and given abilities (given: source and how long), counters with
//    the rewritten source sentence, each attached card and the pair on its
//    own line with a small picture and what it gives, the sigils on the card,
//    and the owner ("Owned by ..., controlled by you");
//  - Turn over shows the other face's picture.
//
// What the worker sends (`pt`, `givenBy`) was proven on real cards by the
// Mechanics Lab (check-marks.py "closeup": Giant Growth's +3/+3 "from Giant
// Growth", "until end of turn"; "humility": set 1/1 from Humility; "given")
// and the server's `backArt` by MatchArtBackTest; the entries below are in the
// shape the worker sent there.

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0187");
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

test("0187: the close-up's sections, one item per line, damage in orange, Turn over", async ({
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
      basePower: 2,
      baseToughness: 2,
      damage: 0,
      tapped: false,
      attacking: false,
      blocking: false,
      sick: false,
      counters: [],
      keywords: [],
      ...over,
    });
    const BEARS = "card:9601";
    const RANCOR = "card:9602";
    const SPLITTER = "card:9603";
    const WOLFIR = "card:9604";
    const PRIDEMATE = "card:9605";
    const SEEKER = "card:9606";
    // The other face's picture: a hand card's picture that is NOT the
    // Stormseeker's own (base(5)). base(1) was the same basic as base(5) in
    // some deals (both Mountain or both Plains), so Turn over changed nothing
    // to see (CI run 48856427537, "Browser tests (match 7/11)").
    const otherArt =
      hand
        .map((c) => c["art"] as string | undefined)
        .find((art) => art && art !== base(5)["art"]) ?? null;
    expect(otherArt, "two different pictures in the hand").not.toBeNull();
    const table: Frame[] = [
      permanent(0, BEARS, {
        name: "Grizzly Bears",
        types: "Creature — Bear",
        power: 10,
        toughness: 6,
        keywords: ["Trample"],
        gained: ["Trample"],
        pairedWith: WOLFIR,
        givenBy: [
          { id: RANCOR, name: "Rancor", attached: true, keywords: ["Trample"], power: 2 },
          { id: SPLITTER, name: "Bonesplitter", attached: true, power: 2 },
          { id: WOLFIR, name: "Wolfir Silverheart", power: 4, toughness: 4 },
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
      permanent(3, WOLFIR, {
        name: "Wolfir Silverheart",
        types: "Creature — Wolf Warrior",
        power: 8,
        toughness: 8,
        basePower: 4,
        baseToughness: 4,
        owner: h.seat,
        pairedWith: BEARS,
        pt: { own: [4, 4] },
      }),
      // Ajani's Pridemate at the canvas's moment 3, as the Lab's worker sends it.
      permanent(4, PRIDEMATE, {
        name: "Ajani's Pridemate",
        types: "Creature — Cat Soldier",
        power: 7,
        toughness: 7,
        damage: 2,
        counters: [{ name: "P1P1", count: 2 }],
        counterFrom: [
          {
            counter: "P1P1",
            added: 1,
            from: "Ajani's Pridemate's trigger: Alice gained 1 life (Soul Warden)",
          },
        ],
        pt: {
          counters: [2, 2],
          pumps: [{ power: 3, toughness: 3, from: "Giant Growth", until: "until end of turn" }],
        },
      }),
      permanent(5, SEEKER, {
        name: "Reckless Stormseeker",
        types: "Creature — Human Werewolf",
        power: 3,
        toughness: 3,
        basePower: 3,
        baseToughness: 3,
        faces: ["Reckless Stormseeker", "Storm-Charged Slasher"],
        backArt: otherArt,
      }),
    ];
    let revision = 3_100_000;
    const board = (r: typeof g) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = table;
      snap.state["phase"] = "MAIN2";
      snap.state["activeSeat"] = you;
      snap.state["priority"] = you;
      r.send(snap);
    };
    board(g);
    board(h);
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    await expect(card(guest, BEARS)).toBeVisible(QUICK);
    await still(guest);
    const closeUp = guest.locator(".gs-inspect");
    const lines = (section: string) =>
      closeUp.locator(
        `.gs-cu-section[aria-label="${section}"] li, .gs-cu-section[aria-label="${section}"] tr`,
      );
    const open = async (id: string) => {
      await card(guest, id).click({ button: "right" });
      await expect(closeUp).toBeVisible(QUICK);
    };
    const shut = async () => {
      await guest.keyboard.press("Escape");
      await expect(closeUp).toHaveCount(0, QUICK);
    };

    // The canvas's Bears: one item per line.
    await open(BEARS);
    await expect(closeUp.locator(".gs-cu-title")).toHaveText([
      "Power and toughness",
      "Given abilities",
      "Attached",
      "Paired",
      "Sigils on this card",
      "Owner",
    ]);
    await expect(lines("Power and toughness")).toHaveText([
      "Printed2/2",
      "Rancor+2/+0",
      "Bonesplitter+2/+0",
      "Paired with Wolfir Silverheart+4/+4",
      "Total10/6",
    ]);
    await expect(lines("Given abilities")).toHaveText(["Trample from Rancor, while attached"]);
    await expect(lines("Attached")).toHaveText(["Rancor +2/+0 and trample", "Bonesplitter +2/+0"]);
    await expect(lines("Attached").locator("img")).toHaveCount(2);
    await expect(lines("Paired")).toHaveText(["Paired with Wolfir Silverheart +4/+4 while paired"]);
    await expect(closeUp.locator(".gs-cu-owner")).toHaveText("Yours");
    await shot(guest, "1-bears-closeup-one-item-per-line.png");
    await shut();

    // The Pridemate: counters, Giant Growth until end of turn, damage in orange.
    await open(PRIDEMATE);
    await expect(lines("Power and toughness")).toHaveText([
      "Printed2/2",
      "Two +1/+1 counters+2/+2",
      "Giant Growth, until end of turn+3/+3",
      "Total7/7",
      "Damage (removed at cleanup)\u22122",
      "Toughness left5",
    ]);
    const damage = closeUp.locator('tr[data-row="damage"] td').first();
    const orange = await damage.evaluate((e) => getComputedStyle(e).color);
    expect(orange).toBe("rgb(255, 106, 42)");
    await expect(lines("Counters")).toHaveText([
      "Two +1/+1 counters, the last from Ajani's Pridemate's trigger, when Alice gained 1 life (Soul Warden)",
    ]);
    await shot(guest, "2-pridemate-closeup-damage-orange.png");
    await shut();

    // Wolfir Silverheart: its own +4/+4; owned by the host, controlled by you.
    await open(WOLFIR);
    await expect(lines("Power and toughness")).toHaveText([
      "Printed4/4",
      "Its own ability+4/+4",
      "Total8/8",
    ]);
    await expect(closeUp.locator(".gs-cu-owner")).toHaveText(/^Owned by .+, controlled by you$/);
    await expect(lines("Paired")).toHaveText(["Paired with Grizzly Bears"]);
    await shot(guest, "3-wolfir-closeup-owner.png");
    await shut();

    // Turn over: the other face's picture.
    await open(SEEKER);
    const art = closeUp.locator("img.gs-inspect-art, .gs-inspect-art img").first();
    const before = await art.getAttribute("src");
    const turn = closeUp.getByRole("button", { name: "Turn over" });
    await expect(turn).toBeVisible();
    await turn.click();
    await expect(turn).toHaveAttribute("aria-pressed", "true");
    await expect(closeUp.locator(".gs-inspect-name")).toContainText("Storm-Charged Slasher");
    await expect.poll(() => art.getAttribute("src")).not.toBe(before);
    expect(await art.getAttribute("src")).toContain(String(otherArt));
    await shot(guest, "4-stormseeker-turned-over.png");
    await shut();
    // A card of one face: no Turn over.
    await open(PRIDEMATE);
    await expect(closeUp.getByRole("button", { name: "Turn over" })).toHaveCount(0);
    // The picture keeps a card's shape however long the text column is
    // (owner 2026-12-11: a stretched box cut the card's sides off).
    const box = (await closeUp.locator(".gs-inspect-art").first().boundingBox())!;
    expect(box.width / box.height, "the close-up picture is card-shaped").toBeGreaterThan(0.69);
    expect(box.width / box.height, "the close-up picture is card-shaped").toBeLessThan(0.74);
    await shut();
  } finally {
    await hostContext.close();
    await guestContext.close();
  }
});
