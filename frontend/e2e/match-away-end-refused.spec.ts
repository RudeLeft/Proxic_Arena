// Spec 0127 (owner 2026-11-29, Option A; TEST-012) -- "End the game"
// refused by the game. Pat's page closes while both players are still at
// the opening hands; once Pat has been gone the away time, RudeLeft presses
// End the game. The game refuses Pat's concession (it has not started), and
// that refusal now comes to RudeLeft as the standard report window, with
// End the game back. Before spec 0127 it went to Pat's closed page and
// RudeLeft waited on a game that never ended.
//
// A real game on the real server, real clicks. Unlike match-away, the
// SERVER's away time is the subject (it decides whether End the game is
// taken), so nothing is rewritten: the stack must run with
// PROXIC_AWAY_MINUTES=1, or the test is skipped (CI runs the default ten
// minutes, too long for one test).

import { expect, test } from "@playwright/test";
import { join } from "node:path";
import { secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { choices, clearEverything, matchPanel, sharedDeck, startAMatch } from "./match-helpers";

test("spec 0127: End the game refused while the opening hands are chosen tells the player who pressed it", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const hostContext = await browser.newContext();
  const host = await hostContext.newPage();
  await signIn(host);
  await clearEverything(host);
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  await signInAs(guest, secondUser, secondPassword);
  await clearEverything(guest);
  // The server's away time, as it tells this page (read only, passed on unchanged).
  let awayMinutes: number | null = null;
  await host.routeWebSocket("**/ws/matches/**", (ws) => {
    const server = ws.connectToServer();
    server.onMessage((m) => {
      if (typeof m === "string" && m.includes('"MATCH_HELLO"'))
        awayMinutes = (JSON.parse(m) as { awayMinutes?: number }).awayMinutes ?? null;
      ws.send(m);
    });
    ws.onMessage((m) => server.send(m));
  });

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    // Stopped at the first pregame question: the game has not started.
    await startAMatch(host, guest, deck, { settle: false });
    await expect.poll(() => awayMinutes, { timeout: 30_000 }).not.toBeNull();
    test.skip(awayMinutes !== 1, `the server's away time is ${awayMinutes} minutes, not 1`);
    const panel = matchPanel(host);

    // RudeLeft answers the opening questions put to him (keeps, plays
    // first) until the game waits on Pat's: an opening question of his own
    // on the screen would hold the table under it.
    const pregame =
      /Keep or mulligan|Play or draw|Put a card back|Begin with it on the battlefield/;
    const asked = (page: typeof host) =>
      matchPanel(page).getByRole("heading", { name: pregame }).count();
    const until = Date.now() + 120_000;
    for (;;) {
      expect(Date.now(), "the game never waited on Pat's opening question").toBeLessThan(until);
      if ((await asked(host)) > 0) {
        await (
          await choices(host)
        )
          .first()
          .click({ timeout: 5_000 })
          .catch(() => undefined);
      } else if ((await asked(guest)) > 0) {
        break;
      }
      await host.waitForTimeout(100);
    }
    await expect(panel.getByText(/The game is running/)).toHaveCount(0);

    // Pat's page closes before his opening hand is kept.
    await guestContext.close();
    const away = panel.getByRole("alertdialog", { name: /has been gone one minute$/ });
    await expect(away).toBeVisible({ timeout: 150_000 });
    const end = away.getByRole("button", { name: "End the game. You win." });
    await end.click();

    // The game refuses it: the report window, to RudeLeft, found by its role (PROTO-006).
    const report = panel.getByRole("region", { name: "The game couldn't be ended yet." });
    await expect(report).toBeVisible({ timeout: 30_000 });
    await expect(report).toContainText("The game · End the game");
    await expect(report).toContainText(
      `The game hasn't started yet, so it can't be ended for ${secondUser}. ` +
        "You can leave it from the game menu: Abandon match ends it with no winner.",
    );
    await expect(report.locator("[data-medallion='game']")).toHaveCount(1);
    // End the game is back, and the away window adds no words of its own.
    await expect(end).toBeEnabled();
    await expect(away.locator(".gs-win-notice")).toHaveCount(0);
    await host.screenshot({ path: "test-results/seen/0127-end-refused.png" });

    await report.getByRole("button", { name: "Close" }).click();
    await expect(report).toHaveCount(0);
  } finally {
    // Abandoned here, not left running for the next spec.
    await clearEverything(host).catch(() => undefined);
    await guestContext.close().catch(() => undefined);
    await hostContext.close();
  }
});
