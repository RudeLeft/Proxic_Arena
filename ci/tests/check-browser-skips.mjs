// Fail if a browser test skipped itself where CI does not (spec 0152).
//
// A skipped test proves nothing (ci/tests/check-skips.sh says the same of the server
// tests). In 0150, four battlefield game specs skipped on the PC that ran
// them because their decks had not been built there, and nobody saw it. The
// browser tests CI itself skips -- a measure that runs only when asked, the
// live site's own test, a server setting CI does not use -- are listed in
// ci/tests/expected-browser-skips.txt with the reason; any other skip fails, named.
//
// CI holds the list to the truth: its browser machines run this over their
// own report, so a skip CI gains fails there until it is listed, and the
// local preflight (ci/run/preflight.mjs) runs it over its runs' reports.
//
//   node ci/tests/check-browser-skips.mjs <results.json> [<results.json> ...]
//   node ci/tests/check-browser-skips.mjs --self-test
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** "file.spec.ts › describe › title" for every test of the report, with its status. */
export function* testsOf(report) {
  function* walk(suites, file, path) {
    for (const suite of suites ?? []) {
      const isFile = /\.ts$/.test(suite.title ?? "");
      const here = isFile ? [] : suite.title ? [...path, suite.title] : path;
      const f = isFile ? suite.title.split(/[\\/]/).pop() : file;
      for (const spec of suite.specs ?? [])
        for (const test of spec.tests ?? [])
          yield {
            key: [(spec.file ?? f ?? "").split(/[\\/]/).pop(), ...here, spec.title].join(" › "),
            status: test.status,
            project: test.projectName,
          };
      yield* walk(suite.suites, f, here);
    }
  }
  yield* walk(report.suites, null, []);
}

/** The keys CI may skip: every line of the list that is not a comment. */
export function readAllowed(text) {
  return new Set(
    text
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#")),
  );
}

/** { total, skipped: [{key, project}], unexpected: [{key, project}] } */
export function check(reports, allowed) {
  let total = 0;
  const skipped = [];
  for (const report of reports)
    for (const t of testsOf(report)) {
      total++;
      if (t.status === "skipped") skipped.push(t);
    }
  return { total, skipped, unexpected: skipped.filter((t) => !allowed.has(t.key)) };
}

function selfTest() {
  const report = {
    suites: [
      {
        title: "benchmark.spec.ts",
        specs: [{ title: "the battlefield's performance budget", file: "benchmark.spec.ts", tests: [{ status: "skipped", projectName: "other" }] }],
      },
      {
        title: "match-speed.spec.ts",
        suites: [
          {
            title: "a real game's speed (spec 0095)",
            specs: [{ title: "at real speed", file: "match-speed.spec.ts", tests: [{ status: "skipped", projectName: "match" }] }],
          },
        ],
      },
      {
        title: "match-trample.spec.ts",
        specs: [{ title: "trample", file: "match-trample.spec.ts", tests: [{ status: "expected", projectName: "match" }] }],
      },
    ],
  };
  const allowed = readAllowed("# comment\nbenchmark.spec.ts › the battlefield's performance budget\n");
  const r = check([report], allowed);
  const fails = [];
  if (r.total !== 3) fails.push(`counted ${r.total} tests, not 3`);
  if (r.skipped.length !== 2) fails.push(`found ${r.skipped.length} skips, not 2`);
  if (r.unexpected.length !== 1 || r.unexpected[0].key !== "match-speed.spec.ts › a real game's speed (spec 0095) › at real speed")
    fails.push(`unexpected: ${JSON.stringify(r.unexpected)}`);
  // The real list names real specs.
  const real = readAllowed(readFileSync(join(root, "ci", "tests", "expected-browser-skips.txt"), "utf8"));
  for (const key of real) {
    const file = key.split(" › ")[0];
    if (!existsSync(join(root, "frontend", "e2e", file))) fails.push(`expected-browser-skips.txt names ${file}, which does not exist`);
  }
  if (fails.length) {
    console.error(`check-browser-skips self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`check-browser-skips self-test passed (${real.size} skips CI allows)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args[0] === "--self-test") selfTest();
  else {
    if (args.length === 0) {
      console.error("usage: node ci/tests/check-browser-skips.mjs <results.json> [...] | --self-test");
      process.exit(2);
    }
    const allowed = readAllowed(readFileSync(join(root, "ci", "tests", "expected-browser-skips.txt"), "utf8"));
    const reports = args.map((f) => {
      if (!existsSync(f)) {
        console.error(`no report at ${f}: a run whose skips cannot be read could hide one`);
        process.exit(1);
      }
      return JSON.parse(readFileSync(f, "utf8"));
    });
    const r = check(reports, allowed);
    for (const t of r.skipped.filter((t) => allowed.has(t.key))) console.log(`  allowed: ${t.key} [${t.project}]`);
    console.log(`${r.total} browser tests, ${r.skipped.length} skipped`);
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(
        process.env.GITHUB_STEP_SUMMARY,
        `${r.total} browser tests, ${r.skipped.length} skipped (declared in ci/tests/expected-browser-skips.txt)\n`,
      );
    if (r.unexpected.length) {
      console.error("\nUndeclared browser skips:");
      for (const t of r.unexpected) console.error(`  ${t.key} [${t.project}]`);
      console.error(
        "A skipped test proves nothing. Make it run (a missing deck: node ci/tests/ci-decks.mjs), or, if CI skips\nit too, add it to ci/tests/expected-browser-skips.txt with the reason.",
      );
      process.exit(1);
    }
  }
}
