// The idle measure: what each page does while nobody touches it, and what the
// mouse and the keyboard cost. Not part of the browser suite: run it through
// ci/speed/measure.mjs (`node ci/speed/measure.mjs idle`), with nothing else
// using the stack's shared test accounts.
//
// Per page, for IDLE_MS with nothing sent and nothing pressed: the frames the
// page drew, its repaints, style and layout passes, React commits and the
// components in them, timers that fired, animation frames asked for, requests,
// and the looping animations. A page with nothing moving on it should be at 0
// but for its heartbeats. Then the mouse is moved over the page and a word is
// typed in its search or chat, where it has one.
//
// Chromium only: the numbers are its own trace.

import { expect, test, type Browser, type Page } from "@playwright/test";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { extraPlayers, secondPassword, secondUser, signIn, signInAs } from "../../e2e/helpers";
import {
  clearEverything,
  inviteIn,
  openRoom,
  sharedDeck,
  startAMatch,
} from "../../e2e/match-helpers";
import { RECORDER } from "../../e2e/speed-kit";
import { bigTable, combatStep, loops, still, takeOver, twoPlayers, type State } from "./bench";
import { lifecycle } from "./repaint";
import { OUT, writeResult, type Row } from "./results";

const pkg = join(process.cwd(), "..", "Test Deck", "green-deck.zip");
const IDLE_MS = 10_000;

test.skip(({ browserName }) => browserName !== "chromium", "Chrome's own trace only");

/** Counts what the page asks for by itself. The recorder's own frame loop is left out: it is not used here. */
const COUNTER = `(() => {
  const C = (window.__idle = { raf: 0, timers: 0, sent: 0, heard: 0 });
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => raf((t) => { C.raf++; f(t); });
  for (const name of ["setInterval", "setTimeout"]) {
    const real = window[name].bind(window);
    window[name] = (f, ms, ...rest) =>
      typeof f === "function" ? real((...a) => { C.timers++; f(...a); }, ms, ...rest) : real(f, ms, ...rest);
  }
  const Real = window.WebSocket;
  window.WebSocket = class extends Real {
    constructor(...a) { super(...a); this.addEventListener("message", () => { C.heard++; }); }
    send(x) { C.sent++; super.send(x); }
  };
})();`;

/** The recorder without its frame loop: a loop of its own would draw no frame but would count as one asked for. */
const COMMITS = RECORDER.replace(
  /requestAnimationFrame\(tick\);\n {2}\/\/ Function/,
  "// Function",
);

interface Trace {
  traceEvents: {
    name: string;
    pid?: number;
    ph?: string;
    dur?: number;
    args?: { data?: { frame?: string }; beginData?: { frame?: string }; frame?: string };
  }[];
}

/** Processor time of the whole browser so far, ms: drawing (a blur's too) is in it, where the trace shows only the page's own thread. */
async function browserCpuMs(page: Page): Promise<number> {
  const cdp = await page.context().browser()!.newBrowserCDPSession();
  const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
  await cdp.detach();
  return processInfo.reduce((ms, p) => ms + p.cpuTime * 1000, 0);
}

