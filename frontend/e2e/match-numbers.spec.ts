// The questions whose answer is a number, in a real game, through the page
// -- PHASE_09 W-11, Amendment 14 (owner 2026-11-03, canvas
// https://claude.ai/artifact/FSPaHn8XrLy4a5egPdiVuM: option A twice).
//
//   X          Fireball, Rolling Thunder, Comet Storm: the dial, "Choose X",
//              the card's sentence, what can be made, the cost as it
//              changes; "Most you can pay", then "Cast ... with X = N"
//   how many   Everflowing Chalice, Comet Storm: "Kick it how many times?",
//              what each time costs
//   a number   Harnessed Lightning: "Pay how much energy?", how much there is
//   the split  Arc Lightning, Rolling Thunder: every target
//              first (two here), then one window, "Divide N damage" (spec
//              0177: dealt by REAL clicks on the targets, an orange gem
//              each), Done -- and no share asked again
//   two targets Arc Lightning, Rolling Thunder (Phase 9 Amendment 17):
//              with two chosen, "Choose up to one more target", "Chosen so far:
//              ...", a TARGET tag on each; the first time the act button's
//              "Cancel ..." backs out (the card is back in hand), after that
//              the bubble's "Done with two targets" goes on to the split
//
// Each is pictured the first time, and its words written to
// test-results/seen/numbers.json. Both players use the numbers test deck
// (protocol/fixtures/numbers-deck), dealt (spec 0098: the stack runs with
// PROXIC_TEST_DEALS); locally:
//
//   node scripts/make-ci-deck.mjs "Test Deck/numbers-deck.zip" protocol/fixtures/numbers-deck

import { test, expect, type Page } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  cardCount,
  chosenTargets,
  clearEverything,
  clickNow,
  clickUnlessCombat,
  dealByClicking,
  dealOffer,
  discardIfAsked,
  usualDeal,
  matchPanel,
  passCombat,
  passOrAct,
  sharedDeck,
  startAMatch,
  TARGETING,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const pkg = join(process.cwd(), "..", "Test Deck", "numbers-deck.zip");
const SPELLS =
  /^(Fireball|Rolling Thunder|Comet Storm|Arc Lightning|Forked Bolt|Harnessed Lightning|Everflowing Chalice|Gray Ogre|Hill Giant)/;
const DIALS = ["announceRequirements", "chooseNumberForKeywordCost", "chooseNumber"];
const KINDS = [...DIALS, "divideAsYouChoose", "chooseTargetsFor"];
/** The spells whose split can be asked: more damage than targets. */
const DIVIDED = /^(Arc Lightning|Rolling Thunder)$/;
/** The windows the loop below reads first (the split's tray, the dials). */
const ASKED_ABOVE = [
  '.gs-win[data-kind="divideAsYouChoose"]',
  ...DIALS.map((k) => `.gs-win[data-kind="${k}"]:has(.gs-dial)`),
].join(", ");
const click = clickNow;

