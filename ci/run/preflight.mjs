// The local check before a push (spec 0152; quick since spec 0280, Decision 156).
//
//   node ci/run/preflight.mjs [--base <ref>] [--stacks b] [--out <dir>] [--keep-going] [--speed]
//   node ci/run/preflight.mjs --full [--all] [--stacks b,c,d,e] ...   the old whole local replay
//   node ci/run/preflight.mjs --plan [--full] [--all] [--base <ref>]  what it would run; runs nothing
//   node ci/run/preflight.mjs --self-test
//
// Since spec 0280 every test runs on GitHub before main (ci/run/test-first.mjs: the whole of
// ci.yml on a test branch, main moved only when it is green), so this PC no longer replays
// it all (up to 2 hours on one shared PC). What it does, in order (docs/build-and-test/PREFLIGHT.md):
//   1. At once: builds the image ONCE (the gate takes the Forge worker and resources from
//      it, as CI does) and runs the gate: the worker tests in both orders, the server's
//      ktlint/detekt and its tests in CI's three parts at once, npm ci only when
//      package-lock.json changed, tsc, eslint, prettier, vitest, the vite build, and every
//      script check of CI's "Static analysis and unit tests" job (read from ci.yml).
//   2. The browser spec files the change itself edits (frontend/e2e/*.spec.ts), on ONE local
//      stack (b unless --stacks says), started as GitHub's are (ci/run/test-stack.sh), with every
//      deck CI builds. A change that edits no spec file starts no stack: GitHub runs them all.
//   3. --speed: the speed specs (touch-map.json "speed": match-speed, bench-scenes) alone at
//      the end, against this PC's limits. match-speed runs on GitHub once a day, never on a
//      push (spec 0280: .github/workflows/speed-daily.yml).
//   4. Every skip CI would not make fails it (ci/tests/check-browser-skips.mjs; the server's
//      through ci/tests/check-skips.sh); then a summary: what ran, how long, what failed, and why.
//   --full: the old replay, for a day GitHub cannot run: every 'other' spec plus the game
//   specs the change touches (--all: every game spec), dealt over the stacks (default b, c,
//   d, e) by measured time (ci/tests/browser-shard.mjs), then bench-scenes alone.
//
// The shell that runs it sets the toolchain as for the gate (AGENTS ENV-001): JAVA_HOME and
// JAVA_HOME_25_X64 at a Java 25, and GRADLE_OPTS=-Dorg.gradle.java.home=<a Java 17>.
// Its files go to .preflight/<time>/ (git- and docker-ignored) unless --out says otherwise.
// Exit 0 only when everything ran and passed.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DAILY, allMatchSpecs, dealFiles, fileFilter, weightOf } from "../tests/browser-shard.mjs";
import { buildDecks, ciDecks, missingDecks } from "../tests/ci-decks.mjs";
import { changedFiles, describe as describeSelection, loadMap, select, specFiles } from "../tests/touch.mjs";
import { check as checkSkips, readAllowed } from "../tests/check-browser-skips.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const frontend = join(root, "frontend");

// ---------------------------------------------------------------- the plan

/** Stack letter -> port, as ci/run/test-stack.sh does it. Stack a (the owner's) is refused. */
export function stackOf(letter) {
  if (!/^[b-z]$/.test(letter)) throw new Error(`stack "${letter}": only b-z (a, on 8080, is the owner's)`);
  const port = 8080 + (letter.charCodeAt(0) - 97);
  const project = `proxic-arena-${letter}`;
  return { letter, port, project, container: `${project}-arena-server-1`, url: `http://127.0.0.1:${port}`, image: `proxic-arena-local:${port}` };
}

/** The script steps of CI's "Static analysis and unit tests" job (python3 scripts/... and node ci/...). */
export function checksJobCommands(workflowText) {
  const lines = workflowText.split("\n");
  const start = lines.findIndex((l) => /^ {2}checks:\s*$/.test(l));
  if (start < 0) throw new Error("ci.yml has no checks job");
  const out = [];
  for (let i = start + 1; i < lines.length && !/^ {2}[\w-]+:\s*$/.test(lines[i]); i++) {
    const m = lines[i].match(/^\s*- run: (.+)$/);
    if (m && /^(python3 |node ci\/)/.test(m[1].trim())) out.push(m[1].trim());
  }
  return out;
}

/**
 * Spec 0260 item 2: CI's jobs that start once the build is done, each with its machines
 * (a matrix's list values multiplied, or its include entries when it has no list), and
 * where each part of the server suite runs (server-tests `parts`, browser-tests `server`).
 */
