// Browser end-to-end — PHASE_01 §1.78–§1.80, P1-C, P1-L.
//
// These assert against the real deployment. Everything here was
// previously verified by me looking at a screenshot, which is
// evidence for one person on one afternoon; this is evidence anyone
// can re-run.

import { test, expect, type ConsoleMessage, type Page } from "@playwright/test";
import { signIn } from "./helpers";

/**
 * §1.79 — console errors and unhandled rejections must FAIL the
 * test, not be noticed by someone scrolling past them.
 *
 * Returns a function that asserts nothing went wrong, so each test
 * decides when to check.
 */
function watchConsole(page: Page) {
  const problems: string[] = [];
  page.on("console", (message: ConsoleMessage) => {
    if (message.type() === "error") problems.push(`console.error: ${message.text()}`);
  });
  page.on("pageerror", (error) => problems.push(`uncaught: ${error.message}`));
  return () => expect(problems, "browser reported errors").toEqual([]);
}

/**
 * Admin's "Server and Checks": where the server's own checks are read since
 * the Server check page (/status) went (spec 0244).
 */
const CHECKS = "/admin?tab=server";

/** The row of Admin's checks called [name]. */
function indicator(page: Page, name: string) {
  return page
    .locator(".pa-admin-check")
    .filter({ has: page.locator("dt", { hasText: new RegExp(`^${name}$`) }) });
}

test("the page loads and React is served by Ktor", async ({ page }) => {
  const assertClean = watchConsole(page);
  await signIn(page);
  const response = await page.goto(CHECKS);

  expect(response?.status()).toBe(200);
  // Served from Ktor's static route in production, not from Vite.
  expect(response?.headers()["content-type"]).toContain("text/html");
  await expect(page.getByRole("heading", { level: 1, name: "Admin" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Server and Checks" })).toBeVisible();
  assertClean();
});

test("every status indicator reflects a real backend check", async ({ page }) => {
  const assertClean = watchConsole(page);
  await signIn(page);
  await page.goto(CHECKS);

  await expect(indicator(page, "Server")).toContainText("Ready");
  await expect(indicator(page, "Database")).toContainText("Ready");
  await expect(indicator(page, "Live connection")).toContainText("Ready");
  await page.getByRole("button", { name: "Run check" }).click();
  await expect(indicator(page, "Board drawing")).toContainText("Ready", { timeout: 30_000 });

  // §1.78 says the rules engine status (its row was "Forge Runtime"
  // until spec 0114) must reflect the ACTUAL
  // state, which is not the same as "Ready". So the UI is compared
  // against what the API reports, rather than against a list of
  // acceptable words — an earlier version of this test accepted
  // "Ready" OR "Not configured", which would have passed whatever
  // the page said and proved nothing.
  // The health checks answer only inside the server's container now
  // (owner 2026-10-24); the signed-in status carries the same checks.
  const status = (await (await page.request.get("/api/system/status")).json()) as {
    forgeRuntime: string;
  };
  // The overview and the checks must tell the same story, in words.
  const { server } = (await (await page.request.get("/api/admin/overview")).json()) as {
    server: { forgeWorker: string };
  };
  expect(server.forgeWorker === "ok").toBe(status.forgeRuntime === "ok");
  const engine = indicator(page, "Rules engine").locator(".pa-admin-check-state");
  if (status.forgeRuntime === "ok") {
    await expect(engine.locator(".pa-status-word-ok")).toBeVisible();
  } else {
    await expect(engine.locator(".pa-status-word-ok")).toHaveCount(0);
    await expect(engine).not.toBeEmpty();
  }

  assertClean();
});

test("the version is displayed and matches the API", async ({ page }) => {
  await signIn(page);
  await page.goto(CHECKS);
  const version = indicator(page, "Version");

  // Cross-checked against the API rather than trusted: a hardcoded
  // version in the UI would pass a text assertion and still be a lie.
  const api = (await (await page.request.get("/api/version")).json()) as {
    proxicVersion: string;
    protocolVersion: number;
    buildId: string | null;
    javaVersion: string;
    forgeCommit: string;
    forgeRelease: string;
  };
  await expect(version).toContainText(api.proxicVersion);
  if (api.buildId) await expect(version).toContainText(`build ${api.buildId.slice(0, 7)}`);
  await expect(indicator(page, "Rules engine")).toContainText(`Java ${api.javaVersion}`);
  // Told to an administrator by the API, with the protocol's number; the page
  // shows the words that mean something to them.
  expect(api.protocolVersion).toBeGreaterThan(0);
  expect(api.forgeCommit).toMatch(/^[0-9a-f]{10,}$/);
  expect(api.forgeRelease).toBeTruthy();
});

/**
 * "Which build is this?" — carried unresolved from the Phase 3 and
 * Phase 4 gates, and resolved in Phase 5.
 *
 * Answered in three places that must agree: the startup log, this
 * endpoint, and an OCI label. Only one of them is reachable from a
 * browser, so this pins the one that is — and pins that it is a
 * real answer rather than the `null` that cost an hour of bundle-
 * hash archaeology during the Phase 4 deployment.
 */
test("the running server says which build it is", async ({ page }) => {
  // To somebody signed in (owner 2026-10-24: a stranger is told nothing).
  await signIn(page);
  const version = (await (await page.request.get("/api/version")).json()) as {
    buildId: string | null;
    proxicVersion: string;
    forgeRelease: string;
  };

  expect(
    version.buildId,
    "buildId is null: PROXIC_BUILD_ID was not set at image build",
  ).not.toBeNull();
  expect(version.buildId).not.toBe("");
  expect(version.proxicVersion).toBeTruthy();
  expect(version.forgeRelease).toBeTruthy();
});

test("P1-L: the board can be drawn, and checking again after leaving leaves no canvas behind", async ({
  page,
}) => {
  const assertClean = watchConsole(page);
  await signIn(page);
  await page.goto(CHECKS);
  // Every canvas put into the page is noted with its size: one that exists but
  // was never sized is not an initialised renderer.
  await page.evaluate(() => {
    const seen: { width: number; height: number }[] = [];
    (window as unknown as { __canvases: typeof seen }).__canvases = seen;
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((c) => [...c.addedNodes]))
        if (node instanceof HTMLCanvasElement)
          seen.push({ width: node.width, height: node.height });
    }).observe(document.querySelector("#root")!, { childList: true, subtree: true });
  });
  const canvases = page.locator(".pa-admin-board-host canvas");
  const check = async () => {
    await page.getByRole("button", { name: "Run check" }).click();
    await expect(indicator(page, "Board drawing")).toContainText("Ready", { timeout: 30_000 });
    // Drawn once and taken down again: nothing keeps running while Admin is open.
    await expect(canvases).toHaveCount(0);
  };
  await check();

  // Away and back. The leak §1.18 guards against survives exactly
  // this and is invisible in a screenshot.
  await page.getByRole("link", { name: "Lobby" }).click();
  await expect(page).toHaveURL(/\/play$/);
  await page.goBack();
  await check();
  const drawn = await page.evaluate(
    () =>
      (window as unknown as { __canvases: { width: number; height: number }[] }).__canvases,
  );
  expect(drawn, "one canvas a check, in the same page").toHaveLength(2);
  for (const canvas of drawn) {
    expect(canvas.width).toBeGreaterThan(0);
    expect(canvas.height).toBeGreaterThan(0);
  }

  assertClean();
});

