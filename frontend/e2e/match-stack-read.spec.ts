// The readable pile and its plaque, in a real game -- spec 0181 (F-0181-F),
// Phase 12 Standard 5 items 5 and 6, AGENTS TEST-012.
//
// Dealt (spec 0098): each seat holds two Mountains, Islands, two Shocks and
// Counterspell. Once both have two Mountains and two Islands on the table, in
// the host's main phase, four spells pile up from both players, every click
// real:
//   1. the host's Shock at the guest;
//   2. the guest's Shock at the host;
//   3. the host's Counterspell at the guest's Shock;
//   4. the guest's Counterspell at the host's Counterspell.
// Nobody presses a catch-all pass during the exchange: each caster passes
// only once its card has landed, and the next one answers.
//
// With all four landed, on both pages:
// - every item is drawn, numbered 1-4, the other player's with the magenta
//   edge and yours with the gold one (Decision 46's side answer);
// - each strip says whose it is and what it aims at (E3 A);
// - no item draws an arrow or a stud (spec 0190, Decision 62; was E3 A's
//   arrows): the front item's target -- the other Counterspell -- wears the
//   pointer above it, gold on the page of the one whose Counterspell it is,
//   magenta on the other (F-0190-G);
// - the plaque under the stack: "Next: <whose> Counterspell, at <whose>
//   Counterspell", then whose move it is: "Your turn to respond" with a white
//   ring on the mover's page, "<name> may respond" on the other (E4 a);
// - the stack is one size on both pages (spec 0179).
// Screenshots of both seats go to PROXIC_SHOTS (0181-pile-*.png), at two
// moments: the guest to move (its own countdown), then the host to move.
//
// The deck is protocol/fixtures/stack-hand-off-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/stack-hand-off-deck.zip" protocol/fixtures/stack-hand-off-deck
import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  boardCards,
  cardCount,
  clearEverything,
  clickNow,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
  watchGame,
} from "./match-helpers";

test.describe.configure({ timeout: 900_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "stack-hand-off-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";

const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });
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
/** Nothing on its way: no casting card, every stack card landed and solid. */
const settled = async (page: Page) =>
  (await page.locator(".gs-cast").count()) === 0 &&
  (await page
    .locator(".bf-stack-slot")
    .evaluateAll((els) => els.every((e) => Number(getComputedStyle(e).opacity) > 0.99)));

