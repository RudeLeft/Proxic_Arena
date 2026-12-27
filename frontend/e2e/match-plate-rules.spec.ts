// Spec 0252 (Phase 12 Decisions 117 and 118) -- what the player plate did not
// say, in a real game on the real server, played by real clicks (TEST-003),
// read on both players' pages: each rule on a player is a row once its card
// makes it true, with a note naming the card, and the row goes when the rule
// does; "Extra combat next" under the turn bar; the fuller "this turn" list;
// and a Curse's light, once, on the cursed player's plate.
//
// Dealt (spec 0098): the host's lands and Spirit of the Labyrinth on the
// battlefield, its cards in the order below; the guest holds lands only.

import { expect, test, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  pointAt,
  realClick,
  realClickIf,
  sharedDeck,
  startAMatch,
  TARGETING,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { deckZip, lit, priorityHere, resolveNow, stackCount, stepOf } from "./game-kit";

const pkg = deckZip("plate-rules-deck.zip");
const SHOTS = join(process.env.PROXIC_SHOTS ?? "test-results/seen", "0252");

const CHOOSING = `${TARGETING}, .gs-life.gs-choosable`;

type Seat = "host" | "guest";
/** What a card does: the row it makes and on whose plates, with its note's first words there. */
interface Play {
  card: string;
  /** Whom or what it targets. */
  at?: "host" | "guest" | RegExp;
  row?: string;
  on?: Seat[];
  name?: string;
  /** The row it ends. */
  ends?: string;
  how?: string;
}
const PLAYS: Play[] = [
  {
    card: "Curse of Opulence",
    at: "guest",
    row: "curse",
    on: ["guest"],
    name: "Curse of Opulence",
  },
  {
    card: "Moment of Silence",
    at: "host",
    row: "skipStep",
    on: ["host"],
    name: "Skips next combat",
    how: ", until end of turn",
  },
  {
    card: "Safe Passage",
    row: "preventAll",
    on: ["host"],
    name: "Prevent all damage",
    how: ", until end of turn",
  },
  {
    card: "Skullcrack",
    at: "guest",
    row: "cantGainLife",
    on: ["host", "guest"],
    name: "Can't gain life",
    how: ", until end of turn",
  },
  {
    card: "Silence",
    row: "cantCast",
    on: ["guest"],
    name: "Can't cast spells",
    how: ", until end of turn",
  },
  { card: "Disenchant", at: /Spirit of the Labyrinth/, ends: "drawLimit" },
  {
    card: "Solfatara",
    at: "guest",
    row: "cantPlayLands",
    on: ["guest"],
    name: "Can't play lands",
    how: ", until end of turn",
  },
  {
    card: "Cursed Rack",
    at: "guest",
    row: "handLimit",
    on: ["guest"],
    name: "Smaller hand limit4",
    how: ", while it stays",
  },
  { card: "Disenchant", at: /Cursed Rack/, ends: "handLimit" },
  {
    card: "High Noon",
    row: "castLimit",
    on: ["host", "guest"],
    name: "One spell a turn",
    how: ", while it stays",
  },
  { card: "Disenchant", at: /High Noon/, ends: "castLimit" },
  { card: "Relentless Assault", row: "extraCombat" },
  { card: "Eater of Days", row: "skipTurn", on: ["host"], name: "Skips next turn2" },
  { card: "Final Fortune", row: "extraTurn", on: ["host"], name: "Extra turn next1" },
];
/** Spirit of the Labyrinth is there from the start. */
const START: Play = {
  card: "Spirit of the Labyrinth",
  row: "drawLimit",
  on: ["host", "guest"],
  name: "One draw a turn",
  how: ", while it stays",
};

/** Its own movement done (a row gliding to its place, a list coming in). */
const atRest = (el: Locator) =>
  el.evaluate((e) => Promise.allSettled(e.getAnimations().map((a) => a.finished)).then(() => {}));

test("the rules on a player, the extra combat, the turn in words and a Curse's light", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no plate-rules deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const pages = [
    ["host", host],
    ["guest", guest],
  ] as const;
  /** [seat]'s plate as [page]'s player sees it. */
  const plateOf = (page: Page, seat: Seat) =>
    page.locator((page === host) === (seat === "host") ? ".gs-seat-viewer" : ".gs-seat-opponent");
  const row = (page: Page, seat: Seat, kind: string) =>
    plateOf(page, seat).locator(`button.gs-mark[data-mark="${kind}"]`);
  const seatShot = (page: Page, name: string) =>
    page.screenshot({ path: join(SHOTS, `${name}-${page === host ? "host" : "guest"}.png`) });
  const away = (page: Page) => page.mouse.move(400, 500, { steps: 3 });

  /** Whether [play]'s row (or the extra combat's words) is on both pages. */
  const showing = async (play: Play) => {
    for (const [, page] of pages) {
      const rows =
        play.row === "extraCombat"
          ? [page.locator(".gs-ladder-foot").filter({ hasText: "Extra combat next" })]
          : play.on!.map((seat) => row(page, seat, play.row!));
      for (const r of rows) if ((await r.count()) === 0) return false;
    }
    return true;
  };
  /** Whether nothing of [play]'s row is left on either page. */
  const goneFrom = async (play: Play) => {
    for (const [, page] of pages)
      for (const at of play.row === "extraCombat"
        ? [page.locator(".gs-more-combats")]
        : (["host", "guest"] as const).map((seat) => row(page, seat, play.row!)))
        if ((await at.count()) > 0) return false;
    return true;
  };
  /** Each page's row and note for [play], its picture taken. */
  const read = async (play: Play) => {
    if (play.row === "extraCombat") {
      await Promise.all([seatShot(host, "extraCombat"), seatShot(guest, "extraCombat")]);
      return;
    }
    for (const [, page] of pages)
      for (const seat of play.on!) {
        const at = row(page, seat, play.row!);
        expect(await at.textContent(), `${play.card}: the row on the ${seat}'s plate`).toBe(
          play.name,
        );
        await atRest(plateOf(page, seat).locator(".gs-marks"));
        await atRest(at);
        await pointAt(page, at);
        const note = page.locator(`.gs-popouts .gs-player-note[data-player-note="${play.row}"]`);
        await expect(note).toContainText(
          play.row === "curse" ? "Curse of Opulence" : `From ${play.card}${play.how ?? ""}.`,
        );
        await seatShot(page, `${play.row}-${seat}s-plate`);
        await away(page);
      }
  };

  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    const cards = PLAYS.map((p) => p.card);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          // A land it never plays: with nothing to play, its turn would be passed for it.
          hand: [...cards.slice(0, 6), "Plains"],
          top: cards.slice(6),
          battlefield: [
            ...of("Plateau", 4),
            ...of("Mountain", 5),
            ...of("Plains", 5),
            "Spirit of the Labyrinth",
          ],
        },
        guest: { hand: of("Plains", 7), top: of("Plains", 10) },
      },
    });

    const st = {
      played: 0,
      seen: [] as string[],
      gone: [] as string[],
      light: [] as string[],
      turn: null as null | Record<Seat, string[]>,
      first: false,
    };
    const lights: Promise<void>[] = [];
    const all = [START, ...PLAYS].filter((p) => p.row);
    const watch = driveGame([host, guest], { budgetMs: 240_000, stepMs: 120_000, seen: () => st });

    while (st.gone.length < all.length - 1 && watch.running()) {
      await watch.check();

      for (const play of all) {
        const kind = play.row!;
        const due = play === START || PLAYS.indexOf(play) < st.played;
        if (due && !st.seen.includes(kind) && (await showing(play))) {
          await read(play);
          st.seen.push(kind);
        } else if (
          kind !== "curse" && // it stays
          st.seen.includes(kind) &&
          !st.gone.includes(kind) &&
          (await goneFrom(play))
        )
          st.gone.push(kind);
      }
      // The host's turn in words, once it has cast its first six.
      if (!st.turn && st.gone.includes("drawLimit")) {
        const lists = {} as Record<Seat, string[]>;
        for (const [who, page] of pages) {
          await plateOf(page, "host").locator(".gs-thisturn").click(); // spec 0254: a button
          const list = page.locator(".gs-thisturn-list");
          await expect(list).toBeVisible();
          await atRest(list);
          lists[who] = await page.locator(".gs-thisturn-row").allTextContents();
          await seatShot(page, "this-turn");
          await page.keyboard.press("Escape");
        }
        st.turn = lists;
        st.first = (await host.locator(".gs-turn-value").first().textContent()) === "1";
      }

      for (const [who, page] of pages) {
        const panel = matchPanel(page);
        if (await discardIfAsked(page)) continue;
        if ((await panel.locator(PAYING).count()) > 0) {
          const lands = '.bf-cards button[data-choosable="true"][data-controller="viewer"]';
          const basic = page.locator(lands, { hasText: /^(Mountain|Plains)/ });
          const any = page.locator(lands);
          const pay = (await basic.count()) > 0 ? basic : any;
          if ((await pay.count()) > 0) await realClickIf(page, pay.first(), PAYING);
          continue;
        }
        // A target, or the opponent Cursed Rack names: their life shield.
        if (who === "host" && (await page.locator(CHOOSING).count()) > 0) {
          const { at } = PLAYS[st.played - 1]!;
          const target =
            at instanceof RegExp
              ? page.locator('.bf-cards button[data-choosable="true"]', { hasText: at })
              : plateOf(page, at!).locator(".gs-life.gs-choosable");
          if ((await target.count()) > 0) await realClick(page, target.first());
          continue;
        }
        if (await answerCardTray(page)) continue;
        if ((await panel.locator("button.gs-act-combat").count()) > 0) {
          await passCombat(page);
          continue;
        }
        // Its spell is resolved at once; its turn then waits for that row to be read, or gone.
        const last = PLAYS[st.played - 1];
        const waits =
          who === "host" &&
          ((last?.row && !st.seen.includes(last.row)) ||
            (last?.ends && !st.gone.includes(last.ends)));
        if (!(await priorityHere(page))) {
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await listed.count()) > 0) await clickUnlessCombat(listed);
          else if ((await main.count()) > 0) await clickUnlessCombat(main);
          else if (!waits && (await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }
        // The host's next card, once the last one's row has been seen (or is gone).
        const next = PLAYS[st.played];
        if (
          who === "host" &&
          next &&
          st.seen.includes("drawLimit") &&
          (!last?.row || st.seen.includes(last.row)) &&
          (!last?.ends || st.gone.includes(last.ends)) &&
          /Main 1/.test(await stepOf(page)) &&
          (await stackCount(page)) === 0
        ) {
          const card = lit(page, new RegExp(next.card));
          if ((await card.count()) > 0) {
            if (await realClick(page, card.first())) {
              st.played += 1;
              if (next.row === "curse")
                for (const [seat, p] of pages)
                  lights.push(
                    plateOf(p, "guest")
                      .locator(".gs-curse-light")
                      .waitFor({ state: "attached", timeout: 30_000 })
                      .then(() => seatShot(p, "curse-light"))
                      .then(() => void st.light.push(seat)),
                  );
            }
            continue;
          }
        }
        if (waits) {
          await resolveNow(page);
          continue;
        }
        await clickNow(passButton(page));
      }
    }
    await Promise.all(lights);

    console.log(`0252 game: ${JSON.stringify(st)}`);
    expect(st.light.sort(), "the Curse's light ran on both pages").toEqual(["guest", "host"]);
    for (const [, page] of pages) await expect(page.locator(".gs-curse-light")).toHaveCount(0);
    expect([...st.seen].sort()).toEqual(all.map((p) => p.row!).sort());
    expect([...st.gone, "curse"].sort()).toEqual(all.map((p) => p.row!).sort());
    const turn = [
      "Spells cast6",
      `Cards drawn${st.first ? 0 : 1}`, // none on the game's first turn
      "Land playedNo",
      "Life gained0",
      "Life lost0",
      "AttackedNo",
      "A permanent leftYes",
      "Crime committedYes",
    ];
    expect(st.turn).toEqual({ host: turn, guest: turn });
  } finally {
    await host.context().close();
    await guest.context().close();
  }
});
