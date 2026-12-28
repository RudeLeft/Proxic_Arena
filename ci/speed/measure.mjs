// Phase 11's measuring kit, run and compared (PHASE_11 "The measuring kit":
// P11-C1 redraw, P11-D1 wire, P11-E1 loading). Each measure runs three times
// (P11-R5) into its own folder, then the runs are compared: every number of
// every row, its median, and whether each run is within 10% of the median
// (or a small absolute step: half a render or millisecond, a frame for a
// page's load times, 256 bytes), which
// is what "steady to ±10% over 3 runs" means here.
//
// Against the local stack on :8080 (or the one PROXIC_E2E_URL names), one run
// at a time, with nothing else using that stack's shared test accounts (the
// measures play real games with them):
//
//   node ci/speed/measure.mjs redraw  [--runs 3] [--out DIR] [--cpu 1,4] [--grep RE]
//   node ci/speed/measure.mjs repaint [--runs 3] [--out DIR] [--cpu 1,4] [--grep RE]
//   node ci/speed/measure.mjs loading [--runs 3] [--out DIR] [--engines chromium,webkit]
//                               [--links local,slow4g,live,poor] [--grep RE]
//   (any of them) --pw-output DIR   Playwright's own files (traces, attachments) under DIR,
//                                   not beside the run's numbers (--out's playwright-<k>-<project>)
//   node ci/speed/measure.mjs timeline [--runs 3] [--out DIR] [--cpu 1,4]
//   node ci/speed/measure.mjs session [--runs 1] [--out DIR]   (P11-E15: half an hour, then three games)
//   node ci/speed/measure.mjs timeline-chart DIR
//   node ci/speed/measure.mjs compare DIR [--against BEFORE_DIR]
//   node ci/speed/measure.mjs touched [--base REF | --range A..B | --files a,b] [--runs 3] [--out DIR]
//
// `touched` (spec 0152) runs only the measures the change needs, as the touch
// map (ci/tests/touch-map.json, ci/tests/touch.mjs) names them: none for a page-only change,
// the four board measures (redraw's bench and game, repaint's repaint and busy
// board) for a battlefield change. Each into DIR/<measure>/, three runs as
// always; run it once on each side of an A/B and compare each folder with
// `compare DIR/<measure> --against BEFORE/<measure>`.
//
// The measures play the decks CI builds (Test Deck/green-deck.zip, karn-deck.zip):
// a missing one is built first (ci/tests/ci-decks.mjs), and one that cannot be built
// stops the run, rather than letting every game measure skip itself (spec 0152).
//
// `redraw` is frontend/tools/measure/redraw.spec.ts (the replayed table and
// the real game, which also writes the wire numbers); `repaint` is
// repaint.spec.ts (P11-C5: what one update draws again, from the
// compositor's layer snapshots, and P11-B2's busy board); `loading` is
// loading.spec.ts, once per engine; `timeline` is timeline.spec.ts (P11-D0:
// four moments, click to both screens, every step timed; the stack must run
// with PROXIC_TEST_TIMING=true), which also writes DIR/timeline-chart.html,
// one page per moment (ci/speed/timeline-chart.mjs). DIR defaults to
// frontend/test-results/measure/<measure>-<time>; each run writes DIR/run-<k>/,
// and `compare` writes DIR/summary.md and DIR/summary.json. With --against,
// every median is shown beside the BEFORE folder's, with the change.
import { spawnSync } from "node:child_process";
import { buildDecks, ciDecks, missingDecks } from "../tests/ci-decks.mjs";
import { changedFiles, loadMap, select } from "../tests/touch.mjs";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { timelineChart } from "./timeline-chart.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const frontend = join(root, "frontend");

const args = process.argv.slice(2);
const what = args.shift();
const opt = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
};

function usage() {
    console.error(
        "usage: node ci/speed/measure.mjs redraw|repaint|loading|timeline|session [--runs N] [--out DIR] ... | timeline-chart DIR | compare DIR [--against DIR]",
    );
    process.exit(2);
}

/** How far a run may sit from the median and still count as steady. */
function allowed(metric, median) {
    // A page's times are read once a frame: one frame (17 ms) is their step.
    const floor = /bytes|Bytes|Kb|kb/.test(metric)
        ? 256
        : /^(usable|fcp|images|apiServerMsMax)$/.test(metric)
          ? 17
          : 0.5;
    return Math.max(Math.abs(median) * 0.1, floor);
}

