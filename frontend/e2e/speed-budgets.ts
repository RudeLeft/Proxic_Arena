// Spec 0095's speed budgets and the judge of a run's numbers against them, shared by
// e2e/match-speed.spec.ts (one game, locally or on CI) and ci/speed/speed-median.mjs (spec 0280,
// Decision 156: the daily run on GitHub judges the median of 5 games). Plain TypeScript
// only -- no Playwright -- so Node reads it as it is (its type stripping).

/**
 * Spec 0095's budgets. Frames in ms; JavaScript in ms per second of the
 * moment (CPU slowed 4x); re-renders per game update; repaints per second.
 *
 * Set from the measured runs (As built, 2026-11-16; owner's PC, headless
 * Edge), as the spec says when a measured machine differs (0090's lesson):
 * - p95 at real speed 20, not 17: headless frames jitter to 17.1-18.0 on
 *   their own (before and after alike).
 * - the game's end has its own frame budgets: one frame of 100-135 ms
 *   about 7 s into it, and p95 up to 23 at real speed, before and after
 *   alike, with no long task of the page's own in Chrome's trace --
 *   flagged to the owner.
 * - (0095) JavaScript at 4x 130 for both, not 80 and 70 (set again by 0096,
 *   below): the page's JavaScript per
 *   second fell little (a cast 73-125 after, 89-97 before; combat 80-97
 *   after, 95-98 before), though its renders halved: what is left is the
 *   board's own drawing per game update -- flagged to the owner.
 * - a repaint loop is what idle must not have: under 1 a second (a single
 *   repaint in 6 s, 0.2, was seen once in a while on the waiting page).
 * The re-render budgets are the spec's.
 * - frame budgets raised from CI's first run (28e07b8, 2026-11-16): CI's
 *   headless frames come in 16.7 ms steps and its machine is slower --
 *   1x combat p95 33.4 / slowest 83.4, 4x combat slowest 100.1, 4x end
 *   p95 50. Frames now catch a page that runs at half speed or worse; the
 *   re-render, JavaScript and repaint budgets (all met on CI) are the
 *   real guards.
 * - 1x end slowest frame 200, not 150: the single slow frame at the game's
 *   end reached 159.9 locally (0093 A1 run). Spec 0096 found it: it is not
 *   this page's. Both players' pages run in this one browser and share its
 *   GPU process; at the end, the GPU process's main thread spends 100-160 ms
 *   in one raster flush of the OTHER page's tiles (SwiftShader's software GL,
 *   headless), and this page's frame waits for it. No task on either page's
 *   main thread. Kept at 200 (it is the test's, not a player's).
 *   P11-C6 follow-up (owner 2026-11-25, "Measure one page"): the end is
 *   timed with the other page paused (guestPaused). With it paused, the
 *   GPU process still spent 250 ms finishing one of THIS page's frames as
 *   its end banner came (SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass,
 *   headless; trace, 1x); in headed Edge the end's slowest frame was 66.7.
 *   (Both use the PC's graphics chip: WebGL names the same NVIDIA renderer
 *   headless and headed; why headless finishes that frame so slowly is not
 *   known.) The 200 stays (owner), judged only
 *   in a window (owner 2026-11-26: misses' [headed], below).
 * - Spec 0096 (the board keeps its cards): JavaScript at 4x 100 for a cast
 *   and 88 for a combat -- not the spec's 80 and 70, which were not met:
 *   after, a cast 65-87 and a combat 78-84 over three runs (before, 81-126
 *   and 91-108). A cast's numbers swing with the game (how many updates the
 *   moment holds), so its budget sits above them; combat's sits between
 *   after and before. What is left is React's own walk of the board, the
 *   glide pass, and the test's own polling (about 17-20 of it). Enforced
 *   off CI only (0095 A1); HEAD's page fails one or both in every run.
 * - P11-C6 follow-up (owner 2026-11-25, "Work per update"): the per-second
 *   JavaScript budgets (0096's 80/70, loosened to 100/88) are retired. A
 *   per-second figure follows the bot's pace as much as the page (a bot that
 *   stopped waiting 200 ms for combat doubled it, the page unchanged). The 4x
 *   cast and combat are now held to the page's own JavaScript per game
 *   update (pageMsPerUpdate4x, ms): a CPU profile of the moment, every sample
 *   given to whoever's script was running (page-share.ts), the test's own
 *   work (Playwright's scripts, the recorder) taken out and everything
 *   else (garbage collection too) left in. On the owner's PC (9 runs,
 *   2026-11-25, nothing else busy) a cast read 6.5-10.5 ms (higher when the
 *   moment catches fewer updates) and a combat 5.0-7.5; the limits sit
 *   above the slowest by about the runs' spread: cast 12, combat 8.5. (With
 *   a PC game running, a combat read 9.1.) A page busy 5 ms more
 *   on each message read 13.2 and 10.4 and failed both (As built: P11-C6
 *   follow-up). Printed, not enforced, on CI, as the other timings.
 *   ScriptDuration per second is still printed.
 * - Spec 0152 (owner 2026-12-05, "Re-measure, enforce"): the timings are
 *   enforced on CI too, each machine kind held to its own table (below),
 *   each limit the highest value its runs printed plus 25%, rounded up (a
 *   frame limit to a whole 5 ms, a JavaScript one to a whole ms). CI: the
 *   34 green runs of 2026-12-03 to 2026-12-05 (b1847c05 ... c374c90f; the
 *   data and the rule are in docs/features/0152-faster-testing.md, As
 *   built). The owner's PC: its runs of that day (the same place). The
 *   counts below them (re-renders, repaints) are the same everywhere.
 */
