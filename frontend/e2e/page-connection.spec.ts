// Spec 0260 items 9 and 10 (deep dive 5, D1 and D2): the Lobby's connection, in a real
// browser against the real server.
//
//  - item 9: a frame of the next protocol version is acted on by nothing, and the page
//    shows the update notice players already see, with its Reload;
//  - item 10: the Lobby back from the browser's back/forward cache while a reconnect
//    waits: one Lobby connection, not two.

import { test, expect, type WebSocketRoute } from "@playwright/test";
import { signIn } from "./helpers";

test("item 9: a newer server's frame is not acted on, and the page asks for a reload", async ({
  page,
}) => {
  const routes: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/ws\/user/, (ws) => {
    ws.connectToServer();
    routes.push(ws);
  });
  await signIn(page);
  await page.goto("/play");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  const { protocolVersion } = (await (await page.request.get("/api/version")).json()) as {
    protocolVersion: number;
  };
  const live = routes.at(-1)!;
  live.send(
    JSON.stringify({ protocolVersion: protocolVersion + 1, type: "UPDATE_WAITING", on: true }),
  );
  await expect(page.getByText("Proxic Arena Has Been Updated")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();
  // Nothing in it was acted on: the frame said an update is coming.
  await expect(page.getByText("An Update Is Coming")).toHaveCount(0);
  await page.screenshot({ path: "test-results/seen/0260-newer-server.png" });
  // The same frame in this page's version is (the injection itself works).
  live.send(JSON.stringify({ protocolVersion, type: "UPDATE_WAITING", on: true }));
  await expect(page.getByText("An Update Is Coming")).toBeVisible();
});

test("item 10: the Lobby back from the back/forward cache while a reconnect waits: one connection", async ({
  page,
}) => {
  // Every Lobby connection goes through here: while [refusing], each is closed at once, so a
  // reconnect is always waiting (its waits grow: 0.5, 1, 2, 4 s ...); after, each reaches
  // the server and is counted until the page closes it.
  let refusing = false;
  let open = 0;
  const routes: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/ws\/user/, (ws) => {
    routes.push(ws);
    if (refusing) return void ws.close({ code: 4000 });
    ws.connectToServer();
    open += 1;
    ws.onClose(() => {
      open -= 1;
    });
  });
  await signIn(page);
  await page.goto("/play");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  // The line drops; the reconnects are refused until one waits 4 s.
  refusing = true;
  await routes.at(-1)!.close({ code: 4000 });
  await expect.poll(() => routes.length, { timeout: 15_000 }).toBeGreaterThanOrEqual(5);
  // Away and back. (Playwright's Chromium keeps no back/forward cache, so the page is told
  // as the browser tells a page it restores: pagehide, then pageshow.)
  refusing = false;
  await page.evaluate(() => {
    dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
    dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
  });
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  // Long enough for the reconnect that was waiting (4 s at most) to have fired.
  await page.waitForTimeout(6_000);
  expect(open, "Lobby connections open at the server").toBe(1);
});
