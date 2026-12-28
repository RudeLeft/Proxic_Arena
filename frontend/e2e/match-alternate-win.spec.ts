// An alternate win, in the browser — PHASE_06 §6.149, P6-AP.
//
// The worker-level check (scripts/lab/check-alternate-win.py) proves the
// protocol: Forge declares the win and says why. This proves what a
// PLAYER sees: the result line names the winner and Forge's reason,
// with both players still on 20 life -- so nothing about the board
// could have told Arena who won.
//
// The deck is protocol/fixtures/maniac-deck. CI builds it; locally:
//
//   node scripts/decks/make-ci-deck.mjs "Test Deck/maniac-deck.zip" protocol/fixtures/maniac-deck

import { test, expect, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs, testUser } from "./helpers";
import {
  answer,
  askedWords,
  cardCount,
  choices,
  clearEverything,
  gameResult,
  isAsked,
  matchPanel,
  passes,
  sharedDeck,
  startAMatch,
  wordsOf,
} from "./match-helpers";
import { driveGame } from "./game-driver";

const maniacPackage = join(process.cwd(), "..", "Test Deck", "maniac-deck.zip");
const MANIAC = "Laboratory Maniac";

// What each spell costs in Islands, so nothing unaffordable is
// clicked: Forge offers spells it cannot pay for, and an unpaid cast
// rolls back to the same question.
const MILLS: [RegExp, number][] = [
  [/^Hedron Crab · \{U\}/, 1],
  [/^Traumatize · \{3\}\{U\}\{U\}/, 5],
  [/^Tome Scour · \{U\}/, 1],
  [/^Thought Scour · \{U\}/, 1],
];

/**
 * P6-BC — imported deck storage, fingerprinted: every row of the four
 * tables an import writes, and every artwork file. Only with the
 * container (PROXIC_E2E_CONTAINER, as match-concurrency uses), and
 * null without it; the server test `a finished match stops its worker
 * and leaves nothing behind` holds the rows to the same rule in CI.
 */
const container = process.env.PROXIC_E2E_CONTAINER;
function deckStorage(): string | null {
  if (!container) return null;
  const sh = (name: string, script: string) =>
    execFileSync("docker", ["exec", name, "sh", "-c", script], { encoding: "utf-8" }).trim();
  const rows = sh(
    container.replace("arena-server", "postgres"),
    'psql -U "$POSTGRES_USER" -d proxic -Atc "SELECT md5(string_agg(t, \'|\' ORDER BY t)) FROM (' +
      "SELECT 'd'||row(d.*)::text t FROM imported_deck d UNION ALL " +
      "SELECT 'e'||row(e.*)::text FROM deck_entry e UNION ALL " +
      "SELECT 's'||row(s.*)::text FROM deck_share s UNION ALL " +
      // Not the picture clean-up's own mark (unused_since): it is set again ten minutes after
      // every server start, whatever game is on.
      "SELECT 'a'||row(a.content_sha256, a.byte_size, a.created_at)::text FROM art_asset a) x\"",
  );
  const art = sh(container, "cd /data/art && find . -type f | sort | xargs sha256sum | sha256sum");
  return `${rows} ${art}`;
}

