// Spec 0045 -- seeing what happened, in a real game.
//
// F-0045-A: Soul Warden out, then Ajani's Pridemate: pointing at
//   Pridemate's +1/+1 counter names the lifegain that caused it.
// F-0045-C: Goblin Ringleader's revealed cards show face up to the OTHER
//   player, each marked where it went (hand or bottom), with who did it
//   (PHASE_09 Amendment 12: "<name> revealed the top 4 cards of their
//   library"). The player who cast it chose the bottom order and is shown
//   no tray for it (Amendment 13, item 7).
// F-0045-D: right-clicking Pridemate's trigger on the stack opens it close
//   up: what it does, why it triggered, whose it is.
// (F-0045-B, the empty library, is unit-tested and played in the Lab:
// a 60-card deck does not run out inside a test.)

import { expect, test, type Page } from "@playwright/test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import {
  answerCardTray,
  askedKinds,
  boardCards,
  clearEverything,
  clickIf,
  clickNow,
  clickUnlessCombat,
  discardIfAsked,
  handCards,
  matchPanel,
  passButton,
  PAYING,
  sharedDeck,
  SOON,
  startAMatch,
} from "./match-helpers";
import { driveGame } from "./game-driver";
import { until } from "./waits";

const pkg = join(process.cwd(), "..", "Test Deck", "what-happened-deck.zip");

const kind = async (page: Page) => (await askedKinds(page))[0] ?? null;

const playable = (page: Page, name: string) =>
  page.locator('[data-zone="viewer:hand"][data-choosable="true"]:not([data-unpayable="true"])', {
    hasText: name,
  });