export const CI_TIMINGS = {
  frames: {
    1: { p95: 85, worst: 170, endP95: 65, endWorst: 200 },
    4: { p95: 125, worst: 275, endP95: 65, endWorst: 200 },
  },
  pageMsPerUpdate4x: { combat: 22, cast: 41 },
} as const;
// The owner's PC: a limit is raised to the highest of its five runs of
// 2026-12-05 plus 25% only where those came that close (combat 8.74 against
// 8.5 failed one run, and a cast read 14.4 in the test-tooling research's);
// every other limit stays as 0095/0096 set it.
export const LOCAL_TIMINGS = {
  frames: {
    1: { p95: 40, worst: 125, endP95: 40, endWorst: 200 },
    4: { p95: 45, worst: 150, endP95: 67, endWorst: 200 },
  },
  pageMsPerUpdate4x: { combat: 11, cast: 18 },
} as const;
export const SPEED_BUDGETS = {
  ...(process.env.CI ? CI_TIMINGS : LOCAL_TIMINGS),
  gameScreenPerUpdate: 2,
  seatPerUpdate: 2,
  idlePaintsPerSecond: 1,
} as const;

export type Scene = "idle" | "hover" | "cast" | "combat" | "end";

export interface Row {
  scene: Scene;
  cpu: number;
  seconds: number;
  board: number;
  frames: { n: number; p50: number; p95: number; worst: number; worstAt: number };
  scriptMsPerSecond: number;
  taskMsPerSecond: number;
  rendersPerSecond: number;
  commitsPerSecond: number;
  updates: number;
  gameScreenRenders: number;
  seatRenders: number;
  gameScreenPerUpdate: number | null;
  seatPerUpdate: number | null;
  /**
   * P11-C6 follow-up (4x cast and combat): from the CPU profile, the page's
   * own JavaScript per game update -- everything but the test's own, garbage
   * collection included -- and the test's own (pageShare), ms.
   */
  pageMsPerUpdate?: number;
  testMsPerUpdate?: number;
  paintsPerSecond?: { acting: number; waiting: number };
  /**
   * What repainted, when a page did: each Paint's ms from the moment's
   * start and the node Chrome names (CI 9d9b399 failed on 1.5 a second
   * with nothing saying what painted), and the looks still playing on
   * each page as the moment began.
   */
  painters?: { acting: string[]; waiting: string[] };
  playing?: { acting: string[]; waiting: string[] };
}

