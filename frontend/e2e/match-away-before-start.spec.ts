// Spec 0128 (owner 2026-11-29, Option B, and the part common to both
// options; TEST-012) -- "End the game" before the first turn. Pat's page
// closes while the opening questions are still being answered, with
// RudeLeft's own opening question on his screen. Once Pat has been gone the
// away time, RudeLeft's away window is in front of that question: he presses
// End the game WITHOUT answering it. The game has not started, so the game
// ends with no winner, as Abandon game does: both players are told, and the
// room is back in the lobby. (Replaces spec 0127's match-away-end-refused,
// whose refusal before the first turn no longer happens.)
//
// A real game on the real server, real clicks. The SERVER's away time is the
// subject (it decides whether End the game is taken), so nothing is
// rewritten: the stack must run with PROXIC_AWAY_MINUTES=1, or the test is
// skipped (CI runs the default ten minutes, too long for one test).

import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { noticeCard, secondPassword, secondUser, signIn, signInAs } from "./helpers";
import { choices, clearEverything, matchPanel, sharedDeck, startAMatch } from "./match-helpers";
import { still } from "./game-kit";
import { until } from "./waits";

test("spec 0128: End the game before the first turn ends it with no winner, in front of your own question", async ({
  browser,
}) => {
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
  let back: Page | null = null;

  try {
    const deck = await sharedDeck(
      host,
      guest,
      join(process.cwd(), "..", "Test Deck", "ci-deck.zip"),
    );
    // Stopped at the first pregame question: the game has not started.
    // luck: the game never starts: any opening question, any hand
    await startAMatch(host, guest, deck, { settle: false });
    await expect.poll(() => awayMinutes, { timeout: 30_000 }).not.toBeNull();
    test.skip(awayMinutes !== 1, `the server's away time is ${awayMinutes} minutes, not 1`);
    const panel = matchPanel(host);

    // Pat answers the opening questions put to him until RudeLeft is asked
    // one of his own; RudeLeft answers none.
    const pregame =
      /Keep this hand|Play first or draw first|Put \w+ cards? back|Your opening hand/i;
    const asked = (page: Page) =>
      matchPanel(page).locator(".gs-opening-title").filter({ hasText: pregame });
    const reached = await until(async () => {
      if ((await asked(host).count()) > 0) return true;
      if ((await asked(guest).count()) > 0) {
        await (
          await choices(guest)
        )
          .first()
          .click({ timeout: 5_000 })
          .catch(() => undefined);
      }
      return false;
    }, 120_000);
    expect(reached, "RudeLeft was never asked an opening question").toBe(true);
    const question = (await asked(host).first().textContent()) ?? "";

    // Pat's page closes, RudeLeft's question unanswered.
    await guestContext.close();
    const away = panel
      .locator(".gs-away-win")
      .filter({ has: host.locator(".gs-win-title", { hasText: /has been gone one minute$/i }) });
    await expect(away).toBeVisible({ timeout: 150_000 });
    // Before turn 1 the window promises no win.
    await expect(away).toContainText(
      "The game hasn't started, so ending it now means nobody wins.",
    );
    await expect(away.getByRole("button", { name: "End the game. You win." })).toHaveCount(0);
    // His own question is still there, behind the away window.
    await expect(asked(host).first()).toHaveText(question);
    await host.screenshot({ path: "test-results/seen/0128-away-before-turn-one.png" });

    // In front: the real click lands (an opening window over it would
    // intercept it, as spec 0127's run found).
    await away
      .getByRole("button", { name: "End the Game", exact: true })
      .click({ timeout: 10_000 });

    // No winner, as Abandon game: told, and the room is back.
    const told = noticeCard(host, "The game ended with no winner");
    await expect(told).toContainText(
      `${secondUser} left before it started, and the room is open again.`,
      {
        timeout: 60_000,
      },
    );
    await expect(host.getByRole("button", { name: "Close Room" })).toBeVisible({ timeout: 60_000 });
    await expect(host.getByText(/You won|You lost/i)).toHaveCount(0);
    const current = (await (await host.request.get("/api/matches/current")).json()) as {
      match: unknown;
    };
    expect(current.match).toBeNull();
    await still(host); // the card fades in: look at it settled
    await host.screenshot({ path: "test-results/seen/0128-ended-no-winner.png" });

    // Pat comes back: told the game was ended while he was away.
    const backContext = await browser.newContext();
    back = await backContext.newPage();
    await signInAs(back, secondUser, secondPassword);
    // Signing in lands on the lobby, whose connection is told (once: no reload).
    await expect(noticeCard(back, "The game was ended while you were away")).toContainText(
      "It hadn't started, so nobody won, and the room is open again.",
      { timeout: 60_000 },
    );
    await still(back);
    await back.screenshot({ path: "test-results/seen/0128-pat-back.png" });
  } finally {
    // Nothing left running for the next spec.
    await clearEverything(host).catch(() => undefined);
    if (back)
      await back
        .context()
        .close()
        .catch(() => undefined);
    await guestContext.close().catch(() => undefined);
    await hostContext.close();
  }
});
