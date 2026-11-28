// Moments no browser game had clicked -- Phase 11 P11-B6, AGENTS TEST-012.
//
// Dealt (spec 0098). The host (Alice) holds the moments; the guest (Bob)
// lands and Grizzly Bears. With REAL clicks (TEST-003) the host:
//
// 1. clicks Smitten Swordmaster in hand and casts its adventure, Curry
//    Favor: the Knight waits in the host's exile, in the fan beside the
//    plate, and a later click on it there casts it (exile -> battlefield);
// 2. clicks Ranger Class in hand (its Wolf comes), and later clicks it on
//    the battlefield for Level 2, paid in part by...
// 3. ...a Treasure: Deadly Dispute is clicked in hand, its cost a Spirit
//    token clicked on the board, and makes the Treasure; the Treasure is
//    clicked to pay Level 2, and leaves the battlefield;
// 4. clicks Lingering Souls in hand, then again in the graveyard's fan for
//    its flashback: it goes to exile as it resolves;
// 5. clicks Palace Jailer: the host is the monarch, and clicks one of the
//    guest's Bears to exile; the guest attacks with its other Bears, the
//    host does not block, and the monarch passes to the guest -- the
//    exiled Bears comes back to the guest's battlefield.
//
// Each moment is checked on both pages (where the card is, whose it is, the
// monarch's line on the right seat), and a still of each is taken on both
// pages at 1920x1080 (PROXIC_SHOTS, default test-results/seen). The deck is
// protocol/fixtures/moments-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/moments-deck.zip" protocol/fixtures/moments-deck

import { test, expect, type Locator, type Page } from "@playwright/test";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  attackWithAll,
  boardCards,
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
  settle,
  sharedDeck,
  startAMatch,
  watchGame,
  SOON,
} from "./match-helpers";

test.describe.configure({ timeout: 1_500_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "moments-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
const SCREEN = { width: 1920, height: 1080 };

/** A hand card the page lights (castable now). */
const lit = (page: Page, name: RegExp) =>
  page
    .locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])')
    .filter({ hasText: name });
/** A card in the fan beside the viewer's plate, from [pile], that the page lights. */
const fanLit = (page: Page, pile: "graveyard" | "exile", name: RegExp) =>
  page
    .locator(
      `.bf-fan-card[data-fan-side="viewer"] button[data-zone="viewer:${pile}"][data-choosable="true"]:not([data-unpayable="true"])`,
    )
    .filter({ hasText: name });
const onBoard = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  boardCards(page, side).filter({ hasText: name });
const choosableOn = (page: Page, side: "viewer" | "opponent", name: RegExp) =>
  onBoard(page, side, name).and(page.locator('[data-choosable="true"]'));
const stepOf = async (page: Page) =>
  (
    (await page
      .locator(".gs-steps")
      .getAttribute("data-step")
      .catch(() => "")) ?? ""
  ).trim();
const stackCount = (page: Page) => page.locator('button[data-zone="stack"]').count();
const onStack = (page: Page, name: RegExp) =>
  page.locator('button[data-zone="stack"]').filter({ hasText: name });
const priorityHere = async (page: Page) =>
  (await matchPanel(page)
    .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
    .count()) > 0;
const paying = (page: Page) => matchPanel(page).locator('[data-kind="applyManaToCost"]');
/** The number on a pile's tile (the live one, not one counting away). */
const pileCount = async (page: Page, side: "viewer" | "opponent", pile: string) =>
  Number(
    (await page
      .locator(`[data-zone-tile="${side}:${pile}"] .gs-zone-n:not(.gs-zone-was)`)
      .first()
      .innerText({ timeout: 2_000 })
      .catch(() => "0")) || "0",
  );
/** Which side's plate wears the monarch's crown (spec 0086 (8)), on this page. */
const monarchSide = async (page: Page): Promise<"viewer" | "opponent" | null> => {
  for (const side of ["viewer", "opponent"] as const) {
    if ((await page.locator(`.gs-seat-${side} [data-holder="monarch"]`).count()) > 0) return side;
  }
  return null;
};

/** Click the first choosable source of [names] (in order) while "Pay the mana" is asked. */
async function payWith(page: Page, names: RegExp[]): Promise<string | null> {
  for (const name of names) {
    const source = page
      .locator(
        '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
      )
      .filter({ hasText: name });
    if ((await source.count()) > 0) {
      const what = (
        (await source
          .first()
          .textContent(SOON)
          .catch(() => null)) ?? ""
      ).slice(0, 30);
      if (await realClickIf(page, source.first(), PAYING)) return what;
    }
  }
  return null;
}

