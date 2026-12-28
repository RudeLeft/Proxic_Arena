// The daily speed run's judge (spec 0280, Decision 156; docs/build-and-test/TESTING.md T11).
// One speed game on a shared GitHub machine swings too much to hold up a push (1.125.0
// needed three re-runs for "45 ms per update against a 41 limit"), so the speed test runs
// once a day on 5 machines (.github/workflows/speed-daily.yml) and this judges the MEDIAN
// of each number against the same limits (frontend/e2e/speed-budgets.ts, CI_TIMINGS:
// unchanged). No limit is loosened: a number fails when its middle value of 5 is over.
//
//   node ci/speed/speed-median.mjs <folder> [<folder> ...]   each folder one game's speed-1x.json
//                                                      and speed-4x.json; exit 1 on a miss
//   node ci/speed/speed-median.mjs --self-test
//
// It writes a table of every judged number (its 5 values, median and limit) to stdout and,
// on GitHub, to the job summary.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const budgetsModule = new URL("../../frontend/e2e/speed-budgets.ts", import.meta.url);

export const median = (values) => {
  const v = values.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return undefined;
  return v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2;
};
const ratio = (a, b) => a / Math.max(1, b);

/** One row per moment whose every judged number is the median of the games' (rows: Row[] per game). */
export function medianRows(games) {
  const scenes = [...new Set(games.flatMap((rows) => rows.map((r) => r.scene)))];
  return scenes.map((scene) => {
    const rows = games.map((g) => g.find((r) => r.scene === scene)).filter(Boolean);
    const updates = Math.round(median(rows.map((r) => r.updates)) ?? 0);
    const per = (f) => median(rows.map((r) => ratio(f(r), r.updates)));
    const paints = rows.every((r) => r.paintsPerSecond)
      ? { acting: median(rows.map((r) => r.paintsPerSecond.acting)), waiting: median(rows.map((r) => r.paintsPerSecond.waiting)) }
      : undefined;
    return {
      scene,
      cpu: rows[0].cpu,
      games: rows.length,
      updates,
      frames: { p95: median(rows.map((r) => r.frames.p95)), worst: median(rows.map((r) => r.frames.worst)) },
      pageMsPerUpdate: median(rows.map((r) => r.pageMsPerUpdate)),
      // The re-render counts are judged per update: the median of each game's own ratio.
      gameScreenRenders: (per((r) => r.gameScreenRenders) ?? 0) * Math.max(1, updates),
      seatRenders: (per((r) => r.seatRenders) ?? 0) * Math.max(1, updates),
      ...(paints ? { paintsPerSecond: paints } : {}),
      values: rows,
    };
  });
}

/** Reads every folder's speed-<cpu>x.json: { 1: Row[][], 4: Row[][], missing: [] }. */
export function readGames(folders) {
  const out = { 1: [], 4: [], missing: [] };
  for (const dir of folders)
    for (const cpu of [1, 4]) {
      const file = join(dir, `speed-${cpu}x.json`);
      if (!existsSync(file)) {
        out.missing.push(file);
        continue;
      }
      const { rows } = JSON.parse(readFileSync(file, "utf8"));
      if (Array.isArray(rows) && rows.length) out[cpu].push(rows);
      else out.missing.push(`${file} (no numbers)`);
    }
  return out;
}

const fmt = (n) => (n === undefined ? "-" : Math.round(n * 100) / 100);