test("number questions: the dial for X, a kicker and energy; one tray for a split", async ({
  browser,
}) => {
  test.skip(!existsSync(pkg), "no numbers deck package");
  test.setTimeout(900_000);
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  const seen = new Map<string, Record<string, unknown>>();
  /** Targets chosen for the spell being cast, per page: a split stops at two. */
  const targeted = new Map<Page, number>();
  /** The spell each page is casting, for how many targets it gets. */
  const casting = new Map<Page, string>();
  /** A share asked on its own after the split tray's Done: never. */
  const askedAgain: string[] = [];
  let splitDone = false;
  /** Casts tried with the same lands and hand: a spell that can't be paid is not tried for ever. */
  const tries = new Map<string, number>();
  try {
    const deck = await sharedDeck(host, guest, pkg);
    // DEALT (spec 0098). Undealt, the bots could go 28 turns without a
    // divided spell and the lands for it while a creature was out ("every
    // number question seen (the game ended: ... turn 28.)", CI run
    // 46054823866; ROADMAP's flakes). Each seat opens with lands, a creature
    // (a third target for the split, and Harnessed Lightning's), both split
    // spells and the energy spell, and draws more lands, the kicker
    // (Everflowing Chalice) and an X spell (Fireball).
    const dealt = {
      hand: [
        "Mountain",
        "Mountain",
        "Mountain",
        "Gray Ogre",
        "Arc Lightning",
        "Rolling Thunder",
        "Harnessed Lightning",
      ],
      top: ["Mountain", "Everflowing Chalice", "Mountain", "Fireball", "Mountain", "Mountain"],
    };
    await startAMatch(host, guest, deck, { deal: { host: dealt, guest: dealt } });
    // A game that has ended shows nothing more: stop and say how it ended,
    // instead of watching a finished table until the deadline.
    const ended = async () =>
      [
        ...(await host.locator(".gs-over-title, .gs-over-why").allTextContents()),
        ...(await guest.locator(".gs-over-title, .gs-over-why").allTextContents()),
      ].join(" ");

    const watch = driveGame([host, guest], {
      budgetMs: 780_000,
      stepMs: 90_000,
      seen: () => [...seen.keys()],
    });
    while (seen.size < KINDS.length && watch.running()) {
      if (await ended()) break;
      await watch.check();
      for (const page of [host, guest]) {
        await page.mouse.move(0, 0);
        const panel = matchPanel(page);
        // Spec 0061: discarding to hand size is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        if ((await page.locator(".gs-over").count()) > 0) break;

        // The split: one tray for the whole of it.
        const tray = panel.locator('.gs-win[data-kind="divideAsYouChoose"]').first();
        if ((await tray.count()) > 0) {
          const title = ((await tray.locator(".gs-win-title").textContent()) ?? "").trim();
          const dealt = (await tray.locator(".gs-deal-left").count()) > 0;
          if (splitDone && !dealt) askedAgain.push(title);
          if (!dealt) {
            // A share asked on its own (not from the window): answer it.
            await click(tray.locator("li button").first());
            continue;
          }
          expect(title, "the split's title").toMatch(/^Divide \d+ damage$/i);
          const offer = await dealOffer(page);
          expect(offer?.left, "all of it left to deal").toBe(offer?.total);
          const words = ((await tray.textContent()) ?? "").replace(/\s+/g, " ").trim();
          const plan = offer ? usualDeal(offer) : [];
          if (!seen.has("divideAsYouChoose")) {
            await page.screenshot({ path: "test-results/seen/numbers-divideAsYouChoose.png" });
            seen.set("divideAsYouChoose", { title, shares: plan, words });
          }
          expect(await dealByClicking(page, plan), "dealt by real clicks").toBe(true);
          splitDone = true;
          targeted.set(page, 0);
          continue;
        }

        // One number: the dial.
        const dial = panel
          .locator(DIALS.map((k) => `.gs-win[data-kind="${k}"]`).join(", "))
          .first();
        if ((await dial.count()) > 0 && (await dial.locator(".gs-dial").count()) > 0) {
          const kind = (await dial.getAttribute("data-kind")) ?? "";
          const title = ((await dial.locator(".gs-win-title").textContent()) ?? "").trim();
          const says = ((await dial.locator(".decision-prompt").textContent()) ?? "").trim();
          const go = dial.locator("button.gs-dial-go");
          const most = dial.getByRole("button", { name: /^Most You Can Pay/ });
          if (kind === "announceRequirements") {
            expect(title).toBe("Choose X");
            // Spec 0258 item 10: the card's words alone; the mana under the dial.
            expect(says, "the card's words alone").not.toMatch(/You can make/i);
            await expect(dial.locator(".gs-dial-have"), "the mana you have").toHaveText(
              /^You have \d+ mana$/i,
            );
          } else if (kind === "chooseNumberForKeywordCost") {
            expect(title).toBe("Kick It How Many Times?");
            expect(says).toContain("Each time costs");
          } else {
            expect(title).toBe("Pay How Much Energy?");
            expect(says).toMatch(/You have \w+ energy\./);
          }
          if ((await most.count()) > 0) await click(most);
          // Nothing it offers can be paid (the dial starts at the least and
          // says so): back out, or for a kicker take none.
          if ((await dial.locator(".gs-dial-over").count()) > 0) {
            if (kind === "chooseNumberForKeywordCost") {
              await click(dial.getByRole("button", { name: "None" }));
            } else {
              await click(dial.locator('button.gs-win-btn-second[data-key="esc"]'));
              continue;
            }
          }
          if (kind !== "chooseNumber") {
            await expect(dial.locator(".gs-dial-cost"), "the cost as it changes").toContainText(
              "Cost:",
            );
          }
          if (!seen.has(kind)) {
            await page.waitForTimeout(400);
            await page.screenshot({ path: `test-results/seen/numbers-${kind}.png` });
            seen.set(kind, {
              from: ((await dial.locator(".gs-win-from").textContent()) ?? "").trim(),
              title,
              says,
              number: await dial.locator(".gs-dial-n").textContent(),
              button: await go.textContent(),
            });
          }
          await click(go);
          continue;
        }

        const combat = panel.locator("button.gs-act-combat");
        if ((await combat.count()) > 0) {
          await passCombat(page);
          continue;
        }
        const priority =
          (await panel
            .locator("button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)")
            .count()) > 0;
        if (!priority) {
          // Targets: the other player first, then anything on the table.
          // A divided spell gets exactly two, on purpose: the other player,
          // then a creature (theirs, else one's own), else one's own life,
          // and then no more. Three damage over three targets is one each,
          // which nobody is asked (MatchController.divide), and a third
          // target was there whenever a creature was on the table: the
          // split was never asked in CI 41972497084.
          const targeting = panel.locator('[data-kind="chooseTargetsFor"]');
          const isTarget = (await targeting.count()) > 0;
          const spellName = casting.get(page) ?? "";
          const divided = DIVIDED.test(spellName);
          // What the page shows as chosen, never this bot's own count of its
          // clicks: CI run 44920299488 counted two clicks that never took,
          // then waited for a "Chosen so far" line with nothing chosen.
          const chosenNow = await chosenTargets(page);
          if (isTarget && divided && chosenNow >= 2) {
            // Amendment 17: what is chosen is shown, and the act button
            // really cancels -- the first time; then Done goes on.
            const bubble = panel.locator('.gs-win[data-kind="chooseTargetsFor"]');
            // Spec 0267 item 5: one chosen target per line under "Chosen so far:".
            await expect(bubble.locator(".gs-targets-chosen")).toHaveText(/^Chosen so far:/i);
            await expect(bubble.locator(".gs-targets-chosen-one")).toHaveCount(chosenNow);
            // Below the most, the title says how many more may be. At the most
            // (Rolling Thunder with X = 2: two damage, two targets at most) it
            // says it is ready (specs 0175, 0177; CI run 48809169164).
            // Spec 0266 item 3 (Decision 134 Q3): a divided spell's targets are
            // "up to" (any number from one), so the count reads "2 chosen".
            const count = bubble.locator(".gs-pick-count");
            await expect(count).toHaveText("2 chosen");
            const title = bubble.locator(".gs-win-title");
            await expect(title).toHaveText(/^(2 targets chosen|Choose up to \w+ more targets?)$/i);
            const atCount = ((await title.textContent()) ?? "").trim() === "2 Targets Chosen";
            console.log(
              `numbers: ${spellName}, two targets chosen, ${atCount ? "at" : "below"} the count`,
            );
            const tags = page.locator('[data-chosen-target="true"]');
            await expect(tags, "a TARGET tag on each chosen target").toHaveCount(2);
            const done = bubble.locator("button.gs-targets-done");
            await expect(done).toHaveText("Done with 2 Targets");
            const cancel = panel.locator("button.gs-act-cancel");
            // Spec 0255: "Cancel" on the button, the card's name in its note.
            await expect(cancel.locator(".gs-act-word")).toHaveText("Cancel");
            await expect(cancel).toHaveAttribute("data-hover-note", `Cancel ${spellName}`);
            // Spec 0109, item 5: beside your own spell's big card the window
            // has no card sentence (`.decision-prompt`), so the whole window is read.
            await expect(bubble).not.toContainText("CARDNAME");
            if (!seen.has("chooseTargetsFor")) {
              const inHand = page
                .locator('[data-zone="viewer:hand"]')
                .filter({ hasText: new RegExp(`^${spellName}`) });
              const held = await inHand.count();
              await page.screenshot({ path: "test-results/seen/numbers-chooseTargetsFor.png" });
              seen.set("chooseTargetsFor", {
                title: await bubble.locator(".gs-win-title").textContent(),
                chosen: await bubble.locator(".gs-targets-chosen").textContent(),
                done: await done.textContent(),
                cancel: await cancel.getAttribute("data-hover-note"),
                // Never textContent: it waits for a line spec 0109 may have taken out.
                says: (await bubble.locator(".gs-win-prompt").allTextContents()).join(" / "),
              });
              await click(cancel);
              await expect(inHand, "Cancel backs out: the card is back in hand").toHaveCount(
                held + 1,
              );
              await expect(tags, "nothing is chosen any more").toHaveCount(0);
              continue;
            }
            await click(done);
            continue;
          }
          const listed = panel.locator(
            ".gs-question li button, .gs-win li button, .gs-win button.gs-win-btn-main",
          );
          // Never a target already chosen: since spec 0176 a click on one
          // takes it back (Decision 36).
          const fresh = ':not([data-chosen-target="true"])';
          const them = panel.locator(`.gs-seat-opponent .gs-life.gs-choosable${fresh}`);
          const creature = page.locator(
            `.bf-cards button[data-choosable="true"][data-zone*="creature"]${fresh}`,
          );
          const theirs = creature.and(page.locator('[data-controller="opponent"]'));
          const board = page.locator(
            `.bf-cards button[data-choosable="true"]${fresh}, .gs-life.gs-choosable${fresh}, [data-zone="viewer:hand"][data-choosable="true"]${fresh}`,
          );
          // Never a window read above (the split, a dial), nor a target
          // question that opened after the look above: each can open between
          // those looks and these clicks, and is read on the next pass.
          const unread = isTarget ? ASKED_ABOVE : `${ASKED_ABOVE}, ${TARGETING}`;
          // One click a pass, and the next pass reads what it chose: two
          // clicks in one pass (the other player, then a creature, then
          // anything on the table) chose three targets for Arc Lightning on
          // stack B, 2026-12-11 ("3 of 3"), and three are never split.
          if ((await them.count()) > 0) await click(them);
          else if (isTarget && divided && (await theirs.count()) > 0) await click(theirs);
          else if (isTarget && divided && (await creature.count()) > 0) await click(creature);
          else if ((await board.count()) > 0) await clickUnlessCombat(board, unread);
          else if ((await listed.count()) > 0) await clickUnlessCombat(listed, unread);
          else await click(passOrAct(page));
          if (isTarget) targeted.set(page, (targeted.get(page) ?? 0) + 1);
          continue;
        }

        const hand = page.locator(
          '[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])',
        );
        const land = hand.filter({ hasText: /^Mountain/ });
        if ((await land.count()) > 0) {
          await click(land);
          continue;
        }
        const spell = hand.filter({ hasText: SPELLS });
        const untapped = await cardCount(
          page
            .locator('.bf-cards button[data-controller="viewer"][data-tapped="false"]')
            .filter({ hasText: /^Mountain/ }),
        );
        const handSize = await page.locator('[data-zone="viewer:hand"]').count();
        const names = (await spell.allTextContents()).map((t) => t.match(SPELLS)?.[1] ?? t);
        // Each spell only while what it shows is unseen, so the burn stops
        // once it has been seen and the game lasts until all of it is:
        // Arc Lightning with 3 lands (3 damage over two targets: a split
        // with a choice), Rolling Thunder with 5 (X of 3 over two) or 4 (an
        // X of 2), Fireball and Comet Storm with 4, Everflowing Chalice
        // with 2 (kicked once), Harnessed Lightning on a creature. Forked
        // Bolt never: 2 damage over two targets is 1 and 1, never asked.
        // On the battlefield only (a creature row, "viewer:creature-1"...):
        // `.bf-cards` holds the hand too, and a Gray Ogre in hand counted
        // as one out, so the split spells went on two players with no third
        // target and the two-target step was never asked (CI run
        // 46217707380, turn 53; ROADMAP's flakes).
        const creatures = await page
          .locator('.bf-cards button[data-object-id][data-zone*=":creature"]')
          .filter({ hasText: /^(Gray Ogre|Hill Giant)/ })
          .count();
        const unseen = (kind: string) => !seen.has(kind);
        // A split spell while the split or Amendment 17's two-target step
        // is unseen; for the latter only with a creature on the table, so
        // a third target is possible and the game asks for more after two
        // (with only the two players it stops asking by itself).
        const split =
          (unseen("divideAsYouChoose") || unseen("chooseTargetsFor")) &&
          (creatures > 0 || !unseen("chooseTargetsFor"));
        const useful = (name: string): boolean => {
          switch (name) {
            case "Gray Ogre":
            case "Hill Giant":
              return true;
            case "Arc Lightning":
              return untapped >= 3 && split;
            case "Rolling Thunder":
              return (untapped >= 5 && split) || (untapped >= 4 && unseen("announceRequirements"));
            case "Fireball":
              return untapped >= 4 && unseen("announceRequirements");
            case "Comet Storm":
              return (
                untapped >= 4 &&
                (unseen("chooseNumberForKeywordCost") || unseen("announceRequirements"))
              );
            case "Harnessed Lightning":
              return creatures > 0 && unseen("chooseNumber");
            case "Everflowing Chalice":
              return untapped >= 2 && unseen("chooseNumberForKeywordCost");
            default:
              return false;
          }
        };
        // The split first (it needs the most luck: a divided spell in hand
        // and the lands for it), then a creature if there is none (a target
        // for Harnessed Lightning), then the rest.
        const indexed = names.map((n, i) => [n, i] as const);
        const order = [
          ...indexed.filter(([n]) => DIVIDED.test(n)),
          ...indexed.filter(([n]) => creatures === 0 && /Ogre|Giant/.test(n)),
          ...indexed.filter(([n]) => !DIVIDED.test(n) && !/Ogre|Giant/.test(n)),
          ...indexed.filter(([n]) => /Ogre|Giant/.test(n)),
        ];
        const pick =
          order.find(
            ([name]) => useful(name) && (tries.get(`${name}|${untapped}|${handSize}`) ?? 0) < 2,
          )?.[1] ?? -1;
        if (pick >= 0) {
          const key = `${names[pick]}|${untapped}|${handSize}`;
          tries.set(key, (tries.get(key) ?? 0) + 1);
          targeted.set(page, 0);
          casting.set(page, names[pick] ?? "");
          await click(spell.nth(pick));
          const popup = page.locator(".gs-popup .gs-option");
          if ((await popup.count()) > 0) await click(popup);
          continue;
        }
        await click(
          panel.locator(
            "button.gs-act:not(.gs-act-combat):not(.gs-act-cancel):not(.gs-act-discard)",
          ),
        );
      }
      await host.waitForTimeout(100);
    }
    mkdirSync("test-results/seen", { recursive: true });
    writeFileSync(
      "test-results/seen/numbers.json",
      JSON.stringify(Object.fromEntries(seen), null, 2),
    );
    const why = (await ended()) ? ` (the game ended: ${await ended()})` : "";
    expect([...seen.keys()].sort(), `every number question seen${why}`).toEqual([...KINDS].sort());
    expect(askedAgain, "a split's shares are answered from its tray").toEqual([]);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
