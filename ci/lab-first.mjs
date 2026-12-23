// The Mechanics Lab before main (spec 0269, Decision 146): a change to the worker or the Lab's
// own scripts runs CI's image build and Mechanics Lab on a branch first, and reaches main only
// once they pass. In 12 days (2026-12-11 to 12-23) the Lab caught a real change after it reached
// main 18 times (Canvas 74): the local preflight never plays the Lab, and the whole Lab needs
// more memory than this PC has free beside the stacks.
//
//   node ci/lab-first.mjs                 the committed HEAD: reuse a passed run, else run it
//   node ci/lab-first.mjs --touched       which changed files need it (against origin/main)
//   node ci/lab-first.mjs --self-test
//
// ci/preflight.mjs starts it itself when the change touches a Lab file, beside its own work.
// It pushes HEAD to refs/heads/lab-first/<sha>, starts ci.yml there with lab_only=true (only
// the build, the four Lab machines and the two jobs that read their games), waits for it,
// and deletes the branch. A passed run for the same commit is reused.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The Mechanics Lab job's part of ci.yml (from its key to the next job's). */
function labJob(ciText) {
  const start = ciText.indexOf("\n  mechanics-lab:\n");
  if (start < 0) throw new Error("ci.yml has no mechanics-lab job");
  const next = ciText.slice(start + 1).search(/\n {2}[a-z0-9-]+:\n/);
  return next < 0 ? ciText.slice(start) : ciText.slice(start, start + 1 + next);
}

/** Every Lab script CI's Lab job runs: the scenarios it lists and the checks over their games. */
export function labScripts(ciText) {
  const job = labJob(ciText);
  const list = job.match(/printf '%s\\n' \\\n([\s\S]*?)\n\s*\| python3 -I ci\/lab-shard\.py/);
  if (!list) throw new Error("ci.yml's Lab job has no scenario list");
  const names = list[1].replace(/\\\n/g, " ").split(/\s+/).filter((n) => n && n !== "\\");
  const scenarios = names.map((n) => `scripts/check-${n}.py`);
  const checks = [...job.matchAll(/scripts\/[a-z0-9_-]+\.py/g)].map((m) => m[0]);
  return [...new Set([...scenarios, ...checks])].sort();
}

/** The changed files that can change what the Lab sees or checks. */
export function labTouched(files, ciText) {
  const scripts = new Set(labScripts(ciText));
  const lab = (f) =>
    f.startsWith("forge-worker/") ||
    f.startsWith("forge_patches/") ||
    f === "forge-pin.properties" ||
    f.startsWith("Test Deck/") ||
    /^scripts\/lab[a-z0-9_]*\.py$/.test(f) ||
    f === "ci/lab-shard.py" ||
    f === "ci/lab-durations.json" ||
    f === "ci/lab-first.mjs" ||
    scripts.has(f);
  return files.filter(lab);
}

