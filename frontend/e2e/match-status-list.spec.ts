// Phase 9 W-21 (Amendment 18, owner 2026-11-05) -- a player's list,
// and Peek, in a real game on the real server.
//
// What the game sends was proven by the Mechanics Lab (check-tracked-state:
// `emblem`, `initiative`, `ring`): an emblem's words, a dungeon's rooms. A
// game that reaches the Ring, a dungeon AND an emblem for both players is
// many turns of luck, so here the guest's own snapshot is said again with
// those fields filled the way the worker fills them (routeWebSocket) -- and
// every later snapshot the server sends is filled the same way, so the game
// moving on cannot take them away mid-check; never a pregame board said
// again once the turn has begun -- and the page is checked: a row for each mark, "See all" for the rest; the list beside the
// plate, clear of the turn steps, the action button and both plates; what
// each thing does; Esc, a click away and the row close it; one list at a
// time; Space and the Peek button fade it -- and the opening windows too.

import { expect, test, type Locator, type Page, type WebSocketRoute } from "@playwright/test";
import { join } from "node:path";
import { WholeBoards } from "../src/testing/test-boards";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  clearEverything,
  everyChoice,
  gameRunning,
  matchPanel,
  noteOf,
  settlePregame,
  sharedDeck,
  startAMatch,
} from "./match-helpers";

type Player = Record<string, unknown> & { seat: number };
const LILIANA = "Emblem — Liliana, Defiant Necromancer";

/** The Undercity's rooms as the worker sends them, the marker in the first. */
const UNDERCITY = {
  name: "Undercity",
  rooms: [
    {
      name: "Secret Entrance",
      says: "Search your library for a basic land card, reveal it, put it into your hand, then shuffle.",
      next: ["Forge", "Lost Well"],
      here: true,
    },
    {
      name: "Forge",
      says: "Put two +1/+1 counters on target creature.",
      next: ["Trap!", "Arena"],
    },
    { name: "Lost Well", says: "Scry 2.", next: ["Arena", "Stash"] },
  ],
};

const faded = (window: Locator) => window.evaluate((el) => el.classList.contains("gs-win-peek"));

async function box(locator: Locator) {
  const b = await locator.boundingBox();
  expect(b, "on screen").not.toBeNull();
  return b!;
}

const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Space held, then the Peek button held: the window fades each time, and comes back. */
async function peeks(page: Page, window: Locator) {
  expect(await faded(window)).toBe(false);
  await page.keyboard.down("Space");
  await expect.poll(() => faded(window)).toBe(true);
  await page.keyboard.up("Space");
  await expect.poll(() => faded(window)).toBe(false);
  const peek = window.locator('[data-hover-note="Peek"]');
  await expect(peek).toBeVisible();
  // Spec 0262 (A-07): pointed at, its note says what holding it does.
  expect(await noteOf(page, peek)).toEqual({
    title: "Peek",
    line: "Hold to see the battlefield (or hold Space).",
  });
  await page.mouse.down();
  await expect.poll(() => faded(window)).toBe(true);
  await page.mouse.up();
  await expect.poll(() => faded(window)).toBe(false);
}