const median = (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const round = (x) => Math.round(x * 100) / 100;

/** Every run folder's result files: { "<file> | <row key>": { metric: [values] } }. */
function collect(dir) {
    const runs = readdirSync(dir)
        .filter((d) => /^run-\d+$/.test(d))
        .sort();
    const table = {};
    const meta = [];
    for (const run of runs) {
        for (const file of readdirSync(join(dir, run)).filter((f) => f.endsWith(".json"))) {
            const data = JSON.parse(readFileSync(join(dir, run, file), "utf8"));
            meta.push(`${run}/${file}: ${data.engine}, ${data.machine}, ${data.commit}, ${data.when}`);
            for (const row of data.rows ?? []) {
                const key = `${file.replace(/\.json$/, "")} | ${row.key}`;
                table[key] ??= {};
                for (const [metric, value] of Object.entries(row)) {
                    if (metric === "key" || typeof value !== "number") continue;
                    (table[key][metric] ??= []).push(value);
                }
            }
        }
    }
    return { runs: runs.length, table, meta };
}

function compare(dir, against) {
    const now = collect(dir);
    const before = against ? collect(against) : null;
    const lines = [`# Measure summary: ${dir}`, "", `${now.runs} runs.`, ""];
    lines.push(...now.meta.map((m) => `- ${m}`), "");
    const json = {};
    let unsteady = 0;
    for (const [key, metrics] of Object.entries(now.table)) {
        lines.push(`## ${key}`, "");
        lines.push(
            before
                ? "| metric | runs | median | before | change | steady |"
                : "| metric | runs | median | spread | steady |",
        );
        lines.push(before ? "|---|---|---|---|---|---|" : "|---|---|---|---|---|");
        json[key] = {};
        for (const [metric, values] of Object.entries(metrics)) {
            const m = median(values);
            const steady = values.every((v) => Math.abs(v - m) <= allowed(metric, m));
            if (!steady) unsteady++;
            const spread =
                m === 0 ? "-" : `±${round((Math.max(...values.map((v) => Math.abs(v - m))) / Math.abs(m)) * 100)}%`;
            const runs = values.map(round).join(" / ");
            json[key][metric] = { values, median: m, steady };
            if (before) {
                const was = before.table[key]?.[metric];
                const b = was ? median(was) : null;
                const change =
                    b === null ? "new" : b === 0 ? (m === 0 ? "0" : "from 0") : `${round(((m - b) / Math.abs(b)) * 100)}%`;
                json[key][metric].before = b;
                lines.push(
                    `| ${metric} | ${runs} | ${round(m)} | ${b === null ? "-" : round(b)} | ${change} | ${steady ? "yes" : "NO"} |`,
                );
            } else lines.push(`| ${metric} | ${runs} | ${round(m)} | ${spread} | ${steady ? "yes" : "NO"} |`);
        }
        lines.push("");
    }
    lines.splice(3, 0, `${unsteady} numbers outside ±10% of their median.`, "");
    writeFileSync(join(dir, "summary.md"), lines.join("\n"));
    writeFileSync(join(dir, "summary.json"), JSON.stringify(json, null, 1));
    console.log(`[measure] ${unsteady} numbers outside ±10%; ${join(dir, "summary.md")}`);
}

/** The decks the game measures play, built if missing; a deck that cannot be made stops here. */
async function decksFor(spec) {
    const zips = spec === "timeline.spec.ts" ? ["green-deck.zip", "karn-deck.zip"] : ["green-deck.zip"];
    const decks = ciDecks().filter((d) => zips.includes(d.zip));
    const missing = missingDecks(decks);
    if (missing.length === 0) return;
    console.log(`[measure] building ${missing.join(", ")} (ci/tests/ci-decks.mjs)`);
    const built = await buildDecks(decks.filter((d) => missing.includes(d.zip)));
    const still = missingDecks(decks);
    if (built.some((b) => !b.ok) || still.length) {
        for (const b of built.filter((b) => !b.ok)) console.error(b.text);
        console.error(`[measure] no ${still.join(", ")}: the game measures would skip themselves. Stopped.`);
        process.exit(1);
    }
}

// Playwright's own command line, run by this Node with no shell: a shell on
// Windows split a --grep holding "|" or a space into pieces (spec 0152).
const playwrightCli = join(frontend, "node_modules", "@playwright", "test", "cli.js");

async function run(spec, runs, out, env, projects, grep) {
    if (spec !== "loading.spec.ts" || env.PROXIC_LOAD_GAME !== "0") await decksFor(spec);
    for (let k = 1; k <= runs; k++) {
        for (const project of projects) {
            const runDir = join(out, `run-${k}`);
            mkdirSync(runDir, { recursive: true });
            console.log(`[measure] ${spec} run ${k}/${runs} (${project}) -> ${runDir}`);
            const r = spawnSync(
                process.execPath,
                [
                    playwrightCli,
                    "test",
                    "-c",
                    "playwright.measure.config.ts",
                    `--project=${project}`,
                    spec,
                    ...(grep ? ["-g", grep] : []),
                    // Playwright's own files (traces, attachments): where --pw-output
                    // says, else beside the run's numbers; never in the checkout (two
                    // builders' runs must never share one folder).
                    "--output",
                    pwOutput ? join(pwOutput, `run-${k}-${project}`) : join(out, `playwright-${k}-${project}`),
                ],
                {
                    cwd: frontend,
                    stdio: "inherit",
                    env: { ...process.env, ...env, PROXIC_MEASURE_OUT: runDir },
                },
            );
            if (r.status !== 0) {
                console.error(`[measure] run ${k} (${project}) failed: exit ${r.status}`);
                process.exit(r.status ?? 1);
            }
        }
    }
    compare(out);
}

/** One measure of the touch map (ci/tests/touch-map.json "measures"): its spec, options and grep. */
async function runNamed(name, def, runs, out) {
    const cpu = { PROXIC_MEASURE_CPU: opt("cpu", "1,4") };
    if (def.measure === "redraw" || def.measure === "repaint")
        await run(`${def.measure}.spec.ts`, runs, out, cpu, ["chromium"], def.grep);
    else if (def.measure === "timeline") {
        await run("timeline.spec.ts", runs, out, cpu, ["chromium"], def.grep);
        timelineChart(out);
    } else if (def.measure === "loading")
        await run("loading.spec.ts", runs, out, { PROXIC_LOAD_LINKS: opt("links", "local,slow4g,live,poor") }, opt("engines", "chromium,webkit").split(","), def.grep);
    else throw new Error(`touch-map.json: measure ${name} is "${def.measure}", which this script does not run`);
}

const pwOutput = opt("pw-output") ? resolve(opt("pw-output")) : null;
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
if (what === "compare") {
    const dir = args[0];
    if (!dir || !existsSync(dir)) usage();
    const against = opt("against");
    compare(resolve(dir), against ? resolve(against) : undefined);
} else if (what === "timeline-chart") {
    const dir = args[0];
    if (!dir || !existsSync(dir)) usage();
    timelineChart(resolve(dir));
} else if (what === "session") {
    // P11-E15: one long session (heap and timers are counts, not timings): one run by default.
    const out = resolve(opt("out", join(frontend, "test-results", "measure", `session-${stamp}`)));
    await run("session.spec.ts", Number(opt("runs", "1")), out, {}, ["chromium"], opt("grep"));
} else if (what === "touched") {
    const map = loadMap();
    const files = opt("files")?.split(",").filter(Boolean) ?? null;
    const sel = select(changedFiles({ base: opt("base", "origin/main"), range: opt("range"), files }), map);
    const names = Object.keys(sel.measures);
    if (names.length === 0) {
        console.log("[measure] this change needs no speed comparison (ci/tests/touch-map.json)");
        process.exit(0);
    }
    const out = resolve(opt("out", join(frontend, "test-results", "measure", `touched-${stamp}`)));
    console.log(`[measure] this change needs: ${names.join(", ")} (${Number(opt("runs", "3"))} runs each) -> ${out}`);
    for (const name of names) console.log(`  ${name}: ${sel.measures[name][0]}${sel.measures[name].length > 1 ? ` and ${sel.measures[name].length - 1} more` : ""}`);
    for (const name of names) await runNamed(name, map.measures[name], Number(opt("runs", "3")), join(out, name));
    console.log(`[measure] done. Compare each with the other side: node ci/speed/measure.mjs compare ${join(out, "<measure>")} --against <before>/<measure>`);
} else if (what === "redraw" || what === "repaint" || what === "loading" || what === "timeline") {
    const runs = Number(opt("runs", "3"));
    const out = resolve(opt("out", join(frontend, "test-results", "measure", `${what}-${stamp}`)));
    const grep = opt("grep");
    if (what === "redraw" || what === "repaint")
        await run(`${what}.spec.ts`, runs, out, { PROXIC_MEASURE_CPU: opt("cpu", "1,4") }, ["chromium"], grep);
    else if (what === "timeline") {
        await run("timeline.spec.ts", runs, out, { PROXIC_MEASURE_CPU: opt("cpu", "1,4") }, ["chromium"], grep);
        timelineChart(out);
    } else
        await run(
            "loading.spec.ts",
            runs,
            out,
            { PROXIC_LOAD_LINKS: opt("links", "local,slow4g,live,poor") },
            opt("engines", "chromium,webkit").split(","),
            grep,
        );
} else usage();
