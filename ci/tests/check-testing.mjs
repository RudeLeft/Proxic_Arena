// The testing standard's checks (docs/build-and-test/TESTING.md). Each rule that
// is about the code is checked here, against a list of today's offenders that may only shrink
// (ci/tests/testing-offenders.json): a new offender fails, a listed one that grew fails, and a
// listed one that got better fails until the list is lowered (`--shrink` lowers it, and never
// raises or adds anything). The lists also may not grow against origin/main's copy.
//
//   node ci/tests/check-testing.mjs              the code rules (CI's checks job, the preflight gate)
//   node ci/tests/check-testing.mjs --shrink     lower the lists to what the code has now
//   node ci/tests/check-testing.mjs --overdue    the deadline rules, on the daily run (T7, T8, T10)
//   node ci/tests/check-testing.mjs --self-test
//
// T1  one way to play a test game: no test file defines its own copy of a shared helper (a
//     function with the name a helper file exports), and no game test drives the game with
//     its own `while (` loop instead of driveGame.
// T2  no fixed pause: each waitForTimeout( needs `// still:` (why the pause proves nothing
//     moves) on its line or the line above.
// T3  limits from one table: a game test (the "match" project, match-*.spec.ts) 300 s, a page
//     test 45 s (playwright.config.ts), a game's stuck watch (stepMs) 120 s. Over that needs
//     `// limit:` on its line or the line above.
// T5  files named by feature, never by spec number or "fixes"; a new file that starts a game
//     names its feature in T5features, and a feature has one game file.
// T6  every page marker a test names (a pa-, bf- or gs- class, a data- attribute) is on a page:
//     ci/tests/page-markers.mjs.
// T8  each open flake row (ROADMAP "Flakes") says "Open -- seen once", "Open -- seen twice" or
//     "Open -- not seen" (a suspicion); --overdue lists the ones seen twice.
// T9  a test stack is started only by ci/run/test-stack.sh.
// T7  (--overdue) a test in the close-call record for 7 days or more.
// T10 (--overdue) the last day's GitHub runs: a whole run over 30 min or a machine over 15 min
//     (T10budgets lists the machines allowed longer for now, by name prefix, in seconds).
//
// T4 is ci/tests/check-luck.mjs, T11 is ci/tests/browser-shard.mjs --check.
import { execFile, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { missingMarkers, pageSource, selfTest as markersSelfTest } from "./page-markers.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LISTS = join(root, "ci", "tests", "testing-offenders.json");
const E2E = join(root, "frontend", "e2e");

export const GAME_LIMIT = 300_000;
export const PAGE_LIMIT = 45_000;
export const WATCH_LIMIT = 120_000;
export const RUN_BUDGET = 30 * 60;
export const MACHINE_BUDGET = 15 * 60;
export const CLOSE_CALL_DAYS = 7;

const MAPS = ["T1copies", "T2pauses", "T3limits", "T3watch"];
const SETS = ["T1loops", "T5names", "T5unsorted"];

/** `1_200_000`, `30 * 60_000` -> the number; null if it isn't one. */
export function numberOf(expr) {
  const parts = expr.split("*").map((p) => p.trim().replace(/_/g, ""));
  if (!parts.every((p) => /^\d+$/.test(p))) return null;
  return parts.reduce((a, p) => a * Number(p), 1);
}

const reasoned = (lines, i, word) =>
  lines[i].includes(`// ${word}:`) || (i > 0 && /^\s*\/\/ /.test(lines[i - 1]) && lines[i - 1].includes(`${word}:`));

export const startsGame = (text) => /\b(startAMatch|startWithDecks)\(/.test(text);
export const isGameProject = (file) => /^match[^/]*\.spec\.ts$/.test(file);

/** What the code has now, for every code rule; `files` maps an e2e file name to its text. */
export function measure(files) {
  const out = { T1copies: {}, T1loops: [], T2pauses: {}, T3limits: {}, T3watch: {}, T5names: [], T5games: [] };
  const helpers = Object.keys(files).filter((f) => f.endsWith(".ts") && !f.endsWith(".spec.ts"));
  const exported = new Set();
  for (const h of helpers)
    for (const m of files[h].matchAll(/^export (?:async )?(?:function|const) ([A-Za-z0-9_]+)/gm)) exported.add(m[1]);
  for (const [file, text] of Object.entries(files)) {
    const lines = text.split(/\r?\n/);
    const pauses = lines.filter((l, i) => /\bwaitForTimeout\(/.test(l) && !reasoned(lines, i, "still")).length;
    if (pauses) out.T2pauses[file] = pauses;
    if (!file.endsWith(".spec.ts")) continue;
    let copies = 0;
    for (const m of text.matchAll(/^\s*(?:async )?function ([A-Za-z0-9_]+)|^\s*const ([A-Za-z0-9_]+) = (?:async )?\((?!\(?await\b)/gm))
      if (exported.has(m[1] ?? m[2])) copies++;
    if (copies) out.T1copies[file] = copies;
    if (isGameProject(file) && /\bwhile \(/.test(text) && !/\bdriveGame\(/.test(text)) out.T1loops.push(file);
    const table = isGameProject(file) ? GAME_LIMIT : PAGE_LIMIT;
    let limit = 0;
    let watch = 0;
    lines.forEach((l, i) => {
      for (const m of l.matchAll(/(?:describe\.configure\(\{\s*timeout:|test\.setTimeout\()\s*([0-9_][0-9_ *]*)/g)) {
        const n = numberOf(m[1]);
        if (n && n > table && !reasoned(lines, i, "limit")) limit = Math.max(limit, n);
      }
      for (const m of l.matchAll(/\bstepMs:\s*([0-9_][0-9_ *]*)/g)) {
        const n = numberOf(m[1]);
        if (n && n > WATCH_LIMIT && !reasoned(lines, i, "limit")) watch = Math.max(watch, n);
      }
    });
    if (limit) out.T3limits[file] = limit;
    if (watch) out.T3watch[file] = watch;
    if (/\d{4}|fixes|deep-dive|small/.test(file)) out.T5names.push(file);
    if (startsGame(text)) out.T5games.push(file);
  }
  for (const k of ["T1loops", "T5names", "T5games"]) out[k].sort();
  return out;
}

/** Each way the code and the lists disagree. */
export function compare(listed, now) {
  const errors = [];
  for (const k of MAPS) {
    const l = listed[k] ?? {};
    const n = now[k] ?? {};
    for (const f of new Set([...Object.keys(l), ...Object.keys(n)])) {
      const a = n[f] ?? 0;
      const b = l[f] ?? 0;
      if (a > b) errors.push(`${k} ${f}: ${a}, the list allows ${b} -- new offenders are refused (TESTING.md ${k.slice(0, 2)})`);
      else if (a < b) errors.push(`${k} ${f}: now ${a}, the list says ${b} -- lower the list: node ci/tests/check-testing.mjs --shrink`);
    }
  }
  for (const k of ["T1loops", "T5names"]) {
    const l = new Set(listed[k] ?? []);
    for (const f of now[k]) if (!l.has(f)) errors.push(`${k} ${f}: not on the list -- new offenders are refused (TESTING.md ${k.slice(0, 2)})`);
    for (const f of l) if (!now[k].includes(f)) errors.push(`${k} ${f}: no longer an offender -- take it off: node ci/tests/check-testing.mjs --shrink`);
  }
  const unsorted = new Set(listed.T5unsorted ?? []);
  const features = listed.T5features ?? {};
  const owner = {};
  for (const f of now.T5games) {
    if (unsorted.has(f)) continue;
    const feature = features[f];
    if (!feature) errors.push(`T5 ${f} starts a game: name its feature in T5features (one game file per feature), or put its checks in that feature's file`);
    else if (owner[feature]) errors.push(`T5 ${f} and ${owner[feature]} both start a game for "${feature}": one game file per feature`);
    else owner[feature] = f;
  }
  for (const f of unsorted) if (!now.T5games.includes(f)) errors.push(`T5unsorted ${f}: starts no game now -- take it off: node ci/tests/check-testing.mjs --shrink`);
  return errors;
}

/** Entries the lists hold above (or beside) the base's: the lists may only shrink. */
export function grown(base, listed) {
  const out = [];
  for (const k of MAPS)
    for (const [f, v] of Object.entries(listed[k] ?? {}))
      if (v > ((base[k] ?? {})[f] ?? 0)) out.push(`${k} ${f}: ${v}, origin/main's list ${(base[k] ?? {})[f] ?? 0}`);
  for (const k of SETS)
    for (const f of listed[k] ?? []) if (!(base[k] ?? []).includes(f)) out.push(`${k} ${f}: added`);
  for (const [name, v] of Object.entries(listed.T10budgets ?? {}))
    if (v > ((base.T10budgets ?? {})[name] ?? 0)) out.push(`T10budgets ${name}: ${v}, origin/main's ${(base.T10budgets ?? {})[name] ?? 0}`);
  return out;
}

/** The lists lowered to the code: smaller numbers, gone entries dropped; nothing raised or added. */
export function shrunk(listed, now) {
  const out = structuredClone(listed);
  for (const k of MAPS)
    for (const f of Object.keys(out[k] ?? {})) {
      const a = (now[k] ?? {})[f] ?? 0;
      if (a === 0) delete out[k][f];
      else if (a < out[k][f]) out[k][f] = a;
    }
  for (const k of ["T1loops", "T5names"]) out[k] = (out[k] ?? []).filter((f) => now[k].includes(f));
  out.T5unsorted = (out.T5unsorted ?? []).filter((f) => now.T5games.includes(f));
  return out;
}

/** The flake table's rows: test and status (the fourth cell). */
export function flakeRows(roadmap) {
  const sec = roadmap.split("## Flakes (AGENTS TEST-013)")[1]?.split(/\n## /)[0] ?? "";
  return sec
    .split(/\r?\n/)
    .filter((l) => l.startsWith("| ") && !l.startsWith("| Test |"))
    .map((l) => l.slice(2).split(" | "))
    .filter((c) => c.length >= 4)
    .map((c) => ({ test: c[0].trim(), status: c[3].trim() }));
}

const OPEN = /^Open\b/;
const OPEN_FORM = /^Open -- (seen once|seen twice|not seen)\b/;

export const flakeForm = (rows) =>
  rows.filter((r) => OPEN.test(r.status) && !OPEN_FORM.test(r.status))
    .map((r) => `T8 flake row ${r.test.slice(0, 70)}: an open row says "Open -- seen once", "Open -- seen twice" or "Open -- not seen"`);

export const twiceSeen = (rows) => rows.filter((r) => /^Open -- seen twice\b/.test(r.status));

/** T9: every `docker compose ... up` outside ci/run/test-stack.sh. */
export function stackStarts(files) {
  const out = [];
  for (const [file, text] of Object.entries(files)) {
    if (file === "ci/run/test-stack.sh" || file === "ci/tests/check-testing.mjs") continue;
    text.split(/\r?\n/).forEach((l, i) => {
      if (/docker[ -]compose\b[^|#]*\sup(\s|$)/.test(l) && !/^\s*(#|\/\/)/.test(l)) out.push(`T9 ${file}:${i + 1} starts a stack: use bash ci/run/test-stack.sh`);
    });
  }
  return out;
}

/** T7: tests in the close-call record on a day 7 or more days ago and still in it in the last 2. */
export function staleCloseCalls(records, now = Date.now()) {
  const first = {};
  const last = {};
  for (const { at, rows } of records)
    for (const r of rows) {
      const key = `${r.test} (${r.what})`;
      first[key] = Math.min(first[key] ?? Infinity, at);
      last[key] = Math.max(last[key] ?? 0, at);
    }
  const day = 86_400_000;
  return Object.keys(first)
    .filter((k) => now - first[k] >= CLOSE_CALL_DAYS * day && now - last[k] <= 2 * day)
    .sort()
    .map((k) => `T7 close call for ${Math.floor((now - first[k]) / day)} days: ${k}`);
}

/** T10: runs over 30 min and machines over 15 (or over their listed allowance). */
export function overBudget(runs, budgets = {}) {
  const out = [];
  for (const run of runs) {
    if (run.seconds > RUN_BUDGET) out.push(`T10 run ${run.id} (${run.branch}) took ${Math.round(run.seconds / 60)} min, budget 30`);
    for (const job of run.jobs) {
      const name = Object.keys(budgets).find((b) => job.name.startsWith(b));
      const allowed = name ? budgets[name] : MACHINE_BUDGET;
      if (job.seconds > allowed) out.push(`T10 run ${run.id} "${job.name}" took ${Math.round(job.seconds / 60)} min, budget ${Math.round(allowed / 60)}`);
    }
  }
  return out;
}

function e2eFiles() {
  const files = {};
  for (const f of readdirSync(E2E)) if (f.endsWith(".ts")) files[f] = readFileSync(join(E2E, f), "utf8");
  return files;
}

function stackFiles() {
  const files = {};
  const add = (dir, re) => {
    for (const f of readdirSync(join(root, dir), { recursive: true }).map((n) => n.replaceAll("\\", "/"))) if (re.test(f)) files[`${dir}/${f}`] = readFileSync(join(root, dir, f), "utf8");
  };
  add("ci", /\.(mjs|sh|py)$/);
  add("scripts", /\.(mjs|sh|py)$/);
  add(".github/workflows", /\.ya?ml$/);
  return files;
}

function baseLists() {
  try {
    return JSON.parse(execFileSync("git", ["show", "origin/main:ci/tests/testing-offenders.json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    return null;
  }
}

function checkCode() {
  const listed = JSON.parse(readFileSync(LISTS, "utf8"));
  const files = e2eFiles();
  const now = measure(files);
  const errors = [
    ...compare(listed, now),
    ...missingMarkers(files, pageSource(root)),
    ...flakeForm(flakeRows(readFileSync(join(root, "ROADMAP.md"), "utf8"))),
    ...stackStarts(stackFiles()),
  ];
  const base = baseLists();
  if (base) errors.push(...grown(base, listed).map((e) => `the lists may only shrink: ${e}`));
  else console.log("check-testing: no origin/main copy of the lists to compare (a first run, or no fetch)");
  for (const e of errors) console.log(e);
  const sum = (m) => Object.values(m).reduce((a, b) => a + b, 0);
  console.log(
    `check-testing: ${errors.length ? "FAIL" : "ok"} -- left on the lists: T1 ${sum(listed.T1copies)} copies, ${listed.T1loops.length} own loops; ` +
      `T2 ${sum(listed.T2pauses)} pauses; T3 ${Object.keys(listed.T3limits).length} limits, ${Object.keys(listed.T3watch).length} watches; ` +
      `T5 ${listed.T5names.length} names, ${listed.T5unsorted.length} unsorted game files`,
  );
  process.exit(errors.length ? 1 : 0);
}

const gh = (args) => execFileSync("gh", args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
const ghSoon = async (args) => (await promisify(execFile)("gh", args, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 })).stdout;

/** [work] on every item, ten at a time (one at a time, a week's records take longer than the job may); in order. */
export async function tenAtOnce(items, work) {
  const out = new Array(items.length);
  let next = 0;
  const lane = async () => {
    for (let i = next++; i < items.length; i = next++) out[i] = await work(items[i]);
  };
  await Promise.all(Array.from({ length: 10 }, lane));
  return out;
}

async function checkOverdue() {
  const listed = JSON.parse(readFileSync(LISTS, "utf8"));
  const found = twiceSeen(flakeRows(readFileSync(join(root, "ROADMAP.md"), "utf8"))).map((r) => `T8 flake seen twice and still open: ${r.test.slice(0, 100)}`);
  const since = Date.now() - (CLOSE_CALL_DAYS + 1) * 86_400_000;
  const arts = JSON.parse(gh(["api", "--paginate", "--slurp", "repos/{owner}/{repo}/actions/artifacts?per_page=100"]))
    .flatMap((p) => p.artifacts)
    .filter((a) => a.name.startsWith("close-calls-") && !a.expired && Date.parse(a.created_at) >= since);
  mkdirSync(join(root, "local", "tmp"), { recursive: true });
  const tmp = mkdtempSync(join(root, "local", "tmp", "overdue-"));
  const records = [];
  try {
    await tenAtOnce(arts, async (a) => {
      const dir = join(tmp, String(a.id));
      await ghSoon(["run", "download", String(a.workflow_run.id), "-n", a.name, "-D", dir]);
      const file = join(dir, "close-calls.json");
      if (existsSync(file)) records.push({ at: Date.parse(a.created_at), rows: JSON.parse(readFileSync(file, "utf8")) });
    });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  found.push(...staleCloseCalls(records));
  // Yesterday's passed runs; a run is timed from its latest attempt's start (a re-run of failed
  // machines is not counted as one long run), each machine by its own times.
  const from = Date.now() - 86_400_000;
  const passed = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--status", "success", "--limit", "100", "--json", "databaseId,headBranch,createdAt,startedAt"]))
    .filter((r) => Date.parse(r.createdAt) >= from);
  const runs = await tenAtOnce(passed, async (r) => {
    const t = (s) => Date.parse(s);
    const jobs = JSON.parse(await ghSoon(["api", `repos/{owner}/{repo}/actions/runs/${r.databaseId}/jobs?per_page=100`])).jobs
      .filter((j) => j.started_at && j.completed_at && j.conclusion !== "skipped");
    const latest = jobs.filter((j) => t(j.started_at) >= t(r.startedAt));
    return {
      id: r.databaseId,
      branch: r.headBranch,
      seconds: latest.length ? (Math.max(...latest.map((j) => t(j.completed_at))) - t(r.startedAt)) / 1000 : 0,
      jobs: jobs.map((j) => ({ name: j.name, seconds: (t(j.completed_at) - t(j.started_at)) / 1000 })),
    };
  });
  found.push(...overBudget(runs, listed.T10budgets));
  const text = found.length ? found.map((f) => `- ${f}`).join("\n") : "Nothing overdue.";
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY)
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Overdue (TESTING.md T7, T8, T10)\n\n${records.length} close-call records, ${runs.length} runs read.\n\n${text}\n`);
  process.exit(found.length ? 1 : 0);
}

async function selfTest() {
  let failed = 0;
  const ok = (cond, what) => {
    if (!cond) {
      failed++;
      console.log(`FAIL ${what}`);
    }
  };
  ok(numberOf("1_200_000") === 1_200_000 && numberOf("30 * 60_000") === 1_800_000 && numberOf("x * 2") === null, "numberOf");
  const files = {
    "game-driver.ts": "export function driveGame() {}\nexport const shot = () => 1;\n",
    "match-old-0123.spec.ts": [
      "test.describe.configure({ timeout: 900_000 });",
      "async function shot() {}",
      "await page.waitForTimeout(1500);",
      "// still: the board stays put",
      "await page.waitForTimeout(2000);",
      "await page.waitForTimeout(500); // still: nothing moves",
      "while (x) { startAMatch(h, g, d, {}); }",
      "driveGame([h, g], { stepMs: 390_000 });",
      "// limit: a whole long game, measured",
      "driveGame([h, g], { stepMs: 600_000 });",
    ].join("\n"),
    "match-new.spec.ts": "test.setTimeout(300_000);\nconst shot = async (p) => p;\nstartAMatch(h, g, d, { deal: {} });\ndriveGame([h, g], {});\n",
    "pages.spec.ts": "test.setTimeout(60_000);\n",
  };
  const now = measure(files);
  ok(now.T1copies["match-old-0123.spec.ts"] === 1 && now.T1copies["match-new.spec.ts"] === 1, "T1 copies counted by exported name");
  ok(now.T1loops.join() === "", "T1: a file that calls driveGame has no own loop");
  ok(measure({ "match-x.spec.ts": "while (go) {}" }).T1loops.join() === "match-x.spec.ts", "T1: a while loop without driveGame");
  ok(now.T2pauses["match-old-0123.spec.ts"] === 1, "T2: only the pause with no `still:` reason counts");
  ok(now.T3limits["match-old-0123.spec.ts"] === 900_000 && !now.T3limits["match-new.spec.ts"], "T3: a game test over 300 s counts, at 300 s not");
  ok(now.T3limits["pages.spec.ts"] === 60_000, "T3: a page test over 45 s counts");
  ok(now.T3watch["match-old-0123.spec.ts"] === 390_000, "T3: a stuck watch over 120 s counts, one with a `limit:` reason not");
  ok(now.T5names.join() === "match-old-0123.spec.ts", "T5: a spec number in the name");
  ok(now.T5games.join() === "match-new.spec.ts,match-old-0123.spec.ts", "T5: the files that start a game");
  const listed = { T1copies: { "match-old-0123.spec.ts": 1 }, T1loops: [], T2pauses: { "match-old-0123.spec.ts": 2 }, T3limits: { "match-old-0123.spec.ts": 900_000, "pages.spec.ts": 60_000 }, T3watch: { "match-old-0123.spec.ts": 390_000 }, T5names: ["match-old-0123.spec.ts"], T5unsorted: ["match-old-0123.spec.ts"], T5features: {}, T10budgets: {} };
  const errs = compare(listed, now);
  ok(errs.some((e) => e.startsWith("T1copies match-new.spec.ts: 1, the list allows 0")), "compare: a new copy is refused");
  ok(errs.some((e) => e.startsWith("T2pauses match-old-0123.spec.ts: now 1") && e.includes("--shrink")), "compare: a smaller count asks for the list to be lowered");
  ok(errs.some((e) => e.startsWith("T5 match-new.spec.ts starts a game")), "compare: a new game file names its feature");
  const fixed = { ...shrunk(listed, now), T1copies: { "match-old-0123.spec.ts": 1, "match-new.spec.ts": 1 }, T5features: { "match-new.spec.ts": "stack" } };
  ok(compare(fixed, now).length === 0, `compare: clean once listed and shrunk (${compare(fixed, now).join("; ")})`);
  ok(compare({ ...fixed, T5features: { "match-new.spec.ts": "stack", "match-old-0123.spec.ts": "stack" }, T5unsorted: [] }, now).some((e) => e.includes("one game file per feature")), "compare: one game file per feature");
  ok(shrunk(listed, now).T2pauses["match-old-0123.spec.ts"] === 1, "shrink lowers a count");
  ok(!("x" in shrunk({ ...listed, T2pauses: { x: 3 } }, now).T2pauses), "shrink drops a cleaned file");
  ok(shrunk({ ...listed, T2pauses: {} }, now).T2pauses["match-old-0123.spec.ts"] === undefined, "shrink never adds");
  ok(grown(listed, { ...listed, T2pauses: { "match-old-0123.spec.ts": 3 } }).length === 1, "grown: a raised count");
  ok(grown(listed, { ...listed, T5names: ["a.spec.ts", ...listed.T5names] }).length === 1, "grown: an added name");
  ok(grown(listed, { ...listed, T10budgets: { "Mechanics Lab": 60 } }).length === 1, "grown: a new budget allowance");
  ok(grown(listed, shrunk(listed, now)).length === 0, "grown: a shrunk list is fine");
  const roadmap = [
    "## Flakes (AGENTS TEST-013)", "", "| Test | Failing line | Seen | Status |", "|---|---|---|---|",
    "| a | x | y | Open -- seen once; more |", "| b | x | y | Open -- seen twice, fix next |",
    "| c | x | y | Open -- Found by the sort |", "| d | x | y | Fixed 2026-12-25 |", "| e | x | y | Closed -- old | <!-- pinned --> |",
    "", "## Next",
  ].join("\n");
  const rows = flakeRows(roadmap);
  ok(rows.length === 5 && rows[4].status === "Closed -- old", "flake rows: the fourth cell, a pinned row too");
  ok(flakeForm(rows).length === 1 && flakeForm(rows)[0].includes(" c:"), "T8: an open row in another form");
  ok(twiceSeen(rows).map((r) => r.test).join() === "b", "T8: the rows seen twice");
  const stacks = stackStarts({ "ci/run/test-stack.sh": "compose up -d\ndocker compose up -d", "ci/other.sh": "docker compose -p x up -d --wait\n# docker compose up\ndocker compose logs | grep up", ".github/workflows/ci.yml": "run: docker compose ps" });
  ok(stacks.length === 1 && stacks[0].startsWith("T9 ci/other.sh:1"), `T9: a stack started outside test-stack.sh (${stacks.join("; ")})`);
  const day = 86_400_000;
  const T = 100 * day;
  let busy = 0;
  let most = 0;
  const got = await tenAtOnce([...Array(25).keys()], async (n) => {
    most = Math.max(most, ++busy);
    await new Promise((r) => setTimeout(r, 2));
    busy--;
    return n * 2;
  });
  ok(most === 10 && got.length === 25 && got.every((x, i) => x === i * 2), "tenAtOnce: ten at a time, in order");
  const stale = staleCloseCalls([{ at: T - 8 * day, rows: [{ test: "a > x", what: "test" }, { test: "b > y", what: "step" }] }, { at: T - day, rows: [{ test: "a > x", what: "test" }] }, { at: T - day, rows: [{ test: "c > z", what: "test" }] }], T);
  ok(stale.length === 1 && stale[0].includes("8 days: a > x (test)"), `T7: on the record a week and still on it (${stale.join("; ")})`);
  const over = overBudget([{ id: 1, branch: "test/x", seconds: 1900, jobs: [{ name: "Mechanics Lab (1/6)", seconds: 1700 }, { name: "Browser tests (match 1/9)", seconds: 1000 }, { name: "checks", seconds: 300 }] }], { "Mechanics Lab": 1800 });
  ok(over.length === 2 && over[0].includes("32 min") && over[1].includes("Browser tests"), `T10: run and machine budgets, with an allowance (${over.join("; ")})`);
  markersSelfTest(ok);
  console.log(failed ? `check-testing self-test: ${failed} failed` : "check-testing self-test: ok");
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = process.argv[2];
  if (arg === "--self-test") selfTest();
  else if (arg === "--overdue") checkOverdue();
  else if (arg === "--shrink") {
    const listed = JSON.parse(readFileSync(LISTS, "utf8"));
    writeFileSync(LISTS, `${JSON.stringify(shrunk(listed, measure(e2eFiles())), null, 1)}\n`);
    console.log("check-testing: lists lowered to the code (nothing raised or added)");
  } else checkCode();
}
