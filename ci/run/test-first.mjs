// One path to main (spec 0280, Decision 156; docs/build-and-test/TESTING.md): every change runs
// the whole of ci.yml on GitHub, on a test branch, and main is moved to that same commit
// only when the run is green. Main never goes red from a new change, and this PC never
// replays GitHub's tests (the local preflight is the quick check, ci/run/preflight.mjs).
// Spec 0269's Lab-first run (ci/lab-first.mjs, the Mechanics Lab alone) grew into this.
//
//   node ci/run/test-first.mjs              commit first; then: its turn in the line, the run
//                                       (or a passed one of this commit, reused), and main
//                                       fast-forwarded on green
//   node ci/run/test-first.mjs --status     who is testing and who waits
//   node ci/run/test-first.mjs --leave      give up this commit's turn or place (cancels its run)
//   node ci/run/test-first.mjs --no-push    the run only: no line, main is not moved
//   node ci/run/test-first.mjs --self-test
//
// What it does:
//   1. HEAD must be committed. It takes its turn in the line for main (below); one change
//      tests at a time, so no passed run is lost because another change landed.
//   2. On its turn, HEAD is rebased on origin/main if main moved. That needs a clean tree and
//      the same HEAD as when it joined, and a conflict stops it with nothing run.
//   3. A change of documentation alone (ci/run/changes.py's rule: *.md and docs/, never
//      docs/build-and-test/, Test Deck/, ci/ or .github/) is pushed to main without a run: main's
//      run of it is the checks alone, as before.
//   4. Anything else: HEAD is pushed to refs/heads/test/<sha>, ci.yml is started there
//      (workflow_dispatch: every job, as main's push would), and it waits. A passed or
//      still running run of the same commit is reused.
//   5. Green (ci/run/tested.py's verdict: every part present and passed): once main's own runs are
//      done, main is fast-forwarded to that commit. Main's run of it then only promotes the
//      image that passed (ci.yml "What changed": tested=true), so nothing runs twice. If main
//      moved meanwhile (a push around the line), it stops: a different commit is a different
//      test. The test branch is deleted either way.
//
// The line (spec 0280 amendment 1, owner 2026-12-25, Canvas 74 section 12 option A) is kept as
// refs on origin outside refs/heads, which start no workflow:
//   refs/proxic/turn                          the commit testing now. Git creates it for one
//                                             chat only, however many ask at once.
//   refs/proxic/line/<UTC time>-<sha>[-docs]  a commit waiting. Documentation goes before
//                                             waiting code (it needs no run), the rest by time.
// A chat that closed never blocks it: a turn with no run going, or a first place that does
// not take a free turn, is dropped after 10 minutes by the next one waiting.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const gh = (args) => execFileSync("gh", args, { cwd: root, encoding: "utf8" }).trim();
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
/** git without its own error lines: another chat taking the turn first is no error to show. */
const quietGit = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isAncestor = (a, b) => {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", a, b], { cwd: root, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

// ci/run/changes.py's documentation rule, the same two patterns.
const DOCS = /\.md$|^docs\//;
const NEVER_DOCS = /^(docs\/build-and-test\/|Test Deck\/|ci\/|\.github\/)/;
export const docsOnly = (files) => files.length > 0 && files.every((f) => DOCS.test(f) && !NEVER_DOCS.test(f));
const RELEASE = /^Version \d+\.\d+\.\d+$/;

/** ci/run/tested.py's verdict over a run's jobs, in its own words. */
function verdict(runId) {
  const jobs = JSON.parse(gh(["run", "view", String(runId), "--json", "jobs"])).jobs.map((j) => ({ name: j.name, conclusion: j.conclusion || j.status }));
  const out = execFileSync("python3", ["-I", "-c", "import json,sys; sys.path.insert(0, 'ci/run'); import tested; ok, why = tested.verdict(json.load(sys.stdin)); print(json.dumps([ok, why]))"], {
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

const MINUTE = 60_000;
const TURN = "refs/proxic/turn";
const LINE = "refs/proxic/line/";
export const IDLE_MS = 10 * MINUTE;

/** The line's refs on origin, through `git` (a function of its arguments). */
export function lineOn(git) {
  const read = () => {
    const at = { turn: null, places: [] };
    for (const row of git(["ls-remote", "origin", "refs/proxic/*"]).split(/\r?\n/).filter(Boolean)) {
      const [sha, ref] = row.split("\t");
      if (ref === TURN) at.turn = sha;
      else if (ref.startsWith(LINE)) at.places.push({ ref, sha, docs: ref.endsWith("-docs") });
    }
    at.places.sort((a, b) => Number(b.docs) - Number(a.docs) || (a.ref < b.ref ? -1 : 1));
    return at;
  };
  /** Deletes a ref only if it still holds sha. */
  const drop = (ref, sha) => {
    try {
      git(["push", "-q", `--force-with-lease=${ref}:${sha}`, "origin", `:${ref}`]);
      return true;
    } catch {
      return false;
    }
  };
  return {
    read,
    drop,
    join(sha, docs, now) {
      const ref = `${LINE}${new Date(now).toISOString().replace(/[-:.]/g, "")}-${sha.slice(0, 12)}${docs ? "-docs" : ""}`;
      git(["push", "-q", "origin", `${sha}:${ref}`]);
      return ref;
    },
    /** True if this commit now has the turn; false if another took it first. */
    take(sha) {
      try {
        git(["push", "-q", `--force-with-lease=${TURN}:`, "origin", `${sha}:${TURN}`]);
        return true;
      } catch (e) {
        const { turn } = read();
        if (!turn) throw e;
        return turn === sha;
      }
    },
    /** The turn's commit after a rebase. */
    move: (from, to) => git(["push", "-q", `--force-with-lease=${TURN}:${from}`, "origin", `${to}:${TURN}`]),
    giveBack: (sha) => drop(TURN, sha),
  };
}

/**
 * Waits until this commit has the turn; false after limitMs. `busy(sha)`: that commit's run, or
 * one of main's, is still going. `clock` is { now, sleep }.
 */
export async function waitTurn({ line, sha, docs, busy, name = (s) => s.slice(0, 12), clock, say, pollMs = MINUTE, limitMs = 6 * 60 * MINUTE }) {
  const start = clock.now();
  let place = null;
  let watched = "";
  let since = start;
  let told = "";
  let misses = 0;
  try {
    while (clock.now() - start < limitMs) {
      try {
        const at = line.read();
        if (at.turn === sha) return true; // this commit's own turn, from a run of this script that was stopped
        if (!at.turn && (at.places.length === 0 || at.places[0].ref === place) && line.take(sha)) return true;
        if (!at.places.some((p) => p.ref === place)) {
          place = line.join(sha, docs, clock.now());
          continue;
        }
        const first = at.places[0];
        const blocker = at.turn ?? (first.ref === place ? "" : first.ref);
        if (blocker !== watched || (at.turn && busy(at.turn))) {
          watched = blocker;
          since = clock.now();
        } else if (blocker && clock.now() - since >= IDLE_MS) {
          const gone = at.turn ? line.drop(TURN, at.turn) : line.drop(first.ref, first.sha);
          if (gone) say(`test-first: ${name(at.turn ?? first.sha)} did nothing for 10 minutes, so it lost its place`);
          watched = "";
          continue;
        }
        const ahead = at.places.findIndex((p) => p.ref === place);
        const now = `test-first: waiting; ${at.turn ? `testing now: ${name(at.turn)}` : "nobody is testing"}; ${ahead} more ahead in line`;
        if (now !== told) say((told = now));
        misses = 0;
      } catch (e) {
        if (++misses === 5) throw e; // one of GitHub's hiccups does not lose the place in line
      }
      await clock.sleep(pollMs);
    }
    return false;
  } finally {
    if (place) line.drop(place, sha);
  }
}

/** ci.yml's runs that are not finished: this commit's, or main's own. */
const unfinished = (args) =>
  JSON.parse(gh(["run", "list", "--workflow", "ci.yml", ...args, "--limit", "10", "--json", "databaseId,status,url"])).filter((r) => r.status !== "completed");
const mainRuns = () => unfinished(["--branch", "main", "--event", "push"]);

/** One of GitHub's hiccups does not end an hour's wait: five tries, half a minute apart. */
async function patient(ask) {
  for (let i = 1; ; i++) {
    try {
      return ask();
    } catch (e) {
      if (i === 5) throw e;
      await sleep(30_000);
    }
  }
}

/** HEAD on top of origin/main, rebased if main moved: { sha } or { note } (nothing changed). */
export function onTopOfMain(sha, git) {
  if (git(["status", "--porcelain", "--untracked-files=no"]) !== "") return { note: "its turn came, but there are uncommitted changes: commit, then run it again" };
  if (git(["rev-parse", "HEAD"]) !== sha) return { note: "its turn came, but HEAD moved while it waited: run it again for the new commit" };
  git(["fetch", "-q", "origin", "main"]);
  if (git(["merge-base", "origin/main", sha]) === git(["rev-parse", "origin/main"])) return { sha };
  try {
    git(["rebase", "-q", "origin/main"]);
  } catch {
    const files = git(["diff", "--name-only", "--diff-filter=U"]).split(/\r?\n/).filter(Boolean).join(", ");
    git(["rebase", "--abort"]);
    return { note: `main moved and this change conflicts with it (${files || "see git rebase origin/main"}): rebase by hand, then run it again` };
  }
  return { sha: git(["rev-parse", "HEAD"]) };
}

/** Moves main to sha, only by a fast-forward. */
function fastForward(sha, say) {
  git(["fetch", "-q", "origin", "main"]);
  if (!isAncestor("origin/main", sha)) return { ok: false, note: "main moved while the run went on (a push around the line): run it again" };
  git(["push", "-q", "origin", `${sha}:refs/heads/main`]);
  say(`test-first: main is now ${sha.slice(0, 12)}`);
  return { ok: true, note: "main fast-forwarded" };
}

/** Moves main once its own runs are done, so each commit on main gets its own promoted build. */
async function land(sha, say) {
  for (let i = 0; i < 60 && (await patient(mainRuns)).length > 0; i++) {
    if (i === 0) say("test-first: waiting for main's own run to finish first");
    await sleep(MINUTE);
  }
  return fastForward(sha, say);
}

export async function testFirst({ push = true, say = console.log, pollMs = MINUTE, limitMs = 120 * MINUTE } = {}) {
  const t0 = Date.now();
  const secs = () => Math.round((Date.now() - t0) / 1000);
  if (git(["status", "--porcelain", "--untracked-files=no"]) !== "") return { ok: false, note: "uncommitted changes: commit first (the run tests a pushed commit)", seconds: 0 };
  git(["fetch", "-q", "origin", "main"]);
  let sha = git(["rev-parse", "HEAD"]);
  if (isAncestor(sha, "origin/main")) return { ok: true, note: "already main", seconds: 0 };
  const quick = () => {
    const changed = git(["diff", "--name-only", "origin/main...HEAD"]).split("\n").filter(Boolean);
    return docsOnly(changed) && !RELEASE.test(git(["log", "-1", "--format=%s", "HEAD"]));
  };
  if (!push) {
    if (!isAncestor("origin/main", sha)) return { ok: false, note: "HEAD is not on top of origin/main: rebase on origin/main first", seconds: 0 };
    if (quick()) return { ok: true, note: "documentation only: main's own run is the checks alone", seconds: 0 };
    return { ...(await runTests(sha, { say, pollMs, limitMs })), seconds: secs() };
  }
  const line = lineOn(quietGit);
  const mine = await waitTurn({
    line,
    sha,
    docs: quick(),
    busy: (s) => unfinished(["--commit", s]).length > 0 || mainRuns().length > 0,
    name: subjectOf,
    clock: { now: Date.now, sleep },
    say,
  });
  if (!mine) return { ok: false, note: "its turn did not come in 6 hours", seconds: secs() };
  try {
    const top = onTopOfMain(sha, git);
    if (!top.sha) return { ok: false, note: top.note, seconds: secs() };
    if (top.sha !== sha) {
      line.move(sha, top.sha);
      say(`test-first: main moved, so this change was rebased on it: ${sha.slice(0, 12)} is now ${top.sha.slice(0, 12)}`);
      sha = top.sha;
      if (isAncestor(sha, "origin/main")) return { ok: true, note: "already main", seconds: secs() };
    }
    if (quick()) {
      say("test-first: documentation only, so straight to main (its run there is the checks alone)");
      return { ...(await land(sha, say)), seconds: secs() };
    }
    const run = await runTests(sha, { say, pollMs, limitMs });
    return { ...run, ...(run.ok ? await land(sha, say) : {}), seconds: secs() };
  } finally {
    line.giveBack(sha);
  }
}

/** A commit's short id and first line, for the messages. */
function subjectOf(sha) {
  try {
    return `${sha.slice(0, 12)} "${gh(["api", `repos/{owner}/{repo}/commits/${sha}`, "--jq", '.commit.message | split("\\n")[0]'])}"`;
  } catch {
    return sha.slice(0, 12);
  }
}

/** ci.yml over sha on its test branch (or a passed or running run of it): { ok, url, note }. */
async function runTests(sha, { say, pollMs, limitMs }) {
  const t0 = Date.now();
  const old = passedRun(sha);
  if (old) {
    say(`test-first: reusing a passed run of this commit, ${old.url}`);
    return { ok: true, url: old.url, note: "a passed run of this commit" };
  }
  const branch = `test/${sha.slice(0, 12)}`;
  let run = unfinished(["--commit", sha, "--event", "workflow_dispatch"])[0] ?? null;
  if (run) say("test-first: following this commit's run, already going");
  else git(["push", "-q", "--force", "origin", `${sha}:refs/heads/${branch}`]);
  try {
    if (!run) {
      gh(["workflow", "run", "ci.yml", "--ref", branch]);
      say(`test-first: started on ${branch}`);
    }
    for (let i = 0; i < 20 && !run; i++) {
      await sleep(i ? 6000 : 3000);
      const found = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--branch", branch, "--event", "workflow_dispatch", "--limit", "1", "--json", "databaseId,url,headSha"]));
      if (found[0] && found[0].headSha === sha) run = found[0];
    }
    if (!run) return { ok: false, note: `the run on ${branch} never appeared` };
    say(`test-first: ${run.url}`);
    while (Date.now() - t0 < limitMs) {
      const { status, conclusion } = await patient(() => JSON.parse(gh(["run", "view", String(run.databaseId), "--json", "status,conclusion"])));
      if (status === "completed") {
        const v = await patient(() => verdict(run.databaseId));
        if (conclusion !== "success" || !v.ok) return { ok: false, url: run.url, note: `${conclusion}: ${v.why}` };
        say(`test-first: green in ${Math.round((Date.now() - t0) / MINUTE)} min (${v.why})`);
        return { ok: true, url: run.url, note: "green; main not moved" };
      }
      await sleep(pollMs);
    }
    return { ok: false, url: run.url, note: `no result in ${Math.round(limitMs / MINUTE)} minutes` };
  } finally {
    try {
      git(["push", "-q", "origin", "--delete", branch]);
    } catch {
      say(`test-first: could not delete ${branch}; delete it by hand`);
    }
  }
}

function status() {
  const { turn, places } = lineOn(quietGit).read();
  console.log(turn ? `testing now: ${subjectOf(turn)}` : "nobody is testing");
  places.forEach((p, i) => console.log(`${i + 1}. ${subjectOf(p.sha)}${p.docs ? " (documentation)" : ""}`));
}

/** Gives up HEAD's turn or places; its run is cancelled and its test branch deleted. */
function leave() {
  const sha = git(["rev-parse", "HEAD"]);
  const line = lineOn(quietGit);
  const { turn, places } = line.read();
  const mine = places.filter((p) => p.sha === sha);
  for (const p of mine) line.drop(p.ref, sha);
  if (turn === sha) {
    for (const r of unfinished(["--commit", sha, "--event", "workflow_dispatch"])) gh(["run", "cancel", String(r.databaseId)]);
    const branch = `refs/heads/test/${sha.slice(0, 12)}`;
    if (git(["ls-remote", "origin", branch])) line.drop(branch, sha);
    line.giveBack(sha);
  }
  console.log(turn === sha || mine.length ? `test-first: ${sha.slice(0, 12)} left the line` : `test-first: ${sha.slice(0, 12)} is not in the line`);
}

async function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  await lineSelfTest(expect);
  // The documentation rule is ci/run/changes.py's: the same files go straight to main.
  expect("docs only", docsOnly(["ROADMAP.md", "docs/features/0280-unified-test-plan.md"]));
  for (const f of ["docs/build-and-test/PREFLIGHT.md", "Test Deck/Testing Deck/x.dck", "ci/README.md", ".github/workflows/ci.yml", "frontend/src/App.tsx", "scripts/lab/lab.py"])
    expect(`${f} is not documentation`, !docsOnly(["ROADMAP.md", f]));
  expect("no files is not documentation", !docsOnly([]));
  // The same patterns as ci/run/changes.py, word for word.
  const py = execFileSync("python3", ["-I", "-c", "import sys; sys.path.insert(0,'ci/run'); import changes; print(changes.DOCS.pattern); print(changes.NEVER_DOCS.pattern)"], { cwd: root, encoding: "utf8" }).trim().split(/\r?\n/);
  expect(`DOCS matches ci/run/changes.py (${py[0]})`, py[0] === DOCS.source.replaceAll("\\/", "/"));
  expect(`NEVER_DOCS matches ci/run/changes.py (${py[1]})`, py[1] === NEVER_DOCS.source.replaceAll("\\/", "/"));
  expect("a release commit is never documentation", RELEASE.test("Version 1.125.0") && !RELEASE.test("Spec 0280: x"));
  if (fails.length) {
    console.error(`test-first self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log("test-first self-test: ok (the documentation rule is ci/run/changes.py's; the verdict is ci/run/tested.py's; the line on a made-up origin)");
}

/** The line on a real, empty git origin, with a clock that jumps instead of waiting. */
async function lineSelfTest(expect) {
  mkdirSync(join(root, "local", "tmp"), { recursive: true });
  const dir = mkdtempSync(join(root, "local", "tmp", "line-"));
  const run = (cwd) => (args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  try {
    const at = run(dir);
    at(["init", "-q", "--bare", "-b", "main", "origin.git"]);
    at(["init", "-q", "-b", "main", "work"]);
    const g = run(join(dir, "work"));
    g(["remote", "add", "origin", "../origin.git"]);
    const commit = (file, text) => {
      writeFileSync(join(dir, "work", file), text);
      g(["add", file]);
      g(["commit", "-q", "-m", `${file} ${text}`]);
      return g(["rev-parse", "HEAD"]);
    };
    const base = commit("a", "0");
    g(["push", "-q", "origin", "main"]);
    const [one, two, three] = ["1", "2", "3"].map((n) => (g(["checkout", "-q", "--detach", base]), commit(`f${n}`, n)));
    const line = lineOn(g);
    const T0 = Date.UTC(2026, 0, 1);
    /** Waits with a jumping clock; `events` run once their minute has come. */
    const wait = async (sha, { docs = false, events = [], busy = () => false, limitMs } = {}) => {
      let t = T0;
      const said = [];
      const todo = [...events];
      const got = await waitTurn({
        line, sha, docs, busy: (s) => busy(s, (t - T0) / MINUTE), say: (m) => said.push(m), limitMs,
        clock: { now: () => t, sleep: async (ms) => { t += ms; while (todo.length && (t - T0) / MINUTE >= todo[0][0]) todo.shift()[1](); } },
      });
      return { got, minutes: (t - T0) / MINUTE, said };
    };
    const turn = () => line.read().turn;
    const empty = () => turn() === null && line.read().places.length === 0;

    let r = await wait(one);
    expect("an empty line: the turn at once", r.got && r.minutes === 0 && turn() === one && line.read().places.length === 0);
    expect("two ask at once: git gives the turn to one", line.take(two) === false && turn() === one);
    r = await wait(two, { busy: () => true, events: [[28, () => line.giveBack(one)]] });
    expect(`a second waits for the first to land or fail, then takes the turn (${r.minutes} min)`, r.got && r.minutes === 28 && turn() === two && line.read().places.length === 0);
    r = await wait(two);
    expect("a stopped script's own turn is taken up again", r.got && r.minutes === 0 && turn() === two);
    line.giveBack(one);
    expect("a turn is given back only by its own commit", turn() === two);

    const code = line.join(one, false, T0 - 5 * MINUTE);
    r = await wait(three, { docs: true, busy: (_, m) => { if (m > 0 && m < 4) throw new Error("GitHub hiccup"); return true; }, events: [[7, () => line.giveBack(two)]] });
    expect("documentation goes before waiting code, never before the one testing", r.got && r.minutes === 7 && turn() === three && line.read().places[0]?.ref === code);
    line.giveBack(three);
    r = await wait(two, { events: [[3, () => { line.take(one); line.drop(code, one); }], [5, () => line.giveBack(one)]] });
    expect("code waits behind code that came first", r.got && r.minutes === 5 && turn() === two);
    r = await wait(one, { busy: (_, m) => m < 20 });
    expect(`a turn with no run going is dropped after 10 minutes, a running one never (${r.minutes} min)`, r.got && r.minutes >= 29 && r.minutes <= 31 && r.said.some((m) => m.includes("lost its place")));
    line.giveBack(one);
    line.join(two, false, T0 - MINUTE);
    r = await wait(three);
    expect(`a first place that takes no turn is dropped after 10 minutes (${r.minutes} min)`, r.got && r.minutes >= 10 && r.minutes <= 11 && line.read().places.length === 0);
    r = await wait(two, { busy: () => true, events: [[2, () => { const p = line.read().places[0]; line.drop(p.ref, p.sha); }], [6, () => line.giveBack(three)]] });
    expect("a place that was dropped joins again", r.got && r.minutes === 6);
    line.giveBack(two);
    line.take(three);
    r = await wait(one, { busy: () => true, limitMs: 30 * MINUTE });
    expect("a wait that runs out leaves the line", !r.got && line.read().places.length === 0 && turn() === three);
    line.move(three, two);
    expect("the turn follows a rebased commit", turn() === two);
    line.giveBack(two);
    expect("the line ends empty", empty());

    g(["checkout", "-q", "--detach", base]);
    const change = commit("b", "mine");
    expect("on top of main: unchanged", onTopOfMain(change, g).sha === change);
    g(["checkout", "-q", "--detach", base]);
    const landed = commit("a", "theirs");
    g(["push", "-q", "origin", `${landed}:refs/heads/main`]);
    g(["checkout", "-q", change]);
    const moved = onTopOfMain(change, g).sha;
    expect("main moved: rebased on it", moved && moved !== change && g(["rev-parse", `${moved}^`]) === landed);
    expect("HEAD moved while waiting: stops", /HEAD moved/.test(onTopOfMain(change, g).note ?? ""));
    g(["checkout", "-q", "--detach", base]);
    const clash = commit("a", "mine");
    const stopped = onTopOfMain(clash, g);
    expect(`a conflict stops, names the file and leaves HEAD as it was (${stopped.note})`, /conflicts with it \(a\)/.test(stopped.note ?? "") && g(["rev-parse", "HEAD"]) === clash && g(["status", "--porcelain"]) === "");
    writeFileSync(join(dir, "work", "a"), "unsaved");
    expect("uncommitted changes: stops", /uncommitted/.test(onTopOfMain(clash, g).note ?? ""));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) await selfTest();
  else if (args.includes("--status")) status();
  else if (args.includes("--leave")) leave();
  else {
    const r = await testFirst({ push: !args.includes("--no-push") });
    console.log(`test-first: ${r.ok ? "PASSED" : "FAILED"}${r.note ? ` -- ${r.note}` : ""}${r.url ? ` ${r.url}` : ""}`);
    process.exit(r.ok ? 0 : 1);
  }
}
