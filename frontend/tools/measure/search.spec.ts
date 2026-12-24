// Spec 0273 -- the card search, measured in the real app (not part of the
// browser suite). Against a local stack holding a full-size card list, signed
// in as the test administrator, at 1920 x 1080, in the installed Chrome and
// Edge and Playwright's Firefox:
//
//   PROXIC_E2E_URL=http://127.0.0.1:8084 npx playwright test -c playwright.measure.config.ts \
//     search --project chromium
//
// Per browser: the first open with nothing kept (the file downloaded), then
// three opens with the file kept (the spec's marks: filters ready within 1 s
// of opening, every pick's counts back within 0.2 s); the index's memory
// (Chrome and Edge, read through DevTools); the first open over Phase 11's
// "slow 4G" link; and that no other page asks for the file. Results print as
// JSON lines, and go to PROXIC_SEARCH_OUT when it names a file.

import {
  chromium,
  expect,
  firefox,
  test,
  type Browser,
  type Page,
  type Response,
} from "@playwright/test";
import { appendFileSync } from "node:fs";
import { signIn } from "../../e2e/helpers";
import { LINKS, relay } from "./link";

const TARGET = new URL(process.env.PROXIC_E2E_URL ?? "http://127.0.0.1:8080");
const screen = { viewport: { width: 1920, height: 1080 } };

interface Measured {
  printings: number;
  bytes: number;
  timings: Record<string, number>;
  readyFromStart: number;
  readyFromOpen: number;
  picks: { label: string; ms: number; workerMs: number; results: number }[];
  error?: string;
}

type Kept = { __search?: Measured };

function report(row: Record<string, unknown>): void {
  const line = JSON.stringify(row);
  console.log(line);
  if (process.env.PROXIC_SEARCH_OUT) appendFileSync(process.env.PROXIC_SEARCH_OUT, line + "\n");
}

/** Open the measuring page and wait for its numbers; the search file's request with them. */
async function measure(
  page: Page,
  path = "/dev/search",
): Promise<{ measured: Measured; file: { kb: number; ms: number } | null }> {
  let file: { kb: number; ms: number } | null = null;
  let done: Promise<void> = Promise.resolve();
  const seen = (response: Response) => {
    if (!/\/api\/cards\/search\/[0-9a-f]+$/.test(response.url())) return;
    done = (async () => {
      await response.finished();
      const sizes = await response.request().sizes();
      const timing = response.request().timing();
      file = { kb: Math.round(sizes.responseBodySize / 1024), ms: Math.round(timing.responseEnd) };
    })().catch(() => undefined);
  };
  page.on("response", seen);
  await page.goto(path);
  await page.waitForFunction(() => (window as unknown as Kept).__search !== undefined, null, {
    timeout: 10 * 60_000,
  });
  const measured = (await page.evaluate(() => (window as unknown as Kept).__search)) as Measured;
  await done;
  page.off("response", seen);
  expect(measured.error, "the search opened").toBeUndefined();
  return { measured, file };
}

function summary(measured: Measured) {
  const picks = measured.picks.map((p) => p.ms);
  return {
    printings: measured.printings,
    fileKB: Math.round(measured.bytes / 1024),
    readyFromStartMs: Math.round(measured.readyFromStart),
    readyFromOpenMs: Math.round(measured.readyFromOpen),
    timings: Object.fromEntries(
      Object.entries(measured.timings).map(([k, v]) => [k, Math.round(v)]),
    ),
    pickMaxMs: Math.round(Math.max(...picks)),
    pickMedianMs: Math.round([...picks].sort((a, b) => a - b)[Math.floor(picks.length / 2)]!),
    picks: measured.picks.map((p) => [p.label, Math.round(p.ms), p.results]),
  };
}

const BROWSERS: [string, () => Promise<Browser>][] = [
  ["Chrome", () => chromium.launch({ channel: "chrome" })],
  ["Edge", () => chromium.launch({ channel: "msedge" })],
  ["Firefox", () => firefox.launch()],
];

test.describe("card search speed (spec 0273)", () => {
  test.skip(
    ({ browserName }) => browserName !== "chromium",
    "each browser is launched by the test itself",
  );

  for (const [name, launch] of BROWSERS) {
    test(name, async () => {
      const browser = await launch();
      try {
        const context = await browser.newContext({ ...screen, baseURL: TARGET.origin });
        const page = await context.newPage();
        await signIn(page);
        await page.waitForLoadState("networkidle");

        // No other page asks for the file.
        const asked: string[] = [];
        page.on("request", (r) => {
          if (r.url().includes("/api/cards/search")) asked.push(`${page.url()} -> ${r.url()}`);
        });
        for (const path of ["/play", "/decks", "/hall", "/account", "/admin"]) {
          await page.goto(path);
          await page.waitForLoadState("networkidle");
        }
        report({ browser: name, otherPagesAskedForTheFile: asked });
        expect(asked).toEqual([]);

        const first = await measure(page);
        report({
          browser: name,
          open: "first, nothing kept",
          file: first.file,
          ...summary(first.measured),
        });
        for (let i = 1; i <= 3; i += 1) {
          await page.goto("about:blank");
          const kept = await measure(page);
          report({
            browser: name,
            open: `file kept ${i}`,
            file: kept.file,
            ...summary(kept.measured),
          });
          expect(kept.measured.readyFromOpen, "filters ready within 1 s").toBeLessThan(1_000);
          for (const pick of kept.measured.picks) expect(pick.ms, pick.label).toBeLessThan(200);
        }

        if (name !== "Firefox") {
          // The index's memory: built once more on the page's own thread, read through DevTools.
          const cdp = await context.newCDPSession(page);
          await cdp.send("Performance.enable");
          const heap = async () => {
            await cdp.send("HeapProfiler.collectGarbage");
            const { metrics } = await cdp.send("Performance.getMetrics");
            return metrics.find((m) => m.name === "JSHeapUsedSize")!.value;
          };
          await page.goto("/dev/search");
          await page.waitForFunction(() => (window as unknown as Kept).__search !== undefined);
          const without = await heap();
          await measure(page, "/dev/search?inPage=1");
          const withIndex = await heap();
          report({
            browser: name,
            pageHeapMB: Math.round(without / 2 ** 20),
            pageHeapWithIndexMB: Math.round(withIndex / 2 ** 20),
            indexMB: Math.round((withIndex - without) / 2 ** 20),
          });
        }
        await context.close();

        // The first open over slow 4G, nothing kept.
        const link = await relay(LINKS.slow4g!, {
          host: TARGET.hostname,
          port: Number(TARGET.port || 80),
        });
        try {
          const slow = await browser.newContext({
            ...screen,
            baseURL: `http://127.0.0.1:${link.port}`,
          });
          const slowPage = await slow.newPage();
          await signIn(slowPage);
          await slowPage.waitForLoadState("networkidle");
          const cold = await measure(slowPage);
          report({
            browser: name,
            open: "first, slow 4G, nothing kept",
            file: cold.file,
            ...summary(cold.measured),
          });
          await slow.close();
        } finally {
          await link.close();
        }
      } finally {
        await browser.close();
      }
    });
  }
});