test("P1-E: a client-side route serves the app, and /api stays API", async ({ page }) => {
  await page.goto("/play");
  await expect(page.getByRole("heading", { name: "PROXIC ARENA" })).toBeVisible();

  // Signed in: a stranger gets the same 401 for every address, real
  // or not (owner 2026-10-24), so only a signed-in caller can tell.
  await signIn(page);
  const api = await page.request.get("/api/does-not-exist");
  expect(api.status()).toBe(404);
  // The SPA fallback must not hand JSON clients an HTML page.
  expect(api.headers()["content-type"]).toContain("application/json");
});

/**
 * The server and the client halves of §1.27 must agree.
 *
 * Ktor serves index.html for every unmatched path, so the server
 * cannot tell an unknown React route from a known one. React answers
 * it by going home -- Sign in for a stranger, the Lobby when signed in
 * -- and never with a page of its own (owner 2026-10-24: the old "Not
 * found" placeholder told a stranger about the app's insides).
 */
test("an unknown address goes to Sign in for a stranger, and to the Lobby when signed in", async ({
  page,
}) => {
  const response = await page.goto("/no/such/page");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByText(/Not implemented|Not found|Foundation Build|Rules engine/),
  ).toHaveCount(0);

  await signIn(page);
  await page.goto("/accounts");
  await expect(page).toHaveURL(/\/play$/);
  // Spec 0244: the old Server check page's address is one of these now.
  await page.goto("/status");
  await expect(page).toHaveURL(/\/play$/);
  await expect(page.getByRole("heading", { level: 1, name: "Lobby" })).toBeVisible();
});

/**
 * §1.80 — WebSocket disconnect.
 *
 * The UI must distinguish a dropped connection from a healthy one. The
 * page's own live connection goes through a switch here: cut, it and every
 * try to reconnect fail, as with the network away; put back, the next works.
 */
test("§1.80: a dropped WebSocket is reported, not left showing Ready, and Ready again once back", async ({
  page,
}) => {
  let cut = false;
  const open: { close: () => Promise<void> }[] = [];
  await page.routeWebSocket(/\/ws\/user/, (socket) => {
    if (cut) {
      void socket.close();
      return;
    }
    const server = socket.connectToServer();
    open.push({
      close: async () => {
        await server.close();
        await socket.close();
      },
    });
  });
  await signIn(page);
  await page.goto(CHECKS);
  const live = indicator(page, "Live connection");
  await expect(live).toContainText("Ready");
  expect(open.length, "the live connection went through the switch").toBeGreaterThan(0);

  cut = true;
  for (const socket of open) await socket.close();
  await expect(live).not.toContainText("Ready", { timeout: 10_000 });
  await expect(live).toContainText(/Reconnecting|Disconnected/, { timeout: 10_000 });

  cut = false;
  await expect(live).toContainText("Ready", { timeout: 40_000 });
});
