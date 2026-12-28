// Playwright §1.78–§1.80, acceptance tests P1-C and P1-L.
//
// Runs against the ACTUAL running application, not a dev
// server and not a mock. By default that is the production Docker
// stack on 127.0.0.1:8080, which is what makes P1-C evidence rather
// than a screenshot I looked at once.
//
// Override with PROXIC_E2E_URL to point at another TEST stack. Never at
// the live site: many specs delete the account's decks, close its room and
// end its game. Only production.spec.ts is safe there.

import { defineConfig, devices } from "@playwright/test";
// PROXIC_E2E_CPU=4 slows every page's CPU (ci/speed/ci-speed.mjs); off by default.
import "./e2e/cpu-slowdown";

// The game specs (frontend/e2e/match*.spec.ts) play real games and take
// ~90% of the suite's time; CI deals them over several machines by
// measured time (ci/tests/browser-shard.mjs) and runs everything else on one.
// One pattern and its complement, so every spec is in exactly one
// project and a new spec can never fall between them. Kept in step with
// MATCH_SPEC in ci/tests/browser-shard.mjs. Run with no --project, both run.
const MATCH_SPEC = /(^|[\\/])match[^\\/]*\.spec\.ts$/;

const chromium = {
  ...devices["Desktop Chrome"],
  // AGENTS UI-006 (owner 2026-10-30): the supported screen is a
  // 1920x1080 desktop or laptop; smaller is best effort, not tested.
  viewport: { width: 1920, height: 1080 },
  ...(process.env.PROXIC_E2E_CHANNEL === "bundled"
    ? {}
    : { channel: process.env.PROXIC_E2E_CHANNEL ?? "msedge" }),
};

// The specs every engine runs (P11-E13's hidden tab; spec 0121's WebP
// pictures; spec 0122's early game connection, ; spec 0136's game
// played to its end; Phase 12 Gate 9's match-screens, which has tests only with PROXIC_SCREENS,
// run by hand; spec 0259's header and room-name checks, pages-browsers), as projects named for the engines in PROXIC_E2E_ENGINES
// ("firefox,webkit": CI's engines job), Playwright's bundled ones. Without it, none: a plain run here never starts Firefox (it
// doesn't start on the owner's PC; the owner's choice). Chromium runs them
// in "other", or "match" for a game spec. Here a test gets the page limit
// (45 s), so a game spec on this list sets its own.
const ENGINE_SPEC =
  /(^|[\\/])(hidden-tab|match-webp-pictures|match-early-connection|match-game-numbers|match-screens|pages-browsers)\.spec\.ts$/;
const ENGINES: Record<string, string> = { firefox: "Desktop Firefox", webkit: "Desktop Safari" };
const engines = (process.env.PROXIC_E2E_ENGINES ?? "")
  .split(",")
  .filter((name) => name in ENGINES)
  .map((name) => ({
    name,
    testMatch: ENGINE_SPEC,
    use: { ...devices[ENGINES[name]!], viewport: { width: 1920, height: 1080 } },
  }));

export default defineConfig({
  testDir: "./e2e",
  // The stack is slow to settle on a cold start: Postgres health,
  // then the worker handshake.
  timeout: 45_000,
  expect: { timeout: 15_000 },
  // One retry on CI only, 0 here (owner 2026-11-28, "Sweep + one logged
  // retry"; AGENTS TEST-013 item 4). A test that passes only on its retry is
  // a flake, never a pass: Playwright marks it "flaky" in the JSON report
  // below, and ci/tests/flaky-report.mjs lists it in the job summary and as a
  // warning at its first attempt's failing line; that attempt's trace and
  // screenshot stay in test-results/ (retain-on-failure keeps every failed
  // attempt's) and are uploaded. A test that fails twice fails the job.
  retries: process.env.CI ? 1 : 0,
  // One worker, because every spec drives ONE server with ONE deck
  // database. Run in parallel, decks.spec and sharing.spec clear and
  // re-import the same account's decks at the same time, and the
  // loser fails for reasons that have nothing to do with the code --
  // which is worse than a slower suite: it teaches you to re-run
  // failures instead of reading them.
  workers: 1,
  // CI also writes the JSON report ci/tests/flaky-report.mjs reads (PROXIC_E2E_JSON
  // names it when a job runs Playwright more than once).
  reporter: process.env.CI
    ? [
        ["list"],
        ["json", { outputFile: process.env.PROXIC_E2E_JSON ?? "playwright-report/results.json" }],
      ]
    : [["list"]],
  use: {
    baseURL: process.env.PROXIC_E2E_URL ?? "http://127.0.0.1:8080",
    // P11 test sweep (2026-11-28), habit 4: no action waits for ever. Without
    // a bound, a click or a read of an element that has gone (a question
    // answered, a window closed) waited out the test's own timeout, 10-25
    // minutes of a CI machine. A game loop's own actions use a shorter bound
    // and look again (match-helpers.ts SOON, orLookAgain); this is the net
    // under everything else. Waits that are meant to be long say so.
    actionTimeout: 60_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // On the owner's PC the Claude app is a packaged Windows app, so Windows
  // moves Playwright's default browser folder into the app's own storage,
  // where Firefox cannot find its parts ("spawn UNKNOWN"). The browsers live
  // in the working folder's tools\ms-playwright instead (the user setting
  // PLAYWRIGHT_BROWSERS_PATH; C:\ms-playwright until 2026-12-22), where Firefox, WebKit and the bundled Chromium all start.
  // Edge ships with Windows, is the same engine as Chromium, and launches too.
  //
  // `channel` is the documented way to use an installed browser. On
  // a Linux CI runner the bundled Chromium works, so PROXIC_E2E_
  // CHANNEL can be left unset there.
  //
  // "warm-up" loads the sign-in, the lobby and the Admin page once
  // before "other" starts, so its first tests (admin, auth) are not the ones
  // that meet a cold stack (e2e/warm-up.setup.ts). Run with --project=other,
  // it runs first by itself.
  projects: [
    // A game test's trace is large (a 20-minute game, about 500 MB of screen
    // pictures), and Playwright writes it, after a failure, within the
    // project's timeout: at 45 s it was cut off and would not open
    // . Every game test sets its own limit (test.setTimeout or
    // describe.configure), so this 5 minutes bounds only the cleanup and the
    // trace's writing, never a game.
    { name: "match", testMatch: MATCH_SPEC, use: chromium, timeout: 300_000 },
    { name: "warm-up", testMatch: /(^|[\\/])warm-up\.setup\.ts$/, use: chromium },
    { name: "other", testIgnore: MATCH_SPEC, use: chromium, dependencies: ["warm-up"] },
    ...engines,
  ],
});
