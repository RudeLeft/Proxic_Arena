// Leaving the stack, and an ability paid like a spell, in a real game --
// spec 0184 (Phase 12 Standard 5 items 7 and 9; Decisions 46 E5 A and 47
// E7 b), AGENTS TEST-012.
//
// Dealt (spec 0098): the host holds Mountains, Shock, two Raging Goblins and
// Bonesplitter; the guest a Mountain, Islands, Raging Goblin and Counterspell.
// Every click below is a real mouse click (cards, targets, lands).
//
// 1. A creature lands: the guest casts Raging Goblin; as the host passes, its
//    stack card goes to its slot on the table -- one card, solid, no gap.
// 2. Resolved: the host Shocks that Goblin; as the guest passes, the Shock's
//    own stack card lifts and glides into the host's graveyard, solid.
// 3. Countered: the host casts Raging Goblin, the guest Counterspells it; as
//    the host passes, the Goblin's card goes grey and into the host's
//    graveyard, seen all the way in.
// 4. An ability paid like a spell: the host casts Raging Goblin and
//    Bonesplitter, then clicks Bonesplitter (Equip {1}) and its Goblin: while
//    it pays, Bonesplitter's own card stands at the stack's next spot at 1.5
//    times; paid, the stack card rises from it -- no gap, no jump, solid.
//
// Every painted frame of both pages is read through each journey
// (requestAnimationFrame): every place the object is drawn (its stack card,
// its leaving ghost, its table card, the ability's paying card), each one's
// box and how solid it is. With PROXIC_STRIP set, screenshots of each journey
// from the host's seat go there (the frame strip).
//
// Every wait is on a state, never an animation's length. The deck is
// protocol/fixtures/stack-leave-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/stack-leave-deck.zip" protocol/fixtures/stack-leave-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  boardCards,
  cardCount,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
  TARGETING,
  watchGame,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });
// Spec 0179 -- Playwright's trace snapshots stall both pages; the game writes
// its own frames (0184-frames-*.json) and screenshots instead.
test.use({ trace: "off" });

const pkg = join(process.cwd(), "..", "Test Deck", "stack-leave-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });
const choosableOn = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  onBoard(page, side, name).and(page.locator('[data-choosable="true"]'));
const untapped = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  cardCount(
    boardCards(page, side).and(page.locator('[data-tapped="false"]')).filter({ hasText: name }),
  );
const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => "")) ?? ""
  ).trim();
const stackCount = (page: Page) => page.locator('button[data-zone="stack"]').count();
const priorityHere = async (page: Page) =>
  (await matchPanel(page)
    .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
    .count()) > 0;

type Box = { x: number; y: number; w: number; h: number };
/** One drawn thing: its id, box and how solid it is (its own opacity times every parent's). */
type Drawn = Box & { id: string; o: number; ash?: boolean };
type Frame = {
  t: number;
  stack: Drawn[];
  ghosts: Drawn[];
  paying: Drawn | null;
  table: Drawn[];
  graves: Record<string, Box>;
  /** Spec 0181's plaque under the stack, and the cost pips (paying card's or under the stack card). */
  plaque: Box | null;
  pips: Box | null;
  /** Spec 0181b: the plaque's move line, the rail's act line, the resting ring and its stack card. */
  move: string | null;
  act: string;
  rest: Box | null;
  restCard: Box | null;
  /** Spec 0181c: points of the dotted source thread inside the plaque's frame. */
  threadInPlaque: number;
  thread: boolean;
};