export function afterBuildWave(workflowText) {
  const lines = workflowText.split("\n");
  const jobs = [];
  for (let i = 0; i < lines.length; i++) {
    const head = lines[i].match(/^ {2}([\w-]+):\s*$/);
    if (!head) continue;
    let end = i + 1;
    while (end < lines.length && !/^ {2}[\w-]+:\s*$/.test(lines[end]) && !/^\S/.test(lines[end])) end++;
    jobs.push({ id: head[1], body: lines.slice(i + 1, end) });
  }
  const wave = [];
  const serverParts = [];
  for (const { id, body } of jobs) {
    const needs = body.map((l) => l.match(/^ {4}needs: \[(.*)\]/)).find(Boolean);
    const after = needs ? needs[1].split(",").map((n) => n.trim()) : [];
    if (!after.includes("build") || after.some((n) => !["changes", "build"].includes(n))) continue;
    const start = body.findIndex((l) => /^ {6}matrix:\s*$/.test(l));
    let machines = 1;
    if (start >= 0) {
      const matrix = [];
      for (let j = start + 1; j < body.length && /^ {8}/.test(body[j]); j++) matrix.push(body[j]);
      const lists = matrix.map((l) => l.match(/^ {8}\w+: \[(.*)\]/)).filter(Boolean);
      const includes = matrix.filter((l) => /^ {10}- /.test(l)).length;
      machines = lists.length ? lists.reduce((n, m) => n * m[1].split(",").length, 1) : includes;
      for (const l of matrix) {
        const part = l.match(/^\s+(?:- )?(parts|server): "([\d ]+)"/);
        if (part) serverParts.push(...part[2].split(" ").map((p) => `${id}:${p}`));
      }
    }
    wave.push({ id, machines });
  }
  return { wave, total: wave.reduce((n, j) => n + j.machines, 0), serverParts };
}

/** The gate's steps: { name, cmd (bash), cwd, after: [names], needs: [phase events] }. */
export function gateSteps({ res, checks }) {
  const q = (s) => `'${s.replace(/'/g, "'\\''")}'`;
  const steps = [
    { name: "worker tests", cmd: `mvn -q -o test -Dforge.res=${q(res)}`, cwd: "forge-worker", needs: ["forge"] },
    {
      name: "worker tests, reverse order",
      cmd: `mvn -q -o test -Dforge.res=${q(res)} -Dsurefire.runOrder=reversealphabetical`,
      cwd: "forge-worker",
      after: ["worker tests"],
    },
    { name: "server ktlint, detekt, compile", cmd: "./gradlew -q :server:ktlintCheck :server:detekt :server:testClasses", cwd: "." },
  ];
  // --rerun: the build cache (gradle.properties org.gradle.caching) would otherwise hand back
  // the last run's results whenever the code is unchanged, though what the tests met (the
  // worker jar, Docker, the resources) may not be; CI's machines start with no cache.
  for (const k of [1, 2, 3])
    steps.push({
      name: `server tests ${k}/3`,
      cmd: `rm -rf server/build/test-results/shard-${k} && ./gradlew -q :server:test --rerun -PtestShard=${k} -PtestResults=shard-${k} && sh ci/tests/check-skips.sh server/build/test-results/shard-${k} ci/tests/expected-skips-local.txt`,
      cwd: ".",
      after: ["server ktlint, detekt, compile"],
      needs: ["forge"],
    });
  steps.push({ name: "npm ci (if the lock file changed)", cmd: "npm-ci", cwd: "frontend" });
  const fe = (name, cmd) => ({ name, cmd, cwd: "frontend", after: ["npm ci (if the lock file changed)"] });
  steps.push(
    fe("tsc", "npx tsc -b && npx tsc -p tsconfig.e2e.json --noEmit"),
    fe("eslint", "npx eslint . --max-warnings=0"),
    fe("prettier", "npx prettier --check src e2e tools"),
    fe("vitest", "npx vitest run"),
    fe("vite build", "npx vite build"),
  );
  // CI's checks job, step by step (after npm ci: the wording check reads the pages with TypeScript).
  for (const c of checks)
    steps.push({ name: c.length > 70 ? `${c.slice(0, 67)}...` : c, cmd: c, cwd: ".", after: ["npm ci (if the lock file changed)"] });
  return steps;
}

/** The browser spec files a change edits itself (frontend/e2e/<name>.spec.ts, still there). */
export function ownSpecs(changed) {
  const { all: every } = specFiles();
  return [...new Set(changed.map((f) => f.match(/^frontend\/e2e\/([^/]+\.spec\.ts)$/)?.[1]).filter((f) => f && every.includes(f)))].sort();
}

/**
 * The browser plan: { files dealt per stack, speed specs (alone, at the end) }.
 * Quick (the default, spec 0280): the change's own spec files on the first stack; the speed
 * specs only with --speed. --full: every 'other' spec plus the selected game specs (--all:
 * every game spec), over every stack; bench-scenes alone at the end, match-speed only with
 * --speed (it runs daily on GitHub, never on a push).
 */
export function browserPlan({ selection, changed = [], full = false, all = false, speed = false, stacks, map = loadMap() }) {
  const { all: every, game } = specFiles();
  const other = every.filter((f) => !game.includes(f));
  let wanted;
  if (full || all) wanted = selection.browser || all ? new Set([...other, ...(all ? game : Object.keys(selection.specs))]) : new Set();
  else wanted = new Set(ownSpecs(changed));
  const speedSpecs = map.speed.filter((s) => (speed ? true : (full || all) && !DAILY.includes(s) ? wanted.has(s) : false));
  const files = [...wanted].filter((f) => !map.speed.includes(f)).sort();
  // A speed spec the change edits runs alone at the end even without --speed (its own check).
  for (const s of map.speed) if (!full && !all && wanted.has(s) && !speedSpecs.includes(s)) speedSpecs.push(s);
  const used = full || all ? stacks : stacks.slice(0, 1);
  const dealt = dealFiles(files, used.length);
  return {
    files,
    speed: speedSpecs,
    runs: files.length || speedSpecs.length ? used.map((s, i) => ({ stack: s, files: dealt[i].files, seconds: dealt[i].total })) : [],
  };
}