async function measured(page: Page, key: string, during: () => Promise<unknown>): Promise<Row> {
  const cdp = await page.context().newCDPSession(page);
  const { frameTree } = await cdp.send("Page.getFrameTree");
  const frame = frameTree.frame.id;
  const requests: string[] = [];
  const asked = (r: { url(): string }) => requests.push(new URL(r.url()).pathname);
  page.on("request", asked);
  const from = (await page.evaluate(() => {
    const w = window as unknown as {
      __speed: { walk: boolean; commits: number[][] };
      __idle: object;
    };
    w.__speed.walk = true;
    return { c: w.__speed.commits.length, ...w.__idle };
  })) as Record<string, number>;
  const file = join(OUT, `idle-${Date.now()}.trace.json`);
  await page
    .context()
    .browser()!
    .startTracing(page, {
      path: file,
      categories: ["devtools.timeline", "disabled-by-default-devtools.timeline.frame"],
    });
  const cpuFrom = await browserCpuMs(page);
  const t0 = Date.now();
  await during();
  const ms = Date.now() - t0;
  const cpuMs = Math.round((await browserCpuMs(page)) - cpuFrom);
  await page.context().browser()!.stopTracing();
  page.off("request", asked);
  const to = (await page.evaluate((c) => {
    const w = window as unknown as {
      __speed: { walk: boolean; commits: number[][] };
      __idle: object;
    };
    w.__speed.walk = false;
    return {
      renders: w.__speed.commits.slice(c).reduce((n, x) => n + Math.max(0, x[0]!), 0),
      commits: w.__speed.commits.length - c,
      ...w.__idle,
    };
  }, from.c!)) as Record<string, number>;
  const { traceEvents } = JSON.parse(readFileSync(file, "utf8")) as Trace;
  rmSync(file, { force: true });
  // Another page of the same browser is another process: only this page's own is counted.
  const frameOf = (e: Trace["traceEvents"][number]) =>
    e.args?.data?.frame ?? e.args?.beginData?.frame ?? e.args?.frame;
  const own = new Set(traceEvents.filter((e) => frameOf(e) === frame).map((e) => e.pid));
  if (own.size === 0) console.log(`[idle] ${key}: the trace names no event of this page`);
  const of = (name: string) =>
    traceEvents.filter((e) => e.name === name && e.ph !== "E" && own.has(e.pid));
  const took = (name: string) => of(name).reduce((n, e) => n + (e.dur ?? 0) / 1000, 0);
  const r1 = (x: number) => Math.round(x * 10) / 10;
  await cdp.detach();
  const row: Row = {
    key,
    ms,
    cpuMs,
    framesDrawn: of("DrawFrame").length,
    mainFrames: of("BeginMainThreadFrame").length,
    paints: of("Paint").length,
    styles: of("UpdateLayoutTree").length,
    layouts: of("Layout").length,
    paintMs: r1(took("Paint") + took("PrePaint") + took("Layerize") + took("Commit")),
    rasterMs: r1(took("RasterTask")),
    workMs: r1(took("UpdateLayoutTree") + took("Layout") + took("Paint") + took("FunctionCall")),
    commits: to.commits!,
    renders: to.renders!,
    raf: to.raf! - from.raf!,
    timers: to.timers! - from.timers!,
    sent: to.sent! - from.sent!,
    heard: to.heard! - from.heard!,
    requests: requests.length,
    loops: (await loops(page)).join(" "),
    asked: requests.join(" "),
  };
  console.log(`[idle] ${JSON.stringify(row)}`);
  return row;
}

/** Idle, then the mouse over the whole page, then a word typed in [box]. */
async function look(page: Page, key: string, rows: Row[], box?: string) {
  await page.mouse.move(2, 2);
  await still(page);
  await page.waitForTimeout(1_500);
  rows.push(await measured(page, `${key}: idle`, () => page.waitForTimeout(IDLE_MS)));
  rows.push(
    await measured(page, `${key}: mouse`, async () => {
      for (let i = 0; i <= 60; i++) await page.mouse.move(100 + i * 28, 150 + ((i * 53) % 800));
    }),
  );
  await page.mouse.move(2, 2);
  const field = box ? page.locator(box).first() : null;
  await field?.waitFor({ timeout: 15_000 }).catch(() => undefined);
  if (field && (await field.isVisible())) {
    await field.click();
    await page.waitForTimeout(500);
    rows.push(
      await measured(page, `${key}: 10 letters`, () =>
        field.pressSequentially("light bolt", { delay: 60 }),
      ),
    );
    await field.fill("");
  } else if (box) console.log(`[idle] ${key}: no field ${box}`);
}

async function fresh(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await ctx.addInitScript(COMMITS);
  await ctx.addInitScript(COUNTER);
  return ctx;
}

const PAGES: { key: string; path: string; box?: string }[] = [
  { key: "Lobby", path: "/play", box: "[placeholder^='Type a message']" },
  { key: "Hall", path: "/hall" },
  { key: "Deck Depot", path: "/decks", box: "[placeholder^='Find a deck']" },
  { key: "Deck Builder", path: "/deck-builder", box: "[placeholder='Part of a name']" },
  { key: "Account", path: "/account" },
  { key: "Status", path: "/" },
];

