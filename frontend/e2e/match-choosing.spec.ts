// Spec 0175 (Phase 12 Standard 4 step 2; Decisions 36, 37, 39) -- the
// choosing look and the click / Done rules, in a real game page on the real
// server, with real mouse clicks (TEST-003):
//
//  - a card you can pick glows; a picked card wears the gold gem with its
//    number, and the window says "1 of 2";
//  - one target needed: the click on the card is the answer, no Done;
//  - several: a gold Done with the count, sending the game's Done;
//  - a second click on a picked card sends its take-back;
//  - the other player sees the card ringed and no gem (Decision 39).
//
// What the game sends was proven by the worker (Choosing0175Test: Done at
// the count, the counts on the picking, Cancel only where legal) and the
// Mechanics Lab. Here a real game is started; the questions are said to the
// guest as the worker says them (routeWebSocket), on a board with the guest's
// own cards put on the table, and the guest's answers are caught on the socket
// instead of reaching the server. The host's page is told what the server
// tells it while the guest chooses (MATCH_ASKING with its subject).

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, matchPanel, realClick, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0175");
const QUICK = { timeout: 5_000 };

/** A picture once the page is still: cards landed, the gem's pop and burst done. */
async function shot(page: Page, name: string) {
  await page
    .waitForFunction(
      () => document.getAnimations().filter((a) => a.playState === "running").length === 0,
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

test("0175: the gold gem, one click for one pick, Done for several, take-back; the other seat sees a ring", async ({
  browser,
}) => {
  test.setTimeout(300_000);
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

    // The table: three of the guest's own cards, pictures and all, on the
    // guest's side, the same three on the host's screen.
    const gSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    // Three different names: two cards of one name share a pile on the table.
    const hand = (gSnap.state["hand"] as Frame[])
      .filter((c, i, all) => all.findIndex((o) => o["name"] === c["name"]) === i)
      .slice(0, 3);
    expect(hand.length).toBe(3);
    const ids = ["card:9101", "card:9102", "card:9103"];
    const table = hand.map((c, i) => ({
      ...c,
      id: ids[i],
      seat: g.seat,
      owner: g.seat,
      known: true,
      tapped: false,
    }));
    const names = hand.map((c) => String(c["name"]));
    let revision = 1_000_000;
    const board = (r: typeof g) => {
      const snap = JSON.parse(r.lastSnap) as { state: Record<string, unknown> };
      snap.state["stateRevision"] = ++revision;
      snap.state["battlefield"] = table;
      snap.state["phase"] = "MAIN1";
      snap.state["activeSeat"] = g.seat;
      snap.state["priority"] = g.seat;
      r.send(snap);
    };
    board(g);
    board(h);
    const gPanel = matchPanel(guest);
    const card = (page: Page, id: string) => page.locator(`button.bf-card[data-object-id="${id}"]`);
    await expect(card(guest, ids[0]!)).toBeVisible(QUICK);
    await expect(card(host, ids[0]!)).toBeVisible(QUICK);

    let id = 700_000;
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
    const twoTargets = (chosen: string[], options: Frame[]) =>
      ask({
        kind: "chooseTargetsFor",
        prompt: "Electrolyze deals 2 damage divided as you choose among one or two targets.",
        about: { name: "Electrolyze", kind: "spell", from: "hand" },
        arrange: {
          targets: {
            chosen,
            enough: chosen.length > 0,
            more: 2 - chosen.length,
            cancel: "target:cancel",
          },
        },
        options: [...options, { actionId: "target:cancel", label: "Cancel", objectId: null }],
      });
    const target = (i: number) => ({
      actionId: `target:${ids[i]}`,
      label: names[i],
      objectId: ids[i],
    });

    // 1. Pickable: the gold glow on every card that can be chosen, no gem.
    twoTargets([], [target(0), target(1), target(2)]);
    await expect(card(guest, ids[0]!)).toHaveClass(/bf-choosable/, QUICK);
    await expect(guest.locator(".bf-gem")).toHaveCount(0);
    await shot(guest, "1-guest-pickable.png");

    // A real click on the first: its answer, and nothing else.
    expect(await realClick(guest, card(guest, ids[0]!))).toBe(true);
    await expect.poll(() => g.answers.length, QUICK).toBe(1);
    expect(g.answers[0]!["actionId"]).toBe(`target:${ids[0]}`);

    // 2. Picked: the gem "1" on it, "1 of 2" in the window; the host sees the ring, no gem.
    const them = `player:${h.seat}`;
    const atThem = { actionId: `target:${them}`, label: "RudeLeft", objectId: them };
    twoTargets([ids[0]!], [target(1), target(2), atThem]);
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "1", QUICK);
    await expect(guest.locator(`.bf-gem[data-gem="1"]`)).toHaveCount(1);
    await expect(gPanel.locator(".gs-pick-count")).toHaveText("1 of 2", QUICK);
    await expect(gPanel.locator(".gs-targets-done")).toHaveText("Done with one target");
    h.send({ type: "MATCH_ASKING", seat: g.seat, doing: "Choosing targets", subject: ids[0] });
    await expect(host.locator(`.gs-their-ring[data-subject="${ids[0]}"]`)).toBeVisible(QUICK);
    // Spec 0189 (Decision 57): in their colour, magenta (colours.ts `theirs`), never gold.
    await expect(host.locator(`.gs-their-ring[data-subject="${ids[0]}"]`)).toHaveCSS(
      "border-top-color",
      "rgb(255, 79, 179)",
    );
    await expect(host.locator(".bf-gem")).toHaveCount(0);
    await expect(host.locator("[data-gem]")).toHaveCount(0);
    await shot(guest, "2-guest-picked-gem-1-of-2.png");
    await shot(host, "2-host-ring-no-gem.png");

    // 3. Several: the second is the other player (a click on their life) -- never
    // sent by itself; gem 2 on their life total and the gold Done with the count.
    const life = guest.locator(`.gs-life[data-object-id="${them}"]`);
    expect(await realClick(guest, life)).toBe(true);
    await expect.poll(() => g.answers.length, QUICK).toBe(2);
    expect(g.answers[1]!["actionId"]).toBe(`target:${them}`);
    twoTargets([ids[0]!, them], [{ actionId: "picks:done", label: "Done", objectId: null }]);
    await expect(life.locator(".bf-gem")).toHaveText("2", QUICK);
    const done = gPanel.locator(".gs-targets-done");
    await expect(done).toHaveText("Done with two targets", QUICK);
    await expect(gPanel.locator(".gs-pick-count")).toHaveText("2 of 2");
    await shot(guest, "3-guest-done-with-two.png");
    expect(await realClick(guest, done)).toBe(true);
    await expect.poll(() => g.answers.length, QUICK).toBe(3);
    expect(g.answers[2]!["actionId"]).toBe("picks:done");

    // 4. Take-back: a card picked for a cost, clicked again.
    const sacrifice = (picked: string[], options: Frame[]) =>
      ask({
        kind: "CostSacrifice",
        prompt: "Sacrifice two creatures to pay the cost.",
        about: { name: "Goblin Bombardment", kind: "ability" },
        picking: {
          word: "SACRIFICE",
          tone: "sacrifice",
          picked: picked.map((objectId) => ({
            objectId,
            actionId: `unpick:${objectId}`,
            label: names[ids.indexOf(objectId)],
          })),
          least: 2,
          most: 2,
        },
        options,
      });
    sacrifice([ids[2]!], [{ actionId: `cost:${ids[0]}`, label: names[0], objectId: ids[0] }]);
    await expect(card(guest, ids[2]!)).toHaveAttribute("data-gem", "1", QUICK);
    await shot(guest, "4a-guest-cost-picked.png");
    expect(await realClick(guest, card(guest, ids[2]!))).toBe(true);
    await expect.poll(() => g.answers.length, QUICK).toBe(4);
    expect(g.answers[3]!["actionId"]).toBe(`unpick:${ids[2]}`);
    sacrifice(
      [],
      [0, 1, 2].map((i) => ({ actionId: `cost:${ids[i]}`, label: names[i], objectId: ids[i] })),
    );
    await expect(guest.locator(".bf-gem")).toHaveCount(0, QUICK);
    await shot(guest, "4b-guest-taken-back.png");

    // 5. One pick: one click is the answer -- no Done, no count.
    ask({
      kind: "chooseTargetsFor",
      prompt: "Shock deals 2 damage to any target.",
      about: { name: "Shock", kind: "spell", from: "hand" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel" } },
      options: [target(2), { actionId: "target:cancel", label: "Cancel", objectId: null }],
    });
    await expect(card(guest, ids[2]!)).toHaveClass(/bf-choosable/, QUICK);
    await expect(gPanel.locator(".gs-targets-done")).toHaveCount(0);
    await expect(gPanel.locator(".gs-pick-count")).toHaveCount(0);
    await shot(guest, "5-guest-one-pick.png");
    expect(await realClick(guest, card(guest, ids[2]!))).toBe(true);
    await expect.poll(() => g.answers.length, QUICK).toBe(5);
    expect(g.answers[4]!["actionId"]).toBe(`target:${ids[2]}`);

    // 6. In the hand: a card picked to discard wears its gem at the top middle.
    const inHand = String((gSnap.state["hand"] as Frame[])[3]!["id"]);
    ask({
      kind: "CostDiscard",
      prompt: "Discard two cards to pay the cost.",
      about: { name: "Faithless Looting", kind: "spell", from: "hand" },
      picking: {
        word: "DISCARD",
        tone: "discard",
        picked: [{ objectId: inHand, actionId: `unpick:${inHand}`, label: "a card" }],
        least: 2,
        most: 2,
      },
      options: [
        {
          actionId: `cost:${String((gSnap.state["hand"] as Frame[])[4]!["id"])}`,
          label: "a card",
          objectId: String((gSnap.state["hand"] as Frame[])[4]!["id"]),
        },
      ],
    });
    await expect(
      guest
        .locator(`[data-object-id="${inHand}"] .bf-gem, [data-object-id="${inHand}"][data-gem="1"]`)
        .first(),
    ).toBeAttached(QUICK);
    await shot(guest, "6-guest-hand-gem.png");

    // 7. On the stack: the other player's spell chosen as a target.
    const stackSnap = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    stackSnap.state["stateRevision"] = ++revision;
    stackSnap.state["battlefield"] = table;
    stackSnap.state["stack"] = [
      {
        id: "stack:900",
        kind: "spell",
        name: "Lightning Bolt",
        description: "Lightning Bolt deals 3 damage to any target.",
        controller: h.seat,
        owner: h.seat,
        manaCost: "{R}",
        targets: [],
      },
    ];
    g.send(stackSnap);
    ask({
      kind: "chooseTargetsFor",
      prompt: "Counter target spell.",
      about: { name: "Counterspell", kind: "spell", from: "hand" },
      arrange: {
        targets: { chosen: ["stack:900"], enough: true, more: 0, cancel: "target:cancel" },
      },
      options: [{ actionId: "target:cancel", label: "Cancel", objectId: null }],
    });
    await expect(guest.locator('[data-object-id="stack:900"]').first()).toBeVisible(QUICK);
    await expect(guest.locator(".bf-stack-slot .bf-gem, .bf-gem").first()).toBeVisible(QUICK);
    await shot(guest, "7-guest-stack-gem.png");
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