async function shoot(host: Page, guest: Page, name: string) {
  await settle([host, guest], { timeout: 20_000 });
  await host.screenshot({ path: join(SHOTS, `b6-${name}-host.png`) });
  await guest.screenshot({ path: join(SHOTS, `b6-${name}-guest.png`) });
}

/** A window's listed answer whose words match [name], else null. */
const listed = (page: Page, name: RegExp): Locator =>
  matchPanel(page)
    .locator(
      ".gs-question li button:not(:disabled), .gs-win li button:not(:disabled), button.gs-option:not(:disabled):not(.gs-option-unpayable)",
    )
    .filter({ hasText: name });

test("moments never clicked: a cast from exile and from the graveyard, a Treasure, a Class levelled, the monarch passed", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no moments deck package (CI builds it)");
  mkdirSync(SHOTS, { recursive: true });
  const host = await (await browser.newContext({ viewport: SCREEN })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport: SCREEN })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deck = await sharedDeck(host, guest, pkg);
    const of = (name: string, n: number) => Array.from({ length: n }, () => name);
    await startAMatch(host, guest, deck, {
      deal: {
        host: {
          hand: [
            "Swamp",
            "Forest",
            "Plains",
            "Plains",
            "Smitten Swordmaster",
            "Ranger Class",
            "Lingering Souls",
          ],
          top: [
            "Palace Jailer",
            "Swamp",
            "Deadly Dispute",
            "Swamp",
            "Swamp",
            "Forest",
            ...of("Plains", 4),
          ],
        },
        guest: {
          hand: [...of("Forest", 3), ...of("Grizzly Bears", 4)],
          top: [...of("Forest", 5), ...of("Swamp", 3)],
        },
      },
    });

    // The host's lands in the order its plan needs them.
    const LANDS = ["Swamp", "Forest", "Plains", "Plains", "Swamp", "Swamp", "Swamp", "Forest"];
    const st = {
      lands: 0,
      // 1. adventure
      curryClicked: false,
      curryResolved: false,
      knightClicked: false,
      knightCast: false,
      // 2. the Class
      classClicked: false,
      classDown: false,
      levelClicked: false,
      levelChosen: false,
      levelOnStack: false,
      levelPaidWith: [] as string[],
      levelResolved: false,
      // 3. the Treasure
      disputeClicked: false,
      spiritSacrificed: false,
      treasureMade: false,
      treasureClicked: false,
      treasureGone: false,
      // 4. flashback
      soulsClicked: false,
      soulsInGraveyard: false,
      flashbackClicked: false,
      flashbackOnStack: false,
      flashbackDone: false,
      // 5. the monarch
      jailerClicked: false,
      bearExiled: "",
      hostMonarch: false,
      guestAttacked: false,
      monarchPassed: false,
      bearInExile: false,
      bearBack: false,
      bearBackById: false,
    };
    /** What the host is paying for right now, and the sources to click for it, in order. */
    let paying_for = "";
    const PAY: Record<string, RegExp[]> = {
      curry: [/^Swamp/],
      class: [/^Forest/, /^Swamp/],
      souls: [/^Plains/, /^Swamp/, /^Forest/],
      jailer: [/^Plains/, /^Swamp/, /^Forest/],
      dispute: [/^Plains/, /^Swamp/],
      level: [/^Treasure/, /^Forest/],
      knight: [/^Plains/, /^Swamp/, /^Treasure/],
      flashback: [/^Plains/, /^Forest/, /^Swamp/],
    };
    const done = () =>
      st.knightCast && st.levelResolved && st.treasureGone && st.flashbackDone && st.bearBack;
    const deadline = Date.now() + 1_300_000;
    const watch = watchGame([host, guest], () => st);
    const shots = new Set<string>();
    /** Which page has shown which moment's card on the stack (each page on its own clock). */
    const seenOnStack = new Set<string>();
    const once = async (name: string) => {
      if (shots.has(name)) return;
      shots.add(name);
      await shoot(host, guest, name);
    };

    while (!done() && Date.now() < deadline) {
      await watch.check();

      // --- what has happened, read off both pages.
      if (st.curryClicked && !st.curryResolved) {
        if (
          (await host
            .locator('.bf-fan-card[data-fan-side="viewer"] button[data-zone="viewer:exile"]')
            .filter({ hasText: /Smitten Swordmaster/ })
            .count()) > 0
        ) {
          st.curryResolved = true;
          await once("1a-knight-waits-in-exile");
        }
      }
      if (st.knightClicked && !st.knightCast) {
        if (
          (await onBoard(host, "viewer", /^Smitten Swordmaster/).count()) > 0 &&
          (await onBoard(guest, "opponent", /^Smitten Swordmaster/).count()) > 0
        ) {
          st.knightCast = true;
          await once("1b-knight-cast-from-exile");
        }
      }
      if (st.classClicked && !st.classDown) {
        st.classDown =
          (await onBoard(host, "viewer", /^Ranger Class/).count()) > 0 &&
          (await onBoard(host, "viewer", /^Wolf/).count()) > 0;
      }
      if (st.disputeClicked && !st.treasureMade) {
        if (
          (await onBoard(host, "viewer", /^Treasure/).count()) > 0 &&
          (await onBoard(guest, "opponent", /^Treasure/).count()) > 0
        ) {
          st.treasureMade = true;
          await once("3a-treasure-made");
        }
      }
      if (st.treasureClicked && !st.treasureGone) {
        if (
          (await onBoard(host, "viewer", /^Treasure/).count()) === 0 &&
          (await onBoard(guest, "opponent", /^Treasure/).count()) === 0
        ) {
          st.treasureGone = true;
          await once("3b-treasure-spent");
        }
      }
      // Level 2 is an ability of the Class on the stack, on both pages, then resolved.
      if (st.levelChosen && !st.levelOnStack) {
        for (const [page, who] of [
          [host, "host"],
          [guest, "guest"],
        ] as const)
          if ((await onStack(page, /Ranger Class/).count()) > 0) seenOnStack.add(`level-${who}`);
        st.levelOnStack = seenOnStack.has("level-host") && seenOnStack.has("level-guest");
      }
      if (st.levelOnStack && !st.levelResolved && st.treasureGone) {
        if ((await onStack(host, /Ranger Class/).count()) === 0 && (await stackCount(host)) === 0) {
          st.levelResolved = true;
          await once("2-class-level-2");
        }
      }
      if (st.soulsClicked && !st.soulsInGraveyard) {
        st.soulsInGraveyard =
          (await host
            .locator('.bf-fan-card[data-fan-side="viewer"] button[data-zone="viewer:graveyard"]')
            .filter({ hasText: /Lingering Souls/ })
            .count()) > 0;
      }
      // The flashback: Lingering Souls on the stack, on both pages; then gone to exile.
      if (st.flashbackClicked && !st.flashbackOnStack) {
        for (const [page, who] of [
          [host, "host"],
          [guest, "guest"],
        ] as const)
          if ((await onStack(page, /Lingering Souls/).count()) > 0) seenOnStack.add(`souls-${who}`);
        st.flashbackOnStack = seenOnStack.has("souls-host") && seenOnStack.has("souls-guest");
      }
      if (st.flashbackOnStack && !st.flashbackDone) {
        if (
          (await host
            .locator('.bf-fan-card[data-fan-side="viewer"] button[data-zone="viewer:graveyard"]')
            .filter({ hasText: /Lingering Souls/ })
            .count()) === 0 &&
          (await stackCount(host)) === 0 &&
          (await pileCount(host, "viewer", "exile")) >= 1
        ) {
          st.flashbackDone = true;
          await once("4-flashback-done");
        }
      }
      if (st.bearExiled && !st.hostMonarch) {
        if ((await monarchSide(host)) === "viewer" && (await monarchSide(guest)) === "opponent") {
          st.hostMonarch = true;
          await once("5a-host-is-monarch");
        }
      }
      if (st.hostMonarch && !st.monarchPassed) {
        if ((await monarchSide(host)) === "opponent" && (await monarchSide(guest)) === "viewer") {
          st.monarchPassed = true;
        }
      }
      // The Bears Palace Jailer took: in the guest's exile (both pages' tiles say 1), then,
      // once the monarch has passed, back on the guest's battlefield and out of its exile.
      // (A pile of Bears is one button with its lead's id, so the tile is what is read.)
      if (st.bearExiled && !st.bearInExile) {
        st.bearInExile =
          (await pileCount(host, "opponent", "exile")) === 1 &&
          (await pileCount(guest, "viewer", "exile")) === 1;
      }
      if (st.monarchPassed && st.bearInExile && !st.bearBack) {
        const id = st.bearExiled;
        const seen = async (page: Page, side: string) =>
          (await page
            .locator(`.bf-cards button[data-object-id="${id}"][data-controller="${side}"]`)
            .count()) > 0;
        if (
          (await pileCount(host, "opponent", "exile")) === 0 &&
          (await pileCount(guest, "viewer", "exile")) === 0 &&
          ((await seen(host, "opponent")) ||
            (await onBoard(host, "opponent", /^Grizzly Bears/).count()) > 0)
        ) {
          st.bearBack = true;
          st.bearBackById = (await seen(host, "opponent")) && (await seen(guest, "viewer"));
          await once("5b-monarch-passed-bears-back");
        }
      }

      for (const page of [host, guest]) {
        const isHost = page === host;
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // --- Deadly Dispute's cost: a Spirit token, clicked on the board.
        if (
          isHost &&
          st.disputeClicked &&
          (await panel.getByText(/Choose what to sacrifice/).count()) > 0
        ) {
          const spirit = choosableOn(host, "viewer", /^Spirit/);
          if ((await spirit.count()) > 0) {
            await once("3-dispute-sacrifice-asked");
            if (await realClick(host, spirit.first())) st.spiritSacrificed = true;
            continue;
          }
        }

        // --- Palace Jailer's target: one of the guest's Bears, clicked on the board.
        if (isHost && st.jailerClicked && !st.bearExiled) {
          const bear = choosableOn(host, "opponent", /^Grizzly Bears/);
          if ((await bear.count()) > 0) {
            const id =
              (await bear
                .first()
                .getAttribute("data-object-id", SOON)
                .catch(() => null)) ?? "";
            if (await realClick(host, bear.first())) st.bearExiled = id;
            continue;
          }
        }

        // --- Smitten Swordmaster in hand: which half; Curry Favor.
        if (isHost && st.curryClicked && !st.curryResolved) {
          const half = listed(host, /Curry Favor/);
          if ((await half.count()) > 0) {
            await realClick(host, half.first());
            continue;
          }
        }

        // --- Ranger Class clicked: its panel lists Level 2 (and Level 3, not usable yet).
        if (isHost && st.levelClicked && !st.levelChosen) {
          const level = listed(host, /Level 2/);
          if ((await level.count()) > 0) {
            await once("2-class-abilities");
            if (await realClick(host, level.first())) st.levelChosen = true;
            continue;
          }
        }

        // --- a Treasure's colour: green, for Level 2.
        if (isHost && st.treasureClicked) {
          const green = listed(host, /green/i);
          if ((await green.count()) > 0) {
            await realClick(host, green.first());
            continue;
          }
        }

        // --- paying: real clicks on the sources the plan names.
        if ((await paying(page).count()) > 0) {
          if (isHost) {
            const plan = PAY[paying_for] ?? [/^Plains/, /^Swamp/, /^Forest/, /^Treasure/];
            const what = await payWith(host, plan);
            if (what) {
              if (paying_for === "level") st.levelPaidWith.push(what);
              if (/^Treasure/.test(what)) st.treasureClicked = true;
              continue;
            }
          } else {
            const land = page.locator(
              '.bf-cards button[data-choosable="true"][data-controller="viewer"]:not([data-zone$=":hand"])',
            );
            if ((await land.count()) > 0) {
              await realClickIf(page, land.first(), PAYING);
              continue;
            }
          }
        }

        if (await answerCardTray(page)) continue;

        // --- combat: the guest attacks once the host is the monarch; nobody else attacks or blocks.
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          if (!isHost && st.hostMonarch && !st.guestAttacked) {
            if (await attackWithAll(page)) {
              st.guestAttacked = true;
              await clickNow(panel.locator("button.gs-act-combat"));
              continue;
            }
            // One creature able to attack: no "All attack"; click it, then the host's life.
            const bear = choosableOn(page, "viewer", /^Grizzly Bears/);
            if ((await bear.count()) > 0 && (await realClick(page, bear.first()))) {
              const life = page.locator('.gs-seat-opponent .gs-life[data-choosable="true"]');
              await expect(life, "the host can be pointed at").toBeVisible({ timeout: 5_000 });
              await realClick(page, life);
              await expect(panel.locator("button.gs-act-combat:not([disabled])")).toContainText(
                "Attack with",
                { timeout: 30_000 },
              );
              st.guestAttacked = true;
              await clickNow(panel.locator("button.gs-act-combat"));
              continue;
            }
          }
          await passCombat(page);
          continue;
        }
        if (!(await priorityHere(page))) {
          const list = panel.locator(".gs-question li button, .gs-win li button");
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          if ((await list.count()) > 0) await clickUnlessCombat(list);
          else if ((await main.count()) > 0) await clickUnlessCombat(main);
          else if ((await passButton(page).count()) > 0) await clickNow(passButton(page));
          continue;
        }

        const main = /Main/.test(await stepOf(page));
        const empty = (await stackCount(page)) === 0;
        if (main && empty) {
          // A land, the one the plan needs next (else any).
          const next = isHost ? LANDS[Math.min(st.lands, LANDS.length - 1)] : "Forest";
          const land = (await lit(page, new RegExp(`^${next}`)).count())
            ? lit(page, new RegExp(`^${next}`))
            : lit(page, /^(Plains|Swamp|Forest)/);
          if ((await land.count()) > 0) {
            if (await realClick(page, land.first())) if (isHost) st.lands += 1;
            continue;
          }
          if (!isHost) {
            const bears = lit(page, /^Grizzly Bears/);
            if ((await bears.count()) > 0) {
              await realClick(page, bears.first());
              continue;
            }
          }
          if (isHost) {
            const go = async (target: Locator, what: string, flag: keyof typeof st) => {
              if ((await target.count()) === 0) return false;
              paying_for = what;
              if (await realClick(host, target.first())) (st[flag] as boolean) = true;
              return true;
            };
            // In the plan's order: each when the board allows it.
            if (
              !st.curryClicked &&
              (await go(lit(host, /^Smitten Swordmaster/), "curry", "curryClicked"))
            )
              continue;
            if (!st.classClicked && (await go(lit(host, /^Ranger Class/), "class", "classClicked")))
              continue;
            if (
              !st.soulsClicked &&
              st.classDown &&
              (await go(lit(host, /^Lingering Souls/), "souls", "soulsClicked"))
            )
              continue;
            if (
              !st.jailerClicked &&
              st.soulsInGraveyard &&
              (await onBoard(host, "opponent", /^Grizzly Bears/).count()) >= 2 &&
              (await go(lit(host, /^Palace Jailer/), "jailer", "jailerClicked"))
            )
              continue;
            if (st.monarchPassed) {
              if (
                !st.disputeClicked &&
                (await onBoard(host, "viewer", /^Spirit/).count()) > 0 &&
                (await go(lit(host, /^Deadly Dispute/), "dispute", "disputeClicked"))
              )
                continue;
              if (
                !st.levelClicked &&
                st.treasureMade &&
                (await go(choosableOn(host, "viewer", /^Ranger Class/), "level", "levelClicked"))
              )
                continue;
              if (
                !st.knightClicked &&
                st.levelClicked &&
                (await go(fanLit(host, "exile", /Smitten Swordmaster/), "knight", "knightClicked"))
              )
                continue;
              if (
                !st.flashbackClicked &&
                st.knightClicked &&
                (await go(
                  fanLit(host, "graveyard", /Lingering Souls/),
                  "flashback",
                  "flashbackClicked",
                ))
              )
                continue;
            }
          }
        }
        await clickNow(passButton(page));
      }
    }

    console.log(`B6 game: ${JSON.stringify(st)}`);
    expect(st.curryResolved, "Curry Favor cast; the Knight waits in exile, in the host's fan").toBe(
      true,
    );
    expect(
      st.knightCast,
      "the Knight clicked in the exile fan and cast: on both battlefields",
    ).toBe(true);
    expect(st.treasureMade, "Deadly Dispute made a Treasure, on both pages").toBe(true);
    expect(st.spiritSacrificed, "a Spirit token clicked as Deadly Dispute's cost").toBe(true);
    expect(st.treasureClicked, "the Treasure clicked to pay for Level 2").toBe(true);
    expect(st.treasureGone, "the Treasure left the battlefield, on both pages").toBe(true);
    expect(st.levelOnStack, "Level 2 on the stack, on both pages").toBe(true);
    expect(st.levelResolved, "Ranger Class clicked for Level 2, and it resolved").toBe(true);
    expect(st.flashbackOnStack, "Lingering Souls on the stack again, on both pages").toBe(true);
    expect(st.flashbackDone, "Lingering Souls cast again from the graveyard fan, then exiled").toBe(
      true,
    );
    expect(st.hostMonarch, "the host became the monarch (both pages say so)").toBe(true);
    expect(st.monarchPassed, "the monarch passed to the guest (both pages say so)").toBe(true);
    expect(
      st.bearInExile,
      "the Bears Palace Jailer took sat in the guest's exile, both pages",
    ).toBe(true);
    expect(st.bearBack, "the Bears Palace Jailer exiled is back on the guest's battlefield").toBe(
      true,
    );
  } finally {
    await host.screenshot({ path: join(SHOTS, "b6-last-host.png") }).catch(() => undefined);
    await guest.screenshot({ path: join(SHOTS, "b6-last-guest.png") }).catch(() => undefined);
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
