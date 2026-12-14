// Every test deck CI builds, built here the same way (spec 0152).
//
// The list is read from .github/workflows/ci.yml itself: every
// `node scripts/make-ci-deck.mjs "Test Deck/<name>.zip" ...` line in it, so
// there is one list of decks and a deck CI gains is built here at once. (In
// 0150, four battlefield game specs skipped silently because their decks had
// never been built on the PC that ran them.)
//
//   node ci/ci-decks.mjs                 build them all into Test Deck/
//   node ci/ci-decks.mjs --list          print the decks and their commands
//   node ci/ci-decks.mjs --only a.zip,b.zip
//   node ci/ci-decks.mjs --check         fail if any is missing (builds none)
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const deckDir = join(root, "Test Deck");

/** Split one shell command line into its words: plain, "double" or 'single' quoted. */
export function words(line) {
  const out = [];
  let word = null;
  let quote = null;
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null;
      else word += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      word ??= "";
    } else if (/\s/.test(ch)) {
      if (word !== null) out.push(word);
      word = null;
    } else word = (word ?? "") + ch;
  }
  if (quote) throw new Error(`unclosed quote in: ${line}`);
  if (word !== null) out.push(word);
  return out;
}

/**
 * The make-ci-deck commands in a workflow's text: [{ zip, args }], one per
 * deck (a deck built by two jobs, as the green deck is, once). args are
 * make-ci-deck.mjs's own arguments, the zip's path first.
 */
export function deckCommands(workflowText) {
  const seen = new Map();
  for (const raw of workflowText.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("#") || !line.includes("scripts/make-ci-deck.mjs")) continue;
    const w = words(line);
    const at = w.indexOf("scripts/make-ci-deck.mjs");
    if (w[0] !== "node" || at !== 1) throw new Error(`a make-ci-deck line this script cannot read: ${line}`);
    const args = w.slice(at + 1);
    const zip = args[0];
    if (!zip || !zip.startsWith("Test Deck/") || !zip.endsWith(".zip"))
      throw new Error(`a make-ci-deck line without a "Test Deck/<name>.zip": ${line}`);
    const name = zip.slice("Test Deck/".length);
    const before = seen.get(name);
    if (before && before.args.join("\u0000") !== args.join("\u0000"))
      throw new Error(`${name} is built two different ways in ci.yml`);
    seen.set(name, { zip: name, args });
  }
  return [...seen.values()];
}

export function ciDecks() {
  return deckCommands(readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8"));
}

/** The decks that are not in Test Deck/. */
export function missingDecks(decks = ciDecks()) {
  return decks.filter((d) => !existsSync(join(deckDir, d.zip))).map((d) => d.zip);
}

function buildOne(deck) {
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn(process.execPath, [join(root, "scripts", "make-ci-deck.mjs"), ...deck.args], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let text = "";
    child.stdout.on("data", (d) => (text += d));
    child.stderr.on("data", (d) => (text += d));
    child.on("close", (code) =>
      done({ zip: deck.zip, ok: code === 0, seconds: (Date.now() - started) / 1000, text }),
    );
  });
}

/** Builds the decks, several at once; resolves to [{ zip, ok, seconds, text }]. */
export async function buildDecks(decks = ciDecks(), parallel = Math.max(2, Math.floor(availableParallelism() / 2))) {
  mkdirSync(deckDir, { recursive: true });
  const queue = [...decks];
  const results = [];
  await Promise.all(
    Array.from({ length: Math.min(parallel, queue.length) }, async () => {
      for (let d = queue.shift(); d; d = queue.shift()) results.push(await buildOne(d));
    }),
  );
  return results;
}

function selfTest() {
  const text = [
    "      - run: |",
    '          node scripts/make-ci-deck.mjs "Test Deck/ci-deck.zip"',
    "          # node scripts/make-ci-deck.mjs \"Test Deck/commented.zip\" x",
    '          node scripts/make-ci-deck.mjs "Test Deck/a-deck.zip" protocol/fixtures/a-deck --crops',
    '          node scripts/make-ci-deck.mjs "Test Deck/bad.zip" protocol/fixtures/pages-deck "--not-a-picture=Lightning Bolt"',
    '          node scripts/make-ci-deck.mjs "Test Deck/a-deck.zip" protocol/fixtures/a-deck --crops',
  ].join("\n");
  const got = deckCommands(text);
  const want = [
    { zip: "ci-deck.zip", args: ["Test Deck/ci-deck.zip"] },
    { zip: "a-deck.zip", args: ["Test Deck/a-deck.zip", "protocol/fixtures/a-deck", "--crops"] },
    { zip: "bad.zip", args: ["Test Deck/bad.zip", "protocol/fixtures/pages-deck", "--not-a-picture=Lightning Bolt"] },
  ];
  const fails = [];
  if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(`parsed ${JSON.stringify(got)}`);
  let threw = false;
  try {
    deckCommands(text + '\n node scripts/make-ci-deck.mjs "Test Deck/a-deck.zip" protocol/fixtures/other');
  } catch {
    threw = true;
  }
  if (!threw) fails.push("one deck built two ways was not refused");
  // The real workflow: every deck has a fixture folder that exists, and there are many.
  const real = ciDecks();
  if (real.length < 40) fails.push(`only ${real.length} decks read from ci.yml`);
  for (const d of real)
    if (d.args[1] && !d.args[1].startsWith("--") && !existsSync(join(root, d.args[1])))
      fails.push(`${d.zip}: ${d.args[1]} does not exist`);
  // make-ci-deck.mjs --pictures puts Wizards artwork in a package: local Gate 9
  // shots only (docs/testing/GATE_9_REAL_PICTURES.md), never a CI deck (GIT-001).
  for (const d of real)
    if (d.args.some((a) => a === "--pictures" || a.startsWith("--pictures=")))
      fails.push(`${d.zip}: --pictures is local only, never in ci.yml`);
  if (fails.length) {
    console.error(`ci-decks self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`ci-decks self-test passed (${real.length} decks in ci.yml)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
  const decks = ciDecks().filter((d) => !only || only.includes(d.zip));
  if (args.includes("--self-test")) selfTest();
  else if (args.includes("--list")) for (const d of decks) console.log(`${d.zip}\t${d.args.slice(1).join(" ")}`);
  else if (args.includes("--check")) {
    const missing = missingDecks(decks);
    if (missing.length) {
      console.error(`missing from Test Deck/: ${missing.join(", ")}\nbuild them: node ci/ci-decks.mjs`);
      process.exit(1);
    }
    console.log(`all ${decks.length} CI decks are in Test Deck/`);
  } else {
    const results = await buildDecks(decks);
    for (const r of results.filter((r) => !r.ok)) console.error(`${r.zip} FAILED\n${r.text}`);
    console.log(`${results.filter((r) => r.ok).length}/${results.length} decks built`);
    if (results.some((r) => !r.ok)) process.exit(1);
  }
}
