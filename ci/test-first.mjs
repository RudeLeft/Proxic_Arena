// One path to main (spec 0280, Decision 156; docs/standards/TESTING.md): every change runs
// the whole of ci.yml on GitHub, on a test branch, and main is moved to that same commit
// only when the run is green. Main never goes red from a new change, and this PC never
// replays GitHub's tests (the local preflight is the quick check, ci/preflight.mjs).
// Spec 0269's Lab-first run (ci/lab-first.mjs, the Mechanics Lab alone) grew into this.
//
//   node ci/test-first.mjs              commit first; then: the run (or a passed one of this
//                                       commit, reused), and main fast-forwarded on green
//   node ci/test-first.mjs --no-push    the run only; main is not moved
//   node ci/test-first.mjs --self-test
//
// What it does:
//   1. HEAD must be committed and must sit on top of origin/main (fetched), or it stops:
//      rebase on origin/main first.
//   2. A change of documentation alone (ci/changes.py's rule: *.md and docs/, never
//      docs/testing/, Test Deck/, ci/ or .github/) is pushed to main at once: main's run
//      of it is the checks alone, as before.
//   3. Anything else: HEAD is pushed to refs/heads/test/<sha>, ci.yml is started there
//      (workflow_dispatch: every job, as main's push would), and it waits. A passed run of
//      the same commit is reused.
//   4. Green (ci/tested.py's verdict: every part present and passed): main is
//      fast-forwarded to that commit. Main's own run of it then only promotes the image
//      that passed (ci.yml "What changed": tested=true), so nothing runs twice. If main
//      moved meanwhile, it stops: rebase and run again (a different commit is a different
//      test). The test branch is deleted either way.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const gh = (args) => execFileSync("gh", args, { cwd: root, encoding: "utf8" }).trim();
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isAncestor = (a, b) => {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

// ci/changes.py's documentation rule, the same two patterns.
const DOCS = /\.md$|^docs\//;
const NEVER_DOCS = /^(docs\/testing\/|Test Deck\/|ci\/|\.github\/)/;
export const docsOnly = (files) => files.length > 0 && files.every((f) => DOCS.test(f) && !NEVER_DOCS.test(f));
const RELEASE = /^Version \d+\.\d+\.\d+$/;

/** ci/tested.py's verdict over a run's jobs, in its own words. */
function verdict(runId) {
  const jobs = JSON.parse(gh(["run", "view", String(runId), "--json", "jobs"])).jobs.map((j) => ({ name: j.name, conclusion: j.conclusion || j.status }));
  const out = execFileSync("python3", ["-I", "-c", "import json,sys; sys.path.insert(0, 'ci'); import tested; ok, why = tested.verdict(json.load(sys.stdin)); print(json.dumps([ok, why]))"], {
    cwd: root,
    input: JSON.stringify(jobs),
    encoding: "utf8",
  });
  const [ok, why] = JSON.parse(out);
  return { ok, why };
}

/** A finished, passed dispatch run of ci.yml on this exact commit, if any. */
function passedRun(sha) {
  const runs = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--event", "workflow_dispatch", "--commit", sha, "--limit", "10", "--json", "databaseId,status,conclusion,url"]));
  for (const r of runs) if (r.status === "completed" && r.conclusion === "success" && verdict(r.databaseId).ok) return r;
  return null;
}

/** Moves main to sha, only by a fast-forward. */
function fastForward(sha, say) {
  git(["fetch", "-q", "origin", "main"]);
  if (!isAncestor("origin/main", sha)) return { ok: false, note: "main moved while the run went on: rebase on origin/main and run again" };
  git(["push", "-q", "origin", `${sha}:refs/heads/main`]);
  say(`test-first: main is now ${sha.slice(0, 12)}`);
  return { ok: true, note: "main fast-forwarded" };
}

export async function testFirst({ push = true, say = console.log, pollMs = 60_000, limitMs = 120 * 60_000 } = {}) {
  const t0 = Date.now();
  const secs = () => Math.round((Date.now() - t0) / 1000);
  if (git(["status", "--porcelain", "--untracked-files=no"]) !== "") return { ok: false, note: "uncommitted changes: commit first (the run tests a pushed commit)", seconds: 0 };
  git(["fetch", "-q", "origin", "main"]);
  const sha = git(["rev-parse", "HEAD"]);
  if (!isAncestor("origin/main", sha)) return { ok: false, note: "HEAD is not on top of origin/main: rebase on origin/main first", seconds: 0 };
  if (git(["rev-parse", "origin/main"]) === sha) return { ok: true, note: "already main", seconds: 0 };
  const changed = git(["diff", "--name-only", "origin/main", sha]).split("\n").filter(Boolean);
  const subject = git(["log", "-1", "--format=%s", sha]);
  if (docsOnly(changed) && !RELEASE.test(subject)) {
    if (!push) return { ok: true, note: "documentation only: main's own run is the checks alone", seconds: 0 };
    say("test-first: documentation only, so straight to main (its run there is the checks alone)");
    return { ...fastForward(sha, say), seconds: secs() };
  }
  const old = passedRun(sha);
  if (old) {
    say(`test-first: reusing a passed run of this commit, ${old.url}`);
    return push ? { ...fastForward(sha, say), url: old.url, seconds: secs() } : { ok: true, url: old.url, note: "a passed run of this commit", seconds: 0 };
  }
  const branch = `test/${sha.slice(0, 12)}`;
  git(["push", "-q", "--force", "origin", `${sha}:refs/heads/${branch}`]);
  try {
    gh(["workflow", "run", "ci.yml", "--ref", branch]);
    say(`test-first: started on ${branch}`);
    let run = null;
    for (let i = 0; i < 20 && !run; i++) {
      await sleep(i ? 6000 : 3000);
      const found = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--branch", branch, "--event", "workflow_dispatch", "--limit", "1", "--json", "databaseId,url,headSha"]));
      if (found[0] && found[0].headSha === sha) run = found[0];
    }
    if (!run) return { ok: false, note: `the run on ${branch} never appeared`, seconds: secs() };
    say(`test-first: ${run.url}`);
    while (Date.now() - t0 < limitMs) {
      const { status, conclusion } = JSON.parse(gh(["run", "view", String(run.databaseId), "--json", "status,conclusion"]));
      if (status === "completed") {
        const v = verdict(run.databaseId);
        if (conclusion !== "success" || !v.ok) return { ok: false, url: run.url, note: `${conclusion}: ${v.why}`, seconds: secs() };
        say(`test-first: green in ${Math.round(secs() / 60)} min (${v.why})`);
        return push ? { ...fastForward(sha, say), url: run.url, seconds: secs() } : { ok: true, url: run.url, note: "green; main not moved (--no-push)", seconds: secs() };
      }
      await sleep(pollMs);
    }
    return { ok: false, url: run.url, note: `no result in ${Math.round(limitMs / 60_000)} minutes`, seconds: secs() };
  } finally {
    try {
      git(["push", "-q", "origin", "--delete", branch]);
    } catch {
      say(`test-first: could not delete ${branch}; delete it by hand`);
    }
  }
}

function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  // The documentation rule is ci/changes.py's: the same files go straight to main.
  expect("docs only", docsOnly(["ROADMAP.md", "docs/features/0280-unified-test-plan.md"]));
  for (const f of ["docs/testing/PREFLIGHT.md", "Test Deck/Testing Deck/x.dck", "ci/README.md", ".github/workflows/ci.yml", "frontend/src/App.tsx", "scripts/lab.py"])
    expect(`${f} is not documentation`, !docsOnly(["ROADMAP.md", f]));
  expect("no files is not documentation", !docsOnly([]));
  // The same patterns as ci/changes.py, word for word.
  const py = execFileSync("python3", ["-I", "-c", "import sys; sys.path.insert(0,'ci'); import changes; print(changes.DOCS.pattern); print(changes.NEVER_DOCS.pattern)"], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/);
  expect(`DOCS matches ci/changes.py (${py[0]})`, py[0] === DOCS.source.replaceAll("\\/", "/"));
  expect(`NEVER_DOCS matches ci/changes.py (${py[1]})`, py[1] === NEVER_DOCS.source.replaceAll("\\/", "/"));
  expect("a release commit is never documentation", RELEASE.test("Version 1.125.0") && !RELEASE.test("Spec 0280: x"));
  if (fails.length) {
    console.error(`test-first self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log("test-first self-test: ok (the documentation rule is ci/changes.py's; the verdict is ci/tested.py's)");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) selfTest();
  else {
    const r = await testFirst({ push: !args.includes("--no-push") });
    console.log(`test-first: ${r.ok ? "PASSED" : "FAILED"}${r.note ? ` -- ${r.note}` : ""}${r.url ? ` ${r.url}` : ""}`);
    process.exit(r.ok ? 0 : 1);
  }
}