const gh = (args) => execFileSync("gh", args, { cwd: root, encoding: "utf8" }).trim();
const git = (args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The jobs a Lab-first run must pass: the build, every Lab machine, the two that read the games. */
export function labVerdict(jobs) {
  const lab = jobs.filter((j) => /^Mechanics Lab \(\d+\/\d+\)$/.test(j.name));
  const need = jobs.filter(
    (j) => j.name === "Build the candidate image" || /^Mechanics Lab \(/.test(j.name) || /^Every (answered question|credited behaviour group)/.test(j.name),
  );
  const failed = need.filter((j) => j.conclusion !== "success").map((j) => `${j.name}: ${j.conclusion || j.status}`);
  return { ok: lab.length >= 1 && need.length >= 4 && failed.length === 0, failed, labMachines: lab.length };
}

function runJobs(id) {
  return JSON.parse(gh(["run", "view", String(id), "--json", "jobs"])).jobs;
}

/** A finished dispatch run of ci.yml on this exact commit that passed the Lab, if any. */
function passedRun(sha) {
  const runs = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--event", "workflow_dispatch", "--commit", sha, "--limit", "10", "--json", "databaseId,status,conclusion,url"]));
  for (const r of runs) if (r.status === "completed" && labVerdict(runJobs(r.databaseId)).ok) return r;
  return null;
}

/** Runs (or reuses) the Lab-first CI run for the committed HEAD. Resolves to { ok, url, note, seconds }. */
export async function labFirst({ say = console.log, pollMs = 60_000, limitMs = 75 * 60_000 } = {}) {
  const t0 = Date.now();
  if (git(["status", "--porcelain", "--untracked-files=no"]) !== "")
    return { ok: false, note: "uncommitted changes: the Lab runs on CI from a pushed commit, so commit first", seconds: 0 };
  const sha = git(["rev-parse", "HEAD"]);
  const old = passedRun(sha);
  if (old) return { ok: true, url: old.url, note: "reused a passed Lab-first run of this commit", seconds: 0 };
  const branch = `lab-first/${sha.slice(0, 12)}`;
  git(["push", "-q", "--force", "origin", `HEAD:refs/heads/${branch}`]);
  try {
    gh(["workflow", "run", "ci.yml", "--ref", branch, "-f", "lab_only=true"]);
    say(`lab-first: started on ${branch}`);
    let run = null;
    for (let i = 0; i < 20 && !run; i++) {
      await sleep(i ? 6000 : 3000);
      const found = JSON.parse(gh(["run", "list", "--workflow", "ci.yml", "--branch", branch, "--event", "workflow_dispatch", "--limit", "1", "--json", "databaseId,url,headSha"]));
      if (found[0] && found[0].headSha === sha) run = found[0];
    }
    if (!run) return { ok: false, note: `the run on ${branch} never appeared`, seconds: Math.round((Date.now() - t0) / 1000) };
    say(`lab-first: ${run.url}`);
    while (Date.now() - t0 < limitMs) {
      const { status, conclusion } = JSON.parse(gh(["run", "view", String(run.databaseId), "--json", "status,conclusion"]));
      if (status === "completed") {
        const v = labVerdict(runJobs(run.databaseId));
        return { ok: v.ok, url: run.url, note: v.ok ? `passed (${v.labMachines} Lab machines)` : `${conclusion}: ${v.failed.join("; ")}`, seconds: Math.round((Date.now() - t0) / 1000) };
      }
      await sleep(pollMs);
    }
    return { ok: false, url: run.url, note: `no result in ${Math.round(limitMs / 60_000)} minutes`, seconds: Math.round((Date.now() - t0) / 1000) };
  } finally {
    try {
      git(["push", "-q", "origin", "--delete", branch]);
    } catch {
      say(`lab-first: could not delete ${branch}; delete it by hand`);
    }
  }
}

function selfTest() {
  const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const scripts = labScripts(ci);
  const fail = (m) => {
    console.error(`lab-first self-test: ${m}`);
    process.exit(1);
  };
  // The list is CI's own: every scenario script it names exists, and the checks over the games are in.
  if (scripts.length < 90) fail(`only ${scripts.length} Lab scripts read from ci.yml`);
  for (const s of scripts) {
    try {
      readFileSync(join(root, s));
    } catch {
      fail(`ci.yml's Lab job names ${s}, which does not exist`);
    }
  }
  for (const s of ["scripts/check-dice.py", "scripts/check-wording.py", "scripts/check-deltas.py", "scripts/check-groups-5.py"])
    if (!scripts.includes(s)) fail(`${s} not read from ci.yml's Lab job`);
  // What needs the Lab, and what does not (Canvas 74: every Lab breakage began with the worker or the Lab's scripts).
  const yes = [
    "forge-worker/src/main/java/net/barnflix/proxic/worker/game/GameHost.java",
    "forge_patches/0002-token-creation.patch",
    "forge-pin.properties",
    "Test Deck/Testing Deck/x.dck",
    "scripts/lab.py",
    "scripts/lab_groups.py",
    "scripts/check-dice.py",
    "scripts/check-wording.py",
    "ci/lab-shard.py",
    "ci/lab-durations.json",
  ];
  const no = [
    "frontend/src/battlefield/GameScreen.tsx",
    "server/src/main/kotlin/App.kt",
    "ROADMAP.md",
    "docs/features/0269-lab-before-main.md",
    "protocol/README.md",
    "scripts/check-doc-refs.py",
    "ci/preflight.mjs",
    ".github/workflows/ci.yml",
  ];
  for (const f of yes) if (labTouched([f], ci).length !== 1) fail(`${f} should need the Lab`);
  for (const f of no) if (labTouched([f], ci).length !== 0) fail(`${f} should not need the Lab`);
  // The verdict: every Lab machine, the build and both readers must pass; a skipped or missing one fails.
  const job = (name, conclusion = "success") => ({ name, conclusion, status: "completed" });
  const good = [job("Build the candidate image"), job("Mechanics Lab (1/4)"), job("Mechanics Lab (2/4)"), job("Mechanics Lab (3/4)"), job("Mechanics Lab (4/4)"), job("Every answered question was asked"), job("Every credited behaviour group was witnessed"), job("Browser tests (match 1/11)", "skipped")];
  if (!labVerdict(good).ok) fail("a full pass was not ok");
  if (labVerdict(good.map((j) => (j.name === "Mechanics Lab (3/4)" ? job(j.name, "failure") : j))).ok) fail("a failed Lab machine was ok");
  if (labVerdict(good.map((j) => (j.name.startsWith("Every answered") ? job(j.name, "skipped") : j))).ok) fail("a skipped reader was ok");
  if (labVerdict([job("Build the candidate image")]).ok) fail("a run with no Lab machine was ok");
  console.log(`lab-first self-test: ok (${scripts.length} Lab scripts from ci.yml; ${yes.length} need it, ${no.length} do not; the verdict)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) selfTest();
  else if (args.includes("--touched")) {
    const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
    const { changedFiles } = await import("./touch.mjs");
    const hit = labTouched(changedFiles({ base: "origin/main" }), ci);
    console.log(hit.length ? `the Lab runs on CI first: ${hit.join(", ")}` : "no Lab file changed: no Lab-first run");
  } else {
    const r = await labFirst();
    console.log(`lab-first: ${r.ok ? "PASSED" : "FAILED"}${r.note ? ` -- ${r.note}` : ""}${r.url ? ` ${r.url}` : ""}`);
    process.exit(r.ok ? 0 : 1);
  }
}
