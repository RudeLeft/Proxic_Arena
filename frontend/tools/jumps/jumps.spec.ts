// Phase 10 -- the "nothing jumps" check (P10-R1), kept from A-01's audit.
//
// Replays Mechanics Lab games' boards into a real game page, one board
// after another, and records where every card is drawn on every frame
// (whatever element draws it: on the table, in a hand, being cast, its
// flight, its stack entry, a leaving ghost). scripts/upkeep/check-jumps.py then
// follows each card and lists every jump, pop-in and unseen move.
//
// The next board is sent only once the page is idle: no animation that
// ends still running and no deliberate hold pending (holdTimers, settled).
//
// Not part of the browser suite: it needs a REAL window (headless Edge
// drops frames by itself, BATTLEFIELD_RENDERING.md §6) and a folder of Lab
// traces. Run against the local stack on :8080:
//
//   python -I scripts/lab/check-<scenario>.py <jar> <res> <traces>/<name>.jsonl
//   AUDIT_DIR=<traces> JUMPS_OUT=<out> npx playwright test -c playwright.jumps.config.ts --headed
//   python -I scripts/upkeep/check-jumps.py <traces> <out>
//
// JUMPS_ONLY=<regex> picks traces; JUMPS_CLIPS='[{"trace":"x","seat":1,"board":6}]'
// instead films those boards at a tenth of the speed, a screenshot every
// 250 ms, into <out>/clips/. A clip's "more": N films the N boards after it
// too, each "every" shots after the one before, or at the shots in "at"
// (spec 0062: a whole payment, the last boards a moment apart).
// JUMPS_HISTORY_ONCE=1 (P11-D3) sends each board as the server now does,
// its history lists trimmed to what the page holds (test-boards.ts trimHistory),
// so the page's rebuild is what is drawn; unset, whole boards as before.
// JUMPS_DELTAS=1 (P11-D4) sends each board as the server now sends it: the
// first whole, then a MATCH_DELTA from the board before (test-boards.ts DeltaStream,
// the server's rule, with the turn checkpoint and D3's trimming), so the page
// draws what it rebuilt through applyDelta. A page that asks for a whole board
// (MATCH_RESYNC) fails the run. The clips always send whole boards.
import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { appendFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "../../e2e/helpers";
import { clearEverything, sharedDeck, startAMatch } from "../../e2e/match-helpers";
import { type HeldHistory } from "../../src/match/history";
import { trimHistory, DeltaStream } from "../../src/testing/test-boards";

const AUDIT = process.env.AUDIT_DIR!;
const OUT = process.env.JUMPS_OUT!;
const ONLY = process.env.JUMPS_ONLY ? new RegExp(process.env.JUMPS_ONLY) : null;
const ONCE = process.env.JUMPS_HISTORY_ONCE === "1";
const DELTAS = process.env.JUMPS_DELTAS === "1";

type Snap = { seat: number; state: Record<string, unknown> };

/** Each trace's boards for one seat, only those that change what is seen. */
function boards(file: string, seat: number): Snap[] {
  const out: Snap[] = [];
  let prev = "";
  for (const line of readFileSync(join(AUDIT, file), "utf-8").split("\n")) {
    let r: { frame?: { type?: string; seat?: number; state?: Record<string, unknown> } };
    try {
      r = JSON.parse(line) as typeof r;
    } catch {
      continue;
    }
    const f = r.frame;
    if (f?.type !== "MATCH_SNAPSHOT" || f.seat !== seat || !f.state) continue;
    const s = f.state as Record<string, unknown> & { players: Record<string, unknown>[] };
    const sig = JSON.stringify([
      s.battlefield,
      s.hand,
      s.graveyard,
      s.exile,
      s.stack,
      s.otherHands,
      s.casting,
      // Spec 0082 -- copies on their way (one board per "new target?").
      s.copying,
      s.players.map((p) => [p.life, p.handCount, p.libraryCount, p.poison, p.counters]),
      // Spec 0062 -- a payment step can change nothing else (a creature
      // chosen for convoke is tapped only at the end).
      s.payments,
    ]);
    if (sig === prev) continue;
    prev = sig;
    out.push({ seat, state: s });
  }
  return out;
}

// Runs in the page: every frame, what changed about each drawn card.
function recorder() {
  type Row = Record<string, unknown>;
  const w = window as unknown as { __rec: Row[]; __mark: string; __last: Map<string, string> };
  w.__rec = [];
  w.__mark = "";
  w.__last = new Map();
  let before = 0;
  const tick = (t: number) => {
    if (before && t - before > 40)
      w.__rec.push({ t: Math.round(t), m: w.__mark, id: "__gap", gap: Math.round(t - before) });
    before = t;
    const seen = new Set<string>();
    const board = document.body;
    if (board) {
      // Every element that draws a card: on the table, in a hand, the
      // card being cast, its flight, a stack entry, a leaving ghost.
      for (const el of board.querySelectorAll<HTMLElement>(
        "[data-object-id], [data-ghost-of], .gs-cast-leaving[data-card], [data-mark-of], [data-door-open]",
      )) {
        const ghost = el.dataset.ghostOf;
        // Spec 0082 -- a card of copies made together draws each of them
        // (`data-members`, the ones landed on it): one row per copy, so each
        // is followed on its way, on the stack and ticking down, whatever
        // the card's own id is at the time. A prepared spell is drawn as its
        // mark on its creature (`data-mark-of`).
        // Spec 0083 -- a Room's door opening on it (`door:` and the card).
        const ids = el.dataset.members
          ? el.dataset.members.split(" ")
          : [
              el.dataset.doorOpen
                ? `door:${el.dataset.doorOpen}`
                : el.dataset.markOf
                  ? `mark:${el.dataset.markOf}`
                  : ghost
                    ? `ghost:${ghost}`
                    : el.classList.contains("gs-cast-leaving")
                      ? `flight:${el.dataset.card}`
                      : el.classList.contains("gs-cast")
                        ? `cast:${el.dataset.objectId}`
                        : (el.dataset.objectId ?? ""),
            ];
        for (const id of ids) {
          if (!id) continue;
          const key = seen.has(id) ? `${id}#${seen.size}` : id;
          seen.add(key);
          const r = el.getBoundingClientRect();
          let o = 1;
          for (let e: HTMLElement | null = el; e && e !== board; e = e.parentElement) {
            o *= Number(getComputedStyle(e).opacity);
          }
          const img = el.querySelector("img");
          const row = {
            x: Math.round(r.x + r.width / 2),
            y: Math.round(r.y + r.height / 2),
            w: Math.round(r.width),
            h: Math.round(r.height),
            o: Math.round(o * 100) / 100,
            z: el.dataset.zone ?? "",
            c: el.dataset.controller ?? "",
            f: el.dataset.face ?? "",
            p: img?.getAttribute("src")?.slice(-48) ?? "",
            n: el.dataset.count ?? "",
          };
          const text = JSON.stringify(row);
          if (w.__last.get(key) !== text) {
            w.__last.set(key, text);
            w.__rec.push({ t: Math.round(t), m: w.__mark, id: key, ...row });
          }
        }
      }
    }
    for (const key of [...w.__last.keys()]) {
      if (!seen.has(key)) {
        w.__last.delete(key);
        w.__rec.push({ t: Math.round(t), m: w.__mark, id: key, gone: true });
      }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Runs in every page before its own code: notes each timer the page sets
// for a deliberate hold (the other player's spell held 1.5 s, a reveal's
// flip-and-hold, a report window, the fights' clock, a held spot, a float)
// until it fires or is cleared. A real game's next board comes after such a
// hold; sending it in the middle replayed several boards as one change and
// the check flagged jumps no game shows (builders of specs 0072-0080). Only
// the window of a hold counts: under HOLD_MIN a timer is a frame's
// housekeeping, and from HOLD_MAX up it is a safety net that fires after
// its animation's own end (the page's `ms * 20` fall-backs) or a clean-up
// of something already gone (30 s tethers, the 8 s mana-ball cap).
const HOLD_MIN = 100;
const HOLD_MAX = 3_000;
function holdTimers(window_: { min: number; max: number }) {
  const w = window as unknown as { __holds: Map<number, number> };
  const holds = new Map<number, number>();
  w.__holds = holds;
  const set = window.setTimeout.bind(window);
  const clear = window.clearTimeout.bind(window);
  window.setTimeout = ((handler: TimerHandler, ms?: number, ...args: unknown[]) => {
    const wait = Number(ms) || 0;
    if (typeof handler !== "function" || wait < window_.min || wait >= window_.max)
      return set(handler, ms, ...args);
    const id = set(() => {
      holds.delete(id);
      (handler as (...a: unknown[]) => void)(...args);
    }, wait);
    holds.set(id, performance.now() + wait);
    return id;
  }) as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) holds.delete(id);
    clear(id);
  }) as typeof window.clearTimeout;
}

/**
 * Wait until the page is idle, as a player watching would before the next
 * board: nothing that ends is still moving (looping glows don't count) and
 * no hold timer is pending -- twice in a row, a short settle apart, since a
 * hold that ends starts what it held back.
 */
async function settled(page: Page) {
  const idle = () =>
    page
      .waitForFunction(
        () => {
          const w = window as unknown as { __holds?: Map<number, number> };
          return (
            (w.__holds?.size ?? 0) === 0 &&
            document
              .getAnimations()
              .filter(
                (a) => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity,
              ).length === 0
          );
        },
        undefined,
        // Phase 10 A-13: a combat damage step's fights play one at a time,
        // for several seconds; wait for them, as a player watching would.
        { timeout: 12_000, polling: 50 },
      )
      .then(
        () => true,
        () => false,
      );
  for (let i = 0; i < 2; i++) {
    if (!(await idle())) break;
    await page.waitForTimeout(120);
  }
}

test("record every Lab board, frame by frame", async ({ browser }) => {
  test.setTimeout(6 * 3_600_000);
  mkdirSync(OUT, { recursive: true });
  // P11-D4: any MATCH_RESYNC a page sends (none expected).
  const resyncs: string[] = [];
  const pages: { page: Page; client: WebSocketRoute | null; seat: number | null; name: string }[] =
    [];
  for (const who of ["host", "guest"]) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    await context.addInitScript(holdTimers, { min: HOLD_MIN, max: HOLD_MAX });
    const page = await context.newPage();
    if (who === "host") await signIn(page);
    else await signInAs(page, secondUser, secondPassword);
    await clearEverything(page);
    const entry = {
      page,
      client: null as WebSocketRoute | null,
      seat: null as number | null,
      name: who,
    };
    await page.routeWebSocket("**/ws/matches/**", (ws) => {
      entry.client = ws;
      const server = ws.connectToServer();
      server.onMessage((m) => {
        if (typeof m === "string" && m.includes('"MATCH_SNAPSHOT"')) {
          entry.seat = (JSON.parse(m) as { state: { seat: number } }).state.seat;
          return;
        }
        // P11-D4: the real game's deltas never reach the page; this tool sends the boards.
        if (typeof m === "string" && m.includes('"MATCH_DELTA"')) return;
        // P11-D6 (spec 0119): nor the real game's beat (it names the real game's boards).
        if (typeof m === "string" && m.includes('"MATCH_BEAT"')) return;
        if (typeof m === "string" && (m.includes('"DECISION_') || m.includes('"MATCH_ASKING"')))
          return;
        ws.send(m);
      });
      ws.onMessage((m) => {
        // P11-D4: a page asking for a whole board means a delta did not fit: a failure here.
        if (typeof m === "string" && m.includes('"MATCH_RESYNC"')) {
          resyncs.push(`${who}: ${m}`);
          return;
        }
        server.send(m);
      });
    });
    pages.push(entry);
  }
  const [host, guest] = pages as [(typeof pages)[0], (typeof pages)[0]];
  const deck = await sharedDeck(
    host.page,
    guest.page,
    join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
  );
  await startAMatch(host.page, guest.page, deck, { settle: false });
  await expect
    .poll(() => host.seat !== null && guest.seat !== null, { timeout: 300_000 })
    .toBe(true);
  for (const p of pages) await p.page.evaluate(recorder);

  /** Reload a page and wait until it is back on the game's socket, recording. */
  const fresh = async (p: (typeof pages)[0]) => {
    p.client = null;
    await p.page.reload();
    await expect.poll(() => p.client !== null, { timeout: 60_000 }).toBe(true);
    await p.page.waitForTimeout(1_500);
    await p.page.evaluate(recorder);
  };

  // Slow-motion mode: JUMPS_CLIPS='[{"trace":"x","seat":1,"board":6}]' --
  // the boards up to it at speed, then that one at a tenth of the speed,
  // a screenshot every 250 ms.
  if (process.env.JUMPS_CLIPS) {
    const clips = JSON.parse(process.env.JUMPS_CLIPS) as {
      trace: string;
      seat: number;
      board: number;
      shots?: number;
      more?: number;
      every?: number;
      at?: number[];
    }[];
    let rev = 500_000;
    for (const clip of clips) {
      const p = pages.find((x) => x.seat === clip.seat)!;
      const list = boards(`${clip.trace}.jsonl`, clip.seat);
      for (let i = Math.max(0, clip.board - 4); i < clip.board; i++) {
        p.client!.send(
          JSON.stringify({
            type: "MATCH_SNAPSHOT",
            state: { ...list[i]!.state, stateRevision: ++rev },
          }),
        );
        await p.page.waitForTimeout(60);
        await settled(p.page);
      }
      const cdp = await p.page.context().newCDPSession(p.page);
      await cdp.send("Animation.enable");
      await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
      const dir = join(OUT, "clips", `${clip.trace}-s${clip.seat}-b${clip.board}`);
      mkdirSync(dir, { recursive: true });
      await p.page.screenshot({ path: join(dir, "000.jpg"), type: "jpeg", quality: 60 });
      p.client!.send(
        JSON.stringify({
          type: "MATCH_SNAPSHOT",
          state: { ...list[clip.board]!.state, stateRevision: ++rev },
        }),
      );
      // The shot before which each later board is sent: every `every` shots,
      // or `at` (several at one shot: boards that came a moment apart).
      const sendAt = Array.from(
        { length: clip.more ?? 0 },
        (_, i) => clip.at?.[i] ?? (i + 1) * (clip.every ?? 24),
      );
      let sent = 0;
      for (let k = 1; k <= (clip.shots ?? 24); k++) {
        while (sent < sendAt.length && sendAt[sent]! <= k) {
          sent += 1;
          const later = list[clip.board + sent];
          if (later) {
            p.client!.send(
              JSON.stringify({
                type: "MATCH_SNAPSHOT",
                state: { ...later.state, stateRevision: ++rev },
              }),
            );
            await p.page.waitForTimeout(30);
          }
        }
        await p.page.waitForTimeout(250);
        await p.page.screenshot({
          // Three digits: a clip of 100 or more shots read in name order
          // put shots 100-109 between 10 and 11 (A-13's fight looked
          // interrupted by its own ending).
          path: join(dir, `${String(k).padStart(3, "0")}.jpg`),
          type: "jpeg",
          quality: 60,
        });
      }
      await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 });
      await cdp.detach();
      await settled(p.page);
    }
    return;
  }

  const traces = readdirSync(AUDIT)
    .filter((f) => f.endsWith(".jsonl") && (!ONLY || ONLY.test(f)))
    .sort();
  const index: Record<string, unknown>[] = [];
  let revision = 100_000;
  for (const [n, trace] of traces.entries()) {
    // A fresh page for each game, as in a real one: the page remembers
    // what it has seen by id (the stack cards it has shown, the cards on
    // the table), and every Lab game starts its ids again from 1 -- on one
    // page, the 300th game's trigger "stack:11" was taken for a stack card
    // seen games before (no rise), and cards of an earlier game came back.
    if (n > 0) await Promise.all(pages.map(fresh));
    // Both pages at once, each its own seat's boards of the same game.
    await Promise.all(
      pages.map(async (p) => {
        const list = boards(trace, p.seat!);
        // P11-D3: what this page holds (a fresh page holds nothing).
        let held: HeldHistory = {};
        // P11-D4: what this page's connection was last sent (a fresh page: nothing).
        const stream = new DeltaStream();
        const file = join(OUT, `${trace.replace(/\.jsonl$/, "")}.seat${p.seat}.jsonl`);
        writeFileSync(file, "");
        for (const [i, snap] of list.entries()) {
          const mark = `${i}`;
          await p.page.evaluate((m) => {
            (window as unknown as { __mark: string }).__mark = m;
          }, mark);
          const whole = { ...snap.state, stateRevision: ++revision };
          let state: Record<string, unknown> = whole;
          if (ONCE) ({ sent: state, held } = trimHistory(held, whole));
          if (DELTAS) {
            const { type, body } = stream.step(whole);
            p.client!.send(
              JSON.stringify(type === "MATCH_DELTA" ? { type, ...body } : { type, state: body }),
            );
          } else p.client!.send(JSON.stringify({ type: "MATCH_SNAPSHOT", state }));
          await p.page.waitForTimeout(60);
          await settled(p.page);
          const rows = await p.page.evaluate(() =>
            (window as unknown as { __rec: unknown[] }).__rec.splice(0),
          );
          appendFileSync(
            file,
            rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""),
          );
        }
        index.push({ trace, seat: p.seat, boards: list.length });
      }),
    );
    writeFileSync(join(OUT, "index.json"), JSON.stringify(index, null, 1));
  }
  expect(resyncs, "no page asked for a whole board (P11-D4)").toEqual([]);
});
