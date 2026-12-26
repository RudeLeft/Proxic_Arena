// Spells: what they chose and what they aim at, in a real game -- spec 0100
// (F-0100-G), AGENTS TEST-012.
//
// 1. The guest casts Arc Lightning, really clicking the host's Gray Ogre and
//    the host's life shield as its targets, and splits it 2 / 1 in the split
//    tray. While the guest chooses, the Ogre it has chosen wears the gold
//    target pointer on the guest's page (spec 0190, Decision 62). The host
//    REALLY points at the stack card (the mouse moves onto it): on the host's
//    page no beam is drawn; the Ogre and the host's life shield wear the
//    red pointer, the guest's colour (item 7, spec 0190), a 2 beside the
//    Ogre's and a 1 beside the shield's (item 4), and the Ogre -- its target
//    -- lifts (item 9).
// 2. The host casts Lightning Bolt at the guest's Ogre; the guest REALLY
//    clicks Spellskite to take it, and chooses its target from "List
//    choices": one button names the Bolt, "Lightning Bolt on the stack"
//    (spec 0116, F-0116-C), and the guest really clicks it. (The board
//    click of a spell on the stack sends the same answer, target:stack:,
//    and is covered by the page's board tests.) On the host's page the
//    Bolt's pointer moves to Spellskite, gold (the host's Bolt; no beam to
//    swing since spec 0190), and the host -- the caster -- gets the report
//    window "... changed your Lightning Bolt's target to Spellskite." (the
//    guest gets none).
// 3. The guest casts Reanimate at the host's Ogre in the host's graveyard:
//    on the host's page the Ogre peeks out of the Graveyard tile wearing the
//    red pointer (item 5, spec 0190).
//
// Dealt (spec 0098), so every moment comes on the first game. The deck is
// protocol/fixtures/spell-choices-deck. CI builds it; locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/spell-choices-deck.zip" protocol/fixtures/spell-choices-deck

import { test, expect, type Locator, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  boardCards,
  cardCount,
  cardNameOf,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  dealByClicking,
  dealOffer,
  discardIfAsked,
  everyChoice,
  matchPanel,
  passButton,
  passCombat,
  PAYING,
  realClick,
  sharedDeck,
  stackCard,
  startAMatch,
  TARGETING,
} from "./match-helpers";
import { driveGame } from "./game-driver";

test.describe.configure({ timeout: 1_200_000 });

const pkg = join(process.cwd(), "..", "Test Deck", "spell-choices-deck.zip");
const SHOTS = process.env.PROXIC_SHOTS ?? "test-results/seen";
/**
 * Step 1's split tray: read and answered at the top of the loop, never by a
 * catch-all below (it can open between that look and theirs, and its main
 * button is its Done).
 */
const SPLIT = '.gs-win[data-kind="divideAsYouChoose"]:has(.gs-deal-left)';

/**
 * On every frame from now: each target pointer drawn (the card it is on, its
 * name and its colour; the first frame each is seen) and each report said.
 * Spec 0190 (Decision 62): the pointer took the place of the beam.
 */
async function recorder(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __aims: { on: string; name: string; tone: string; f: number }[];
      __said: string[];
    };
    w.__aims = [];
    w.__said = [];
    let frame = 0;
    const tick = () => {
      frame += 1;
      for (const m of document.querySelectorAll<HTMLElement>(".bf-cards [data-pointer]")) {
        const card = m.parentElement?.querySelector<HTMLElement>("button[data-object-id]");
        const on = card?.dataset.objectId ?? "";
        const tone = m.dataset.pointer ?? "";
        if (!w.__aims.some((a) => a.on === on && a.tone === tone))
          w.__aims.push({
            on,
            name: card?.querySelector(".bf-name")?.textContent?.trim() ?? "",
            tone,
            f: frame,
          });
      }
      for (const r of document.querySelectorAll(".gs-reveal")) {
        const text = (r.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!w.__said.includes(text)) w.__said.push(text);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
const aimsOf = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __aims: { on: string; name: string; tone: string; f: number }[] })
        .__aims,
  );
const saidOf = (page: Page) =>
  page.evaluate(() => (window as unknown as { __said: string[] }).__said);