/** Every budget this run missed, in words. */
// Timings on CI's shared machines swing run to run (frames 33-67 ms and
// JavaScript 130-184 ms/s at 4x on the same commit, 28e07b8 and 726c14d), so
// until spec 0152 they were printed there, not enforced, and the page grew
// slower unseen (the 4x cast's 12 ms was passed on every CI run from 1.82.0
// on). Since 0152 they are enforced everywhere, CI against its own measured
// table (CI_TIMINGS): wide enough for its swing, so a miss is the page. The
// counts -- re-renders per update and idle repaints -- do not depend on the
// machine and were always enforced everywhere.

/**
 * P11-C6 second follow-up (owner 2026-11-26, "Time it in a window"): the
 * game end's slowest frame is judged only in a window ([headed]: `npx
 * playwright test e2e/match-speed.spec.ts --headed`, Edge on the fixed
 * machine's graphics chip, as a player sees it). Headless, the GPU process
 * took 250 ms to finish the end banner's frame (As built: P11-C6 follow-up),
 * so there it is printed, not judged. CI has no screen: its runs
 * are headless, so CI never judges that one frame; its other timings are
 * judged against CI_TIMINGS (spec 0152).
 */
export function misses(
  rows: Row[],
  cpu: 1 | 4,
  headed: boolean,
  budgets: typeof SPEED_BUDGETS = SPEED_BUDGETS,
): string[] {
  const out: string[] = [];
  const timed: string[] = [];
  const frames = budgets.frames[cpu];
  for (const row of rows) {
    const at = `${cpu}x ${row.scene}`;
    const p95 = row.scene === "end" ? frames.endP95 : frames.p95;
    if (row.frames.p95 > p95) timed.push(`${at}: frame p95 ${row.frames.p95} > ${p95}`);
    const worst = row.scene === "end" ? frames.endWorst : frames.worst;
    if (row.frames.worst > worst) {
      const miss = `${at}: slowest frame ${row.frames.worst} > ${worst}`;
      if (row.scene === "end" && !headed)
        console.log(`[speed] judged only in a window (--headed), not here: ${miss}`);
      else timed.push(miss);
    }
    if (cpu === 4 && (row.scene === "combat" || row.scene === "cast")) {
      const limit = budgets.pageMsPerUpdate4x[row.scene];
      const ms = row.pageMsPerUpdate;
      if (ms === undefined) timed.push(`${at}: the page's JavaScript per update was not measured`);
      else if (ms > limit)
        timed.push(`${at}: the page's JavaScript ${ms} ms per update > ${limit}`);
    }
    // Re-renders per game update: the moments the game sends updates in.
    if (row.scene === "cast" || row.scene === "combat" || row.scene === "end") {
      const updates = Math.max(1, row.updates);
      if (row.gameScreenRenders / updates > budgets.gameScreenPerUpdate)
        out.push(
          `${at}: GameScreen drew ${row.gameScreenRenders} times for ${row.updates} updates`,
        );
    }
    // A plate's own renders, outside a life count (no life changes in a cast).
    if (row.scene === "cast") {
      const updates = Math.max(1, row.updates);
      if (row.seatRenders / updates > budgets.seatPerUpdate)
        out.push(`${at}: each plate drew ${row.seatRenders} times for ${row.updates} updates`);
    }
    if (row.paintsPerSecond) {
      const { acting, waiting } = row.paintsPerSecond;
      if (acting >= budgets.idlePaintsPerSecond)
        out.push(`${at}: the acting player's page repainted ${acting} times a second`);
      if (waiting >= budgets.idlePaintsPerSecond)
        out.push(`${at}: the waiting player's page repainted ${waiting} times a second`);
    }
  }
  return [...timed, ...out];
}
