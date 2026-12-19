// Spec 0177 (Phase 12 Standard 4 step 4; Decisions 38, 42) -- ordering and
// damage by clicking, and the two 0176 fixes, in a real game page on the
// real server, with real mouse clicks and real keys (TEST-003):
//
//  - the wrong-click note never covers its card or a gem;
//  - the count reached, the title says so ("Two targets chosen"), Done lit;
//  - ordering a library's cards: gold gems in the order clicked, "2 of 3",
//    the last card clicked too, a numbered one taken back with the rest;
//  - triggers at once: the same gems, a numbered one taken back;
//  - combat damage: the window at the attacker, "Assign 5 damage", each
//    click on a blocker or the life an orange gem, the − takes one back,
//    Esc starts over, Done only when all is assigned;
//  - divided damage (Arc Lightning): "Divide 3 damage", each target at least 1.
//
// What the game sends was proven by the worker tests and the Mechanics Lab;
// the private attack is proven in a real game (match-private-attack.spec.ts).
// Harness as match-clicks.spec.ts: a real game is started, the guest's
// questions said as the worker says them, the answers caught on the socket.

import { expect, test, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, matchPanel, realClick, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = process.env.PROXIC_SHOTS ?? join(process.cwd(), "test-results", "seen", "0177");
const QUICK = { timeout: 5_000 };

/** A picture once the page is still: cards landed, the gem's pop and burst done. */
async function shot(page: Page, name: string) {
  await page
    .waitForFunction(
      () =>
        document
          .getAnimations()
          .filter((a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity)
          .length === 0,
      undefined,
      { timeout: 4_000 },
    )
    .catch(() => undefined);
  await page.screenshot({ path: join(SHOTS, name) });
}

/** A page's socket, said again: its boards kept whole, its questions caught while [catching]. */
function relay(page: Page) {
  const r = {
    client: null as WebSocketRoute | null,
    lastAsk: "",
    lastSnap: "",
    seat: 0,
    catching: false,
    answers: [] as Frame[],
    send: (frame: Frame) => r.client?.send(JSON.stringify(frame)),
  };
  const whole = new WholeBoards();
  return page
    .routeWebSocket("**/ws/matches/**", (ws) => {
      r.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m !== "string") return ws.send(m);
        if (m.includes('"DECISION_REQUEST"')) r.lastAsk = m;
        if (/"MATCH_(SNAPSHOT|DELTA)"/.test(m)) {
          r.lastSnap = whole.take(m);
          r.seat = (JSON.parse(r.lastSnap) as { state: { seat: number } }).state.seat;
          if (!r.catching) ws.send(r.lastSnap);
          return;
        }
        if (r.catching && /"(DECISION_|MATCH_ASKING)/.test(m)) return;
        ws.send(m);
      });
      ws.onMessage((m) => {
        if (r.catching && typeof m === "string" && m.includes('"DECISION_RESPONSE"')) {
          r.answers.push(JSON.parse(m) as Frame);
          return;
        }
        server.send(m);
      });
    })
    .then(() => r);
}

