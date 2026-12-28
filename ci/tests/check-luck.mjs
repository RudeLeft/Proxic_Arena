// No scripted game left to luck (spec 0271, Decision 148). A test game is a real game: the deck
// is shuffled and a die roll decides who goes first. 14 of the 32 CI flakes in 2026-12-11..23
// (Canvas 74) were a game whose test needed a card, or a seat first, and got it only by luck.
//
//   node ci/tests/check-luck.mjs              every browser game and Mechanics Lab scenario
//   node ci/tests/check-luck.mjs --self-test
//
// Holds three things:
//   1. Every startAMatch(...) in frontend/e2e names its cards (a `deal`), or says on the lines
//      just above it, in a `// luck:` comment, why any shuffle will do.
//   2. Every Mechanics Lab scenario CI plays (read from ci.yml's Lab job) deals its games
//      ("hand" / "top" / "battlefield" / deal=), plays another script's games that do, or says
//      in a `# luck:` comment why any shuffle will do. (Who goes first: lab.py's Game.first,
//      seat 1 unless a game says otherwise.)
//   3. No Lab scenario plays a game again when its moment did not come (tries=): a replay hides
//      luck instead of removing it.
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { labScripts } from "./lab-scripts.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The text of each startAMatch( call's arguments, and the line it starts on. */
export function matchCalls(text) {
  const out = [];
  const re = /\bstartAMatch\(/g;
  let m;
  while ((m = re.exec(text))) {
    const before = text.slice(0, m.index);
    if (/(function|async function)\s+$/.test(before) || /export\s+async\s+function\s+$/.test(before)) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    for (; i < text.length && depth > 0; i++) {
      if (text[i] === "(") depth++;
      else if (text[i] === ")") depth--;
    }
    out.push({ line: before.split("\n").length, args: text.slice(m.index + m[0].length, i - 1), above: before.split("\n").slice(-6).join("\n") });
  }
  return out;
}

/** The startAMatch calls in one spec left to luck without a reason. */
export function luckyCalls(text) {
  return matchCalls(text)
    .filter((c) => !/\bdeal\b/.test(c.args) && !/\/\/ luck: \S/.test(c.above))
    .map((c) => c.line);
}

/** Why a Lab scenario script is left to luck, or null when it is not. */
export function labProblem(text, readOther) {
  if (/\btries\s*=\s*[2-9]/.test(text)) return "plays a game again when its moment did not come (tries=)";
  if (/["'](hand|top|battlefield)["']\s*:|\[["'](hand|top|battlefield)["']\]|\b(hand|top|battlefield)=\[|\bdeal\s*=|\.deal\b/.test(text)) return null;
  if (/^# luck: \S/m.test(text)) return null;
  // The group recipes: lab_groups deals each recipe's hand, top and battlefield.
  if (/^(from lab_groups import|import lab_groups)/m.test(text) && readOther) return labProblem(readOther("lab_groups.py") ?? "", null);
  // A part of another script's games (runpy.run_path of check-<x>.py).
  const other = /run_path\(/.test(text) ? text.match(/["'](check-[a-z0-9-]+\.py)["']/) : null;
  if (other && readOther) {
    const t = readOther(other[1]);
    if (t !== null && t !== text) return labProblem(t, readOther);
  }
  return "deals nothing and says no `# luck:` reason";
}

function check() {
  const problems = [];
  const e2e = join(root, "frontend", "e2e");
  let calls = 0;
  for (const f of readdirSync(e2e).filter((n) => n.endsWith(".spec.ts")).sort()) {
    const text = readFileSync(join(e2e, f), "utf8");
    calls += matchCalls(text).length;
    for (const line of luckyCalls(text)) problems.push(`frontend/e2e/${f}:${line}: startAMatch with no deal and no // luck: reason`);
  }
  const ci = readFileSync(join(root, ".github", "workflows", "ci.yml"), "utf8");
  const job = ci.slice(ci.indexOf("\n  mechanics-lab:\n"));
  const list = job.match(/printf '%s\\n' \\\n([\s\S]*?)\n\s*\| python3 -I ci\/tests\/lab-shard\.py/)[1];
  const names = list.replace(/\\\n/g, " ").split(/\s+/).filter((n) => n && n !== "\\");
  const read = (name) => {
    try {
      return readFileSync(join(root, "scripts", "lab", name), "utf8");
    } catch {
      return null;
    }
  };
  for (const n of names) {
    const why = labProblem(read(`check-${n}.py`) ?? "", read);
    if (why) problems.push(`scripts/lab/check-${n}.py: ${why}`);
  }
  if (labScripts(ci).length < names.length) problems.push("the Lab script list (ci/tests/lab-scripts.mjs) is shorter than the Lab job's");
  return { problems, calls, scenarios: names.length };
}

function selfTest() {
  const fail = (m) => {
    console.error(`check-luck self-test: ${m}`);
    process.exit(1);
  };
  const dealt = `await startAMatch(host, guest, deck, { deal: { host: { hand: ["Forest"] } } });`;
  const reason = `// luck: chat only, no card is played\nawait startAMatch(host, guest, deck);`;
  const bare = `const x = 1;\nawait startAMatch(host, guest, deck);`;
  const nested = `await startAMatch(host, guest, name(deck), { settle: false });`;
  const definition = `export async function startAMatch(\n  host: Page,\n) {}`;
  if (luckyCalls(dealt).length) fail("a dealt game was flagged");
  if (luckyCalls(reason).length) fail("a game with a luck: reason was flagged");
  if (luckyCalls(bare).join() !== "2") fail("an undealt game was not flagged on its line");
  if (luckyCalls(nested).length !== 1) fail("an undealt game with other options was not flagged");
  if (matchCalls(definition).length) fail("the helper's own definition was counted");
  if (labProblem(`game("x", {"hand": ["Bolt"]})`, null)) fail("a dealt Lab game was flagged");
  if (labProblem(`g = Game(a, b, deal={1: {}})`, null)) fail("a deal= Lab game was flagged");
  if (labProblem(`# luck: any hand mulligans\nDECK = []`, null)) fail("a Lab reason was flagged");
  if (!labProblem(`DECK = [("Island", 60)]`, null)) fail("an undealt Lab game was not flagged");
  if (!labProblem(`g = Game(a, b, deal={})\nplay_scenarios(S, ONLY, tries=2)`, null)) fail("a replay was not flagged");
  if (labProblem(`runpy.run_path(os.path.join(HERE, "check-one-move.py"))`, () => `{"hand": []}`)) fail("a part of a dealt script was flagged");
  if (labProblem(`runpy.run_path(os.path.join(os.path.dirname(x), "check-groups.py"))`, (n) => (n === "check-groups.py" ? "from lab_groups import run" : `for zone in ("hand", "top"): seat["hand"]`))) fail("a group part was flagged");
  if (labProblem(`for z in d["battlefield"]: pass`, null)) fail("a deal read by key was flagged");
  console.log("check-luck self-test: ok (dealt, reasoned, undealt, other options, the helper itself; Lab deals, reasons, replays, parts)");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.includes("--self-test")) selfTest();
  else {
    const { problems, calls, scenarios } = check();
    for (const p of problems) console.error(`check-luck: ${p}`);
    if (problems.length) process.exit(1);
    console.log(`check-luck: ${calls} browser games and ${scenarios} Lab scenarios each set their cards or say why any shuffle will do; no Lab replays`);
  }
}