// hitPoint and realClick: match-helpers.ts (spec 0104 moved them there).

/** The stack card whose words start so, on this page. */
const onStack = (page: Page, name: string) =>
  stackCard(page, name, 'button[data-zone="stack"][data-object-id^="stack:"]');
const idOf = (l: Locator) =>
  l.first().evaluate((el) => el.getAttribute("data-object-id") ?? "", null, { timeout: 2_000 });

test("Arc Lightning's split stands at its red pointers; Spellskite moves the Bolt's pointer and tells its caster; Reanimate aims at a card peeking out of the graveyard", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no spell-choices deck package (CI builds it)");
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deck = await sharedDeck(host, guest, pkg);
    await startAMatch(host, guest, deck, {
      deal: {
        // The host: an Ogre on its third land, a Bolt kept for the guest's.
        // Nothing else to cast: when Spellskite's ability resolves the game
        // passes for the host and the Bolt resolves about a third of a
        // second later (since spec 0190 no board is held for a swing).
        host: {
          hand: [
            "Mountain",
            "Mountain",
            "Gray Ogre",
            "Mountain",
            "Lightning Bolt",
            "Mountain",
            "Swamp",
          ],
          top: ["Mountain", "Mountain", "Mountain", "Mountain", "Mountain", "Mountain"],
        },
        // The guest: Spellskite, an Ogre, then Arc Lightning, then Reanimate.
        guest: {
          hand: [
            "Mountain",
            "Swamp",
            "Spellskite",
            "Mountain",
            "Gray Ogre",
            "Arc Lightning",
            "Reanimate",
          ],
          top: ["Mountain", "Swamp", "Mountain", "Swamp", "Mountain", "Swamp"],
        },
      },
    });
    await recorder(host);
    await recorder(guest);

    // What each moment found.
    let arcCast = false;
    // What each page last set going: the card it clicked to cast (or Spellskite, whose ability it
    // used). The card being cast is only its picture, so its name is what its player chose.
    const castBy = new Map<Page, string>();
    let arc: Record<string, unknown> | null = null;
    let boltCast = false;
    let skiteClicked = false;
    // Step 2's "List choices" buttons that name the Bolt, as the guest saw them (spec 0116).
    let boltButtons: string[] | null = null;
    let swung: Record<string, unknown> | null = null;
    // Spec 0190: the pointer on the Ogre the guest has chosen, on its own page.
    let chosenPointer: string | null = null;
    let reanimateCast = false;
    let reanimate: Record<string, unknown> | null = null;
    let hostOgre = "";
    const watch = driveGame([host, guest], {
      budgetMs: 1_000_000,
      stepMs: 90_000,
      seen: async () => ({
        hostSaid: await saidOf(host).catch(() => []),
        arcCast,
        arc: !!arc,
        boltCast,
        skiteClicked,
        swung: !!swung,
        reanimateCast,
        reanimate: !!reanimate,
      }),
    });

    while (!(arc && swung && reanimate) && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const isHost = page === host;
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        if ((await page.locator(".gs-over").count()) > 0) break;
        if (await discardIfAsked(page)) continue;

        // The host, the caster of the Bolt: its report window (step 2), as
        // the recorder saw it on any frame.
        const told = page.locator(".gs-reveal").filter({ hasText: "Changed your Lightning Bolt" });
        const heard: string | undefined =
          isHost && skiteClicked && !swung
            ? (await saidOf(host)).find((s) => s.includes("Changed your Lightning Bolt"))
            : undefined;
        if (heard) {
          // The Bolt's pointer moves to Spellskite on the board under the
          // window (a moment after Spellskite's ability has glowed and gone).
          await expect
            .poll(
              async () =>
                (await aimsOf(host)).some((a) => /^Spellskite/.test(a.name) && a.tone === "mine"),
              { timeout: 5_000 },
            )
            .toBe(true)
            .catch(() => undefined);
          if ((await told.count()) > 0)
            await host.screenshot({ path: join(SHOTS, "spell-choices-retarget.png") });
          // The pointers seen are read when the game is done (the recorder
          // keeps every frame).
          swung = { said: heard, guestSaid: await saidOf(guest) };
          if ((await told.count()) > 0) await clickNow(told.locator(".gs-reveal-close"));
          continue;
        }
        if ((await page.locator(".gs-reveal-close").count()) > 0) {
          await clickNow(page.locator(".gs-reveal-close"));
          continue;
        }

        // The split (step 1, the guest): 2 to the Ogre, 1 to the host --
        // spec 0177, dealt by REAL clicks on them (an orange gem each).
        const tray = panel.locator(SPLIT).first();
        if ((await tray.count()) > 0) {
          const offer = await dealOffer(page);
          const ogre = offer?.targets.find((t) => !t.id.startsWith("player:"))?.id;
          const life = offer?.targets.find((t) => t.id.startsWith("player:"))?.id;
          if (offer && ogre && life && offer.left === 3)
            await dealByClicking(page, [ogre, ogre, life]);
          else if (offer) await dealByClicking(page);
          continue;
        }
        if (await answerCardTray(page)) continue;
        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }

        // Step 1 -- the host points at the guest's Arc Lightning on the stack.
        const arcOnStack = onStack(page, "Arc Lightning");
        if (isHost && arcCast && !arc && (await arcOnStack.count()) > 0) {
          // Once its card has landed on the stack (the flight there has gone).
          await expect
            .poll(() => page.locator(".gs-cast-leaving").count(), { timeout: 10_000 })
            .toBe(0)
            .catch(() => undefined);
          await page.waitForTimeout(600);
          const box = await arcOnStack.first().boundingBox();
          if (box) {
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
            await page.waitForTimeout(700);
            const id = await idOf(arcOnStack);
            // Spec 0190: both targets wear the pointer, each with its share.
            await expect
              .poll(() => page.locator("[data-pointer] [data-share]").count(), {
                timeout: 10_000,
              })
              .toBe(2)
              .catch(() => undefined);
            const pointers = await page.evaluate(() =>
              [...document.querySelectorAll<HTMLElement>("[data-pointer]")].map((m) => {
                const card = m.parentElement?.querySelector<HTMLElement>("button[data-object-id]");
                const life = m.closest(".gs-life");
                return {
                  on: life
                    ? `life:${life.closest(".gs-seat-viewer") ? "viewer" : "opponent"}`
                    : (card?.dataset.objectId ?? ""),
                  tone: m.dataset.pointer ?? "",
                  share: m.querySelector("[data-share]")?.getAttribute("data-share") ?? null,
                };
              }),
            );
            const ogreTo = pointers.find((m) => m.on.startsWith("card:"))?.on;
            hostOgre = ogreTo ?? "";
            // The pointed-at target lifts on its own render (P11 test sweep,
            // habit 3): waited for before the one read below, which checks it.
            await expect
              .poll(() => page.locator('[data-lifted="true"]').count(), { timeout: 5_000 })
              .toBeGreaterThan(0)
              .catch(() => undefined);
            await host.screenshot({ path: join(SHOTS, "spell-choices-arc-pointed.png") });
            arc = {
              beams: await page.locator(`[data-line="target"][data-from="${id}"]`).count(),
              ogre: ogreTo,
              ogreShare: pointers.find((m) => m.on === ogreTo)?.share ?? null,
              playerShare: pointers.find((m) => m.on === "life:viewer")?.share ?? null,
              onShield: pointers.some((m) => m.on === "life:viewer"),
              tones: [...new Set(pointers.map((m) => m.tone))],
              lifted: await page
                .locator('[data-lifted="true"]')
                .evaluateAll((els) => els.map((e) => e.getAttribute("data-object-id"))),
              faded: await page.locator(".bf-stack-faded").count(),
            };
            await page.mouse.move(0, 0);
          }
          await clickNow(passButton(page));
          continue;
        }

        // Step 3 -- the host sees Reanimate aiming at its Ogre in its graveyard.
        const reOnStack = onStack(page, "Reanimate");
        if (isHost && reanimateCast && !reanimate && (await reOnStack.count()) > 0) {
          await page.waitForTimeout(900);
          const id = await idOf(reOnStack);
          // Spec 0190: no beam; what it aims at is the card peeking out
          // wearing the pointer. Polled, not read once: the other player's
          // spell lands later since spec 0106's pace (CI 2026-11-20 read
          // before it had its target), so wait for the aim itself.
          let to: string | null = null;
          for (let i = 0; i < 40 && !to; i++) {
            to = await page
              .locator("[data-peek-of]")
              .first()
              .getAttribute("data-peek-of", { timeout: 250 })
              .catch(() => null);
            if (!to) await page.waitForTimeout(150);
          }
          // Once it has risen out of the tile (its rise is 450 ms, paced to
          // about 560). Everything is read in one go, before the picture: the
          // spell can resolve at the end of its rest, and a screenshot can
          // stall on CI (CI 2026-11-20 saw the peek gone by the time it was
          // counted).
          // Waited for until the peek has risen and stopped (P11 test sweep,
          // habit 3), not a fixed 700 ms: short enough to read it before the
          // spell resolves, long enough on a slow runner.
          await page
            .waitForFunction(
              (to) => {
                const peek = to ? document.querySelector(`[data-peek-of="${to}"]`) : null;
                return (
                  !!peek &&
                  peek
                    .getAnimations({ subtree: true })
                    .every(
                      (a) =>
                        a.playState !== "running" ||
                        a.effect?.getComputedTiming().iterations === Infinity,
                    )
                );
              },
              to,
              { timeout: 3_000, polling: 50 },
            )
            .catch(() => undefined);
          const seen = await page.evaluate(
            ({ to, id }) => {
              const box = (el: Element | null) => {
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { x: r.x, y: r.y, width: r.width, height: r.height };
              };
              const peeks = to ? [...document.querySelectorAll(`[data-peek-of="${to}"]`)] : [];
              const beams = document.querySelectorAll(`[data-line="target"][data-from="${id}"]`);
              return {
                peek: peeks.length,
                pointer: peeks.flatMap((el) =>
                  [...el.querySelectorAll<HTMLElement>("[data-pointer]")].map(
                    (m) => m.dataset.pointer ?? "",
                  ),
                ),
                peekBox: box(peeks[0] ?? null),
                whose: peeks[0]?.querySelector(".bf-peek-whose")?.textContent ?? null,
                spell: box(document.querySelector(`[data-zone="stack"][data-object-id="${id}"]`)),
                tableCard: box(
                  [
                    ...document.querySelectorAll(
                      '.bf-card[data-zone$=":battlefield"], .bf-card[data-zone^="viewer:"]:not([data-zone="viewer:hand"])',
                    ),
                  ].find((el) => {
                    const r = el.getBoundingClientRect();
                    // An untapped card: a tapped one is tilted, and its box is taller.
                    return (
                      r.height > r.width &&
                      el.getAttribute("data-tapped") !== "true" &&
                      !el.closest("[data-peek-of]")
                    );
                  }) ?? null,
                ),
                beams: beams.length,
              };
            },
            { to, id },
          );
          reanimate = { to, hostOgre, ...seen };
          await host
            .screenshot({ path: join(SHOTS, "spell-choices-reanimate.png") })
            .catch(() => undefined);
          await clickNow(passButton(page));
          continue;
        }

        const cast = page.locator(".gs-cast:not(.gs-cast-leaving)");
        const targeting = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
        const label =
          (await cast.count()) > 0
            ? (await cardNameOf(cast)) || (castBy.get(page) ?? "")
            : (await targeting.count()) > 0
              ? (castBy.get(page) ?? "")
              : "";
        // Choosing targets: Arc Lightning at the host's Ogre, then the host;
        // the Bolt at the guest's Ogre; Spellskite's ability at the Bolt.
        if ((await targeting.count()) > 0 || (await cast.count()) > 0) {
          const theirOgre = page
            .locator('.bf-cards button[data-choosable="true"][data-controller="opponent"]')
            .filter({ hasText: /^Gray Ogre/ });
          const theirLife = panel.locator(".gs-seat-opponent .gs-life.gs-choosable");
          const done = panel.locator("button.gs-targets-done");
          const boltOnStack = page.locator('button[data-zone="stack"][data-choosable="true"]');
          const aiming = (await targeting.count()) > 0;
          if (!aiming) {
            // Paying: tap what the game lets this seat tap, else answer.
            const tap = page
              .locator('.bf-cards button[data-choosable="true"]:not([data-zone="viewer:hand"])')
              .filter({ hasNotText: /^Spellskite/ });
            const listedNow = panel.locator(".gs-win li button, .gs-question li button");
            if ((await tap.count()) > 0) await clickIf(tap, PAYING);
            else if ((await listedNow.count()) > 0)
              await clickUnlessCombat(listedNow, `${TARGETING}, ${SPLIT}`);
            else
              await clickUnlessCombat(
                panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)"),
                `${TARGETING}, ${SPLIT}`,
              );
            continue;
          }
          if (/Arc Lightning/.test(label)) {
            const chosen = await page.locator('[data-chosen-target="true"]').count();
            if (chosen === 0 && (await theirOgre.count()) > 0) await realClick(page, theirOgre);
            else if (chosen === 1 && (await theirLife.count()) > 0) {
              // Spec 0190: the Ogre it has chosen wears the gold pointer.
              chosenPointer = await page
                .locator('.bf-slot:has(button[data-chosen-target="true"]) [data-pointer]')
                .first()
                .getAttribute("data-pointer", { timeout: 2_000 })
                .catch(() => null);
              await realClick(page, theirLife);
            } else if ((await done.count()) > 0) await clickUnlessCombat(done, SPLIT);
            else
              await clickUnlessCombat(
                panel.locator(".gs-win li button, .gs-question li button"),
                SPLIT,
              );
            continue;
          }
          if (/Lightning Bolt/.test(label) && (await theirOgre.count()) > 0) {
            await realClick(page, theirOgre);
            continue;
          }
          // Step 2, Spellskite's target (spec 0116, F-0116-C): from "List
          // choices", not the board. The list has ONE button naming the
          // Bolt, "Lightning Bolt on the stack"; the guest really clicks
          // the first that names it (before 0116 that was a plain
          // "Lightning Bolt", the Bolt's card, which did nothing).
          if (!isHost && skiteClicked && boltButtons === null && (await boltOnStack.count()) > 0) {
            const every = everyChoice(page);
            const named = every.getByRole("button").filter({ hasText: /Lightning Bolt/ });
            if ((await named.count()) > 0) {
              boltButtons = await named.evaluateAll((els) =>
                els.map((el) => ((el as HTMLElement).innerText ?? "").replace(/\s+/g, " ").trim()),
              );
              await page
                .screenshot({ path: join(SHOTS, "spell-choices-list.png") })
                .catch(() => undefined);
              // Spec 0116 (F-0116-C): one button for the Bolt, the spell on the stack.
              expect(boltButtons, "one button names the Bolt: the spell on the stack").toEqual([
                "Lightning Bolt on the stack",
              ]);
              await realClick(page, named.first());
              continue;
            }
            const list = page.getByRole("button", { name: /^List choices/i });
            const open = (await every.count()) > 0;
            if ((await list.count()) > 0 && !open) {
              await realClick(page, list.first());
              continue;
            }
            if (open) {
              // Open, not drawn yet: wait for its buttons, never answer it blind.
              await named
                .first()
                .waitFor({ timeout: 5_000 })
                .catch(() => undefined);
              continue;
            }
          }
          const listed = panel.locator(".gs-win li button, .gs-question li button");
          const choosable = page
            .locator('.bf-cards button[data-choosable="true"]:not([data-zone="viewer:hand"])')
            .filter({ hasNotText: /^Spellskite/ });
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, SPLIT);
          else if ((await done.count()) > 0) await clickUnlessCombat(done, SPLIT);
          else if ((await choosable.count()) > 0) await clickUnlessCombat(choosable, SPLIT);
          else
            await clickUnlessCombat(
              panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)"),
              SPLIT,
            );
          continue;
        }

        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          // Spec 0266 item 7: while a spell is still arriving on the stack the act button waits
          // to offer Resolve, and cards stay choosable because they can be played: nothing is
          // asked, so nothing is clicked (a Bolt was cast over Spellskite there).
          if ((await panel.locator(".gs-win, .gs-question").count()) === 0) continue;
          const main = panel.locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          const listed = panel.locator(".gs-question li button, .gs-win li button");
          // Never Spellskite (its ability costs 2 life): only when step 2 says so.
          const board = page
            .locator('.bf-cards button[data-choosable="true"]')
            .filter({ hasNotText: /^Spellskite/ });
          if ((await listed.count()) > 0) await clickUnlessCombat(listed, SPLIT);
          else if ((await main.count()) > 0) await clickUnlessCombat(main, SPLIT);
          else if ((await board.count()) > 0) await clickUnlessCombat(board, SPLIT);
          else await clickNow(passButton(page));
          continue;
        }

        // Step 2 -- the guest takes the Bolt with Spellskite: a real click on it.
        const boltUp = (await onStack(page, "Lightning Bolt").count()) > 0;
        const skite = page
          .locator('.bf-cards button[data-choosable="true"][data-controller="viewer"]')
          .filter({ hasText: /^Spellskite/ });
        if (!isHost && boltCast && !skiteClicked && boltUp && (await skite.count()) > 0) {
          skiteClicked = await realClick(page, skite);
          if (skiteClicked) castBy.set(page, "Spellskite");
          continue;
        }
        const stackEmpty = (await page.locator('button[data-zone="stack"]').count()) === 0;
        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const mine = boardCards(page, "viewer");
        const theirs = boardCards(page, "opponent");
        const untapped = await cardCount(
          page
            .locator('.bf-cards button[data-controller="viewer"][data-tapped="false"]')
            .filter({ hasText: /^(Mountain|Swamp)/ }),
        );
        let pick: Locator | null = null;
        const inHand = (name: RegExp) => hand.filter({ hasText: name });
        if (stackEmpty) {
          if ((await inHand(/^(Mountain|Swamp)/).count()) > 0) pick = inHand(/^(Mountain|Swamp)/);
          else if (isHost) {
            const ogres = await cardCount(mine.filter({ hasText: /^Gray Ogre/ }));
            const theirOgres = await cardCount(theirs.filter({ hasText: /^Gray Ogre/ }));
            const theirSkite = await cardCount(theirs.filter({ hasText: /^Spellskite/ }));
            if (!arcCast && ogres === 0 && (await inHand(/^Gray Ogre/).count()) > 0) {
              pick = inHand(/^Gray Ogre/);
            } else if (arc && !boltCast && theirOgres > 0 && theirSkite > 0 && untapped >= 1) {
              pick = inHand(/^Lightning Bolt/);
              if ((await pick.count()) > 0) boltCast = true;
              else pick = null;
            }
          } else {
            const skites = await cardCount(mine.filter({ hasText: /^Spellskite/ }));
            const ogres = await cardCount(mine.filter({ hasText: /^Gray Ogre/ }));
            const theirOgres = await cardCount(theirs.filter({ hasText: /^Gray Ogre/ }));
            if (skites === 0 && (await inHand(/^Spellskite/).count()) > 0)
              pick = inHand(/^Spellskite/);
            else if (ogres === 0 && (await inHand(/^Gray Ogre/).count()) > 0)
              pick = inHand(/^Gray Ogre/);
            else if (
              !arcCast &&
              theirOgres > 0 &&
              untapped >= 3 &&
              (await inHand(/^Arc Lightning/).count()) > 0
            ) {
              pick = inHand(/^Arc Lightning/);
              arcCast = true;
            } else if (
              swung &&
              !reanimateCast &&
              theirOgres === 0 &&
              (await inHand(/^Reanimate/).count()) > 0
            ) {
              pick = inHand(/^Reanimate/);
              reanimateCast = true;
            }
          }
        }
        if (pick && (await pick.count()) > 0) {
          // Its name, as written on it in the hand.
          const name = await pick
            .first()
            .evaluate((card) => card.querySelector(".bf-name")?.textContent?.trim() ?? "", null, {
              timeout: 2_000,
            })
            .catch(() => "");
          if (await realClick(page, pick)) castBy.set(page, name);
        } else await clickNow(passButton(page));
      }
    }

    if (swung) swung["aims"] = await aimsOf(host);
    console.log(`step 1 (Arc Lightning, the host's page): ${JSON.stringify(arc)}`);
    console.log(`step 2 (Spellskite, the host's page): ${JSON.stringify(swung)}`);
    console.log(`step 3 (Reanimate, the host's page): ${JSON.stringify(reanimate)}`);
    expect(arc, "the host pointed at the guest's Arc Lightning").not.toBeNull();
    // Spec 0190: the guest's chosen Ogre wore the gold pointer while it chose.
    expect(chosenPointer, "the chosen Ogre wears the gold pointer").toBe("mine");
    // Spec 0190: no beam; the pointer on the Ogre and above the host's shield.
    expect(arc!["beams"], "no beam from the stack card").toBe(0);
    expect(arc!["onShield"], "the pointer above the host's life shield").toBe(true);
    // Item 4: a 2 beside the Ogre's pointer, a 1 beside the shield's.
    expect(arc!["ogreShare"], "2 beside the Ogre's pointer").toBe("2");
    expect(arc!["playerShare"], "1 beside the shield's pointer").toBe("1");
    // Item 7 / 0190: the guest's pointers, red, on the host's page.
    expect(arc!["tones"], "the other player's pointers are red").toEqual(["theirs"]);
    // Item 9: its target lifts; nothing fades.
    expect(arc!["lifted"], "the Ogre, its target, lifts").toContain(arc!["ogre"]);
    expect(arc!["faded"], "nothing dims").toBe(0);

    console.log(`step 2 (Spellskite, the guest's List choices): ${JSON.stringify(boltButtons)}`);
    // Spec 0116 (F-0116-C): it was chosen from "List choices" (its one button
    // for the Bolt is asserted where it was read, above).
    expect(boltButtons, "the guest chose Spellskite's target from List choices").not.toBeNull();
    expect(swung, "the host was told its Bolt's target changed").not.toBeNull();
    // Spec 0172 (Decision 30): who and the card on the WHO line, the sentence without the name.
    expect(swung!["said"]).toMatch(/\S+ · Spellskite/);
    expect(swung!["said"]).toContain("Changed your Lightning Bolt's target to Spellskite.");
    // Spec 0190: no beam to swing; the Bolt's pointer moved to Spellskite,
    // gold on the host's page (the host's Bolt).
    const aims = swung!["aims"] as { on: string; name: string; tone: string; f: number }[];
    expect(
      aims.some((a) => /^Spellskite/.test(a.name) && a.tone === "mine"),
      "the Bolt's gold pointer came to Spellskite",
    ).toBe(true);
    expect(await host.locator("[data-swing]").count(), "nothing swings").toBe(0);
    const guestSaid = swung!["guestSaid"] as string[];
    expect(
      guestSaid.filter((s) => s.includes("changed")),
      "the guest, who did it, is told nothing",
    ).toEqual([]);

    expect(reanimate, "the host saw the guest's Reanimate").not.toBeNull();
    expect(reanimate!["to"], "Reanimate aims at the host's Ogre").toBe(hostOgre);
    // Spec 0258 item 6 (Decision 125): the Ogre stands with the spell, at a
    // table card's size, saying whose graveyard; no pointer, no beam.
    expect(reanimate!["peek"], "the Ogre stands out of the graveyard").toBe(1);
    expect(reanimate!["pointer"], "no pointer beside the spell").toEqual([]);
    expect(reanimate!["whose"], "labelled whose graveyard").toBe("Your graveyard");
    expect(reanimate!["beams"], "no beam").toBe(0);
    type Box = { x: number; y: number; width: number; height: number };
    const peek = reanimate!["peekBox"] as Box;
    const spell = reanimate!["spell"] as Box | null;
    const card = reanimate!["tableCard"] as Box | null;
    expect(spell, "the Reanimate on the stack").not.toBeNull();
    expect(card, "a table card to measure by").not.toBeNull();
    expect(Math.abs(peek.height - card!.height), "a table card's size").toBeLessThan(1);
    expect(
      Math.hypot(
        peek.x + peek.width / 2 - (spell!.x + spell!.width / 2),
        peek.y + peek.height / 2 - (spell!.y + spell!.height / 2),
      ),
      "the Ogre stands by the spell",
    ).toBeLessThan(spell!.height * 1.5);
  } finally {
    // The game ended here, not left running for the next spec (P11 test sweep, habit 5).
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
