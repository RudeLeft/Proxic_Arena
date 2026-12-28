// Every test deck CI builds, built here the same way (spec 0152).
//
// The list is ci/tests/decks.json (spec 0228): CI's browser machines build every
// deck in it with this script (one ci.yml step, where there were 56), its
// engines job three of them with --only, and the preflight all of them, so
// there is one list of decks and a deck CI gains is built here at once. (In
// 0150, four battlefield game specs skipped silently because their decks had
// never been built on the PC that ran them.)
//
//   node ci/tests/ci-decks.mjs                 build them all into Test Deck/
//   node ci/tests/ci-decks.mjs --list          print the decks and their commands
//   node ci/tests/ci-decks.mjs --only a.zip,b.zip
//   node ci/tests/ci-decks.mjs --check         fail if any is missing (builds none)
//   node ci/tests/ci-decks.mjs --self-test     the list reads whole, and ci.yml's --only names are in it
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const deckDir = join(root, "Test Deck");

/**
 * The decks of a deck list (ci/tests/decks.json's text): [{ zip, args }], one per
 * deck, in the list's order. args are make-ci-deck.mjs's own arguments, the
 * zip's path ("Test Deck/<zip>") first.
 */
export function deckList(jsonText) {
  const list = JSON.parse(jsonText);
  if (!Array.isArray(list.groups)) throw new Error("the deck list has no groups");
  const seen = new Map();
  for (const group of list.groups) {
    if (typeof group.why !== "string" || !group.why.trim()) throw new Error("a deck group without its why");
    for (const [zip, args] of Object.entries(group.decks ?? {})) {
      if (!/^[A-Za-z0-9._-]+\.zip$/.test(zip)) throw new Error(`not a deck file name: ${zip}`);
      if (!Array.isArray(args) || args.some((a) => typeof a !== "string"))
        throw new Error(`${zip}: its arguments are not a list of words`);
      if (seen.has(zip)) throw new Error(`${zip} is in the deck list twice`);
      seen.set(zip, { zip, args: [`Test Deck/${zip}`, ...args] });
    }
  }
  return [...seen.values()];
}

export const deckListFile = join(root, "ci", "tests", "decks.json");

export function ciDecks() {
  return deckList(readFileSync(deckListFile, "utf8"));
}

/** The decks that are not in Test Deck/. */
export function missingDecks(decks = ciDecks()) {
  return decks.filter((d) => !existsSync(join(deckDir, d.zip))).map((d) => d.zip);
}

function buildOne(deck) {
  return new Promise((done) => {
    const started = Date.now();
    const child = spawn(process.execPath, [join(root, "scripts", "decks", "make-ci-deck.mjs"), ...deck.args], {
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
  const fails = [];
  const list = (groups) => JSON.stringify({ groups });
  const got = deckList(
    list([
      { why: "the gate deck", decks: { "ci-deck.zip": [] } },
      {
        why: "two from one fixture",
        decks: {
          "a-deck.zip": ["protocol/fixtures/a-deck", "--crops"],
          "bad.zip": ["protocol/fixtures/pages-deck", "--not-a-picture=Lightning Bolt"],
        },
      },
    ]),
  );
  const want = [
    { zip: "ci-deck.zip", args: ["Test Deck/ci-deck.zip"] },
    { zip: "a-deck.zip", args: ["Test Deck/a-deck.zip", "protocol/fixtures/a-deck", "--crops"] },
    { zip: "bad.zip", args: ["Test Deck/bad.zip", "protocol/fixtures/pages-deck", "--not-a-picture=Lightning Bolt"] },
  ];
  if (JSON.stringify(got) !== JSON.stringify(want)) fails.push(`parsed ${JSON.stringify(got)}`);
  const refused = (what, groups) => {
    try {
      deckList(list(groups));
      fails.push(`${what} was not refused`);
    } catch {
      /* refused, as it should be */
    }
  };
  refused("one deck listed twice", [
    { why: "x", decks: { "a.zip": [] } },
    { why: "y", decks: { "a.zip": ["protocol/fixtures/other"] } },
  ]);
  refused("a group without its why", [{ why: "", decks: { "a.zip": [] } }]);
  refused("a deck name that is a path", [{ why: "x", decks: { "../a.zip": [] } }]);
  // The real list: every deck has a fixture folder that exists, and there are many.
  const real = ciDecks();
  if (real.length < 40) fails.push(`only ${real.length} decks in ci/tests/decks.json`);
  for (const d of real)
    if (d.args[1] && !d.args[1].startsWith("--") && !existsSync(join(root, d.args[1])))
      fails.push(`${d.zip}: ${d.args[1]} does not exist`);
  // make-ci-deck.mjs --pictures puts Wizards artwork in a package: local Gate 9
  // shots only (docs/build-and-test/GATE_9_REAL_PICTURES.md), never a CI deck (GIT-001).
  for (const d of real)
    if (d.args.some((a) => a === "--pictures" || a.startsWith("--pictures=")))
      fails.push(`${d.zip}: --pictures is local only, never in ci/tests/decks.json`);
  // One list (spec 0228): ci.yml builds its decks with this script and names
  // no deck of its own, and every deck an --only there names is in the list.
  const workflow = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  for (const line of workflow.split("\n"))
    if (!line.trim().startsWith("#") && line.includes("scripts/decks/make-ci-deck.mjs"))
      fails.push(`ci.yml builds a deck itself, not from ci/tests/decks.json: ${line.trim()}`);
  if (!/^\s+node ci\/tests\/ci-decks\.mjs\s*$/m.test(workflow)) fails.push("ci.yml never builds the whole deck list");
  for (const m of workflow.matchAll(/node ci\/tests\/ci-decks\.mjs --only (\S+)/g))
    for (const zip of m[1].split(","))
      if (!real.some((d) => d.zip === zip)) fails.push(`ci.yml's --only names ${zip}, which ci/tests/decks.json lacks`);
  if (fails.length) {
    console.error(`ci-decks self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`ci-decks self-test passed (${real.length} decks in ci/tests/decks.json)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const only = args.includes("--only") ? args[args.indexOf("--only") + 1].split(",") : null;
  const decks = ciDecks().filter((d) => !only || only.includes(d.zip));
  const unknown = (only ?? []).filter((zip) => !decks.some((d) => d.zip === zip));
  if (unknown.length) {
    console.error(`not in ci/tests/decks.json: ${unknown.join(", ")}`);
    process.exit(1);
  }
  if (args.includes("--self-test")) selfTest();
  else if (args.includes("--list")) for (const d of decks) console.log(`${d.zip}\t${d.args.slice(1).join(" ")}`);
  else if (args.includes("--check")) {
    const missing = missingDecks(decks);
    if (missing.length) {
      console.error(`missing from Test Deck/: ${missing.join(", ")}\nbuild them: node ci/tests/ci-decks.mjs`);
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
