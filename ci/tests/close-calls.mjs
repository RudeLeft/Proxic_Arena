// The close-call record (spec 0280, Decision 156; docs/build-and-test/TESTING.md). A test that
// passes after using most of its time is the next flake: it fails the first slow day. This
// lists, from Playwright's JSON report, every passed test that used half or more of its
// time limit, or whose longest step (the "longest step" note, e2e/game-driver.ts) used half
// or more of the step's allowance. Report only: it never fails a run. The rows go to the
// job summary and to a file kept 30 days, so a test that keeps coming close is seen
// before it fails.
//
//   node ci/tests/close-calls.mjs <results.json> ... [--out <close-calls.json>]   one machine's reports
//   node ci/tests/close-calls.mjs --merge <close-calls.json> ...               several, one table
//   node ci/tests/close-calls.mjs --self-test
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { pathToFileURL } from "node:url";

export const HALF = 0.5;

/** Every passed test at or over half its limit, or with a step at or over half its allowance. */
export function closeCalls(report) {
  const rows = [];
  const walk = (suite, file) => {
    for (const spec of suite.specs ?? [])
      for (const test of spec.tests ?? [])
        for (const r of test.results ?? []) {
          if (r.status !== "passed") continue;
          const where = `${basename(spec.file ?? file ?? "?")} > ${spec.title}`;
          if (test.timeout > 0 && r.duration >= HALF * test.timeout)
            rows.push({ test: where, what: "test", used: Math.round(r.duration / 1000), limit: Math.round(test.timeout / 1000) });
          for (const a of [...(r.annotations ?? []), ...(test.annotations ?? [])]) {
            const m = a.type === "longest step" && /^(\d+) s of (\d+) s allowed$/.exec(a.description ?? "");
            if (m && Number(m[2]) > 0 && Number(m[1]) >= HALF * Number(m[2]))
              rows.push({ test: where, what: "step", used: Number(m[1]), limit: Number(m[2]) });
          }
        }
    for (const child of suite.suites ?? []) walk(child, suite.file ?? file);
  };
  for (const suite of report.suites ?? []) walk(suite, suite.file);
  const seen = new Set();
  return rows.filter((r) => {
    const key = `${r.test}|${r.what}|${r.used}|${r.limit}`;
    return seen.has(key) ? false : seen.add(key);
  });
}

export function table(rows, title = "Close calls (spec 0280): passed, but used half or more of the time allowed") {
  if (!rows.length) return `### ${title}\n\nNone.\n`;
  const sorted = [...rows].sort((a, b) => b.used / b.limit - a.used / a.limit);
  return [
    `### ${title}`,
    "",
    "| test | of | used | allowed | share |",
    "|---|---|---|---|---|",
    ...sorted.map((r) => `| ${r.test.replaceAll("|", "/")} | ${r.what === "step" ? "longest step" : "whole test"} | ${r.used} s | ${r.limit} s | ${Math.round((100 * r.used) / r.limit)}% |`),
    "",
  ].join("\n");
}

const write = (text) => {
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
};

function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  const report = {
    suites: [
      {
        file: "match-a.spec.ts",
        specs: [
          { title: "slow whole", file: "match-a.spec.ts", tests: [{ timeout: 100_000, annotations: [], results: [{ status: "passed", duration: 60_000, annotations: [] }] }] },
          { title: "quick", file: "match-a.spec.ts", tests: [{ timeout: 100_000, annotations: [], results: [{ status: "passed", duration: 49_000, annotations: [] }] }] },
          { title: "slow step", file: "match-a.spec.ts", tests: [{ timeout: 900_000, annotations: [], results: [{ status: "passed", duration: 50_000, annotations: [{ type: "longest step", description: "45 s of 90 s allowed" }] }] }] },
          { title: "short step", file: "match-a.spec.ts", tests: [{ timeout: 900_000, annotations: [], results: [{ status: "passed", duration: 50_000, annotations: [{ type: "longest step", description: "30 s of 390 s allowed" }] }] }] },
          { title: "failed", file: "match-a.spec.ts", tests: [{ timeout: 100_000, annotations: [], results: [{ status: "failed", duration: 100_000, annotations: [] }] }] },
        ],
        suites: [{ specs: [{ title: "nested", tests: [{ timeout: 10_000, annotations: [], results: [{ status: "passed", duration: 9_000 }] }] }] }],
      },
    ],
  };
  const rows = closeCalls(report);
  const names = rows.map((r) => `${r.test.split(" > ")[1]}:${r.what}`).sort();
  expect(`found ${names.join(", ")}`, names.join() === "nested:test,slow step:step,slow whole:test");
  expect("a nested spec keeps its file", rows.some((r) => r.test === "match-a.spec.ts > nested"));
  expect("the table sorts the closest first", table(rows).indexOf("nested") < table(rows).indexOf("slow whole"));
  expect("an empty record says none", /None\./.test(table([])));
  if (fails.length) {
    console.error(`close-calls self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log("close-calls self-test: ok (whole test and longest step at half; passed only; nested; sorted)");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) selfTest();
  else if (args[0] === "--merge") {
    const rows = args.slice(1).flatMap((f) => {
      try {
        return JSON.parse(readFileSync(f, "utf8"));
      } catch {
        return [];
      }
    });
    write(table(rows, "Close calls of the whole run (spec 0280)"));
  } else {
    const at = args.indexOf("--out");
    const out = at >= 0 ? args[at + 1] : null;
    const rows = args
      .filter((_, i) => at < 0 || (i !== at && i !== at + 1))
      .flatMap((f) => {
        try {
          return closeCalls(JSON.parse(readFileSync(f, "utf8")));
        } catch (e) {
          console.log(`close-calls: no report to read in ${f} (${e.message})`);
          return [];
        }
      });
    if (out) writeFileSync(out, JSON.stringify(rows, null, 1));
    write(table(rows));
  }
  // Report only: never fails a run.
  process.exit(0);
}