/** What a page shows of the pile: each item's words, edges, studs, beams, pointers, the plaque. */
type Pile = {
  items: {
    id: string;
    order: string;
    mine: boolean;
    theirs: boolean;
    outline: string;
    aim: string;
    w: number;
  }[];
  studs: number;
  /** Every stack beam's source (none since spec 0190). */
  beams: string[];
  /** Spec 0190 -- each target pointer: the card it is on, its colour, its arrow above the card. */
  pointers: { on: string; tone: string; above: boolean; arrowColour: string }[];
  next: string;
  move: string | null;
  ring: boolean;
  plaqueBg: string;
  /** Spec 0181b: the plaque's text size, its frame's bottom against where arrows keep clear to. */
  plaqueFont: string;
  plaqueBottom: number;
  keepBottom: number;
  /** Arrow points (their centre lines) inside the plaque's frame. */
  inPlaque: number;
  /** Stack numbers whose centre or corners show something else on top. */
  hiddenNumbers: string[];
};
const pileOf = (page: Page): Promise<Pile> =>
  page.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('button[data-zone="stack"]')].map(
      (b) => {
        const slot = b.closest<HTMLElement>(".bf-stack-slot")!;
        const id = b.dataset["objectId"] ?? "";
        return {
          id,
          order: b.dataset["order"] ?? "",
          mine: b.classList.contains("bf-stack-mine"),
          theirs: b.classList.contains("bf-stack-theirs"),
          outline: getComputedStyle(b).outlineColor,
          aim: slot.querySelector(`[data-stack-aim="${id}"]`)?.textContent ?? "",
          w: b.getBoundingClientRect().width,
        };
      },
    );
    const beams = [...document.querySelectorAll('[data-line="target"]')].map(
      (l) => l.getAttribute("data-from") ?? "",
    );
    const pointers = [...document.querySelectorAll<HTMLElement>("[data-pointer]")].map((m) => {
      const card = m.parentElement!.querySelector<HTMLElement>("button[data-object-id]");
      const arrow = m.querySelector("[data-pointer-arrow] svg")!;
      const a = arrow.getBoundingClientRect();
      const c = card?.getBoundingClientRect();
      return {
        on: card?.dataset["objectId"] ?? "",
        tone: m.dataset["pointer"] ?? "",
        // Its point a little above the card's top edge (the bob takes it up, never down).
        above: !!c && a.bottom <= c.top + 1 && a.bottom >= c.top - 30,
        arrowColour: getComputedStyle(arrow).fill,
      };
    });
    const move = document.querySelector(".bf-stack-move");
    // Spec 0181b -- the plaque's whole frame (both lines), kept clear of every arrow.
    const plaque = document.querySelector<HTMLElement>(".bf-stack-caption");
    const lines = [...(plaque?.children ?? [])].map((e) => e.getBoundingClientRect());
    const frame = lines.length
      ? {
          left: Math.min(...lines.map((r) => r.left)),
          right: Math.max(...lines.map((r) => r.right)),
          top: Math.min(...lines.map((r) => r.top)),
          bottom: Math.max(...lines.map((r) => r.bottom)),
        }
      : null;
    // (data-keep-bottom is in the board's own coordinates.)
    const board = (plaque?.offsetParent ?? document.body).getBoundingClientRect();
    let inPlaque = 0;
    for (const path of document.querySelectorAll<SVGPathElement>('[data-line="target"] path')) {
      const m = path.getScreenCTM();
      const total = path.getTotalLength?.() ?? 0;
      if (!m || !frame || total < 40) continue;
      for (let i = 0; i <= 80; i++) {
        const q = path.getPointAtLength((total * i) / 80);
        const x = m.a * q.x + m.c * q.y + m.e;
        const y = m.b * q.x + m.d * q.y + m.f;
        if (x > frame.left + 1 && x < frame.right - 1 && y > frame.top + 1 && y < frame.bottom - 1)
          inPlaque++;
      }
    }
    // Spec 0181b -- every number fully seen: its centre and four inset corners are its own.
    // (Both the number and the target pointer take no clicks; for this look
    // only, the number and the pointer's parts are made hit-testable.)
    const probe = document.createElement("style");
    probe.textContent =
      ".bf-stack-tag, .bf-stack-tag * { pointer-events: auto !important; }" +
      " .bf-tpointer-arrow, .bf-tpointer-arrow * { pointer-events: auto !important; }";
    document.head.append(probe);
    const hiddenNow = () =>
      [...document.querySelectorAll<HTMLElement>(".bf-stack-n")]
        .filter((n) => {
          const r = n.getBoundingClientRect();
          const d = r.width * 0.2;
          return [
            [r.left + r.width / 2, r.top + r.height / 2],
            [r.left + d, r.top + d],
            [r.right - d, r.top + d],
            [r.left + d, r.bottom - d],
            [r.right - d, r.bottom - d],
          ].some(([x, y]) => {
            const top = document.elementFromPoint(x!, y!);
            return !top || !(top === n || n.contains(top));
          });
        })
        .map((n) => n.textContent ?? "");
    const hiddenNumbers = hiddenNow();
    probe.remove();
    return {
      items,
      studs: document.querySelectorAll("[data-stud]").length,
      beams,
      pointers,
      next: document.querySelector(".bf-stack-next")?.textContent ?? "",
      move: move?.textContent ?? null,
      ring: !!move?.querySelector(".bf-stack-move-ring"),
      plaqueBg: getComputedStyle(document.querySelector(".bf-stack-next") ?? document.body)
        .backgroundColor,
      plaqueFont: getComputedStyle(plaque ?? document.body).fontSize,
      plaqueBottom: frame?.bottom ?? 0,
      keepBottom: Number(plaque?.getAttribute("data-keep-bottom") ?? 0) + board.top,
      inPlaque,
      hiddenNumbers,
    };
  });