// ---------------------------------------------------------------- running things

const children = new Set();
function stopChildren() {
  for (const c of children) {
    if (process.platform === "win32") {
      try {
        execFileSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      } catch {
        /* gone already */
      }
    } else c.kill("SIGTERM");
  }
}
process.on("SIGINT", () => {
  console.log("\n[preflight] stopped: ending the runs it started");
  stopChildren();
  process.exit(130);
});

/** Git Bash on Windows (found from git itself, never WSL's bash), bash elsewhere. */
function bashPath() {
  if (process.platform !== "win32") return "bash";
  const exec = execFileSync("git", ["--exec-path"], { encoding: "utf8" }).trim(); // <git>/mingw64/libexec/git-core
  const bash = resolve(exec, "..", "..", "..", "bin", "bash.exe");
  return existsSync(bash) ? bash : "bash";
}

/** Runs a program, its output to a log file; resolves { ok, code, seconds, log }. */
function run(name, file, args, { cwd = root, env = {}, log }) {
  return new Promise((done) => {
    const started = Date.now();
    const out = createWriteStream(log);
    const child = spawn(file, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
    children.add(child);
    child.stdout.pipe(out, { end: false });
    child.stderr.pipe(out, { end: false });
    child.on("error", (e) => out.write(`\n[preflight] could not start ${file}: ${e.message}\n`));
    child.on("close", (code) => {
      children.delete(child);
      out.end();
      done({ name, ok: code === 0, code, seconds: Math.round((Date.now() - started) / 1000), log });
    });
  });
}

const bash = (name, cmd, opts) => run(name, bashPath(), ["-c", cmd], opts);
const sh = (cmd, cwd = root) => execFileSync(bashPath(), ["-c", cmd], { cwd, encoding: "utf8" }).trim();
const tail = (file, n = 25) => {
  try {
    return readFileSync(file, "utf8").trimEnd().split("\n").slice(-n).join("\n");
  } catch {
    return "(no log)";
  }
};
/** A failed Playwright run's failures (from its list output), or its last lines. */
function failures(file) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return "(no log)";
  }
  const at = text.search(/^\s+\d+\) \[/m);
  return at >= 0 ? text.slice(at).trimEnd().split("\n").slice(0, 60).join("\n") : tail(file, 40);
}
const clock = (t0) => {
  const s = Math.round((Date.now() - t0) / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** npm ci when node_modules is missing or package-lock.json changed since the last npm ci here. */
async function npmCi(log) {
  const lock = readFileSync(join(frontend, "package-lock.json"));
  const hash = createHash("sha256").update(lock).digest("hex");
  const stamp = join(frontend, "node_modules", ".preflight-lock-sha256");
  if (existsSync(stamp) && readFileSync(stamp, "utf8").trim() === hash) {
    writeFileSync(log, `node_modules matches package-lock.json (${hash.slice(0, 12)}): npm ci not needed\n`);
    return { name: "npm ci (if the lock file changed)", ok: true, code: 0, seconds: 0, log, note: "not needed" };
  }
  const r = await bash("npm ci (if the lock file changed)", "npm ci --silent", { cwd: frontend, log });
  if (r.ok) writeFileSync(stamp, `${hash}\n`);
  return r;
}

/** Runs the steps, each once its `after` steps passed and its `needs` events happened. */
async function runSteps(steps, { events, outDir, t0, onDone }) {
  const results = new Map();
  const started = new Map();
  const waitFor = (name) =>
    started.get(name) ?? Promise.resolve({ ok: false, name, code: -1, seconds: 0, log: "", note: "unknown step" });
  for (const step of steps) {
    started.set(
      step.name,
      (async () => {
        for (const a of step.after ?? []) {
          const r = await waitFor(a);
          if (!r.ok) {
            const res = { name: step.name, ok: false, skipped: true, seconds: 0, note: `not run: ${a} failed` };
            results.set(step.name, res);
            onDone(res);
            return res;
          }
        }
        for (const e of step.needs ?? []) {
          const ok = await events[e];
          if (!ok) {
            const res = { name: step.name, ok: false, skipped: true, seconds: 0, note: `not run: ${e} failed` };
            results.set(step.name, res);
            onDone(res);
            return res;
          }
        }
        const log = join(outDir, `gate-${step.name.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}.log`);
        const res =
          step.cmd === "npm-ci" ? await npmCi(log) : await bash(step.name, step.cmd, { cwd: join(root, step.cwd), log });
        res.at = clock(t0);
        results.set(step.name, res);
        onDone(res);
        return res;
      })(),
    );
  }
  await Promise.all(started.values());
  return steps.map((s) => results.get(s.name));
}

/** Builds the image once, tags it for every stack, starts them; resolves { ok, seconds, notes }. */
async function imageAndStacks({ stacks, outDir, browser, buildId }) {
  const t = Date.now();
  const first = stacks[0];
  // Spec 0280 (T9): built as ci/run/test-stack.sh builds a stack's image; the stacks then start
  // from it as GitHub's does (docker-compose.ci.yml).
  const build = await run(
    "image build",
    "docker",
    ["build", "--build-arg", `PROXIC_BUILD_ID=${buildId}`, "--build-arg", `PROXIC_REVISION=${buildId}`, "-t", first.image, "."],
    { log: join(outDir, "image-build.log") },
  );
  if (!build.ok) return { ok: false, imageOk: false, seconds: build.seconds, note: `image build failed: ${build.log}` };
  for (const s of stacks.slice(1)) execFileSync("docker", ["tag", first.image, s.image]);
  const built = Math.round((Date.now() - t) / 1000);
  if (!browser) return { ok: true, imageOk: true, seconds: built, buildSeconds: built, stacks: [] };
  // GitHub's settings exactly (docker-compose.ci.yml's defaults): none named here.
  const stackEnv = { MSYS_NO_PATHCONV: "1" };
  const ups = await Promise.all(
    stacks.map((s) =>
      bash(`stack ${s.letter}`, `bash ci/run/test-stack.sh ${s.letter} --no-build`, {
        env: stackEnv,
        log: join(outDir, `stack-${s.letter}-start.log`),
      }),
    ),
  );
  // Each stack really runs the image just built.
  const id = execFileSync("docker", ["image", "inspect", "-f", "{{.Id}}", first.image], { encoding: "utf8" }).trim();
  const wrong = stacks.filter((s) => {
    try {
      return execFileSync("docker", ["inspect", "-f", "{{.Image}}", s.container], { encoding: "utf8" }).trim() !== id;
    } catch {
      return true;
    }
  });
  return {
    ok: ups.every((u) => u.ok) && wrong.length === 0,
    imageOk: true,
    seconds: Math.round((Date.now() - t) / 1000),
    buildSeconds: built,
    stacks: ups,
    note: wrong.length ? `not on the new image: ${wrong.map((s) => s.letter).join(", ")}` : "",
  };
}

/** The Forge worker and resources out of the image, where the server tests look (as CI does). */
function forgeFromImage(image, forgeCommit, log) {
  const lines = [];
  const id = execFileSync("docker", ["create", image], { encoding: "utf8" }).trim();
  try {
    mkdirSync(join(root, "forge-worker", "target"), { recursive: true });
    execFileSync("docker", ["cp", `${id}:/app/forge/forge-worker.jar`, join(root, "forge-worker", "target", "forge-worker-0.1.0.jar")]);
    lines.push("worker jar copied to forge-worker/target/forge-worker-0.1.0.jar");
    const gui = join(root, "spikes", "forge-phase0a", "forge-upstream", "forge-gui");
    const res = join(gui, "res");
    const stamp = join(gui, ".proxic-forge-commit");
    if (existsSync(res) && existsSync(stamp) && readFileSync(stamp, "utf8").trim() === forgeCommit) {
      lines.push(`resources already there for ${forgeCommit.slice(0, 12)}`);
    } else {
      rmSync(res, { recursive: true, force: true });
      mkdirSync(gui, { recursive: true });
      execFileSync("docker", ["cp", `${id}:/app/forge/res`, res]);
      writeFileSync(stamp, `${forgeCommit}\n`);
      lines.push(`resources copied to spikes/forge-phase0a/forge-upstream/forge-gui/res (${forgeCommit.slice(0, 12)})`);
    }
  } finally {
    execFileSync("docker", ["rm", id], { stdio: "ignore" });
    writeFileSync(log, `${lines.join("\n")}\n`);
  }
  return join(root, "spikes", "forge-phase0a", "forge-upstream", "forge-gui", "res");
}

/** One Playwright run of these spec files against one stack; resolves its result and report. */
function playwright(stack, files, { outDir, tag, game }) {
  const projects = [];
  const isGame = (f) => allMatchSpecs().includes(f);
  if (files.some((f) => !isGame(f))) projects.push("--project=other");
  if (files.some(isGame)) projects.push("--project=match");
  const report = join(outDir, `results-${tag}.json`);
  const args = [
    join(frontend, "node_modules", "@playwright", "test", "cli.js"),
    "test",
    ...projects,
    ...files.map(fileFilter),
    "--output",
    join(outDir, `pw-${tag}`),
    "--reporter=list,json",
  ];
  return run(`${tag} on stack ${stack.letter}`, process.execPath, args, {
    cwd: frontend,
    env: {
      PROXIC_E2E_URL: stack.url,
      PROXIC_E2E_CONTAINER: stack.container,
      PLAYWRIGHT_JSON_OUTPUT_NAME: report,
      PROXIC_SPEED_OUT: join(outDir, `speed-${tag}`),
      ...(game ?? {}),
    },
    log: join(outDir, `browser-${tag}.log`),
  }).then((r) => ({ ...r, report, files, stack: stack.letter }));
}

/** Counts from a Playwright JSON report. */
function counts(report) {
  try {
    const s = JSON.parse(readFileSync(report, "utf8")).stats ?? {};
    return { passed: s.expected ?? 0, failed: s.unexpected ?? 0, flaky: s.flaky ?? 0, skipped: s.skipped ?? 0 };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- the preflight

async function preflight(opts) {
  const t0 = Date.now();
  const map = loadMap();
  const stacks = opts.stacks.map(stackOf);
  const changed = changedFiles({ base: opts.base });
  const selection = select(changed, map);
  const plan = browserPlan({ selection, changed, full: opts.full, all: opts.all, speed: opts.speed, stacks, map });
  const browser = plan.runs.length > 0;
  const ciText = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const checks = checksJobCommands(ciText);
  const head = sh("git rev-parse --short HEAD");
  const dirty = sh("git status --porcelain --untracked-files=no") !== "";
  const buildId = `${head}${dirty ? "-dirty" : ""}`;
  const say = (msg) => console.log(`[preflight ${clock(t0)}] ${msg}`);

  say(`${buildId}, against ${opts.base}: ${changed.length} files changed`);
  if (opts.full || opts.all) console.log(describeSelection(selection));
  say(
    opts.full || opts.all
      ? `--full${opts.all ? " --all (every game spec)" : ""}: the whole local replay`
      : `quick (spec 0280): the gate, then ${
          plan.files.length || plan.speed.length
            ? `the change's own browser specs on stack ${stacks[0].letter}: ${[...plan.files, ...plan.speed.map((f) => `${f} (alone, last)`)].join(" ")}`
            : "no browser spec (the change edits none; GitHub runs them all)"
        }`,
  );
  say("everything else, the Mechanics Lab included, runs on GitHub before main: node ci/run/test-first.mjs");
  if (opts.planOnly) {
    printPlan(plan, stacks, checks);
    return 0;
  }
  for (const need of ["JAVA_HOME_25_X64", "GRADLE_OPTS"])
    if (!process.env[need]) {
      console.error(`[preflight] ${need} is not set: set the toolchain as for the gate (docs/build-and-test/PREFLIGHT.md)`);
      return 2;
    }
  if (browser && !existsSync(join(root, ".env"))) {
    console.error("[preflight] no .env in this checkout: the stacks need one (docs/operations/UPDATING.md)");
    return 2;
  }
  const outDir = resolve(opts.out ?? join(root, ".preflight", new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)));
  mkdirSync(outDir, { recursive: true });
  say(`logs and reports: ${outDir}`);
  const forgeCommit = readFileSync(join(root, "forge-pin.properties"), "utf8").match(/^forge\.commit=(\S+)/m)[1];

  // Phase 1: the image and stacks, the decks, the gate -- at once.
  let forgeRes = process.env.PROXIC_FORGE_RES ?? null;
  let forgeReady;
  const events = { forge: new Promise((r) => (forgeReady = r)) };
  const stacksJob = imageAndStacks({ stacks, outDir, browser, buildId }).then((r) => {
    say(`image ${r.imageOk ? `built in ${r.buildSeconds} s` : "FAILED"}${browser ? `; stacks ${r.ok ? "up" : "NOT up"} (${r.seconds} s)` : ""}${r.note ? `: ${r.note}` : ""}`);
    if (r.imageOk) {
      try {
        const res = forgeFromImage(stacks[0].image, forgeCommit, join(outDir, "forge-from-image.log"));
        forgeRes ??= res;
        forgeReady(true);
      } catch (e) {
        say(`the Forge worker could not be taken from the image: ${e.message}`);
        forgeReady(false);
      }
    } else forgeReady(false);
    return r;
  });
  const decksJob = (browser ? buildDecks() : Promise.resolve([])).then((results) => {
    const failed = results.filter((d) => !d.ok);
    const missing = browser ? missingDecks() : [];
    if (browser) say(`decks: ${results.length - failed.length}/${results.length} built${missing.length ? `; MISSING ${missing.join(", ")}` : ""}`);
    for (const d of failed) console.log(`  ${d.zip} FAILED:\n${d.text.trim().split("\n").slice(-5).join("\n")}`);
    return { ok: failed.length === 0 && missing.length === 0, results, failed: failed.map((d) => d.zip), missing };
  });
  const steps = gateSteps({ res: "__RES__", checks });
  // The worker tests read the resources the image just gave (or PROXIC_FORGE_RES).
  for (const s of steps) if (s.cmd.includes("__RES__")) s.needs = ["forge"];
  const gate = await runSteps(
    steps.map((s) => ({ ...s, get cmd() { return s.cmd.replaceAll("__RES__", (forgeRes ?? "").replace(/\\/g, "/")); } })),
    {
      events,
      outDir,
      t0,
      onDone: (r) => say(`gate: ${r.ok ? "pass" : r.skipped ? "NOT RUN" : "FAIL"} ${r.name}${r.seconds ? ` (${r.seconds} s)` : ""}${r.note ? ` -- ${r.note}` : ""}`),
    },
  );
  const stacksResult = await stacksJob;
  const decks = await decksJob;
  const gateOk = gate.every((r) => r.ok);
  for (const r of gate.filter((r) => !r.ok && !r.skipped)) console.log(`\n--- ${r.name} (${r.log}):\n${tail(r.log)}\n`);

  // Phase 2: the browser specs over the stacks, then the speed specs alone.
  const browserRuns = [];
  const speedRuns = [];
  let skipCheck = null;
  const ready = stacksResult.ok && decks.ok;
  if (browser && (gateOk || opts.keepGoing) && ready) {
    say(`browser: ${plan.files.length} spec files over ${plan.runs.length} stack(s), then ${plan.speed.join(", ") || "no speed spec"} alone`);
    const runs = await Promise.all(
      plan.runs
        .filter((r) => r.files.length)
        .map((r) =>
          playwright(r.stack, r.files, { outDir, tag: `stack-${r.stack.letter}` }).then((res) => {
            const c = counts(res.report);
            say(`browser: stack ${r.stack.letter} ${res.ok ? "pass" : "FAIL"} in ${Math.round(res.seconds / 60)} min (${r.files.length} files${c ? `; ${c.passed} passed, ${c.failed} failed, ${c.skipped} skipped` : ""})`);
            return { ...res, counts: c, dealtSeconds: r.seconds };
          }),
        ),
    );
    browserRuns.push(...runs);
    for (const spec of plan.speed) {
      say(`speed: ${spec} alone on stack ${stacks[0].letter}`);
      const res = await playwright(stacks[0], [spec], { outDir, tag: `speed-${spec.replace(/\.spec\.ts$/, "")}` });
      const c = counts(res.report);
      say(`speed: ${spec} ${res.ok ? "pass" : "FAIL"} in ${Math.round(res.seconds / 60)} min${c ? ` (${c.passed} passed, ${c.failed} failed, ${c.skipped} skipped)` : ""}`);
      speedRuns.push({ ...res, counts: c });
    }
    const reports = [...browserRuns, ...speedRuns].map((r) => r.report).filter(existsSync);
    const allowed = readAllowed(readFileSync(join(root, "ci", "tests", "expected-browser-skips.txt"), "utf8"));
    skipCheck = checkSkips(
      reports.map((f) => JSON.parse(readFileSync(f, "utf8"))),
      allowed,
    );
    skipCheck.reportsMissing = [...browserRuns, ...speedRuns].filter((r) => !existsSync(r.report)).length;
    say(`skips: ${skipCheck.skipped.length} (${skipCheck.unexpected.length} that CI would not make)`);
  } else if (browser) {
    say(`browser: NOT RUN (${!decks.ok ? "a deck is missing" : !stacksResult.ok ? "the stacks did not start" : "the gate failed; --keep-going runs it anyway"})`);
  }

  // The summary.
  const browserOk =
    !browser ||
    (browserRuns.length > 0 &&
      [...browserRuns, ...speedRuns].every((r) => r.ok) &&
      skipCheck &&
      skipCheck.unexpected.length === 0 &&
      skipCheck.reportsMissing === 0);
  const ok = gateOk && decks.ok && stacksResult.imageOk && (!browser || (stacksResult.ok && browserOk));
  const summary = summarize({ ok, t0, buildId, opts, changed, selection, plan, stacksResult, decks, gate, browserRuns, speedRuns, skipCheck, outDir });
  writeFileSync(join(outDir, "summary.md"), summary);
  console.log(`\n${summary}`);
  return ok ? 0 : 1;
}

function summarize({ ok, t0, buildId, opts, changed, selection, plan, stacksResult, decks, gate, browserRuns, speedRuns, skipCheck, outDir }) {
  const L = [];
  L.push(`# Preflight ${ok ? "PASSED" : "FAILED"}: ${buildId}, ${clock(t0)} (min:s)`, "");
  L.push(`Against ${opts.base}; ${opts.full || opts.all ? `--full${opts.all ? " --all" : ""}, stacks ${opts.stacks.join(", ")}` : `quick (spec 0280), stack ${opts.stacks[0]}`}${opts.speed ? ", --speed" : ""}. Logs and reports: ${outDir}`, "");
  L.push("Everything else, the Mechanics Lab included, runs on GitHub before main (`node ci/run/test-first.mjs`).", "");
  L.push("## Selected, and why", "");
  if (selection.docsOnly) L.push("Documentation only: the gate alone, no browser run.");
  const byWhy = new Map();
  for (const f of selection.files) {
    const k = `${f.why} -> ${f.specs.length > 6 ? `${f.specs.length} specs` : f.specs.join(", ") || "no specs"}${f.measures.length ? `; measures ${f.measures.join(", ")}` : ""}`;
    byWhy.set(k, [...(byWhy.get(k) ?? []), f.file]);
  }
  for (const [k, files] of byWhy) L.push(`- ${k}: ${files.length > 4 ? `${files.slice(0, 4).join(", ")} and ${files.length - 4} more` : files.join(", ")}`);
  if (selection.unmapped.length) L.push(`- UNMAPPED (every game spec): ${selection.unmapped.join(", ")}`);
  L.push(
    opts.full || opts.all
      ? `- ${changed.length} files changed; ${Object.keys(selection.specs).length} specs selected${opts.all ? " (--all: every game spec)" : ""}; every 'other' spec runs too.`
      : `- ${changed.length} files changed; quick: the change's own spec files (${plan.files.join(", ") || "none"}).`,
  );
  L.push(`- Speed comparisons this change needs (node ci/speed/measure.mjs touched): ${Object.keys(selection.measures).join(", ") || "none"}`, "");
  L.push("## Image, stacks, decks", "");
  L.push(`- image: ${stacksResult.imageOk ? `built once, ${stacksResult.buildSeconds} s` : "FAILED"}; stacks: ${plan.runs.length ? (stacksResult.ok ? `up, ${stacksResult.seconds} s in all` : `NOT up ${stacksResult.note ?? ""}`) : "not needed"}`);
  L.push(`- decks: ${plan.runs.length ? `${decks.results.length - decks.failed.length}/${decks.results.length} built from ci/tests/decks.json${decks.failed.length ? `; FAILED ${decks.failed.join(", ")}` : ""}${decks.missing.length ? `; MISSING ${decks.missing.join(", ")}` : ""}` : "not needed"}`, "");
  L.push("## Gate", "", "| step | result | s | at |", "|---|---|---|---|");
  for (const r of gate) L.push(`| ${r.name} | ${r.ok ? (r.note ? `pass (${r.note})` : "pass") : r.skipped ? r.note : "**FAIL**"} | ${r.seconds ?? ""} | ${r.at ?? ""} |`);
  L.push("");
  if (plan.runs.length) {
    L.push("## Browser", "", "| run | stack | files | dealt (min) | took (min) | passed | failed | flaky | skipped | result |", "|---|---|---|---|---|---|---|---|---|---|");
    for (const r of [...browserRuns, ...speedRuns]) {
      const c = r.counts ?? {};
      L.push(`| ${r.name.split(" on ")[0]} | ${r.stack} | ${r.files.length} | ${r.dealtSeconds ? Math.round(r.dealtSeconds / 60) : "-"} | ${(r.seconds / 60).toFixed(1)} | ${c.passed ?? "?"} | ${c.failed ?? "?"} | ${c.flaky ?? "?"} | ${c.skipped ?? "?"} | ${r.ok ? "pass" : "**FAIL**"} |`);
    }
    for (const r of [...browserRuns, ...speedRuns]) L.push(``, `- ${r.name}: ${r.files.join(" ")}`);
    L.push("");
    if (skipCheck) {
      L.push(`Skips: ${skipCheck.skipped.length}, all CI's own (ci/tests/expected-browser-skips.txt)${skipCheck.unexpected.length ? "" : "."}`);
      if (skipCheck.unexpected.length) {
        L.push("", "**Skips CI would not make** (each fails the preflight):");
        for (const t of skipCheck.unexpected) L.push(`- ${t.key} [${t.project}]`);
      }
      if (skipCheck.reportsMissing) L.push(`**${skipCheck.reportsMissing} run(s) left no report**: their skips could not be read.`);
    } else L.push("Browser specs: NOT RUN.");
    const failed = [...browserRuns, ...speedRuns].filter((r) => !r.ok);
    for (const r of failed) L.push("", `### ${r.name} failed (${r.log})`, "", "```", failures(r.log), "```");
  }
  return `${L.join("\n")}\n`;
}

function printPlan(plan, stacks, checks) {
  if (!plan.runs.length) {
    console.log("browser: none here (no spec file of the change's own; GitHub runs them all)");
  } else {
    for (const r of plan.runs) console.log(`stack ${r.stack.letter} (${r.stack.url}): ~${Math.round(r.seconds / 60)} min, ${r.files.join(" ")}`);
    console.log(`then alone on stack ${stacks[0].letter}: ${plan.speed.join(", ") || "-"}`);
  }
  console.log(`gate: ${gateSteps({ res: "<forge res>", checks }).map((s) => s.name).join("; ")}`);
}

// ---------------------------------------------------------------- self-test

function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  // Stacks: b-e on 8081-8084; a refused.
  expect("stack b is 8081", stackOf("b").port === 8081 && stackOf("e").port === 8084);
  expect("stack b's container", stackOf("b").container === "proxic-arena-b-arena-server-1");
  let refused = false;
  try {
    stackOf("a");
  } catch {
    refused = true;
  }
  expect("stack a (the owner's) is refused", refused);
  // The gate: everything the gate script ran, plus CI's checks job, from ci.yml.
  const checks = checksJobCommands(readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8"));
  const names = gateSteps({ res: "/r", checks }).map((s) => s.cmd);
  for (const want of [
    "python3 -I scripts/traces/check-wording.py --source",
    "python3 -I scripts/records/check-doc-refs.py --self-test && python3 -I scripts/records/check-doc-refs.py",
    "python3 -I scripts/traces/check-deltas.py --self-test",
    "python3 -I scripts/traces/as-sent-traces.py --self-test",
    "python3 -I scripts/records/check-test-switch.py",
    "node ci/tests/flaky-report.mjs --self-test",
    "node ci/run/preflight.mjs --self-test",
    "node ci/tests/touch.mjs --self-test",
  ])
    expect(`gate runs: ${want}`, names.includes(want));
  // Spec 0260 item 2: the wave after the build fits GitHub's 20 jobs, and every part of
  // the server suite still runs, once, with its skip check, wherever it was moved to.
  const ciText = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const { wave, total, serverParts } = afterBuildWave(ciText);
  expect(`the wave after the build is 20 machines (${wave.map((j) => `${j.id} ${j.machines}`).join(", ")})`, total === 20);
  expect("browser-tests: 13 machines", wave.find((j) => j.id === "browser-tests")?.machines === 13);
  const partsRun = serverParts.map((p) => p.split(":")[1]).sort().join(" ");
  expect(`server parts 1, 2, 3 each run once (${serverParts.join(", ")})`, partsRun === "1 2 3");
  for (const job of new Set(serverParts.map((p) => p.split(":")[0]))) {
    const block = ciText.split(/\n(?= {2}[\w-]+:\s*\n)/).find((b) => b.startsWith(`  ${job}:`)) ?? "";
    expect(`${job}: runs the server tests and checks their skips`, /-PtestShard=\$p/.test(block) && /ci\/tests\/check-skips\.sh/.test(block));
  }
  expect("the wave's comment says 20", /the wave after the build is 20/.test(ciText));
  for (const want of ["mvn -q -o test", "reversealphabetical", "-PtestShard=1", "-PtestShard=2", "-PtestShard=3", "ktlintCheck", "tsc -b", "tsconfig.e2e.json", "eslint", "prettier", "vitest run", "vite build", "npm-ci"])
    expect(`gate runs: ${want}`, names.some((n) => n.includes(want)));
  // The quick plan (spec 0280): only the change's own spec files, on one stack.
  const { all, game } = specFiles();
  const stacks = ["b", "c", "d", "e"].map(stackOf);
  const plan = (changed, o = {}) => browserPlan({ selection: select(changed), changed, stacks, ...o });
  expect("quick, documentation only: no browser run", plan(["docs/features/0152-faster-testing.md"]).runs.length === 0);
  expect("quick, a page change with no spec edited: no browser run (GitHub runs them)", plan(["frontend/src/hall/HallPage.tsx"]).runs.length === 0);
  const own = plan(["frontend/src/hall/HallPage.tsx", "frontend/e2e/lobby.spec.ts", "frontend/e2e/match-concede.spec.ts"]);
  expect("quick: the edited specs, on stack b alone", own.runs.length === 1 && own.runs[0].stack.letter === "b" && own.files.join() === "lobby.spec.ts,match-concede.spec.ts");
  expect("quick: no speed spec", own.speed.length === 0);
  expect("quick: a deleted spec is not run", plan(["frontend/e2e/no-such-file.spec.ts"]).runs.length === 0);
  const edited = plan(["frontend/e2e/match-speed.spec.ts"]);
  expect("quick: an edited speed spec runs alone", edited.speed.join() === "match-speed.spec.ts" && edited.files.length === 0 && edited.runs.length === 1);
  expect("quick --speed: both speed specs", plan(["frontend/src/hall/HallPage.tsx"], { speed: true }).speed.join() === "match-speed.spec.ts,bench-scenes.spec.ts");
  // --full: the old replay -- every 'other' spec and the selected ones, each once; speed specs apart.
  const hall = plan(["frontend/src/hall/HallPage.tsx"], { full: true });
  const dealt = hall.runs.flatMap((r) => r.files);
  const other = all.filter((f) => !game.includes(f));
  expect("--full page change: every other spec but the speed ones", other.filter((f) => !hall.speed.includes(f)).every((f) => dealt.includes(f)));
  expect("--full page change: match-game-ahead and no other game spec", dealt.filter((f) => game.includes(f)).join() === "match-game-ahead.spec.ts");
  expect("--full page change: bench-scenes alone, last", hall.speed.join() === "bench-scenes.spec.ts" && !dealt.includes("bench-scenes.spec.ts"));
  expect("--full: each spec dealt once", new Set(dealt).size === dealt.length);
  const full = plan(["frontend/src/hall/HallPage.tsx"], { all: true });
  const fullDealt = full.runs.flatMap((r) => r.files);
  expect("--all: every game spec but the speed ones", game.filter((f) => !["match-speed.spec.ts", "bench-scenes.spec.ts"].includes(f)).every((f) => fullDealt.includes(f)));
  expect("--all: match-speed not run (daily on GitHub)", !full.speed.includes("match-speed.spec.ts") && !fullDealt.includes("match-speed.spec.ts"));
  expect("--all --speed: match-speed alone", plan(["frontend/src/hall/HallPage.tsx"], { all: true, speed: true }).speed.includes("match-speed.spec.ts"));
  expect("--all: four stacks used", full.runs.every((r) => r.files.length > 0));
  expect("the daily speed run holds match-speed back from the push machines", DAILY.includes("match-speed.spec.ts") && !allMatchSpecs().every((f) => DAILY.includes(f)));
  // The decks: every one CI builds.
  expect("decks from ci/tests/decks.json", ciDecks().length >= 40);
  expect("weights", weightOf("match-speed.spec.ts") > 60);
  if (fails.length) {
    console.error(`preflight self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`preflight self-test passed (${names.length} gate steps, ${checks.length} from CI's checks job)`);
}

// ---------------------------------------------------------------- command line

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const opt = (n, fallback) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : fallback);
  if (args.includes("--self-test")) selfTest();
  else {
    const known = new Set(["--full", "--all", "--speed", "--base", "--stacks", "--out", "--keep-going", "--plan"]);
    const bad = args.filter((a, i) => a.startsWith("--") && !known.has(a)).concat(
      args.filter((a, i) => !a.startsWith("--") && !["--base", "--stacks", "--out"].includes(args[i - 1])),
    );
    if (bad.length) {
      console.error(`unknown: ${bad.join(" ")}\nusage: node ci/run/preflight.mjs [--full [--all]] [--speed] [--base <ref>] [--stacks b[,c,...]] [--out <dir>] [--keep-going] | --plan | --self-test`);
      process.exit(2);
    }
    const full = args.includes("--full") || args.includes("--all");
    const code = await preflight({
      full,
      all: args.includes("--all"),
      speed: args.includes("--speed"),
      base: opt("base", "origin/main"),
      stacks: opt("stacks", full ? "b,c,d,e" : "b").split(",").filter(Boolean),
      out: opt("out", null),
      keepGoing: args.includes("--keep-going"),
      planOnly: args.includes("--plan"),
    });
    process.exit(code);
  }
}