test("idle pages", async ({ browser }) => {
  test.setTimeout(30 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const rows: Row[] = [];
  const out = await fresh(browser);
  const stranger = await out.newPage();
  await stranger.goto("/login");
  await expect(stranger.getByRole("button", { name: "Sign In" })).toBeVisible();
  await look(stranger, "Sign-in", rows);
  await out.close();
  const ctx = await fresh(browser);
  const page = await ctx.newPage();
  await signIn(page);
  await clearEverything(page);
  for (const p of PAGES) {
    await page.goto(p.path);
    await page.waitForTimeout(2_500);
    await look(page, p.key, rows, p.box);
  }
  await page.goto("/admin");
  await page.waitForTimeout(2_500);
  const tabs = page.locator(".pa-admin-side-tabs > *");
  const names = (await tabs.allInnerTexts()).map((t) => t.split("\n")[0]!.trim()).filter(Boolean);
  console.log(`[idle] admin tabs: ${names.join(" | ")}`);
  for (let i = 0; i < (await tabs.count()); i++) {
    await tabs.nth(i).click();
    await page.waitForTimeout(1_500);
    await look(page, `Admin ${names[i] ?? i}`, rows);
  }
  await ctx.close();
  writeResult("idle-pages", "idle", "chromium", rows);
});

test("idle room, game and spectator", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no green deck package");
  test.setTimeout(30 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const rows: Row[] = [];
  const [hc, gc, vc] = [await fresh(browser), await fresh(browser), await fresh(browser)];
  const [host, guest, viewer] = [await hc.newPage(), await gc.newPage(), await vc.newPage()];
  try {
    await signIn(host);
    await clearEverything(host);
    await signInAs(guest, secondUser, secondPassword);
    await clearEverything(guest);
    await signInAs(viewer, extraPlayers[0]!.name, extraPlayers[0]!.password);
    const deck = await sharedDeck(host, guest, pkg);
    await host.goto("/play");
    await guest.goto("/play");
    await openRoom(host);
    await inviteIn(host, guest, secondUser);
    await look(host, "Room", rows);
    await clearEverything(host);
    await clearEverything(guest);
    await startAMatch(host, guest, deck);
    const { room } = (await (await host.request.get("/api/rooms/current")).json()) as {
      room: { roomId: string };
    };
    await viewer.goto("/play");
    await viewer.waitForTimeout(2_500);
    await look(viewer, "Lobby, a game being played", rows);
    await viewer.goto(`/watch/${room.roomId}`);
    await viewer.waitForTimeout(4_000);
    await look(host, "Game, host", rows);
    await look(guest, "Game, guest", rows);
    await look(viewer, "Spectator", rows);
    // Somebody said something while the chat was closed: its button's look alone.
    const unread = (on: boolean) =>
      viewer
        .locator(".gs-chat-button")
        .evaluate((b, set) => b.classList.toggle("gs-chat-button-unread", set), on);
    await unread(true);
    rows.push(await measured(viewer, "Unread chat: idle", () => viewer.waitForTimeout(IDLE_MS)));
    await unread(false);
    // The other player's connection drops: the game waits for them.
    await gc.close();
    await host.waitForTimeout(8_000);
    await look(host, "Game, paused", rows);
    await look(viewer, "Spectator, paused", rows);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await hc.close();
    await vc.close();
  }
  writeResult("idle-game", "idle", "chromium", rows);
});

/** A replayed table held still in a moment players sit in: what its looping looks cost. */
test("idle moments of a game", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no green deck package");
  test.setTimeout(20 * 60_000);
  mkdirSync(OUT, { recursive: true });
  const rows: Row[] = [];
  const { host, guest, deck, done } = await twoPlayers(browser, pkg, false);
  await host.context().addInitScript(COMMITS);
  await host.context().addInitScript(COUNTER);
  try {
    const bench = await takeOver(host, guest, deck);
    // Frozen, not closed: a page that leaves pauses the game.
    await lifecycle(guest, "frozen");
    const table: State = { ...bigTable(bench.base, 20), hand: [] };
    const theirs = table.battlefield.find(
      (c) => c["seat"] !== table.seat && c["kind"] === "creature",
    )!;
    const mine = table.battlefield.find(
      (c) => c["seat"] === table.seat && c["kind"] === "creature",
    )!;
    const spell = (targets: unknown[]): State => ({
      ...table,
      stack: [
        {
          id: "stack:900",
          description: "Shock",
          source: "card:900",
          name: "Shock",
          controller: table.seat,
          kind: "spell",
          targets,
          art: mine["art"] ?? null,
          manaCost: "{R}",
        },
      ],
    });
    const changed = (id: string, patch: Record<string, unknown>): State => ({
      ...table,
      battlefield: table.battlefield.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    });
    const atCard = (object: string): State => {
      const attack = combatStep(0)(table) as State & { combat: { attackers: object[] } };
      return {
        ...attack,
        combat: {
          ...attack.combat,
          attackers: attack.combat.attackers.map((a) => ({ ...a, target: { object } })),
        },
      };
    };
    const moments: [string, State][] = [
      ["nothing going on", table],
      ["two attackers wait for blocks", combatStep(0)(table)],
      ["an attack at a planeswalker", atCard(theirs.id)],
      ["a spell aimed at a creature", spell([{ object: theirs.id }])],
      ["a spell aimed at a player", spell([{ player: theirs["seat"] }])],
      ["a phased-out creature", changed(mine.id, { phasedOut: true })],
      ["a summoning-sick creature", changed(mine.id, { sick: true })],
    ];
    for (const [key, state] of moments) {
      bench.send(table);
      await still(host);
      bench.send(state);
      await host.waitForTimeout(4_000);
      if (process.env.PROXIC_MEASURE_SHOTS)
        await host.screenshot({ path: join(OUT, `${key}.png`) });
      rows.push(await measured(host, `Held: ${key}`, () => host.waitForTimeout(5_000)));
    }
  } finally {
    await lifecycle(guest, "active").catch(() => undefined);
    await done();
  }
  writeResult("idle-moments", "idle", "chromium", rows);
});