test("a player's list says what things do, beside the plate; Space and Peek fade every window", async ({
  browser,
}) => {
  test.setTimeout(600_000);
  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  // The guest's game socket: its last snapshot, said again with more in it.
  // Once filled, every snapshot after it is filled too: the game may still
  // be moving (CI 12872d7: the host was still choosing its opening hand, and
  // the next real snapshot, 40 ms later, took the emblem away for good).
  let client: WebSocketRoute | null = null;
  let last = "";
  const whole = new WholeBoards();
  let extra: { mine: Partial<Player>; theirs: Partial<Player> } | null = null;
  const filled = (message: string) => {
    if (!extra) return message;
    const said = JSON.parse(message) as { state?: { seat: number; players?: Player[] } };
    const state = said.state;
    if (!state?.players) return message;
    const { mine, theirs } = extra;
    state.players = state.players.map((p) => ({
      ...p,
      ...(p.seat === state.seat ? mine : theirs),
    }));
    return JSON.stringify(said);
  };
  await guest.routeWebSocket("**/ws/matches/**", (ws) => {
    client = ws;
    const server = ws.connectToServer();
    server.onMessage((message) => {
      // P11-D4: a delta rebuilt to the whole board first (WholeBoards), so what
      // is filled is a whole board and no later delta builds on a board the
      // server never sent.
      if (typeof message === "string" && /"MATCH_(SNAPSHOT|DELTA)"/.test(message)) {
        last = whole.take(message);
        ws.send(filled(last));
        return;
      }
      ws.send(message);
    });
    ws.onMessage((message) => server.send(message));
  });

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    // luck: player states are faked over the socket; any opening question, any hand
    await startAMatch(host, guest, deck, { settle: false });

    // The first pregame window (Play first or draw first, or the opening hand) fades.
    let asked: Page | null = null;
    await expect
      .poll(
        async () => {
          for (const p of [host, guest])
            if (await matchPanel(p).locator(".gs-opening").count()) asked = p;
          return asked !== null;
        },
        { timeout: 300_000 },
      )
      .toBe(true);
    const opening = matchPanel(asked!).locator(".gs-opening");
    await expect(opening.locator('[data-hover-note="Peek"]')).toBeVisible();
    await asked!.screenshot({ path: "test-results/seen/w21-opening-peek.png" });
    await peeks(asked!, opening);

    await settlePregame(host, guest);
    await expect(gameRunning(guest)).toBeVisible({
      timeout: 600_000,
    });
    // Said again only once the last board is a game board (turn 1 or
    // later). "The game is running" comes with the turn's steps
    // (MATCH_STEP), which move the page's board to turn 1 without a new
    // snapshot; the pregame board (turn 0) said again after them reads to
    // the page as Karn restarting the game (restart.ts isRestart), and it
    // holds the old board, emblem-less, for good (CI 44741449950: turn 0's
    // rev 4 said 13 ms after "running", turn 1's rev 5 44 ms later).
    const turnOf = (message: string) =>
      message === ""
        ? -1
        : ((JSON.parse(message) as { state?: { turn?: number } }).state?.turn ?? -1);
    await expect
      .poll(() => turnOf(last), { timeout: 60_000, message: "a turn-1 board reached the guest" })
      .toBeGreaterThan(0);

    const send = (mine: Partial<Player>, theirs: Partial<Player>) => {
      extra = { mine, theirs };
      client?.send(filled(last));
    };
    const panel = matchPanel(guest);
    const mine = panel.locator(".gs-seat-viewer .gs-marks");
    const theirRows = panel.locator(".gs-seat-opponent .gs-marks");

    // One emblem: its row, and nothing more to see.
    send(
      {
        command: [LILIANA],
        commandWords: [
          {
            name: LILIANA,
            says: "Whenever a creature dies, return it to the battlefield under your control at the beginning of the next end step.",
          },
        ],
      },
      {},
    );
    await expect(mine.locator('[data-mark="emblem"]')).toHaveText("Liliana emblem");
    await expect(mine.locator(".gs-mark-more")).toHaveCount(0);

    // A busy game for both players.
    send(
      {
        manaPool: { U: 1, R: 2 },
        counters: [
          { name: "POISON", count: 3 },
          { name: "ENERGY", count: 4 },
        ],
        designations: ["monarch", "initiative"],
        ringTempted: 2,
        command: ["The Ring", "Undercity (room: Secret Entrance)", LILIANA],
        commandWords: [
          { name: "The Ring" },
          UNDERCITY,
          {
            name: LILIANA,
            says: "Whenever a creature dies, return it to the battlefield under your control at the beginning of the next end step.",
          },
        ],
      },
      {
        counters: [{ name: "POISON", count: 7 }],
        designations: ["city's blessing"],
        command: [LILIANA],
        commandWords: [
          {
            name: LILIANA,
            says: "Whenever a creature dies, return it to the battlefield under your control at the beginning of the next end step.",
          },
        ],
      },
    );
    // Six things and two kinds of mana: four rows, "See all" and the mana.
    await expect(mine.locator("button.gs-mark")).toHaveCount(4);
    // Spec 0257: "See all" names the three behind it, no count.
    await expect(mine.locator(".gs-mark-more b")).toHaveText("See All");
    await expect(mine.locator(".gs-mark-more span")).toHaveText(
      "The Ring, Dungeon, Liliana emblem",
    );
    await expect(mine.locator(".gs-mana img")).toHaveCount(2);
    await expect(theirRows.locator("button.gs-mark")).toHaveCount(3);
    // Opened, beside the plate: left of the column, clear of the steps,
    // the action button and both plates.
    await mine.locator(".gs-mark-more").click();
    // Found by whose it is, its title read (PROTO-006, spec 0113).
    const list = panel.locator(".gs-status-list-viewer[data-window]");
    await expect(list).toBeVisible();
    await expect(list.locator(".gs-status-title")).toHaveText(/: In Effect for You/);
    const listBox = await box(list);
    const rail = await box(panel.locator(".bf-rail"));
    expect(listBox.x + listBox.width, "left of the right-hand column").toBeLessThanOrEqual(
      rail.x + 1,
    );
    expect(listBox.y, "on the screen").toBeGreaterThanOrEqual(0);
    for (const piece of [".gs-steps", ".gs-act", ".gs-seat"]) {
      for (const one of await panel.locator(piece).all()) {
        if (!(await one.isVisible())) continue;
        expect(overlaps(listBox, await box(one)), `the list covers ${piece}`).toBe(false);
      }
    }
    // What each thing does.
    await expect(list).toContainText("You draw a card at the end of your turn");
    // Spec 0185: the initiative says what it means for the player, as the
    // crown does: "You venture into the Undercity each upkeep."
    await expect(list).toContainText("You venture into the Undercity each upkeep");
    await expect(list.locator('[data-list-mark="ring"] .gs-status-lit')).toHaveCount(2);
    await expect(list.locator('[data-list-mark="ring"] .gs-status-off')).toHaveCount(2);
    await expect(list).toContainText("Undercity, in Secret Entrance");
    await expect(list).toContainText(
      "Next: Forge (Put two +1/+1 counters on target creature) or Lost Well (Scry 2)",
    );
    await expect(list).toContainText("Liliana emblem");
    await expect(list).toContainText("Whenever a creature dies");
    await guest.screenshot({ path: "test-results/seen/w21-list-yours.png" });

    // Space and Peek fade it.
    await peeks(guest, list);

    // Esc closes it; a click on the table closes it.
    await guest.keyboard.press("Escape");
    await expect(list).toHaveCount(0);
    await mine.locator(".gs-mark-more").click();
    await expect(list).toBeVisible();
    const table = await box(panel.locator(".bf-rail"));
    // A raw click on purpose (P11-B7): an empty spot of the table, left of
    // the rail, which no element stands for.
    await guest.mouse.click(table.x / 2, table.y + table.height / 2);
    await expect(list).toHaveCount(0);

    // One at a time: opening theirs closes yours.
    await mine.locator(".gs-mark-more").click();
    await expect(list).toBeVisible();
    await theirRows.locator(".gs-mark").first().click();
    const theirs = panel.locator(".gs-status-list-opponent[data-window]");
    await expect(theirs).toBeVisible();
    await expect(theirs.locator(".gs-status-title")).toHaveText(/: In Effect for Them/);
    await expect(list).toHaveCount(0);
    await expect(theirs).toContainText(
      "Theirs for the rest of the game: cards with ascend count it.",
    );
    const theirBox = await box(theirs);
    expect(theirBox.x + theirBox.width).toBeLessThanOrEqual(rail.x + 1);
    for (const one of await panel.locator(".gs-steps, .gs-act, .gs-seat").all()) {
      if (!(await one.isVisible())) continue;
      expect(overlaps(theirBox, await box(one)), "their list covers the column").toBe(false);
    }
    await guest.screenshot({ path: "test-results/seen/w21-list-theirs.png" });
    // The row again closes it.
    await theirRows.locator(".gs-mark").first().click();
    await expect(theirs).toHaveCount(0);

    // The graveyard viewer fades too.
    const graveyard = panel.locator('button[data-hover-note="Your graveyard"]');
    expect((await noteOf(guest, graveyard))?.title).toBe("Your graveyard");
    await graveyard.click();
    const viewer = panel.locator(".gs-backdrop").filter({ has: guest.locator(".gs-viewer") });
    await expect(viewer).toBeVisible();
    await peeks(guest, viewer);
    await guest.keyboard.press("Escape");
    await expect(viewer).toHaveCount(0);

    // A question's window (here "List choices", a tray): Peek where
    // "Hold Space to see the table" was.
    // Whoever holds priority has choices to list.
    const listChoices = (p: Page) => p.getByRole("button", { name: /^List choices/i });
    let chooser: Page | null = null;
    await expect
      .poll(
        async () => {
          for (const p of [guest, host]) if (await listChoices(p).count()) chooser = p;
          return chooser !== null;
        },
        { timeout: 60_000 },
      )
      .toBe(true);
    await listChoices(chooser!).click();
    const every = everyChoice(chooser!);
    await expect(every).toBeVisible();
    await chooser!.screenshot({ path: "test-results/seen/w21-tray-peek.png" });
    await peeks(chooser!, every);
  } finally {
    // The game ended here, not left running for the next spec (P11 test sweep, habit 5).
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await hostContext.close();
    await guestContext.close();
  }
});