test("counters, triggers and reveals say what happened", async ({ browser }) => {
  test.skip(!existsSync(pkg), "no what-happened deck package built");
  const viewport = { width: 1920, height: 1080 };
  const host = await (await browser.newContext({ viewport })).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext({ viewport })).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  const deck = await sharedDeck(host, guest, pkg);

  let counter = false;
  let sawWords = false;
  let closeUp = false;
  // Right-clicks tried on the trigger now on the stack: a few, then the game goes on.
  let tries = 0;
  let revealed = false;
  const landTurn = new Map<Page, string>();
  try {
    // DEALT (spec 0098; P11 test sweep, habit 2). Undealt, Soul Warden,
    // Pridemate and Ringleader (4 of 60 each) had to come by luck inside 12
    // minutes. Each seat opens with the lands for both colours, Soul Warden
    // and two Pridemates, and draws Goblin Ringleader at its fourth land.
    const dealt = {
      hand: [
        "Plains",
        "Plains",
        "Soul Warden",
        "Ajani's Pridemate",
        "Mountain",
        "Ajani's Pridemate",
        "Mountain",
      ],
      top: ["Mountain", "Goblin Ringleader", "Plains", "Mountain", "Ajani's Pridemate", "Plains"],
    };
    await startAMatch(host, guest, deck, { deal: { host: dealt, guest: dealt } });
    const watch = driveGame([host, guest], {
      budgetMs: 240_000,
      stepMs: 120_000,
      everyMs: 100,
      seen: () => ({ counter, revealed, closeUp, sawWords }),
    });
    // CI run 45925233990: the loop once ended on the close-up alone, before
    // the trigger's words had been read on a page with nothing asked, and the
    // check after the loop failed. The words are waited for like the rest.
    while (!(counter && revealed && closeUp && sawWords) && watch.running()) {
      await watch.check();
      for (const page of [host, guest]) {
        const other = page === host ? guest : host;
        // F-0045-D: Pridemate's trigger, held while the other player may
        // respond, close up -- on the side of whoever it belongs to.
        // The trigger, not the creature spell: spec 0265 left no words on its
        // picture, so it is told apart as a player tells it, by its note
        // ("Your Ajani's Pridemate's trigger"; the spell's says only its name).
        const trigger = page.locator(
          `[data-zone="stack"][data-hover-note$=${JSON.stringify("Ajani's Pridemate's trigger")}]`,
        );
        if ((await trigger.count()) === 0) tries = 0;
        // Spec 0265 (Decision 133): resting the mouse on the trigger opens its
        // popup with its own words (no words on its card). Read before the
        // close-up (spec 0066): a right-click waits for the card to finish
        // rising onto the stack, and a trigger nobody answers may resolve
        // in that time.
        if (
          !sawWords &&
          (await trigger.count()) > 0 &&
          (await page.locator(".bf-asking").count()) === 0
        ) {
          await trigger
            .first()
            .hover({ timeout: 3_000 })
            .catch(() => undefined);
          const said = await page
            .locator(".gs-card-note")
            .allTextContents()
            .catch(() => [] as string[]);
          if (said.length > 0) {
            await page.screenshot({ path: "test-results/seen/w20-trigger-words.png" });
            expect(said[0]).toMatch(
              /^Trigger\s*(?:Your|.+'s) Ajani's Pridemate's trigger\s*Whenever you gain life/i,
            );
            sawWords = true;
          }
          await page.mouse.move(0, 0);
        }
        if (!closeUp && (await trigger.count()) > 0 && tries < 6) {
          tries += 1;
          await trigger
            .first()
            .click({ button: "right", timeout: 3_000 })
            .catch(() => undefined);
          const dialog = page
            .locator(".gs-inspect")
            .filter({ has: page.locator(".gs-inspect-name", { hasText: "Ajani's Pridemate" }) })
            .filter({ has: page.locator(".gs-inspect-types", { hasText: /on the stack$/ }) });
          // Its opening waited for, a little (P11 test sweep, habit 3): one
          // read at once missed a close-up that opened a frame later.
          if (
            await dialog.waitFor({ state: "visible", timeout: 2_000 }).then(
              () => true,
              () => false,
            )
          ) {
            // Read at once: the trigger resolves, and its close-up goes, as
            // soon as nobody holds it.
            const words = ((await dialog.textContent().catch(() => null)) ?? "").replace(
              /\s+/g,
              " ",
            );
            if (words) {
              await page.screenshot({ path: "test-results/seen/0045-stack-close-up.png" });
              expect(words).toContain("Whenever you gain life");
              expect(words).toMatch(/Why ?\S+ gained 1 life \(Soul Warden\)/i);
              // Whose: "Yours" on its controller's side, their name on the other.
              expect(words).toMatch(/Whose ?(Yours|Pat|RudeLeft)/);
              expect(words).toMatch(/Does ?Whenever/);
              closeUp = true;
            }
            await page.keyboard.press("Escape");
          }
        }
        // F-0045-A: the counter, and where it came from.
        const mate = boardCards(page, "viewer").filter({ hasText: "Ajani's Pridemate" });
        if (!counter && (await mate.locator(".bf-badges").count()) > 0) {
          // Spec 0076: a green up-arrow badge with its number; the words
          // (spec 0045) are what pointing says.
          const chip = mate.locator(".bf-badges").first();
          await expect(chip.locator('.bf-badge[data-counter="P1P1"] .bf-badge-n')).toHaveText(
            /^\d+$/,
          );
          await expect(chip).not.toContainText("+1/+1");
          // Spec 0178: the badge's own note (what pointing at it says), in
          // spec 0187's counter sentence (item 10, P-04): "A +1/+1 counter,
          // the last from Ajani's Pridemate's trigger, when Pat gained 1 life
          // (Soul Warden)".
          await expect(
            chip.locator('.bf-badge-at:has([data-counter="P1P1"])').first(),
          ).toHaveAttribute(
            "data-note",
            /the last from Ajani's Pridemate's trigger, when \S+ gained 1 life \(Soul Warden\)/i,
          );
          await chip.hover(SOON).catch(() => undefined);
          await page.screenshot({ path: "test-results/seen/0045-counter.png" });
          counter = true;
        }
        // F-0045-C: the other player sees Ringleader's cards, each marked
        // where it went once the effect is done (the bottom order is asked
        // first, so the game goes on in between).
        // ONE read of the report, its words and its marks together: it can
        // go with the turn between two separate reads, and a count then
        // a wait for its text failed "element(s) not found" when it did
        // (TEST-013.4, 2026-11-16; again CI run 43234673430). Gone before
        // the read: the next pass.
        // Ringleader's own report, found by its WHO line ("<name> · Goblin
        // Ringleader"), never the column's first one: since specs 0074 and
        // 0172 the reports column (`.gs-reveal`) gathers every report -- a
        // mill, a counter, a return -- the newest in full, the older folded
        // into rows. Folded, it is opened as a player opens it (a click on
        // its row) and read on the next pass.
        const seenTray = revealed
          ? null
          : await page
              .evaluate(() => {
                const ring = [
                  ...document.querySelectorAll(
                    ".gs-reveal .gs-report-full, .gs-reveal .gs-report-row",
                  ),
                ].find((r) =>
                  /· Goblin Ringleader$/.test(
                    r.querySelector(".gs-reveal-by")?.textContent?.trim() ?? "",
                  ),
                );
                if (!ring) return null;
                if (!ring.classList.contains("gs-report-full"))
                  return { folded: true, text: "", to: [] };
                return {
                  folded: false,
                  text: (ring.textContent ?? "").replace(/\s+/g, " "),
                  to: [...ring.querySelectorAll("[data-revealed-id]")].map((c) =>
                    c.getAttribute("data-to"),
                  ),
                };
              })
              .catch(() => null);
        if (seenTray?.folded) {
          await page
            .locator(".gs-reveal .gs-report-row")
            .filter({ has: page.locator(".gs-reveal-by", { hasText: /· Goblin Ringleader$/ }) })
            .locator(".gs-report-row-open")
            .click({ timeout: 2_000 })
            .catch(() => undefined);
        } else if (seenTray) {
          const to = seenTray.to;
          if (to.length > 0 && to.every((t) => t === "hand" || t === "bottom")) {
            // Amendment 12 -- who did it, in this reader's words; Amendment
            // 13 -- the caster, who chose, has no tray for it.
            // Spec 0172 (Decision 30): who on the WHO line, the sentence without the name.
            expect(seenTray.text).toMatch(/\S+ · Goblin Ringleader/);
            expect(seenTray.text).toContain("Revealed the top 4 cards of their library");
            await expect(
              other.locator(".gs-reveal .gs-reveal-by", { hasText: "Goblin Ringleader" }),
              "the player who cast it is not shown what they chose",
            ).toHaveCount(0);
            await page.screenshot({ path: "test-results/seen/0045-reveal.png" });
            revealed = true;
            // Close at once, the opponent's picture after: the game does not
            // wait for this page (the caster's turn is passed for them when
            // nothing is left to play), and at the next turn the worker stops
            // sending the reveal -- the tray goes by itself. Before, the two
            // screenshots took long enough on CI for that to happen mid-click,
            // and a click with no timeout then waited the whole 15 minutes
            // for a Close button that was never coming back. (Close closes
            // the whole column, spec 0191.)
            const close = page.locator(".gs-reveal .gs-reveal-close");
            const closed = await close
              .click({ timeout: 10_000 })
              .then(() => true)
              .catch(() => false);
            if (!closed) {
              // Only acceptable if the tray really went: a new turn began.
              await expect(
                page.locator(".gs-reveal"),
                "the reveal tray went with the turn",
              ).toHaveCount(0);
              test.info().annotations.push({
                type: "note",
                description: "the reveal tray went with the next turn before Close was clicked",
              });
            }
            await expect(page.locator(".gs-reveal")).toHaveCount(0);
            await other.screenshot({ path: "test-results/seen/0045-reveal-opponent.png" });
          }
        }

        // Spec 0061: discarding down to seven is pick, then Discard.
        if (await discardIfAsked(page)) continue;
        const k = await kind(page);
        // A window without a kind (the order tray: Ringleader's "the rest on
        // the bottom in any order") is a question too.
        const open = (await matchPanel(page).locator(".gs-win").count()) > 0;
        if (!k && !open) continue;
        if (k === "chooseSpellAbilityToPlay") {
          // Not passing while the trigger waits to be looked at -- for a
          // few tries; a missed one is looked at on the next Pridemate.
          if ((!closeUp || !sawWords) && tries < 6 && (await trigger.count()) > 0) continue;
          const turn = (await page.locator(".gs-ladder, .gs-turn").first().textContent()) ?? "";
          const land = page.locator('[data-zone="viewer:hand"][data-choosable="true"]', {
            hasText: /^(Plains|Mountain)/,
          });
          if ((await land.count()) > 0 && landTurn.get(page) !== turn) {
            landTurn.set(page, turn);
            // Plains first, until there are two of them.
            const plains = await boardCards(page, "viewer").filter({ hasText: "Plains" }).count();
            const pick = land.filter({ hasText: plains < 2 ? "Plains" : "Mountain" });
            const held = await handCards(page).count();
            await clickNow((await pick.count()) > 0 ? pick.first() : land.first());
            // The land has left the hand: the next look is at the table with it.
            await until(async () => (await handCards(page).count()) < held, 2_000);
            continue;
          }
          const warden = await boardCards(page, "viewer")
            .filter({ hasText: "Soul Warden" })
            .count();
          const mates = await boardCards(page, "viewer")
            .filter({ hasText: "Ajani's Pridemate" })
            .count();
          // Goblin Ringleader whenever it can be cast (it waits for four
          // lands); then Soul Warden, then Pridemate.
          const ringleader = !revealed && (await playable(page, "Goblin Ringleader").count()) > 0;
          const next = ringleader
            ? "Goblin Ringleader"
            : warden === 0
              ? "Soul Warden"
              : mates === 0 || (!closeUp && mates < 4)
                ? "Ajani's Pridemate"
                : null;
          if (next && (await playable(page, next).count()) > 0) {
            await clickNow(playable(page, next).first());
            // The page took the click: its cost is asked, or the card is no longer in hand to cast.
            await until(
              async () =>
                (await kind(page)) !== "chooseSpellAbilityToPlay" ||
                (await playable(page, next).count()) === 0,
              2_000,
            );
            continue;
          }
          await clickNow(passButton(page));
        } else if (k === "applyManaToCost") {
          const land = page.locator('.bf-cards button[data-choosable="true"]', {
            hasText: /Plains|Mountain/,
          });
          if ((await land.count()) > 0) await clickIf(land.first(), PAYING);
          else await clickNow(passButton(page));
        } else {
          // Whatever else is asked (discarding down to seven, ...): the
          // first choice offered, as a list, a tile or a card in hand.
          // PHASE_09 group 3: Goblin Ringleader's other cards go to the
          // bottom through the order tray.
          if (await answerCardTray(page)) continue;
          const list = matchPanel(page).locator(
            ".gs-question li button, .gs-win li button, button.gs-win-tile:not(:disabled)",
          );
          const card = page.locator('[data-zone="viewer:hand"][data-choosable="true"]');
          const done = matchPanel(page).locator(".gs-win button.gs-win-btn-main:not(:disabled)");
          // Never on this player's move: it can come back between the look
          // above and these clicks, and a hand card clicked then is a cast.
          if ((await list.count()) > 0) await clickUnlessCombat(list.first());
          else if ((await card.count()) > 0) await clickUnlessCombat(card.first());
          else if ((await done.count()) > 0) await clickUnlessCombat(done.first());
          else await clickNow(passButton(page));
        }
      }
    }
    expect(counter, "Pridemate got its counter with Soul Warden out").toBe(true);
    expect(revealed, "Goblin Ringleader revealed").toBe(true);
    expect(closeUp, "Pridemate's trigger was looked at close up on the stack").toBe(true);
    expect(sawWords, "Pridemate's trigger showed its own words in its popup").toBe(true);
  } finally {
    await clearEverything(host).catch(() => undefined);
    await clearEverything(guest).catch(() => undefined);
    // Closed, or a page left signed in follows the player into the next
    // test's game and answers for them there (CI 2026-11-03: a paused
    // response window passed by the previous test's page).
    await host.context().close();
    await guest.context().close();
  }
});
