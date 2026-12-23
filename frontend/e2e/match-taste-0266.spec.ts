// Spec 0266 (Decision 134, Canvas 65) -- the taste notes, in a real game page
// on the real server (TEST-012), read as a player reads them:
//
//  - List choices with seven cards: every row starts at the left (item 1);
//  - "Choose X" opens at 0 (item 2);
//  - Fireball's target window: "Choose up to 8 targets", "None chosen yet", an
//    outlined "Cast with no target" (item 3); a modal spell's target window in its
//    mode's words (item 4);
//  - the X coin 8 px clear of the side column (item 5); the other player's
//    arriving spell red from its first frame (item 6);
//  - a table card with no picture: its name on its colour (item 9);
//  - the Next label: whose each target is, in its owner's colour, a copy named
//    as a copy (item 10);
//  - a window's small picture with its whole name, the dungeon's rooms whole
//    (items 12, 13).
//
// The boards and questions are in the shape the worker sends them (the worker
// tests prove its words: Taste0266Test); the guest's board is said again with
// them on it (routeWebSocket), its own boards held. Screenshots go to
// PROXIC_SHOTS (0266-*.png).

import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { clearEverything, sharedDeck, startAMatch } from "./match-helpers";
import { WholeBoards } from "../src/delta";
import { still } from "./game-kit";

type Frame = Record<string, unknown>;
const SHOTS = process.env.PROXIC_SHOTS ?? join(process.cwd(), "test-results", "seen");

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