export async function judge(folders, { need = 5, budgets } = {}) {
  const { misses, CI_TIMINGS, SPEED_BUDGETS } = await import(budgetsModule.href);
  const b = budgets ?? { ...SPEED_BUDGETS, ...CI_TIMINGS };
  const games = readGames(folders);
  const lines = ["### The daily speed run: the median of each number (spec 0280)", ""];
  const problems = [];
  for (const cpu of [1, 4]) {
    if (games[cpu].length < need) problems.push(`${cpu}x: ${games[cpu].length} of ${need} games gave their numbers`);
    if (!games[cpu].length) continue;
    const rows = medianRows(games[cpu]);
    lines.push(`**${cpu}x** (${games[cpu].length} games)`, "", "| moment | frame p95 | slowest frame | page JS per update | updates |", "|---|---|---|---|---|");
    for (const r of rows) {
      const each = (f) => r.values.map((v) => fmt(f(v))).join(", ");
      lines.push(
        `| ${r.scene} | ${fmt(r.frames.p95)} (${each((v) => v.frames.p95)}) | ${fmt(r.frames.worst)} (${each((v) => v.frames.worst)}) | ${cpu === 4 && (r.scene === "cast" || r.scene === "combat") ? `${fmt(r.pageMsPerUpdate)} (${each((v) => v.pageMsPerUpdate)}) / ${b.pageMsPerUpdate4x[r.scene]}` : "-"} | ${r.updates} |`,
      );
    }
    lines.push("", `limits (${cpu}x): ${JSON.stringify(b.frames[cpu])}`, "");
    // GitHub has no screen: the game end's slowest frame is judged only in a window, as in the spec.
    problems.push(...misses(rows, cpu, false, b).map((m) => `median of ${games[cpu].length}: ${m}`));
  }
  if (games.missing.length) lines.push(`Missing: ${games.missing.join(", ")}`, "");
  lines.push(problems.length ? `**FAILED**\n\n${problems.map((p) => `- ${p}`).join("\n")}` : "**Passed:** every median within its limit.");
  return { ok: problems.length === 0, problems, text: lines.join("\n") };
}

async function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  expect("median of 5", median([5, 1, 4, 2, 3]) === 3);
  expect("median of 4", median([1, 2, 3, 4]) === 2.5);
  expect("median ignores missing", median([undefined, 7, 9, 8]) === 8);
  const { CI_TIMINGS, SPEED_BUDGETS } = await import(budgetsModule.href);
  const b = { ...SPEED_BUDGETS, ...CI_TIMINGS };
  const row = (scene, cpu, o = {}) => ({
    scene,
    cpu,
    updates: 40,
    frames: { n: 100, p50: 16.7, p95: 33.4, worst: 50, worstAt: 0 },
    pageMsPerUpdate: scene === "cast" || scene === "combat" ? 10 : undefined,
    gameScreenRenders: 40,
    seatRenders: 20,
    paintsPerSecond: { acting: 0, waiting: 0 },
    ...o,
  });
  const game = (cpu, o = {}) => ["idle", "hover", "cast", "combat", "end"].map((s) => row(s, cpu, o[s] ?? {}));
  const run = async (games4) => {
    const { misses } = await import(budgetsModule.href);
    return misses(medianRows(games4), 4, false, b);
  };
  // One slow game of five does not fail; three do.
  const slowCast = { cast: { pageMsPerUpdate: b.pageMsPerUpdate4x.cast + 4 } };
  expect("one game over the cast limit of five passes", (await run([game(4, slowCast), game(4), game(4), game(4), game(4)])).length === 0);
  expect("three games over the cast limit of five fail", (await run([game(4, slowCast), game(4, slowCast), game(4, slowCast), game(4), game(4)])).some((m) => /cast/.test(m)));
  // Re-renders are judged per update, on the median of each game's own ratio.
  const redraws = { combat: { gameScreenRenders: 40 * (b.gameScreenPerUpdate + 1) } };
  expect("re-renders over in three of five fail", (await run([game(4, redraws), game(4, redraws), game(4, redraws), game(4), game(4)])).some((m) => /GameScreen/.test(m)));
  expect("re-renders over in two of five pass", (await run([game(4, redraws), game(4, redraws), game(4), game(4), game(4)])).length === 0);
  // Frames: the median p95 against the limit.
  const slowFrames = { combat: { frames: { n: 1, p50: 1, p95: b.frames[4].p95 + 10, worst: 50, worstAt: 0 } } };
  expect("frames over in three of five fail", (await run([game(4, slowFrames), game(4, slowFrames), game(4, slowFrames), game(4), game(4)])).some((m) => /frame p95/.test(m)));
  if (fails.length) {
    console.error(`speed-median self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log("speed-median self-test: ok (medians; one slow game of five passes, three fail; re-renders per update; frames)");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) await selfTest();
  else {
    if (!args.length) {
      console.error("usage: node ci/speed/speed-median.mjs <folder> [<folder> ...] | --self-test");
      process.exit(2);
    }
    const r = await judge(args);
    console.log(r.text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${r.text}\n`);
    process.exit(r.ok ? 0 : 1);
  }
}