test("four spells from both players: every strip readable, every arrow drawn, theirs magenta, the plaque says what is next and whose move", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no stack hand-off deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  // The planned exchange: who casts next, and what each cast is.
  type Step = "hostShock" | "guestShock" | "hostCounter" | "guestCounter";
  const st = {
    step: null as Step | null,
    clicked: new Set<Step>(),
    aimed: new Set<Step>(),
    landed: new Set<Step>(),
    names: { host: "", guest: "" },
    guestMove: null as null | { host: Pile; guest: Pile },
    hostMove: null as null | { host: Pile; guest: Pile },
    resolved: false,
  };
  const ORDER: Step[] = ["hostShock", "guestShock", "hostCounter", "guestCounter"];
  const byHost = (s: Step) => s.startsWith("host");
  const spell = (s: Step) => (s.endsWith("Shock") ? /Shock/ : /Counterspell/);
  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    // A second Mountain and Shock each: with an answer still in hand and the
    // mana for it, the game asks each player (a player who can do nothing is
    // passed for by the game, and the plaque then has no one's move to show).
    const hand = ["Mountain", "Island", "Shock", "Island", "Counterspell", "Mountain", "Shock"];
    await startAMatch(host, guest, deck, {
      deal: {
        host: { hand, top: of("Island", 10) },
        guest: { hand, top: of("Island", 10) },
      },
    });
    const nameOf = async (page: Page) =>
      ((await page.locator(".gs-seat-viewer .gs-seat-name").first().textContent()) ?? "").trim();
    st.names = { host: await nameOf(host), guest: await nameOf(guest) };

    const deadline = Date.now() + 800_000;
    const watch = watchGame([host, guest], () => ({ ...st, step: st.step }));
    while (!st.resolved && Date.now() < deadline) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;
        const step = st.step;

        // --- targets, real clicks: a Shock at the other player, a Counterspell at the top spell.
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        if (step && byHost(step) === isHost && (await targeting.count()) > 0) {
          const pick = step.endsWith("Shock")
            ? page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]')
            : page.locator('button[data-zone="stack"][data-choosable="true"][data-order="1"]');
          if (!st.aimed.has(step) && (await pick.count()) > 0) {
            if (await realClick(page, pick.first())) st.aimed.add(step);
          } else await page.waitForTimeout(200);
          continue;
        }

        // --- paying: a Mountain for a Shock, Islands for a Counterspell.
        if ((await panel.locator('[data-kind="applyManaToCost"]').count()) > 0) {
          const name = step?.endsWith("Shock") ? /^Mountain/ : /^Island/;
          const land = page
            .locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            )
            .filter({ hasText: name });
          if ((await land.count()) > 0) {
            await realClickIf(page, land.first(), PAYING);
            continue;
          }
        }

        // --- the exchange: no catch-all pass from here on.
        if (step) {
          const n = ORDER.indexOf(step) + 1;
          const mine = byHost(step) === isHost;
          // Its card landed on both pages: the next caster's turn.
          if (st.aimed.has(step) && !st.landed.has(step)) {
            if (
              (await stackCount(host)) === n &&
              (await stackCount(guest)) === n &&
              (await settled(host)) &&
              (await settled(guest))
            )
              st.landed.add(step);
            else {
              await page.waitForTimeout(150);
              continue;
            }
          }
          if (st.landed.has(step)) {
            const next = ORDER[n];
            if (!next) {
              // The pile, from both seats: the guest to move (its countdown), then the host.
              if (!st.guestMove) {
                // The guest, who cast last, is asked first (its own countdown).
                if (!(await priorityHere(guest))) {
                  await page.waitForTimeout(150);
                  continue;
                }
                await guest.waitForTimeout(400);
                st.guestMove = { host: await pileOf(host), guest: await pileOf(guest) };
                await host.screenshot({ path: join(SHOTS, "0181-pile-guest-to-move-host.png") });
                await guest.screenshot({ path: join(SHOTS, "0181-pile-guest-to-move-guest.png") });
              }
              if (!st.hostMove) {
                if (!isHost && (await priorityHere(guest))) await clickNow(passButton(guest));
                else if (isHost && (await priorityHere(host))) {
                  await host.waitForTimeout(400);
                  st.hostMove = { host: await pileOf(host), guest: await pileOf(guest) };
                  await host.screenshot({ path: join(SHOTS, "0181-pile-host-to-move-host.png") });
                  await guest.screenshot({
                    path: join(SHOTS, "0181-pile-host-to-move-guest.png"),
                  });
                } else await page.waitForTimeout(150);
                continue;
              }
              // Then everyone passes and the pile resolves.
              if ((await stackCount(host)) === 0 && (await stackCount(guest)) === 0) {
                st.resolved = true;
                break;
              }
              if (await priorityHere(page)) await clickNow(passButton(page));
              else await page.waitForTimeout(150);
              continue;
            }
            // The caster passes its own spell (once landed); the next answers.
            if (mine && (await priorityHere(page))) {
              await clickNow(passButton(page));
              continue;
            }
            if (byHost(next) === isHost && (await lit(page, spell(next)).count()) > 0) {
              if (await realClick(page, lit(page, spell(next)).first())) {
                st.clicked.add(next);
                st.step = next;
              }
              continue;
            }
          }
          await page.waitForTimeout(150);
          continue;
        }

        // --- before it: lands, and passing.
        if (await answerCardTray(page)) continue;
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickNow(listed.first());
          else if ((await main.count()) > 0) await clickNow(main.first());
          continue;
        }
        const inMain = /Main/.test(await stepOf(page));
        const empty = (await stackCount(page)) === 0;
        if (inMain && empty) {
          const mountains = await cardCount(onBoard(page, "viewer", /^Mountain/));
          const islands = await cardCount(onBoard(page, "viewer", /^Island/));
          const land = lit(page, mountains === 0 || islands >= 2 ? /Mountain/ : /Island/);
          const ready =
            (await untapped(page, "viewer", /^Mountain/)) >= 2 &&
            (await untapped(page, "viewer", /^Island/)) >= 2;
          if (
            isHost &&
            ready &&
            (await untapped(host, "opponent", /^Mountain/)) >= 2 &&
            (await untapped(host, "opponent", /^Island/)) >= 2 &&
            (await lit(host, /Shock/).count()) > 0
          ) {
            if (await realClick(host, lit(host, /Shock/).first())) {
              st.clicked.add("hostShock");
              st.step = "hostShock";
            }
            continue;
          }
          if (!ready && (await land.count()) > 0) {
            await realClick(page, land.first());
            continue;
          }
        }
        await clickNow(passButton(page));
      }
    }

    // --- what both seats saw.
    expect(st.guestMove, "the four spells piled up and were read").not.toBeNull();
    expect(st.hostMove, "the host got the move on the pile").not.toBeNull();
    const seats = [
      ["host", st.names.host, st.names.guest],
      ["guest", st.names.guest, st.names.host],
    ] as const;
    for (const [moment, piles] of [
      ["guest to move", st.guestMove!],
      ["host to move", st.hostMove!],
    ] as const) {
      for (const [seat, , them] of seats) {
        const p = piles[seat];
        const at = `${moment}, ${seat}'s page`;
        expect(
          p.items.map((i) => i.order),
          `${at}: four items, numbered`,
        ).toEqual(["1", "2", "3", "4"]);
        // Front first: the guest's Counterspell, the host's Counterspell, the guest's Shock, the host's Shock.
        // The guest's are items 1 and 3 (front first), the host's 2 and 4.
        p.items.forEach((item, i) => {
          const guests = i % 2 === 0;
          expect(item.mine, `${at}: item ${i + 1} gold if yours`).toBe(
            guests === (seat === "guest"),
          );
          expect(item.theirs, `${at}: item ${i + 1} magenta if theirs`).toBe(!item.mine);
          if (item.theirs)
            expect(item.outline, `${at}: item ${i + 1}'s magenta edge`).toBe("rgb(255, 79, 179)");
        });
        // Each strip's words: whose, and at what.
        expect(
          p.items.map((i) => i.aim),
          `${at}: the strips' words`,
        ).toEqual(
          seat === "host"
            ? [
                `${them}'s → your Counterspell`,
                `yours → ${them}'s Shock`,
                `${them}'s → you`,
                `yours → ${them}`,
              ]
            : [
                `yours → ${them}'s Counterspell`,
                `${them}'s → your Shock`,
                `yours → ${them}`,
                `${them}'s → you`,
              ],
        );
        // Spec 0190 (F-0190-G): no arrow and no stud; the front's target (item
        // 2, the other Counterspell) wears the pointer above it -- gold on the
        // page whose Counterspell is in front (the guest's), magenta on the other.
        expect(p.beams, `${at}: no stack beam`).toEqual([]);
        expect(p.studs, `${at}: no stud`).toBe(0);
        expect(
          p.pointers.map((m) => [m.on, m.tone]),
          `${at}: one pointer, on the front's target`,
        ).toEqual([[p.items[1]!.id, seat === "guest" ? "mine" : "theirs"]]);
        expect(p.pointers[0]!.above, `${at}: the arrow above the stack card`).toBe(true);
        expect(p.pointers[0]!.arrowColour, `${at}: its colour, the stack edge's`).toBe(
          seat === "guest" ? "rgb(224, 164, 74)" : "rgb(255, 79, 179)",
        );
        // The plaque.
        expect(p.next, `${at}: the plaque's first line`).toBe(
          seat === "guest"
            ? `Next: your Counterspell, at ${them}'s Counterspell`
            : `Next: ${them}'s Counterspell, at your Counterspell`,
        );
        const moverIsMe = (moment === "guest to move") === (seat === "guest");
        if (moverIsMe) {
          expect(p.move, `${at}: your move`).toMatch(/^Your turn to respond( · \d)?$/);
          if (seat === "guest")
            expect(p.ring, `${at}: the white ring with its own spell's countdown`).toBe(true);
        } else {
          expect(p.move, `${at}: their move`).toBe(`${them} may respond`);
          expect(p.ring, `${at}: no ring on their move`).toBe(false);
        }
        expect(p.plaqueBg, `${at}: the plaque in the window green`).toBe("rgb(18, 26, 23)");
        // Spec 0181b (F-0181b-C) -- readable, all of it clear of arrows; every number seen.
        expect(p.plaqueFont, `${at}: the plaque at the body size`).toBe("16px");
        expect(
          p.plaqueBottom,
          `${at}: the plaque's frame inside its kept-clear box`,
        ).toBeLessThanOrEqual(p.keepBottom + 1);
        expect(p.inPlaque, `${at}: arrow points inside the plaque's frame`).toBe(0);
        expect(p.hiddenNumbers, `${at}: stack numbers half hidden`).toEqual([]);
        // One size: every item the same width, and the same on both pages.
        expect(new Set(p.items.map((i) => Math.round(i.w))).size, `${at}: one size`).toBe(1);
      }
      expect(Math.round(piles.host.items[0]!.w), `${moment}: the same size on both pages`).toBe(
        Math.round(piles.guest.items[0]!.w),
      );
    }
    expect(st.resolved, "the pile resolved").toBe(true);
  } finally {
    console.log(
      `0181 game: ${JSON.stringify({ ...st, clicked: [...st.clicked], aimed: [...st.aimed], landed: [...st.landed] })}`,
    );
    await host.screenshot({ path: join(SHOTS, "0181-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "0181-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