/** From now on, every painted frame of [page] (spec 0184). */
const record = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { s0184: Frame[]; s0184run?: number };
    w.s0184 = [];
    // One loop at a time: an earlier journey's loop stops here.
    const run = (w.s0184run = (w.s0184run ?? 0) + 1);
    const t0 = performance.now();
    const solid = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e && e !== document.body; e = e.parentElement)
        o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const drawn = (el: Element, id: string): Drawn => {
      const r = el.getBoundingClientRect();
      return { id, x: r.x, y: r.y, w: r.width, h: r.height, o: solid(el) };
    };
    const tick = () => {
      if (w.s0184run !== run) return;
      const graves: Record<string, Box> = {};
      for (const tile of document.querySelectorAll<HTMLElement>("[data-zone-tile$=':graveyard']")) {
        const r = tile.getBoundingClientRect();
        graves[tile.dataset["zoneTile"]!] = { x: r.x, y: r.y, w: r.width, h: r.height };
      }
      const pay = document.querySelector(".bf-pay-ability-card");
      const box = (e: Element | null) => {
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      w.s0184.push({
        t: performance.now() - t0,
        stack: [...document.querySelectorAll<HTMLElement>('button[data-zone="stack"]')].map((b) =>
          drawn(b, b.dataset["objectId"] ?? ""),
        ),
        ghosts: [...document.querySelectorAll<HTMLElement>(".bf-ghost[data-ghost-of]")].map(
          (g) => ({
            ...drawn(g.querySelector(".bf-card") ?? g, g.dataset["ghostOf"] ?? ""),
            ash: g.dataset["countered"] === "true" || !!g.querySelector(".bf-mote-ash"),
          }),
        ),
        paying: pay ? drawn(pay, "paying") : null,
        table: [
          ...document.querySelectorAll<HTMLElement>(
            '.bf-cards button[data-object-id^="card:"]:not([data-zone$=":hand"])',
          ),
        ].map((b) => drawn(b, b.dataset["objectId"] ?? "")),
        graves,
        plaque: box(document.querySelector(".bf-stack-caption")),
        pips: box(document.querySelector(".bf-owe-pips")),
        move: document.querySelector("[data-stack-move]")?.textContent ?? null,
        ...(() => {
          // Spec 0181c -- the source thread's centre line against the plaque's frame (both lines).
          const lines = [...(document.querySelector(".bf-stack-caption")?.children ?? [])].map(
            (e) => e.getBoundingClientRect(),
          );
          const paths = [
            ...document.querySelectorAll<SVGPathElement>('[data-line="source"] path'),
          ].filter((p) => (p.getTotalLength?.() ?? 0) > 40);
          let inside = 0;
          if (lines.length)
            for (const path of paths) {
              const m = path.getScreenCTM();
              if (!m) continue;
              const total = path.getTotalLength();
              for (let i = 0; i <= 60; i++) {
                const q = path.getPointAtLength((total * i) / 60);
                const x = m.a * q.x + m.c * q.y + m.e;
                const y = m.b * q.x + m.d * q.y + m.f;
                if (
                  lines.some(
                    (r) => x > r.left + 1 && x < r.right - 1 && y > r.top + 1 && y < r.bottom - 1,
                  )
                )
                  inside++;
              }
            }
          return { threadInPlaque: inside, thread: paths.length > 0 };
        })(),
        act: [...document.querySelectorAll(".gs-waiting-sub")].map((e) => e.textContent).join(" "),
        rest: box(document.querySelector("[data-rest-ring]")),
        restCard: box(
          document
            .querySelector("[data-rest-ring]")
            ?.closest(".bf-stack-slot")
            ?.querySelector('button[data-zone="stack"]') ?? null,
        ),
      });
      if (w.s0184.length < 8000) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
const frames = (page: Page) =>
  page.evaluate(() => (window as unknown as { s0184: Frame[] }).s0184 ?? []);

/** Two frames this far apart are a stalled page (a screenshot), not motion. */
const STALL_MS = 60;
const centreOf = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const apart = (a: Box, b: Box) =>
  Math.hypot(centreOf(a).x - centreOf(b).x, centreOf(a).y - centreOf(b).y);

type Journey = {
  /** Frames the object was drawn in, from its first to its last. */
  frames: number;
  /** Frames between its first and last where nothing of it was drawn. */
  gaps: number;
  /** Frames where two of it were drawn at once (a swap, not one card). */
  doubles: number;
  /** The biggest move of its centre between two frames drawn close together, px. */
  jump: number;
  /** The biggest move at the hand-over from one drawing of it to the next, px. */
  handOver: number;
  /** The least solid it was drawn, from its first solid frame to its last (its entrance aside). */
  weakest: number;
  /** Frames it moved in. */
  moving: number;
  /** Where its last frame was against [end] (centre to centre, px), when given. */
  arrival: number | null;
  /** Frames the page stalled meanwhile (not read for jumps). */
  stalls: number;
  /** What drew it, in order (stack, ghost, table, paying). */
  path: string[];
  /** Its stack card was drawn solid before it left (it had landed). */
  landedFirst: boolean;
};
/**
 * The object's journey: per frame, which of [find] draws it (the first that
 * matches), until the last frame any does.
 */
function journeyOf(
  seen: Frame[],
  find: (f: Frame) => { kind: string; d: Drawn }[],
  end?: (f: Frame) => Box | undefined,
): Journey | null {
  const at = seen.map(find);
  const first = at.findIndex((a) => a.length > 0);
  if (first < 0) return null;
  let last = first;
  at.forEach((a, i) => {
    if (a.length > 0) last = i;
  });
  let gaps = 0;
  let doubles = 0;
  let jump = 0;
  let handOver = 0;
  let weakest = 1;
  let moving = 0;
  let stalls = 0;
  let solid = false;
  let landedFirst = false;
  const path: string[] = [];
  for (let i = first; i <= last; i += 1) {
    const a = at[i]!;
    if (a.length === 0) {
      gaps += 1;
      continue;
    }
    if (a.length > 1) doubles += 1;
    const c = a[0]!;
    if (path.at(-1) !== c.kind) path.push(c.kind);
    if (c.d.o > 0.99) solid = true;
    if (c.kind === "stack" && c.d.o > 0.99) landedFirst = true;
    if (solid) weakest = Math.min(weakest, c.d.o);
    const p = at[i - 1]?.[0];
    if (i > first && p) {
      if (seen[i]!.t - seen[i - 1]!.t > STALL_MS) stalls += 1;
      else {
        const d = apart(c.d, p.d);
        if (p.kind !== c.kind) handOver = Math.max(handOver, d);
        else jump = Math.max(jump, d);
        if (d > 1) moving += 1;
      }
    }
  }
  const lastBox = at[last]![0]!.d;
  const target = end?.(seen[last]!);
  return {
    frames: last - first + 1,
    gaps,
    doubles,
    jump,
    handOver,
    weakest,
    moving,
    arrival: target ? apart(lastBox, target) : null,
    stalls,
    path,
    landedFirst,
  };
}

/** A few screenshots of [page] over [ms], for the frame strip (PROXIC_STRIP only). */
async function strip(page: Page, name: string, ms: number) {
  const dir = process.env.PROXIC_STRIP;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const at = Date.now() - t0;
    await page
      .screenshot({
        path: join(dir, `${name}-${String(at).padStart(4, "0")}.jpg`),
        type: "jpeg",
        quality: 70,
      })
      .catch(() => undefined);
  }
}

type Phase = "goblin" | "shock" | "counter" | "goblin2" | "splitter" | "equip" | "done";

test("the same card leaves the stack (resolved, countered, a creature landing) and an ability is paid like a spell", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no stack leave deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  const st = {
    phase: "goblin" as Phase,
    cast: false,
    aimed: false,
    recording: false,
    counterClicked: false,
    counterAimed: false,
    paidBySplitter: 0,
    stripped: false,
    onStackSeen: false,
    payingSeen: null as null | { paying: Box; table: Box; stackScale: string },
    plaqueOverlaps: [] as string[],
    // Spec 0181b: frames where the plaque and the act line disagree, or the ring leaves its card.
    disagree: [] as string[],
    restFrames: 0,
    ringOut: [] as string[],
    // Spec 0181c: frames where the source thread crosses the plaque; frames with both drawn.
    threadCross: [] as string[],
    threadWithPlaque: 0,
    plaqueWithPips: 0,
    journeys: {} as Record<string, Journey | null>,
  };
  const seat = (page: Page) => (page === host ? "host" : "guest");
  /**
   * Spec 0184b -- every stack card drawn solid on both pages, and no casting
   * card in flight: the journey starts from a landed stack card. (A pass
   * while the card still flew made "lands" start at the table, 3 frames.)
   */
  const landedOnBoth = async () => {
    for (const page of [host, guest]) {
      const ok = await page
        .evaluate(() => {
          if (document.querySelector(".gs-cast")) return false;
          const cards = [...document.querySelectorAll('button[data-zone="stack"]')];
          return (
            cards.length > 0 &&
            cards.every((el) => {
              let o = 1;
              for (let e: Element | null = el; e && e !== document.body; e = e.parentElement)
                o *= Number(getComputedStyle(e).opacity);
              return o > 0.99;
            })
          );
        })
        .catch(() => false);
      if (!ok) return false;
    }
    return true;
  };
  const startRecording = async () => {
    if (st.recording) return;
    st.recording = true;
    await record(host);
    await record(guest);
  };
  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Mountain",
            "Mountain",
            "Shock",
            "Raging Goblin",
            "Raging Goblin",
            "Bonesplitter",
            "Mountain",
          ],
          top: of("Mountain", 10),
        },
        guest: {
          hand: [
            "Mountain",
            "Island",
            "Raging Goblin",
            "Island",
            "Counterspell",
            "Island",
            "Island",
          ],
          top: of("Island", 10),
        },
      },
    });

    const deadline = Date.now() + 800_000;
    const watch = watchGame([host, guest], () => ({ ...st, journeys: Object.keys(st.journeys) }));

    /** The journey of a phase is over on both pages: read it from both seats' frames. */
    let stripping: Promise<void> = Promise.resolve();
    const finish = async (name: string, read: (seen: Frame[], who: string) => Journey | null) => {
      // A countered card glides on well after the stack is empty (the strike, its ash).
      await host.waitForTimeout(4_000);
      await stripping;
      for (const page of [host, guest]) {
        const seen = await frames(page);
        writeFileSync(join(SHOTS, `0184-frames-${name}-${seat(page)}.json`), JSON.stringify(seen));
        st.journeys[`${seat(page)}:${name}`] = read(seen, seat(page));
      }
      await host.screenshot({ path: join(SHOTS, `0184-${name}-after-host.png`) });
      st.recording = false;
      st.stripped = false;
      st.onStackSeen = false;
      st.cast = false;
      st.aimed = false;
    };
    /** The stack object a frame series started with (the newest, front, card). */
    const firstStack = (seen: Frame[], skip: string[] = []) =>
      seen.flatMap((f) => f.stack.map((s) => s.id)).find((id) => !skip.includes(id)) ?? "";
    const graveOf =
      (who: string, owner: "host" | "guest") =>
      (f: Frame): Box | undefined =>
        f.graves[`${who === owner ? "viewer" : "opponent"}:graveyard`];

    while (st.phase !== "done" && Date.now() < deadline) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // The journey's object has reached the stack (its cast is paid).
        if (st.recording && !st.onStackSeen && (await stackCount(host)) > 0) {
          st.onStackSeen = true;
          // The frame strip, from the host's seat, while the loop plays on:
          // its card on the stack, the passes, and it leaving.
          if (st.phase !== "equip") stripping = strip(host, `${st.phase}-host`, 12_000);
        }
        // --- the journeys' ends, once the stack is empty on both pages.
        if (
          st.recording &&
          st.onStackSeen &&
          (await stackCount(host)) === 0 &&
          (await stackCount(guest)) === 0
        ) {
          if (
            st.phase === "goblin" &&
            (await onBoard(host, "opponent", /Raging Goblin/).count()) > 0
          ) {
            await finish("lands", (seen) => {
              const id = firstStack(seen);
              const before = new Set(seen[0]!.table.map((c) => c.id));
              const card = seen
                .flatMap((f) => f.table.map((c) => c.id))
                .find((c) => !before.has(c));
              return journeyOf(seen, (f) => [
                ...f.stack.filter((s) => s.id === id).map((d) => ({ kind: "stack", d })),
                ...f.ghosts.filter((g) => g.id === id).map((d) => ({ kind: "ghost", d })),
                ...f.table.filter((c) => c.id === card).map((d) => ({ kind: "table", d })),
              ]);
            });
            st.phase = "shock";
            console.log(
              `0184: shock on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
            );
            continue;
          }
          if (st.phase === "shock") {
            await finish("resolved", (seen, who) => {
              const id = firstStack(seen);
              return journeyOf(
                seen,
                (f) => [
                  ...f.ghosts.filter((g) => g.id === id).map((d) => ({ kind: "ghost", d })),
                  ...f.stack.filter((s) => s.id === id).map((d) => ({ kind: "stack", d })),
                ],
                graveOf(who, "host"),
              );
            });
            st.phase = "counter";
            console.log(
              `0184: counter on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
            );
            continue;
          }
          if (st.phase === "counter") {
            await finish("countered", (seen, who) => {
              const id =
                seen.flatMap((f) => f.ghosts.filter((g) => g.ash).map((g) => g.id))[0] ?? "";
              return journeyOf(
                seen,
                (f) => [
                  ...f.ghosts.filter((g) => g.id === id).map((d) => ({ kind: "ghost", d })),
                  ...f.stack.filter((s) => s.id === id).map((d) => ({ kind: "stack", d })),
                ],
                graveOf(who, "host"),
              );
            });
            st.phase = "goblin2";
            console.log(
              `0184: goblin2 on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
            );
            continue;
          }
          if (st.phase === "equip") {
            await finish("ability", (seen, who) => {
              const cut = (a: Box, b: Box) =>
                Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
                Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
              for (const f of seen) {
                // Spec 0181b -- "Resolving. Nobody can respond." on the button,
                // never "... may respond" on the plaque in the same frame.
                if (f.act.includes("Nobody can respond")) {
                  st.restFrames += 1;
                  if (f.move !== null && / may respond$|^Your turn/.test(f.move))
                    st.disagree.push(`${who}@${Math.round(f.t)}: ${f.move}`);
                }
                // The resting ring inside its stack card (1 px for rounding).
                if (
                  f.rest &&
                  f.restCard &&
                  (f.rest.x + f.rest.w > f.restCard.x + f.restCard.w + 1 ||
                    f.rest.y + f.rest.h > f.restCard.y + f.restCard.h + 1)
                )
                  st.ringOut.push(`${who}@${Math.round(f.t)}`);
                if (!f.plaque) continue;
                if (f.thread) st.threadWithPlaque += 1;
                if (f.threadInPlaque > 0)
                  st.threadCross.push(`${who}@${Math.round(f.t)}: ${f.threadInPlaque}`);
                if (f.pips) st.plaqueWithPips += 1;
                for (const [what, b] of [
                  ["paying", f.paying],
                  ["pips", f.pips],
                ] as const)
                  if (b && cut(f.plaque, b) > 1)
                    st.plaqueOverlaps.push(`${who}:${what}@${Math.round(f.t)}`);
              }
              if (who === "guest") {
                // The guest never sees the host's payment card (it is the host's question).
                const id = firstStack(seen);
                return journeyOf(seen, (f) =>
                  f.stack.filter((s) => s.id === id).map((d) => ({ kind: "stack", d })),
                );
              }
              const id = firstStack(seen);
              // The paying card, then its stack card -- until the stack card has landed
              // (the last frame its box changed).
              const boxOf = (f: Frame) => f.stack.find((x) => x.id === id);
              let landed = -1;
              seen.forEach((f, i) => {
                const a = boxOf(f);
                const b = i > 0 ? boxOf(seen[i - 1]!) : undefined;
                if (a && b && (Math.abs(a.x - b.x) > 0.5 || Math.abs(a.w - b.w) > 0.5)) landed = i;
              });
              return journeyOf(seen.slice(0, landed < 0 ? undefined : landed + 2), (f) => [
                ...(f.paying ? [{ kind: "paying", d: f.paying }] : []),
                ...f.stack.filter((s) => s.id === id).map((d) => ({ kind: "stack", d })),
              ]);
            });
            st.phase = "done";
            console.log(
              `0184: done on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
            );
            break;
          }
        }

        // --- targets: real clicks.
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if ((await targeting.count()) > 0) {
          const from = (await targeting.allTextContents()).join(" ");
          if (isHost && /Shock/.test(from) && st.phase === "shock") {
            const pick = choosableOn(host, "opponent", /Raging Goblin/);
            if ((await pick.count()) > 0 && (await realClick(host, pick.first()))) {
              st.aimed = true;
              continue;
            }
            await host.waitForTimeout(200);
            continue;
          }
          if (isHost && /Bonesplitter|Equip/.test(from) && st.phase === "equip") {
            const pick = choosableOn(host, "viewer", /Raging Goblin/);
            if ((await pick.count()) > 0 && (await realClick(host, pick.first()))) {
              st.aimed = true;
              continue;
            }
            await host.waitForTimeout(200);
            continue;
          }
          if (!isHost && /Counterspell/.test(from) && !st.counterAimed) {
            const pick = guest.locator('button[data-zone="stack"][data-choosable="true"]');
            if ((await pick.count()) > 0 && (await realClick(guest, pick.first()))) {
              st.counterAimed = true;
              continue;
            }
            await guest.waitForTimeout(200);
            continue;
          }
          const cancel = panel.locator("button.gs-act-cancel");
          if ((await cancel.count()) > 0) {
            console.log(`0184: backed out of an unplanned target question: ${from.slice(0, 80)}`);
            await clickNow(cancel);
            continue;
          }
        }

        // --- paying, with real clicks on the right lands.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const name = isHost ? /^Mountain/ : st.counterAimed ? /^Island/ : /^Mountain/;
          const land = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            )
            .filter({ hasText: name });
          if ((await land.count()) > 0) {
            if (isHost && st.phase === "equip" && st.aimed && !st.recording) {
              // The ability's own card while it is paid, as the host sees it.
              await host.waitForTimeout(600);
              st.payingSeen = await host
                .evaluate(() => {
                  const r = (e: Element | null) => {
                    const b = e!.getBoundingClientRect();
                    return { x: b.x, y: b.y, w: b.width, h: b.height };
                  };
                  const slot = document.querySelector<HTMLElement>(".bf-stack-paying");
                  return {
                    paying: r(document.querySelector(".bf-pay-ability")),
                    table: r(
                      document.querySelector('.bf-cards button[data-zone="viewer:battlefield"]') ??
                        document.querySelector('.bf-cards button[data-controller="viewer"]'),
                    ),
                    stackScale: slot?.style.transform ?? "",
                  };
                })
                .catch(() => null);
              await host.screenshot({ path: join(SHOTS, "0184-ability-paying-host.png") });
              await startRecording();
              if (await realClickIf(page, land.first(), PAYING)) {
                st.paidBySplitter += 1;
                stripping = strip(host, "ability-host", 5_000);
              }
              continue;
            }
            await realClickIf(page, land.first(), PAYING);
            continue;
          }
        }

        if (await answerCardTray(page)) continue;
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        // The pass that resolves a journey's object (by the act button or the
        // Pass button, whichever shows): the strip runs from it.
        {
          const n = await stackCount(page);
          const resolvingNow =
            n > 0 &&
            ((st.phase === "goblin" && isHost && st.cast) ||
              (st.phase === "shock" && !isHost && st.aimed) ||
              (st.phase === "counter" && isHost && st.counterAimed && n === 2));
          // Not before its card has landed on the stack on both pages (the
          // journey is from the stack card, not from a casting card in flight).
          if (resolvingNow && !st.stripped && !(await landedOnBoth())) {
            await page.waitForTimeout(200);
            continue;
          }
          if (resolvingNow && !st.stripped && (await passButton(page).count()) > 0) {
            st.stripped = true;
            await startRecording();
            await clickNow(passButton(page));
            continue;
          }
        }
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          // Bonesplitter's abilities, if it asks which: Equip.
          const equip = listed.filter({ hasText: /Equip/ });
          if (st.phase === "equip" && (await equip.count()) > 0) await clickNow(equip.first());
          else if ((await listed.count()) > 0)
            await clickUnlessCombat(listed, isHost ? undefined : TARGETING);
          else if ((await main.count()) > 0)
            await clickUnlessCombat(main, isHost ? undefined : TARGETING);
          // Spec 0184b -- a question's Pass by name, never passButton's
          // first: priority can arrive between the look above and this click,
          // and its act button ("Resolve Pat's Raging Goblin") would then be
          // first, passing before the journey's card had landed.
          else await clickNow(panel.locator("button.gs-pass"));
          continue;
        }

        // --- something on the stack: the planned answer, else pass. The pass
        // that resolves a journey's object starts the frames (and the strip).
        const onStack = await stackCount(page);
        if (onStack > 0) {
          if (
            !isHost &&
            st.phase === "counter" &&
            st.cast &&
            !st.counterClicked &&
            onStack === 1 &&
            (await lit(guest, /Counterspell/).count()) > 0
          ) {
            if (await realClick(guest, lit(guest, /Counterspell/))) st.counterClicked = true;
            continue;
          }
          // The host's own Goblin waits for its answer: the host passes, the guest answers.
          if (!isHost && st.phase === "counter" && !st.counterAimed) {
            await guest.waitForTimeout(200);
            continue;
          }
          const resolving =
            (st.phase === "goblin" && isHost && st.cast) ||
            (st.phase === "shock" && !isHost && st.aimed) ||
            (st.phase === "counter" && isHost && st.counterAimed && onStack === 2);
          if (resolving && !st.stripped && !(await landedOnBoth())) {
            await page.waitForTimeout(200);
            continue;
          }
          if (resolving && !st.stripped) {
            st.stripped = true;
            await startRecording();
            await clickNow(passButton(page));
            continue;
          }
          await clickNow(passButton(page));
          continue;
        }

        // --- the main phase, nothing on the stack.
        const main = /Main/.test(await stepOf(page));
        let pick = null as null | ReturnType<typeof lit>;
        if (main && isHost) {
          const land = lit(page, /Mountain/);
          const free = await untapped(host, "viewer", /^Mountain/);
          if ((await land.count()) > 0) pick = land;
          else if (
            st.phase === "shock" &&
            !st.cast &&
            (await onBoard(host, "opponent", /Raging Goblin/).count()) > 0 &&
            (await lit(page, /Shock/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Shock/))) {
              st.cast = true;
              await startRecording();
            }
            continue;
          } else if (
            st.phase === "counter" &&
            !st.cast &&
            (await untapped(host, "opponent", /^Island/)) >= 2 &&
            (await lit(page, /Raging Goblin/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Raging Goblin/))) {
              st.cast = true;
              await startRecording();
            }
            continue;
          } else if (st.phase === "goblin2") {
            if ((await onBoard(host, "viewer", /Raging Goblin/).count()) > 0) {
              st.phase = "splitter";
              console.log(
                `0184: splitter on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
              );
              continue;
            } else if ((await lit(page, /Raging Goblin/).count()) > 0) {
              await realClick(page, lit(page, /Raging Goblin/));
              continue;
            }
          } else if (st.phase === "splitter") {
            if ((await onBoard(host, "viewer", /Bonesplitter/).count()) > 0) {
              st.phase = "equip";
              console.log(
                `0184: equip on ${await stepOf(host)} at ${Math.round((Date.now() - (deadline - 800_000)) / 1000)} s`,
              );
              continue;
            } else if ((await lit(page, /Bonesplitter/).count()) > 0) {
              await realClick(page, lit(page, /Bonesplitter/));
              continue;
            }
          } else if (st.phase === "equip" && !st.cast && free >= 1) {
            const splitter = choosableOn(host, "viewer", /Bonesplitter/);
            if ((await splitter.count()) > 0 && (await realClick(host, splitter.first()))) {
              st.cast = true;
              continue;
            }
          }
        }
        if (main && !isHost) {
          const mountains = await cardCount(onBoard(page, "viewer", /^Mountain/));
          const land = lit(page, mountains === 0 ? /Mountain/ : /Island/);
          if ((await land.count()) > 0) pick = land;
          else if (
            st.phase === "goblin" &&
            !st.cast &&
            // The host can answer it (a Mountain for its Shock): the game
            // gives it a real window, so the Goblin lands on the stack first.
            (await untapped(guest, "opponent", /^Mountain/)) >= 1 &&
            (await lit(page, /Raging Goblin/).count()) > 0
          ) {
            if (await realClick(page, lit(page, /Raging Goblin/))) {
              st.cast = true;
              await startRecording();
            }
            continue;
          }
        }
        if (pick && (await pick.count()) > 0) await realClick(page, pick.first());
        else await clickNow(passButton(page));
      }
    }

    expect(st.phase, "all four journeys were played").toBe("done");
    const j = st.journeys;
    // The strip's screenshots stall the host's page: its motion is read from
    // the guest's frames then (and from both on a run without the strip).
    const stripped = !!process.env.PROXIC_STRIP;
    for (const who of ["host", "guest"]) {
      const motion = !stripped || who === "guest";
      // 1. A creature lands: its stack card hands over to its table card.
      const lands = j[`${who}:lands`]!;
      expect(lands, `${who}: the Goblin's journey`).toBeTruthy();
      expect(lands.path, `${who}: stack card, then its table card`).toEqual(["stack", "table"]);
      expect(lands.gaps, `${who}: lands -- never missing a frame`).toBe(0);
      expect(lands.doubles, `${who}: lands -- never two of it`).toBe(0);
      expect(
        lands.handOver,
        `${who}: lands -- the table card starts where the stack card was (px)`,
      ).toBeLessThan(12);
      expect(lands.weakest, `${who}: lands -- solid all the way`).toBeGreaterThan(0.95);
      expect(lands.landedFirst, `${who}: lands -- from its landed stack card`).toBe(true);
      if (motion) expect(lands.moving, `${who}: lands -- seen travelling`).toBeGreaterThan(8);
      // 2. Resolved: the same card into the graveyard.
      const resolved = j[`${who}:resolved`]!;
      expect(resolved, `${who}: the Shock's journey`).toBeTruthy();
      expect(resolved.gaps, `${who}: resolved -- never missing a frame`).toBe(0);
      expect(resolved.doubles, `${who}: resolved -- never two of it`).toBe(0);
      expect(resolved.handOver, `${who}: resolved -- no swap at the hand-over (px)`).toBeLessThan(
        12,
      );
      expect(resolved.weakest, `${who}: resolved -- solid all the way`).toBeGreaterThan(0.95);
      expect(resolved.landedFirst, `${who}: resolved -- from its landed stack card`).toBe(true);
      if (motion) expect(resolved.moving, `${who}: resolved -- seen travelling`).toBeGreaterThan(8);
      expect(
        resolved.arrival!,
        `${who}: resolved -- ends on the host's graveyard (px)`,
      ).toBeLessThan(40);
      // 3. Countered: grey, seen into the graveyard.
      const countered = j[`${who}:countered`]!;
      expect(countered, `${who}: the countered Goblin's journey`).toBeTruthy();
      expect(countered.gaps, `${who}: countered -- never missing a frame`).toBe(0);
      expect(countered.doubles, `${who}: countered -- never two of it`).toBe(0);
      expect(countered.handOver, `${who}: countered -- no swap (px)`).toBeLessThan(12);
      expect(countered.weakest, `${who}: countered -- seen all the way in (ash)`).toBeGreaterThan(
        0.7,
      );
      if (motion)
        expect(countered.moving, `${who}: countered -- seen travelling`).toBeGreaterThan(8);
      expect(
        countered.arrival!,
        `${who}: countered -- ends on the host's graveyard (px)`,
      ).toBeLessThan(40);
    }
    // 4. The ability paid like a spell, on the host's page.
    const paid = j["host:ability"]!;
    expect(paid, "the Equip's journey").toBeTruthy();
    expect(paid.path, "its paying card, then its stack card").toEqual(["paying", "stack"]);
    expect(paid.gaps, "ability -- never missing a frame").toBe(0);
    expect(paid.doubles, "ability -- never two of it").toBe(0);
    expect(paid.handOver, "ability -- the stack card rises from the paying card (px)").toBeLessThan(
      40,
    );
    expect(paid.weakest, "ability -- solid all the way").toBeGreaterThan(0.95);
    if (!stripped) expect(paid.moving, "ability -- seen rising onto the stack").toBeGreaterThan(8);
    expect(st.payingSeen, "the paying card was seen").toBeTruthy();
    expect(st.payingSeen!.stackScale).toContain("scale(2.25)");
    expect(j["guest:ability"], "the guest sees the Equip on the stack").toBeTruthy();
    // The ability's card and its pips never under spec 0181's plaque.
    expect(st.plaqueOverlaps, "frames where the plaque covers the paying card or its pips").toEqual(
      [],
    );
    // Spec 0181b -- the plaque and the act button never disagree; the ring stays on its card.
    expect(st.disagree, "frames: button says nobody can respond, plaque says someone may").toEqual(
      [],
    );
    expect(st.ringOut, "frames where the resting ring runs past its stack card").toEqual([]);
    // Spec 0181c -- the Equip's dotted thread from Bonesplitter goes round the plaque.
    expect(st.threadWithPlaque, "frames with the thread and the plaque both drawn").toBeGreaterThan(
      10,
    );
    expect(st.threadCross, "frames where the source thread crosses the plaque").toEqual([]);
  } finally {
    console.log(`0184 game: ${JSON.stringify({ ...st, journeys: undefined })}`);
    console.log(`0184 journeys: ${JSON.stringify(st.journeys)}`);
    await host.screenshot({ path: join(SHOTS, "0184-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0184-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
