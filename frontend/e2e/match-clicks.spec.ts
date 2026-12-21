// Spec 0176 (Phase 12 Standard 4 step 3; Decisions 36, 38, 40, 41, 53) -- the
// rest of clicks and choices, in a real game page on the real server, with
// real mouse clicks and real keys (TEST-003):
//
//  - a wrong click shakes the card, then the game's reason sits at it;
//  - a chosen target clicked again sends its take-back;
//  - Enter presses the gold Done, Esc the act button's Cancel, no number keys;
//  - a may trigger: no "no" at its target, one at resolution named for the effect;
//  - Cancel says what comes back (lands untap, a Treasure's mana stays);
//  - enlist waits for Done at the count; attackers selected wear the gem;
//    a library search's pick wears it with the gold Done.
//
// What the game sends was proven by the worker (Choosing0176Test: the
// reasons, no cancel at a may's target, the signed pickers, the refund facts)
// and the Mechanics Lab. Harness as match-choosing.spec.ts: a real game is
// started, the guest's questions said as the worker says them, the answers
// caught on the socket.

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, matchPanel, realClick, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";

type Frame = Record<string, unknown>;
const SHOTS = join(process.cwd(), "test-results", "seen", "0176");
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

test("0176: wrong click, take-back, Enter / Esc, the may once, Cancel's words, Done at the count, combat and tray gems", async ({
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
    const target = (i: number) => ({
      actionId: `target:${ids[i]}`,
      label: names[i],
      objectId: ids[i],
    });
    const cancel = { actionId: "target:cancel", label: "Cancel", objectId: null };
    const twoTargets = (chosen: string[], options: Frame[], over: Frame = {}) =>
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
        options: [...options, cancel],
        ...over,
      });
    const answered = async (n: number, actionId: string) => {
      await expect.poll(() => g.answers.length, QUICK).toBe(n);
      expect(g.answers[n - 1]!["actionId"]).toBe(actionId);
    };

    // 1. A wrong click (Decision 40): the first card picked, the second can't
    // be targeted -- it shakes, then the game's reason at it; nothing sent.
    const hexproof = "Hexproof: your spells and abilities can't target it.";
    twoTargets([ids[0]!], [], { unavailable: { [ids[1]!]: hexproof, [ids[2]!]: hexproof } });
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "1", QUICK);
    await shot(guest, "1a-guest-before-wrong-click.png");
    // The one the window does not cover (it sits beside the card it points at).
    let wrong = ids[1]!;
    if (!(await realClick(guest, card(guest, wrong)))) {
      wrong = ids[2]!;
      expect(await realClick(guest, card(guest, wrong))).toBe(true);
    }
    await expect(card(guest, wrong)).toHaveClass(/bf-shake-/, QUICK);
    const note = guest.locator("[data-wrong-note]");
    await expect(note.locator("b")).toHaveText("Hexproof", QUICK);
    await expect(note.locator("b + span")).toHaveText(
      "Your spells and abilities can't target it.",
      QUICK,
    );
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "1");
    expect(g.answers.length).toBe(0);
    // The note fades in after the shake and out after about three seconds:
    // its picture is taken while it stands (the shake done), not after.
    await guest.waitForTimeout(1_200);
    await guest.screenshot({ path: join(SHOTS, "1b-guest-wrong-click-reason.png") });
    await expect(note).toHaveCount(0, { timeout: 6_000 });

    // 2. Take-back (Decision 36): the chosen card clicked again.
    expect(await realClick(guest, card(guest, ids[0]!))).toBe(true);
    await answered(1, `unpick:${ids[0]}`);
    twoTargets([], [target(0), target(1), target(2)]);
    await expect(guest.locator(".bf-gem")).toHaveCount(0, QUICK);
    await shot(guest, "2-guest-target-taken-back.png");

    // 3. Enter and Esc (Decision 41): no number key; Enter presses the gold Done.
    const them = `player:${h.seat}`;
    twoTargets([ids[0]!, them], [{ actionId: "picks:done", label: "Done", objectId: null }]);
    await expect(gPanel.locator(".gs-targets-done")).toHaveText("Done with 2 targets", QUICK);
    await shot(guest, "3a-guest-done-for-enter.png");
    await guest.keyboard.press("1");
    await guest.keyboard.press("Enter");
    await answered(2, "picks:done");
    // Esc on a spell you started: its Cancel, with what comes back (item 8).
    ask({
      kind: "chooseTargetsFor",
      prompt: "Shock deals 2 damage to any target.",
      about: { name: "Shock", kind: "spell", from: "hand", untap: "true", kept: "Treasure" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: "target:cancel" } },
      options: [target(2), cancel],
    });
    const actCancel = guest.locator(".gs-act-cancel");
    // Spec 0255: short on the button; the card and the whole sentence in its note.
    await expect(actCancel).toContainText(/Cancel\s*Back to your hand \(Esc\)/, QUICK);
    await expect(actCancel).toHaveAttribute("data-hover-note", "Cancel Shock");
    await expect(actCancel).toHaveAttribute(
      "data-hover-note-line",
      /What you tapped untaps; Treasure's mana stays in your pool\. It goes back to your hand\./,
    );
    await shot(guest, "3b-guest-cancel-says-what-comes-back.png");
    await guest.keyboard.press("Escape");
    await answered(3, "target:cancel");

    // 4. A may (Decision 53): its target with no "no"; then one window as it
    // resolves, named for the effect, Esc its decline.
    ask({
      kind: "chooseTargetsFor",
      prompt:
        "Boggart Shenanigans: Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      about: { name: "Boggart Shenanigans", kind: "trigger" },
      mandatory: true,
      arrange: { targets: { chosen: [], enough: false, more: 1, may: true } },
      options: [{ actionId: `target:${them}`, label: "Them", objectId: them }],
    });
    await expect(gPanel.locator(".gs-bubble")).toBeVisible(QUICK);
    await expect(guest.locator(".gs-win-decline")).toHaveCount(0);
    await expect(actCancel).toHaveCount(0);
    await shot(guest, "4a-guest-may-target-no-no.png");
    ask({
      kind: "confirmTrigger",
      prompt: "Use Boggart Shenanigans's triggered ability?",
      about: {
        name: "Boggart Shenanigans",
        kind: "trigger",
        effect: "Boggart Shenanigans may deal 1 damage to target player or planeswalker.",
      },
      options: [
        { actionId: "confirm:yes", label: "Yes", role: "yes" },
        { actionId: "confirm:no", label: "No", role: "no" },
      ],
    });
    await expect(guest.getByRole("button", { name: "Deal 1 damage", exact: true })).toBeVisible(
      QUICK,
    );
    await expect(guest.getByRole("button", { name: "Don't deal 1 damage" })).toBeVisible();
    await shot(guest, "4b-guest-may-asked-once.png");
    await guest.keyboard.press("Escape");
    await answered(4, "confirm:no");

    // 5. Done at the count (item 9): enlist one of one picked.
    ask({
      kind: "enlistAttackers",
      prompt: "Enlist with which attackers? (or pass)",
      about: null,
      picking: {
        word: "ENLIST",
        tone: "other",
        picked: [{ objectId: ids[0], actionId: `unpick:${ids[0]}`, label: names[0] }],
        least: 0,
        most: 1,
      },
      options: [{ actionId: "cost:done", label: "Done", objectId: null }],
    });
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "1", QUICK);
    const enlistDone = guest.locator(".gs-targets-done");
    await expect(enlistDone).toBeVisible(QUICK);
    await shot(guest, "5-guest-enlist-done-at-count.png");
    expect(await realClick(guest, enlistDone)).toBe(true);
    await answered(5, "cost:done");

    // 6. Combat (item 10): two attackers selected wear gems 1 and 2, combat's ring kept.
    const combat = JSON.parse(g.lastSnap) as { state: Record<string, unknown> };
    combat.state["stateRevision"] = ++revision;
    combat.state["battlefield"] = table;
    combat.state["phase"] = "COMBAT_DECLARE_ATTACKERS";
    combat.state["activeSeat"] = g.seat;
    g.send(combat);
    ask({
      kind: "declareAttackers",
      prompt: null,
      options: [0, 1, 2].map((i) => ({
        actionId: `attacker:${ids[i]}`,
        label: names[i],
        objectId: ids[i],
      })),
    });
    expect(await realClick(guest, card(guest, ids[1]!))).toBe(true);
    expect(await realClick(guest, card(guest, ids[0]!))).toBe(true);
    await expect(card(guest, ids[1]!)).toHaveAttribute("data-gem", "1", QUICK);
    await expect(card(guest, ids[0]!)).toHaveAttribute("data-gem", "2");
    await expect(card(guest, ids[0]!)).toHaveClass(/bf-marked/);
    await shot(guest, "6-guest-attackers-gems.png");
    await shot(host, "6-host-no-gems.png");
    await expect(host.locator("[data-gem]")).toHaveCount(0);

    // 7. A library search's tray (item 10): the pick wears its gem, gold Done.
    const lib = (gSnap.state["hand"] as Frame[]).slice(0, 3);
    const libIds = lib.map((c) => String(c["id"]));
    ask({
      kind: "chooseEntitiesForEffect",
      prompt: "Search your library for a card (up to 1 more, or pass)",
      about: null,
      looking: lib,
      arrange: { zone: "library" },
      picking: {
        word: "TO HAND",
        tone: "hand",
        picked: [{ objectId: libIds[0], actionId: `unpick:${libIds[0]}`, label: "a card" }],
      },
      options: libIds.slice(1).map((id) => ({ actionId: id, label: "a card", objectId: id })),
    });
    await expect(guest.locator(".gs-win-tile-picked .bf-gem").first()).toBeVisible(QUICK);
    await expect(guest.locator(".gs-targets-done")).toHaveText("Done with one card");
    await shot(guest, "7-guest-search-tray-gem-done.png");
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
