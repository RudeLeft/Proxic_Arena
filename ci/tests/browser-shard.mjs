// Which game specs (frontend/e2e/match*.spec.ts) one CI machine runs.
//
// Playwright's own --shard splits by test count in file order, and the game
// specs sit together alphabetically, so one machine got every real game
// (~24 min) while another was done in under one. This deals
// whole files by their measured time instead, longest first, each to the
// machine with the least so far.
//
// No spec can fall between machines: the files come from the e2e folder
// itself, picked by the same pattern as the "match" project in
// playwright.config.ts, and every one is dealt to exactly one machine. A
// spec missing from ci/tests/browser-durations.json still runs, weighted as
// defaultSeconds. The "other" project is the complement: every other spec
// file of the folder, dealt the same way over its own machines, the last
// of which also runs server tests and so gets fewer.
//
//   node ci/tests/browser-shard.mjs <k> <n>   the filters for machine k of n,
//                                       one per line
//   node ci/tests/browser-shard.mjs --other <k> <n>  the same for the page specs
//   node ci/tests/browser-shard.mjs --check <n> [--other <m>]  prove the deal
//                                       covers every game spec (and every
//                                       page spec) exactly once
//
// ci/run/preflight.mjs deals its specs over the local stacks with
// the same dealing (dealFiles), any spec file weighted by its seconds here.
//
// The owner's choice (TESTING.md T11): the speed test (DAILY below) is
// dealt to no push machine. It runs once a day on its own
// (.github/workflows/speed-daily.yml), judged on the median of 5 games, so a
// shared machine's slow minute never holds up a push or a release; --check
// proves the daily workflow runs every spec held back here.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
// Kept in step with MATCH_SPEC in frontend/playwright.config.ts.
export const MATCH_SPEC = /^match[^\\/]*\.spec\.ts$/;

const durations = JSON.parse(readFileSync(join(root, "ci", "tests", "browser-durations.json"), "utf8"));

/** Game specs that run in the daily speed run, never on a push machine. */
export const DAILY = ["match-speed.spec.ts"];

/** Every game spec file name, sorted. */
export const allMatchSpecs = () =>
  readdirSync(join(root, "frontend", "e2e"))
    .filter((name) => MATCH_SPEC.test(name))
    .sort();

/** The game specs a push runs: every one but the daily speed run's. */
export const matchSpecs = () => allMatchSpecs().filter((name) => !DAILY.includes(name));

/** A spec file's measured seconds (a game spec's on CI; another's, measured locally), or the default. */
export const weightOf = (name) =>
  durations.seconds[name] ?? durations.otherSeconds?.[name] ?? durations.defaultSeconds;

/** The files dealt over n machines: longest first, each to the one with the least so far; the last machine starts with `extra` seconds of other work. */
export function dealFiles(files, n, weight = weightOf, extra = 0) {
  const machines = Array.from({ length: n }, (_, i) => ({ total: i === n - 1 ? extra : 0, files: [] }));
  for (const name of [...files].sort((a, b) => weight(b) - weight(a) || a.localeCompare(b))) {
    const least = machines.reduce((best, m) => (m.total < best.total ? m : best));
    least.files.push(name);
    least.total += weight(name);
  }
  return machines;
}

/** Every page spec file name (the "other" project: a spec, not a game spec), sorted. */
export const otherSpecs = () =>
  readdirSync(join(root, "frontend", "e2e"))
    .filter((name) => /\.spec\.ts$/.test(name) && !MATCH_SPEC.test(name))
    .sort();

export const deal = (n, specs = matchSpecs()) => dealFiles(specs, n);
/** The page specs: the last machine runs server tests as well (ci.yml browser-tests). */
const dealPages = (n) => dealFiles(otherSpecs(), n, weightOf, durations.serverTestSeconds);

/** Exits if these machines' deal of these specs misses one or repeats one. */
function checkDeal(specs, machines, what) {
  const n = machines.length;
  const dealt = machines.flatMap((m) => m.files);
  const once = new Set(dealt);
  if (dealt.length !== specs.length || once.size !== specs.length || specs.some((s) => !once.has(s))) {
    console.error(`dealt ${dealt.length} ${what}, found ${specs.length}`);
    process.exit(1);
  }
  if (machines.some((m) => m.files.length === 0)) {
    console.error(`a machine has no ${what}: use fewer machines`);
    process.exit(1);
  }
  for (const [i, m] of machines.entries()) {
    console.log(`${what === "game specs" ? "machine" : "page machine"} ${i + 1}/${n}: ~${Math.round(m.total / 60)} min, ${m.files.join(" ")}`);
  }
}

/** A Playwright filter that selects this one file and no other. */
const escape = (name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const fileFilter = (name) => `[\\\\/]${escape(name)}$`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  if (args[0] === "--check") {
    // The daily run's specs exist and its workflow runs each one.
    const daily = join(root, ".github", "workflows", "speed-daily.yml");
    const text = existsSync(daily) ? readFileSync(daily, "utf8") : "";
    for (const name of DAILY) {
      if (!allMatchSpecs().includes(name) || !text.includes(name)) {
        console.error(`${name} is held back from the push machines but .github/workflows/speed-daily.yml does not run it`);
        process.exit(1);
      }
    }
    checkDeal(matchSpecs(), deal(Number(args[1])), "game specs");
    console.log(`daily, not on a push machine: ${DAILY.join(" ")} (.github/workflows/speed-daily.yml)`);
    if (args[2] === "--other") checkDeal(otherSpecs(), dealPages(Number(args[3])), "page specs");
  } else {
    const other = args[0] === "--other";
    const [first, second] = other ? args.slice(1) : args;
    const k = Number(first);
    const n = Number(second);
    if (!(n >= 1 && k >= 1 && k <= n)) {
      console.error("usage: browser-shard.mjs [--other] <k> <n> | --check <n> [--other <m>]");
      process.exit(2);
    }
    const mine = (other ? dealPages(n) : deal(n))[k - 1].files;
    if (mine.length === 0) {
      console.error(`machine ${k}/${n} has no ${other ? "page" : "game"} specs: use fewer machines`);
      process.exit(1);
    }
    // Anchored to the file name, so one spec's name never selects another's.
    for (const name of mine) console.log(fileFilter(name));
  }
}