test("0266: the taste notes, seen on the game page", async ({ browser }) => {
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
  const shot = (name: string) => guest.screenshot({ path: join(SHOTS, `0266-${name}.png`) });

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
    const players = snap.state["players"] as Frame[];
    const theirName = String(players.find((p) => p["seat"] === them)!["name"]);
    const hand = snap.state["hand"] as Frame[];
    const art = hand.map((c) => c["art"] as string | undefined).find(Boolean);
    expect(art, "a hand card with a picture").toBeTruthy();
    let revision = Number(snap.state["stateRevision"]) + 1000;
    const board = (over: Frame) =>
      g.send({
        ...snap,
        state: {
          ...snap.state,
          stack: [],
          casting: [],
          battlefield: [],
          ...over,
          stateRevision: ++revision,
        },
      });
    let decision = 800_000;
    const ask = (question: Frame) =>
      g.send({
        type: "DECISION_REQUEST",
        decisionId: ++decision,
        actedForSeat: you,
        authorisedSeat: you,
        stateVersion: revision,
        mandatory: false,
        options: [],
        ...question,
      });
    /** The question answered elsewhere: its window goes (as when priority moves on). */
    const clear = () => g.send({ type: "DECISION_CLEARED" });
    const card = (id: string, seat: number, name: string, over: Frame = {}) => ({
      ...hand[0]!,
      id,
      seat,
      owner: seat,
      name,
      kind: "creature",
      types: `Creature — ${name}`,
      power: 2,
      toughness: 2,
      tapped: false,
      faceDown: false,
      known: true,
      counters: [],
      keywords: [],
      art,
      zone: undefined,
      ...over,
    });
    const entry = (id: string, name: string, controller: number, over: Frame = {}) => ({
      id,
      source: null,
      name,
      description: name,
      kind: "spell",
      controller,
      owner: controller,
      targets: [],
      art,
      manaCost: null,
      ...over,
    });
    const win = guest.locator(".gs-win").first();

    // Item 1 -- List choices with seven cards: the last row starts at the left.
    // The worker's lines for permanent spells (MatchController.castLine, Taste0266Test).
    const SAID: Record<string, string> = {
      Bonesplitter: "Cast Bonesplitter. Equipped creature gets +2/+0. Equip {1}",
      Pacifism: "Cast Pacifism. Enchant creature. Enchanted creature can't attack or block.",
      "Grizzly Bears": "Cast Grizzly Bears.",
    };
    const names = ["Bonesplitter", "Pacifism", "Grizzly Bears", "Shock", "Opt", "Duress", "Ponder"];
    const seven = names.map((n, i) => card(`card:98${10 + i}`, you, n, { zone: "hand" }));
    board({ hand: seven });
    ask({
      kind: "chooseSpellAbilityToPlay",
      options: names.map((n, i) => ({
        actionId: `play:card:98${10 + i}`,
        label: SAID[n] ?? `Cast ${n}`,
        objectId: `card:98${10 + i}`,
      })),
    });
    await guest.locator(".gs-list-choices").click();
    const groups = guest.locator(".gs-win-groups .gs-win-group");
    await expect(groups).toHaveCount(7);
    await still(guest);
    await shot("1-list-choices");
    const boxes = await groups.evaluateAll((els) =>
      els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y })),
    );
    const rows = [...new Set(boxes.map((b) => Math.round(b.y)))];
    expect.soft(rows.length, "the groups wrap onto a second row").toBeGreaterThan(1);
    const firstX = (y: number) =>
      Math.min(...boxes.filter((b) => Math.round(b.y) === y).map((b) => b.x));
    expect
      .soft(Math.abs(firstX(rows.at(-1)!) - firstX(rows[0]!)), "the last row starts at the left")
      .toBeLessThan(1);
    clear();

    // Item 2 -- "Choose X" opens at 0.
    board({
      hand: [
        card("card:9820", you, "Fireball", { kind: "sorcery", types: "Sorcery", zone: "hand" }),
      ],
    });
    const values = Array.from({ length: 9 }, (_, i) => i);
    ask({
      kind: "announceRequirements",
      prompt: "Choose X for Fireball.",
      about: { name: "Fireball", kind: "spell", from: "hand" },
      arrange: {
        number: {
          values,
          canMake: 8,
          says: "Fireball deals X damage divided evenly, rounded down, among any number of targets.",
        },
      },
      options: values.map((n) => ({
        actionId: `number:${n}`,
        label: String(n),
        objectId: null,
        payable: true,
        cost: n === 0 ? "{R}" : `{${n}}{R}`,
      })),
    });
    await expect(guest.locator(".gs-dial")).toBeVisible();
    await still(guest);
    await shot("2-choose-x");
    await expect.soft(guest.locator(".gs-dial-n")).toHaveText("0");
    await expect.soft(guest.locator(".gs-dial-go")).toHaveText("Cast Fireball with X = 0");

    clear();

    // Item 3 -- Fireball, up to 8 targets.
    const bears = card("card:9821", them, "Grizzly Bears");
    const fireball = (chosen: string[]) => ({
      kind: "chooseTargetsFor",
      prompt: "Fireball deals 8 damage divided evenly, rounded down, among any number of targets.",
      about: { name: "Fireball", kind: "spell", from: "hand" },
      arrange: {
        targets: {
          chosen,
          enough: true,
          more: 8 - chosen.length,
          least: 0,
          most: 8,
          cancel: "target:cancel",
        },
      },
      options: [
        { actionId: "target:card:9821", label: "Grizzly Bears", objectId: "card:9821" },
        { actionId: `target:player:${them}`, label: theirName, objectId: `player:${them}` },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    board({ battlefield: [bears] });
    ask(fireball([]));
    await expect(guest.locator(".gs-question-title")).toBeVisible();
    await still(guest);
    await shot("3-fireball-none");
    await expect.soft(guest.locator(".gs-question-title")).toHaveText("Choose up to 8 targets");
    await expect.soft(win.locator(".gs-pick-count")).toHaveText("None chosen yet");
    await expect.soft(win.locator(".gs-win-btn", { hasText: "Cast with no target" })).toBeVisible();
    await expect.soft(win.locator(".gs-win-btn-main")).toHaveCount(0);
    ask(fireball(["card:9821", `player:${them}`]));
    await expect(win.locator(".gs-pick-count")).toBeVisible();
    await still(guest);
    await shot("3-fireball-two");
    await expect.soft(win.locator(".gs-pick-count")).toHaveText("2 chosen");
    await expect.soft(win.locator(".gs-win-btn-main")).toHaveText("Done with 2 targets");

    // Item 4 -- Collective Brutality's drain mode: its mode's words.
    ask({
      kind: "chooseTargetsFor",
      prompt: "Collective Brutality: Target opponent loses 2 life and you gain 2 life.",
      about: { name: "Collective Brutality", kind: "spell", from: "hand" },
      arrange: {
        targets: {
          chosen: [],
          enough: false,
          more: 1,
          least: 1,
          most: 1,
          cancel: null,
          mode: true,
        },
      },
      options: [
        { actionId: `target:player:${them}`, label: theirName, objectId: `player:${them}` },
      ],
    });
    await expect(guest.locator(".gs-question-title")).toBeVisible();
    await still(guest);
    await shot("4-brutality-drain");
    await expect
      .soft(guest.locator(".gs-question-title"))
      .toHaveText("Target opponent loses 2 life and you gain 2 life");
    clear();

    // Items 5 and 10 -- their Fireball X=4 at you; your Lightning Bolt at their Serra Angel under it.
    const angel = card("card:9822", them, "Serra Angel", { power: 4, toughness: 4 });
    const yourBears = card("card:9823", you, "Grizzly Bears");
    board({
      battlefield: [angel, yourBears],
      stack: [
        entry("stack:9831", "Fireball", them, {
          x: 4,
          manaCost: "{X}{R}",
          targets: [{ player: you }],
        }),
        entry("stack:9830", "Lightning Bolt", you, { targets: [{ object: "card:9822" }] }),
      ],
    });
    const coin = guest.locator(".bf-xmed");
    await expect(coin).toBeVisible();
    await still(guest, 15_000);
    await shot("5-x-coin");
    const rail = (await guest.locator(".bf-rail").boundingBox())!;
    const c = (await coin.boundingBox())!;
    expect
      .soft(Math.abs(rail.x - (c.x + c.width) - 8), "8 px short of the side column")
      .toBeLessThan(1);
    await expect.soft(guest.locator(".gs-next")).toContainText("→ you");

    board({
      battlefield: [angel, yourBears],
      stack: [entry("stack:9832", "Lightning Bolt", you, { targets: [{ object: "card:9822" }] })],
    });
    await expect(guest.locator(".gs-next")).toBeVisible();
    await still(guest, 15_000);
    await shot("10-bolt-at-their-angel");
    await expect.soft(guest.locator(".gs-next")).toContainText(`→ ${theirName}'s Serra Angel`);
    await expect
      .soft(guest.locator(".gs-next .bf-said-theirs", { hasText: "Serra Angel" }))
      .toBeVisible();

    // Item 10 -- their Counterspell at a copy of your Grapeshot.
    board({
      stack: [
        entry("stack:9835", "Counterspell", them, { targets: [{ object: "stack:9834" }] }),
        entry("stack:9834", "Grapeshot", you, { copy: true, copyOf: "stack:9833" }),
        entry("stack:9833", "Grapeshot", you),
      ],
    });
    await expect(guest.locator(".gs-next")).toBeVisible();
    await still(guest, 15_000);
    await shot("10-counterspell-at-copy");
    await expect.soft(guest.locator(".gs-next")).toContainText("→ a copy of your Grapeshot");
    await expect
      .soft(guest.locator(".gs-next .bf-said-mine", { hasText: "your Grapeshot" }))
      .toBeVisible();

    // Item 6 -- their spell arriving: red from its first frame.
    board({
      casting: [
        card("card:9836", them, "Shock", {
          kind: "instant",
          types: "Instant",
          power: null,
          toughness: null,
          manaCost: "{R}",
        }),
      ],
    });
    const rising = guest.locator(".gs-cast").first();
    await expect(rising).toBeVisible();
    // The edge as drawn: the first colour in the box-shadow of whichever face shows.
    const edgeSeen = () =>
      rising.evaluate((el) => {
        const face = [
          ...el.querySelectorAll<HTMLElement>(".gs-cast-back, .gs-cast-picture, .gs-cast-plain"),
        ].find((f) => f.getBoundingClientRect().width > 0);
        const probe = document.createElement("i");
        probe.style.color = "var(--c-theirs)";
        document.body.append(probe);
        const red = getComputedStyle(probe).color;
        probe.remove();
        const shadow = face ? getComputedStyle(face).boxShadow : "";
        return { red, first: /rgba?\([^)]*\)/.exec(shadow)?.[0] ?? shadow };
      });
    const early = await edgeSeen();
    expect.soft(early.first, "their red edge from its first frame").toBe(early.red);
    await still(guest);
    await shot("6-their-cast");
    const settled = await edgeSeen();
    expect.soft(settled.first, "their red edge once it has risen").toBe(settled.red);

    // Item 9 -- table cards with no picture: their names on their colours.
    board({
      battlefield: [
        card("card:9840", you, "Grizzly Bears", { art: null, crop: null, manaCost: "{1}{G}" }),
        card("card:9841", them, "Serra Angel", {
          art: null,
          crop: null,
          manaCost: "{3}{W}{W}",
          power: 4,
          toughness: 4,
          keywords: ["Flying", "Vigilance"],
          rulesText: "Flying, vigilance",
        }),
      ],
    });
    await expect(guest.locator('[data-object-id="card:9841"]')).toBeVisible();
    await still(guest);
    await shot("9-no-picture");
    await expect
      .soft(guest.locator('[data-object-id="card:9840"] .bf-window'))
      .toHaveText("Grizzly Bears");
    await expect
      .soft(guest.locator('[data-object-id="card:9841"] .bf-window'))
      .toHaveText("Serra Angel");

    // Item 12 -- Monitor Monitor's reroll window: its whole name.
    board({ battlefield: [card("card:9850", you, "Monitor Monitor", { power: 1, toughness: 1 })] });
    ask({
      kind: "chooseDiceToReroll",
      prompt: "You rolled 4. Choose dice to reroll, or pass.",
      options: [{ actionId: "chooseDiceToReroll:0", label: "Roll: 4" }],
      arrange: {
        dice: {
          how: "reroll",
          sides: 6,
          rolls: [4],
          by: [{ id: "card:9850", name: "Monitor Monitor" }],
          price: "{1}",
          power: null,
          toughness: null,
        },
      },
    });
    const picture = guest.locator(".gs-win-picture .bf-card").first();
    await expect(picture).toBeVisible();
    await still(guest);
    await shot("12-monitor-monitor");
    const fits = await picture
      .locator(".bf-name")
      .evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 0.5 && el.getBoundingClientRect().height > 0,
      );
    expect.soft(fits, "the whole name fits its bar").toBe(true);
    await expect.soft(picture.locator(".bf-bar-bottom")).toHaveText("1/1");
    clear();

    // Item 13 -- Tomb of Annihilation's rooms in full.
    board({ battlefield: [] });
    ask({
      kind: "chooseSingleCardFace",
      mandatory: true,
      prompt: "Which dungeon do you want to venture into?",
      about: { name: "Nadaar, Selfless Paladin" },
      options: [{ actionId: "face:0", label: "Tomb of Annihilation" }],
      arrange: {
        dungeons: [
          {
            name: "Tomb of Annihilation",
            rooms: [
              {
                name: "Trapped Entry",
                says: "Each player loses 1 life.",
                next: ["Cradle of the Death God"],
              },
              {
                name: "Cradle of the Death God",
                says: "Create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch.",
                next: [],
              },
            ],
          },
        ],
      },
    });
    const room = guest.locator(".gs-place span").first();
    await expect(room).toBeVisible();
    await still(guest);
    await shot("13-dungeon");
    await expect
      .soft(room)
      .toContainText(
        "Cradle of the Death God (create The Atropal, a legendary 4/4 black God Horror creature token with deathtouch)",
      );
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
