// Every browser test that passed only on its retry, said out loud (owner
// 2026-11-28, "Sweep + one logged retry"; AGENTS TEST-013 item 4).
//
// On CI, Playwright gives a browser test one retry (frontend/playwright.config.ts)
// and writes a JSON report. A test that failed and then passed is "flaky" there:
// the job is green, so without this nobody would see it. This script reads the
// report(s) and, for each flaky test, writes
//   - a `::warning` annotation at its failing line, with the first attempt's error;
//   - a table in the job summary ($GITHUB_STEP_SUMMARY): the test, the failing
//     line, the error, and where the first attempt's trace and screenshot are in
//     the uploaded report (frontend/test-results/), headed with the machine's
//     PROXIC_REPORT_LABEL when the step sets one;
//   - `count=N` to $GITHUB_OUTPUT, so the report is uploaded when N > 0.
// Tests that failed both attempts are listed too (they fail the job anyway).
// It never changes the job's result, except that a missing or unreadable report
// fails it: a run whose retries cannot be read could hide a flake.
//
//   node ci/tests/flaky-report.mjs <results.json> [<results.json> ...]
//   node ci/tests/flaky-report.mjs --self-test
import { appendFileSync, existsSync, readFileSync } from "node:fs";

// eslint-disable-next-line no-control-regex
const ANSI = /\u001b\[[0-9;]*m/g;
const plain = (text) => String(text ?? "").replace(ANSI, "");

// GitHub's workflow-command escaping (data and property values).
const escData = (s) =>
    s.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escProp = (s) => escData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");
const cell = (s) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");

// The repository-relative path of a file Playwright names: absolute on CI
// (an error's location, an attachment), or relative to the test folder (a spec).
function repoPath(file) {
    if (!file) return "";
    const p = String(file).split("\\").join("/");
    const at = p.lastIndexOf("/frontend/");
    if (at >= 0) return p.slice(at + 1);
    return /^(\/|[A-Za-z]:)/.test(p) ? p : `frontend/e2e/${p}`;
}

// Every test in the report, with the title path down to it.
function* tests(suites, path = []) {
    for (const suite of suites ?? []) {
        const here =
            suite.title && !/\.ts$/.test(suite.title)
                ? [...path, suite.title]
                : path;
        for (const spec of suite.specs ?? []) {
            for (const test of spec.tests ?? [])
                yield { spec, test, titles: [...here, spec.title] };
        }
        yield* tests(suite.suites, here);
    }
}

// One row per flaky or failed test: what failed first, and where.
export function readReport(report) {
    const rows = [];
    for (const { spec, test, titles } of tests(report.suites)) {
        if (test.status !== "flaky" && test.status !== "unexpected") continue;
        const attempts = test.results ?? [];
        const first =
            attempts.find(
                (r) => r.status !== "passed" && r.status !== "skipped",
            ) ?? attempts[0];
        const error = first?.error ?? first?.errors?.[0];
        const at = first?.errorLocation ?? error?.location;
        const message = plain(error?.message ?? "(no error message kept)")
            .split(/\r?\n/)
            .filter((line) => line.trim() !== "")
            .slice(0, 6)
            .join("\n");
        const evidence = (first?.attachments ?? [])
            .filter((a) => a.path && /trace|screenshot|video/.test(a.name))
            .map((a) => `${a.name}: ${repoPath(a.path)}`);
        rows.push({
            kind: test.status === "flaky" ? "flaky" : "failed",
            name: `${titles.join(" › ")} [${test.projectName}]`,
            file: repoPath(at?.file ?? spec.file),
            line: at?.line ?? spec.line,
            attempts: attempts.map((r) => r.status).join(", "),
            firstStatus: first?.status ?? "?",
            message,
            evidence,
        });
    }
    return rows;
}

export function annotation(row) {
    const title = `Flaky test (passed only on its retry): ${row.name}`;
    return `::warning file=${escProp(row.file)},line=${row.line},title=${escProp(title)}::${escData(
        `${row.file}:${row.line} first attempt ${row.firstStatus}: ${row.message}`,
    )}`;
}

export function summary(rows, label) {
    const flaky = rows.filter((r) => r.kind === "flaky");
    const failed = rows.filter((r) => r.kind === "failed");
    const out = [
        `### Browser tests${label ? ` (${label})` : ""}: ${flaky.length} flaky, ${failed.length} failed`,
        "",
    ];
    if (flaky.length > 0) {
        out.push(
            "> [!WARNING]",
            "> Each test below FAILED its first attempt and passed only on its retry. A retried pass is a flake, not a pass (AGENTS TEST-013 item 4): record it in ROADMAP's flake list with this failing line, then fix or quarantine it.",
            "",
            "| Flaky test | Failing line (first attempt) | First attempt's error | First attempt's evidence (in the uploaded report) |",
            "|---|---|---|---|",
            ...flaky.map(
                (r) =>
                    `| ${cell(r.name)} | \`${r.file}:${r.line}\` (${r.firstStatus}) | ${cell(r.message)} | ${cell(r.evidence.join("\n") || "none")} |`,
            ),
            "",
        );
    }
    if (failed.length > 0) {
        out.push(
            "| Failed on every attempt | Failing line | Error |",
            "|---|---|---|",
            ...failed.map(
                (r) =>
                    `| ${cell(r.name)} (${r.attempts}) | \`${r.file}:${r.line}\` | ${cell(r.message)} |`,
            ),
            "",
        );
    }
    if (rows.length === 0) out.push("No test needed its retry.", "");
    return out.join("\n");
}

function selfTest() {
    const result = (status, retry, extra = {}) => ({
        status,
        retry,
        attachments: [],
        errors: [],
        ...extra,
    });
    const report = {
        config: { rootDir: "/w/frontend/e2e" },
        suites: [
            {
                title: "a.spec.ts",
                file: "a.spec.ts",
                specs: [
                    {
                        title: "passes",
                        file: "a.spec.ts",
                        line: 3,
                        tests: [
                            {
                                projectName: "match",
                                status: "expected",
                                results: [result("passed", 0)],
                            },
                        ],
                    },
                    {
                        title: "flakes",
                        file: "a.spec.ts",
                        line: 9,
                        tests: [
                            {
                                projectName: "match",
                                status: "flaky",
                                results: [
                                    result("failed", 0, {
                                        error: {
                                            message:
                                                "\u001b[31mExpected: 1\u001b[39m\nReceived: 2, a | b",
                                        },
                                        errorLocation: {
                                            file: "/w/frontend/e2e/a.spec.ts",
                                            line: 12,
                                            column: 5,
                                        },
                                        attachments: [
                                            {
                                                name: "trace",
                                                path: "/w/frontend/test-results/a-flakes-match/trace.zip",
                                            },
                                            {
                                                name: "screenshot",
                                                path: "/w/frontend/test-results/a-flakes-match/test-failed-1.png",
                                            },
                                        ],
                                    }),
                                    result("passed", 1),
                                ],
                            },
                        ],
                    },
                ],
                suites: [
                    {
                        title: "group",
                        specs: [
                            {
                                title: "fails twice",
                                file: "a.spec.ts",
                                line: 20,
                                tests: [
                                    {
                                        projectName: "match",
                                        status: "unexpected",
                                        results: [
                                            result("timedOut", 0, {
                                                error: {
                                                    message:
                                                        "Test timeout of 45000ms exceeded.",
                                                },
                                            }),
                                            result("timedOut", 1, {
                                                error: {
                                                    message:
                                                        "Test timeout of 45000ms exceeded.",
                                                },
                                            }),
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
        ],
    };
    const rows = readReport(report);
    const fail = (why) => {
        console.error(`flaky-report self-test FAILED: ${why}`);
        process.exit(1);
    };
    if (rows.length !== 2)
        fail(`expected 2 rows (one flaky, one failed), got ${rows.length}`);
    const [f, x] = rows;
    if (
        f.kind !== "flaky" ||
        f.file !== "frontend/e2e/a.spec.ts" ||
        f.line !== 12
    )
        fail(`flaky row wrong: ${JSON.stringify(f)}`);
    if (f.message !== "Expected: 1\nReceived: 2, a | b")
        fail(`message not cleaned: ${JSON.stringify(f.message)}`);
    if (
        f.evidence.length !== 2 ||
        f.evidence[0] !==
            "trace: frontend/test-results/a-flakes-match/trace.zip"
    )
        fail("first attempt's evidence missing");
    if (
        x.kind !== "failed" ||
        x.name !== "group › fails twice [match]" ||
        x.attempts !== "timedOut, timedOut"
    )
        fail(`failed row wrong: ${JSON.stringify(x)}`);
    const a = annotation(f);
    if (
        !a.startsWith("::warning file=frontend/e2e/a.spec.ts,line=12,title=") ||
        a.includes("\n") ||
        !a.includes("%0AReceived")
    )
        fail(`annotation wrong: ${a}`);
    const s = summary(rows);
    if (
        !s.includes("1 flaky, 1 failed") ||
        !s.includes("`frontend/e2e/a.spec.ts:12` (failed)") ||
        !s.includes("a \\| b")
    )
        fail(`summary wrong:\n${s}`);
    if (summary([]).indexOf("No test needed its retry") < 0)
        fail("an empty report must say so");
    console.log("flaky-report self-test OK");
}

if (process.argv[2] === "--self-test") {
    selfTest();
} else if (process.argv.length > 2) {
    let rows = [];
    let broken = 0;
    for (const file of process.argv.slice(2)) {
        if (!existsSync(file)) {
            console.log(
                `::error title=No Playwright report::${escData(`${file} was not written, so a retried test could not be checked`)}`,
            );
            broken++;
            continue;
        }
        try {
            rows = rows.concat(
                readReport(JSON.parse(readFileSync(file, "utf8"))),
            );
        } catch (e) {
            console.log(
                `::error title=Unreadable Playwright report::${escData(`${file}: ${e}`)}`,
            );
            broken++;
        }
    }
    const flaky = rows.filter((r) => r.kind === "flaky");
    for (const row of flaky) console.log(annotation(row));
    const text = summary(rows, process.env.PROXIC_REPORT_LABEL);
    if (process.env.GITHUB_STEP_SUMMARY)
        appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
    else console.log(text);
    if (process.env.GITHUB_OUTPUT)
        appendFileSync(process.env.GITHUB_OUTPUT, `count=${flaky.length}\n`);
    console.log(
        `flaky-report: ${flaky.length} flaky, ${rows.length - flaky.length} failed on every attempt`,
    );
    process.exit(broken > 0 ? 1 : 0);
} else {
    console.error(
        "usage: node ci/tests/flaky-report.mjs <results.json> ... | --self-test",
    );
    process.exit(2);
}