type Rect = { x: number; y: number; width: number; height: number };
const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("0177: ordering and damage by clicking; the note clear of gems; the title at the count", async ({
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
  const h = await relay(host);
  const g = await relay(guest);

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    await startAMatch(host, guest, deck);
    await expect
      .poll(() => g.lastAsk !== "" && g.seat > 0 && h.seat > 0, { timeout: 120_000 })
      .toBe(true);
    g.catching = true;
    h.catching = true;

    // The table: three of the guest's cards on its side, two on the host's.
    const gSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    const hand = (gSnap.state["hand"] as Frame[])
      .filter((c, i, all) => all.findIndex((o) => o["name"] === c["name"]) === i)
      .slice(0, 3);
    expect(hand.length).toBe(3);
    const ids = ["card:9101", "card:9102", "card:9103"];
    const theirs = ["card:9201", "card:9202"];
    const mine = hand.map((c, i) => ({
      ...c,
      id: ids[i],
      seat: g.seat,
      owner: g.seat,
      known: true,
      tapped: false,
    }));
    const across = hand.slice(1, 3).map((c, i) => ({
      ...c,
      id: theirs[i],
      seat: h.seat,
      owner: h.seat,
      known: true,
      tapped: false,
    }));
    const names = hand.map((c) => String(c["name"]));
    let revision = 1_000_000;
    const board = (r: typeof g, over: Record<string, unknown> = {}) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = [...mine, ...across];
      snap.state["phase"] = "MAIN1";
      snap.state["activeSeat"] = g.seat;
      snap.state["priority"] = g.seat;
      Object.assign(snap.state, over);
      r.send(snap);
    };
    board(g);
    board(h);
    const gPanel = matchPanel(guest);
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    await expect(card(guest, ids[0]!)).toBeVisible(QUICK);
    await expect(card(guest, theirs[0]!)).toBeVisible(QUICK);

    let id = 800_000;
    const ask = (over: Frame) =>
      g.send({
        ...(JSON.parse(g.lastAsk) as Frame),
        type: "DECISION_REQUEST",
        decisionId: ++id,
        actedForSeat: g.seat,
        authorisedSeat: g.seat,
        stateVersion: revision,
        mandatory: false,
        ...over,
      });
    const answered = async (n: number) => {
      await expect.poll(() => g.answers.length, QUICK).toBeGreaterThanOrEqual(n);
      return String(g.answers[n - 1]!["actionId"]);
    };
    const them = `player:${h.seat}`;
    const targets = (chosen: string[], options: Frame[], over: Frame = {}) =>
      ask({
        kind: "chooseTargetsFor",
        prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
        about: { name: "Electrolyze", kind: "spell", from: "hand" },
        arrange: {
          targets: {
            chosen,
            back: chosen.map((c) => `unpick:${c}`),
            enough: chosen.length > 0,
            more: 2 - chosen.length,
            cancel: "target:cancel",
          },
        },
        options: [...options, { actionId: "target:cancel", label: "Cancel", objectId: null }],
        ...over,
      });

    // 1. The 0176 note fix: the first card chosen (its gem), its neighbour
    // clicked though it can't be: the note sits clear of every gem and the card.
    const hexproof = "Hexproof: your spells and abilities can't target it.";
    const cannot = [ids[1]!, ids[2]!, ...theirs];
    targets([ids[0]!], [], {
      unavailable: Object.fromEntries(cannot.map((c) => [c, hexproof])),
    });
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "1", QUICK);
    await shot(guest, "1a-guest-before-wrong-click.png");
    // The first the window does not cover (it sits beside the card it points at).
    let wrong = "";
    for (const c of cannot) {
      if (await realClick(guest, card(guest, c))) {
        wrong = c;
        break;
      }
    }
    expect(wrong, "a card that can't be chosen, really clicked").not.toBe("");
    const note = guest.locator("[data-wrong-note]");
    await expect(note.locator("b")).toHaveText("Hexproof", QUICK);
    await expect(note.locator("b + span")).toHaveText(
      "Your spells and abilities can't target it.",
      QUICK,
    );
    await expect(note).toHaveAttribute("data-placed", "true", QUICK);
    await guest.waitForTimeout(1_200);
    const noteBox = (await note.boundingBox())!;
    for (const gem of await guest.locator(".bf-gem").all()) {
      expect(overlaps(noteBox, (await gem.boundingBox())!), "the note covers no gem").toBe(false);
    }
    expect(overlaps(noteBox, (await card(guest, wrong).boundingBox())!), "nor its card").toBe(
      false,
    );
    await guest.screenshot({ path: join(SHOTS, "1-guest-note-clear-of-gems.png") });
    await expect(note).toHaveCount(0, { timeout: 6_000 });

    // 2. The 0176 title fix: Electrolyze at "2 of 2" says it is ready, Done lit.
    targets([ids[0]!, them], [{ actionId: "picks:done", label: "Done", objectId: null }]);
    await expect(gPanel.locator(".gs-win-title").first()).toHaveText("2 targets chosen", QUICK);
    await expect(gPanel.locator(".gs-targets-done")).toBeEnabled();
    await shot(guest, "2-guest-two-targets-chosen.png");
    await guest.keyboard.press("Enter");
    expect(await answered(1)).toBe("picks:done");
    let n = 1;

    // 3. Ordering a library's top (Decision 42): gems, "N of 3", the last too, take-back.
    const lib = (gSnap.state["hand"] as Frame[]).slice(0, 3);
    const libIds = lib.map((c) => String(c["id"]));
    ask({
      kind: "orderMoveToZoneList",
      prompt: "Put these cards back on top of your library in any order.",
      about: { name: "Ponder", kind: "spell" },
      looking: lib,
      arrange: { to: "top", first: "top", shuffle: false },
      options: libIds.map((c) => ({ actionId: `order:${c}`, label: "a card", objectId: c })),
    });
    const tray = gPanel.locator(".gs-win.gs-tray");
    const tile = (c: string) => tray.locator(`button.gs-win-tile[data-object-id="${c}"]`);
    const done = tray.getByRole("button", { name: "Done", exact: true });
    await expect(tray.locator(".gs-pick-count")).toHaveText("0 of 3", QUICK);
    expect(await realClick(guest, tile(libIds[2]!))).toBe(true);
    expect(await realClick(guest, tile(libIds[0]!))).toBe(true);
    await expect(tray.locator(".gs-pick-count")).toHaveText("2 of 3");
    await expect(tile(libIds[2]!).locator(".bf-gem")).toHaveAttribute("data-gem", "1");
    await expect(tile(libIds[0]!).locator(".bf-gem")).toHaveAttribute("data-gem", "2");
    await expect(done).toBeDisabled();
    await shot(guest, "3a-guest-order-two-of-three.png");
    // A numbered one clicked: it and the ones after it are taken back.
    expect(await realClick(guest, tile(libIds[2]!))).toBe(true);
    await expect(tray.locator(".gs-pick-count")).toHaveText("0 of 3");
    for (const c of [libIds[1]!, libIds[2]!, libIds[0]!])
      expect(await realClick(guest, tile(c))).toBe(true);
    await expect(done).toBeEnabled();
    await shot(guest, "3b-guest-order-all-numbered.png");
    expect(await realClick(guest, done)).toBe(true);
    expect(await answered(++n)).toBe(`order:${libIds[1]}`);
    await guest.waitForTimeout(300);
    n = g.answers.length;

    // 4. Triggers at once: the suggested order wears gems; #2 clicked takes back 2 and 3.
    ask({
      kind: "orderSimultaneousAbilities",
      prompt: "Order the triggers",
      about: null,
      options: [
        { actionId: "o:1", label: `${names[0]}: gain 1 life`, objectId: ids[0] },
        { actionId: "o:2", label: `${names[1]}: put a +1/+1 counter`, objectId: ids[1] },
        { actionId: "o:3", label: `${names[2]}: deal 1 damage`, objectId: ids[2] },
      ],
    });
    const trig = gPanel.locator(".gs-win.gs-tray");
    await expect(trig.locator(".gs-pick-count")).toHaveText("3 of 3", QUICK);
    expect(await realClick(guest, trig.locator('.gs-win-tile:has(.bf-gem[data-gem="2"])'))).toBe(
      true,
    );
    await expect(trig.locator(".gs-pick-count")).toHaveText("1 of 3");
    await expect(trig.locator(".gs-win-btn-main")).toBeDisabled();
    await shot(guest, "4-guest-triggers-taken-back.png");
    await guest.keyboard.press("Escape");
    await expect(trig.locator(".gs-pick-count")).toHaveText("0 of 3");

    // 5. Combat damage (Decision 38): the guest's attacker blocked by two.
    const combat = {
      phase: "COMBAT_DAMAGE",
      combat: {
        attackers: [{ id: ids[0], target: { player: h.seat } }],
        blocks: theirs.map((b) => ({ blocker: b, attacker: ids[0] })),
      },
      battlefield: [
        { ...mine[0], attacking: true },
        ...mine.slice(1),
        ...across.map((c) => ({ ...c, blocking: true })),
      ],
    };
    board(g, combat);
    ask({
      kind: "assignCombatDamage",
      prompt: `Assign damage 1 of 5 from ${names[0]}.`,
      about: { name: names[0], kind: "card", card: ids[0] },
      mandatory: true,
      options: [
        ...theirs.map((b, i) => ({
          actionId: `damage:${b}`,
          label: `${names[i + 1]} · 0 damage so far`,
          objectId: b,
        })),
        { actionId: "damage:defender", label: "The player", objectId: null },
      ],
      arrange: {
        damage: {
          damage: 5,
          attacker: ids[0],
          blockers: theirs.map((b) => ({ card: b, lethal: 2 })),
          trample: true,
          divides: false,
        },
      },
    });
    const deal = gPanel.locator('.gs-win[data-kind="assignCombatDamage"]');
    const left = deal.locator(".gs-deal-left");
    await expect(deal.locator(".gs-win-title")).toHaveText("Assign 5 damage", QUICK);
    await expect(left).toHaveAttribute("data-left", "5");
    await shot(guest, "5a-guest-assign-five.png");
    const life = guest.locator(`.gs-life[data-object-id="${them}"]`);
    const click = async (t: Locator, want: string) => {
      expect(await realClick(guest, t)).toBe(true);
      await expect(left).toHaveAttribute("data-left", want, QUICK);
    };
    await click(card(guest, theirs[0]!), "4");
    await click(card(guest, theirs[0]!), "3");
    await click(card(guest, theirs[1]!), "2");
    // Trample too early: the player before the second blocker has enough.
    await click(life, "1");
    await click(life, "0");
    await expect(deal.locator(".gs-deal-why")).toContainText("Trample");
    await expect(deal.locator("[data-deal-done]")).toBeDisabled();
    await shot(guest, "5b-guest-trample-too-early.png");
    // The − on the life's gem (pointed at first): one back.
    const lifeGem = life.locator(".bf-gem-damage");
    await expect(lifeGem).toHaveAttribute("data-gem", "2");
    const gemBox = (await lifeGem.boundingBox())!;
    await guest.mouse.move(gemBox.x + gemBox.width / 2, gemBox.y + gemBox.height / 2, {
      steps: 4,
    });
    const minus = lifeGem.locator(".bf-gem-minus");
    await expect(minus).toHaveCSS("opacity", "1", QUICK);
    await shot(guest, "5c-guest-gem-minus.png");
    // A real click where the − shows: the gem's own face, pointed at.
    expect(await realClick(guest, minus)).toBe(true);
    await expect(left).toHaveAttribute("data-left", "1", QUICK);
    await click(card(guest, theirs[1]!), "0");
    await expect(deal.locator(".gs-deal-left")).toHaveText("All 5 assigned.");
    await expect(deal.locator("[data-deal-done]")).toBeEnabled();
    await guest.mouse.move(0, 0);
    await shot(guest, "5d-guest-all-assigned.png");
    // Esc starts over; then dealt again, and Enter is Done.
    await guest.keyboard.press("Escape");
    await expect(left).toHaveAttribute("data-left", "5", QUICK);
    await expect(guest.locator(".bf-gem-damage")).toHaveCount(0);
    await click(card(guest, theirs[0]!), "4");
    await click(card(guest, theirs[0]!), "3");
    await click(card(guest, theirs[1]!), "2");
    await click(card(guest, theirs[1]!), "1");
    await click(life, "0");
    await guest.keyboard.press("Enter");
    expect(await answered(n + 1)).toBe(`damage:${theirs[0]}`);
    await guest.waitForTimeout(300);
    n = g.answers.length;
    await shot(host, "5e-host-sees-no-damage-gems.png");
    await expect(host.locator(".bf-gem")).toHaveCount(0);

    // 6. Divided damage (Arc Lightning): each target at least 1.
    board(g);
    ask({
      kind: "divideAsYouChoose",
      prompt: "Arc Lightning deals 3 damage divided as you choose.",
      about: { name: "Arc Lightning", kind: "spell" },
      mandatory: true,
      options: [1, 2].map((v) => ({ actionId: `divide:${v}`, label: String(v), objectId: null })),
      arrange: {
        divide: {
          total: 3,
          what: "damage",
          targets: [
            { object: theirs[0], lethal: 2 },
            { object: them, lethal: null },
          ],
          at: 0,
          values: [1, 2],
        },
      },
    });
    const split = gPanel.locator('.gs-win[data-kind="divideAsYouChoose"]');
    await expect(split.locator(".gs-win-title")).toHaveText("Divide 3 damage", QUICK);
    const splitLeft = split.locator(".gs-deal-left");
    for (const want of ["2", "1", "0"]) {
      expect(await realClick(guest, card(guest, theirs[0]!))).toBe(true);
      await expect(splitLeft).toHaveAttribute("data-left", want, QUICK);
    }
    await expect(split.locator(".gs-deal-why")).toHaveText("Each target gets at least 1.");
    await shot(guest, "6a-guest-divide-each-needs-one.png");
    await guest.keyboard.press("Escape");
    for (const t of [card(guest, theirs[0]!), card(guest, theirs[0]!), life])
      expect(await realClick(guest, t)).toBe(true);
    await expect(splitLeft).toHaveAttribute("data-left", "0", QUICK);
    await shot(guest, "6b-guest-divide-two-and-one.png");
    expect(await realClick(guest, split.locator("[data-deal-done]"))).toBe(true);
    expect(await answered(n + 1)).toBe("divide:2");
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