test("Laboratory Maniac wins the game, and both players are told why", async ({ browser }) => {
  test.skip(!existsSync(maniacPackage), "no Maniac deck package built");

  const host = await (await browser.newContext()).newPage();
  await signIn(host);
  await clearEverything(host);
  const guest = await (await browser.newContext()).newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);

  try {
    const deckName = await sharedDeck(host, guest, maniacPackage);
    const decksBefore = deckStorage();
    // Dealt (spec 0271): the host starts with ten Islands on the battlefield and,
    // in hand, the Maniac and enough mills to empty its library in a few turns.
    await startAMatch(host, guest, deckName, {
      settle: false,
      deal: {
        host: {
          battlefield: Array.from({ length: 10 }, () => "Island"),
          hand: [MANIAC, "Traumatize", "Traumatize", "Traumatize", "Tome Scour", "Thought Scour"],
        },
      },
    });

    const asking = async (page: Page) => (await isAsked(page)) || (await passes(page).count()) > 0;

    let answered = 0;
    const watch = driveGame([host, guest], {
      budgetMs: 240_000,
      stepMs: 120_000,
      everyMs: 100,
      // The host's library, milled away.
      seen: () => host.locator('[data-zone-tile="viewer:library"] .gs-zone-n').allTextContents(),
      allowEnd: true,
    });
    while (watch.running()) {
      if ((await gameResult(host).count()) > 0) break;
      await watch.check();

      const live = (await asking(host)) ? host : (await asking(guest)) ? guest : null;
      if (!live) continue;
      const panel = matchPanel(live);
      const heading = await askedWords(live);
      const prompt = (await panel.locator(".decision-prompt").allTextContents()).join(" ");
      const options = await choices(live);
      const labels = await wordsOf(options);
      const find = (pattern: RegExp) => labels.findIndex((label) => pattern.test(label));

      let pick = -1;
      if (/Keep this hand/i.test(heading)) {
        pick = find(/Keep/);
      } else if (/Choose attackers/i.test(prompt)) {
        // Nobody attacks: life must not move.
        pick = -1;
      } else if (live === host) {
        const mine = panel.locator(
          '.bf-cards button[data-controller="viewer"][data-object-id]:not([data-zone="viewer:hand"])',
        );
        const maniacOut = (await mine.filter({ hasText: MANIAC }).count()) > 0;
        // Basic lands pile (§7.58): count the cards, not the piles.
        const untapped = await cardCount(
          mine.filter({ hasText: "Island" }).filter({ hasNotText: "tapped" }),
        );
        // Every mill targets the host itself.
        pick = find(new RegExp(`^${testUser}`));
        if (pick < 0) pick = /Pay the mana|^\s*Pay \{/i.test(heading) ? 0 : -1;
        if (pick < 0 && maniacOut) {
          for (const [cast, cost] of MILLS) {
            if (pick < 0 && untapped >= cost) pick = find(cast);
          }
        }
        if (pick < 0) pick = find(/Play land/i);
        if (pick < 0 && !maniacOut && untapped >= 3) pick = find(/^Laboratory Maniac · \{2\}\{U\}/);
      } else {
        // The guest plays lands and nothing else.
        pick = find(/Play land/i);
      }
      // Mandatory questions with no rule above take Forge's first.
      if (pick < 0 && (await passes(live).count()) === 0 && labels.length) {
        pick = 0;
      }
      if (pick >= 0) {
        await answer(options.nth(pick));
      } else {
        await answer(passes(live));
      }
      answered += 1;
    }

    // The result, as each player sees it: Forge's winner, and Forge's
    // reason (spec 0113, W1-131: "won because of Laboratory Maniac").
    const why = "won because of Laboratory Maniac.";
    // What the page said, so a failure names how the game DID end.
    const said = async () =>
      (await matchPanel(host).locator(".gs-seat, .gs-over").allTextContents())
        .filter((text) => /won|draw|stopped|life/i.test(text))
        .join(" | ");
    // Phase 9 W-24: the banner says it once -- who won, Forge's reason
    // (reworded by spec 0113, W1-131), and the turn.
    const banner = host.locator(".gs-over");
    await expect(
      banner.getByRole("heading", { name: "You Won" }),
      `after ${answered} decisions; the page said: ${await said()}`,
    ).toBeVisible({ timeout: 120_000 });
    await expect(banner.locator(".gs-over-why")).toHaveText(
      /^You won because of Laboratory Maniac\. Turn \d+\.$/, // spec 0172: whole sentences
    );
    await expect(gameResult(guest)).toHaveText(`${testUser} Won`, { timeout: 30_000 });
    await expect(guest.locator(".gs-over .gs-over-why")).toContainText(why.slice(0, -1));
    // Life never moved, so it could not have decided anything; the
    // host's library is empty, which is the Maniac's condition.
    for (const page of [host, guest]) {
      await expect(matchPanel(page).locator(".gs-life-n")).toHaveText(["20", "20"]);
    }
    await expect(
      matchPanel(host)
        // The plate's library count, not its words (PROTO-006, spec 0113).
        .locator('.gs-seat-viewer[data-library="0"]'),
    ).toHaveCount(1);
    // P6-BC — a whole real game later, the deck storage it was played
    // from is unchanged, rows and artwork alike.
    expect(deckStorage(), "a match changed imported deck storage").toBe(decksBefore);
    if (decksBefore) console.log(`deck storage unchanged across the match: ${decksBefore}`);
    await host.screenshot({ path: "test-results/seen/alternate-win-host.png", fullPage: true });
    await guest.screenshot({ path: "test-results/seen/alternate-win-guest.png", fullPage: true });
  } finally {
    await clearEverything(host).catch(() => undefined);
    await host.context().close();
    await guest.context().close();
  }
});
