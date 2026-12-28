// Nothing goes missing when tests are untangled (spec 0280 stage 3).
//
//   node ci/tests/check-moves.mjs [--base origin/main]   what the browser tests check, now against the base
//   node ci/tests/check-moves.mjs --self-test
//
// Run by hand on each part of stage 3, before it is sent. A "check" is an expect(...) with all that
// follows it (.toBe(...), .poll's options), or a thrown error, in frontend/e2e/*.ts, read with
// TypeScript, so layout and comments do not count. A check that moved, to another test or file, is
// found by its words. One that is gone, or is there fewer times, is listed and fails the run, until
// the part's own list says where it went:
//
//   docs/build-and-test/moved-checks.json: [{ "was": "<the check, as printed>", "now": "<where, and why>" }]
//
// That list is emptied when the next part starts; a line in it that matches nothing fails too.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LIST = "docs/build-and-test/moved-checks.json";
const E2E = "frontend/e2e";

/** Every check in one file: its text, spaces and trailing commas aside. */
export function checksIn(ts, name, text) {
  const file = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);
  const printer = ts.createPrinter({ removeComments: true });
  const words = (node) => printer.printNode(ts.EmitHint.Unspecified, node, file).replace(/\s+/g, " ").replace(/,(?= ?[)\]}])/g, "");
  const found = [];
  const isExpect = (node) => {
    let at = node;
    while (ts.isCallExpression(at) || ts.isPropertyAccessExpression(at)) at = at.expression;
    return ts.isIdentifier(at) && at.text === "expect";
  };
  const visit = (node) => {
    if (ts.isThrowStatement(node)) found.push(words(node).replace(/;$/, ""));
    else if (ts.isCallExpression(node) && isExpect(node)) {
      const up = node.parent;
      if (!(ts.isPropertyAccessExpression(up) && isExpect(up))) found.push(words(node));
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/** The checks there are fewer of now, with how many are gone and the files that had them. */
export function missing(was, now) {
  const left = new Map();
  for (const list of Object.values(now)) for (const c of list) left.set(c, (left.get(c) ?? 0) + 1);
  const gone = new Map();
  for (const [file, list] of Object.entries(was)) {
    for (const c of list) {
      const n = left.get(c) ?? 0;
      if (n > 0) left.set(c, n - 1);
      else {
        const g = gone.get(c) ?? { count: 0, files: new Set() };
        g.count++;
        g.files.add(file);
        gone.set(c, g);
      }
    }
  }
  return gone;
}

/** The faults: a missing check the list does not explain, or a line of it that explains nothing. */
export function judge(gone, list) {
  const told = new Map(list.map((l) => [l.was, l]));
  const faults = [];
  for (const [check, g] of gone) {
    if (!told.get(check)?.now?.trim()) faults.push(`gone (${g.count}x) from ${[...g.files].join(", ")}: ${check}`);
  }
  for (const l of list) if (!gone.has(l.was)) faults.push(`${LIST} explains a check that is not gone: ${l.was}`);
  return faults;
}

function selfTest(ts) {
  const fails = [];
  const ok = (what, yes) => yes || fails.push(what);
  const was = {
    "a.spec.ts": checksIn(ts, "a.ts", `await expect(page.locator(".x"), "shown").toBeVisible({ timeout: 5 });\nexpect(n).toBe(1); expect(n).toBe(1);\nif (bad) throw new Error("bad " + n);\nawait expect.poll(() => n, { timeout: 9 }).toBe(2);`),
  };
  ok(`five checks are read (${was["a.spec.ts"].length})`, was["a.spec.ts"].length === 5);
  const moved = {
    "b.spec.ts": checksIn(ts, "b.ts", `if (bad) throw new Error("bad " + n); // moved\nawait expect(\n  page.locator(".x"),\n  "shown",\n).toBeVisible({ timeout: 5, });\nexpect(n).toBe(1);\nexpect(n).toBe(1);\nawait expect.poll(() => n, { timeout: 9 }).toBe(2);`),
  };
  ok("moved to another file and laid out anew: nothing is missing", missing(was, moved).size === 0);
  const fewer = { "b.spec.ts": moved["b.spec.ts"].filter((c, i, all) => all.indexOf(c) === i) };
  ok("one of two of the same is missed", [...missing(was, fewer).keys()].join() === "expect(n).toBe(1)");
  const weaker = { "b.spec.ts": moved["b.spec.ts"].map((c) => c.replace("toBe(2)", "toBeGreaterThan(0)")) };
  const gone = missing(was, weaker);
  ok("a check made weaker is missed", gone.size === 1 && judge(gone, []).length === 1);
  const check = [...gone.keys()][0];
  ok("explained: passes", judge(gone, [{ was: check, now: "c.spec.ts: the same number, read from the plate" }]).length === 0);
  ok("explained with no words: fails", judge(gone, [{ was: check, now: " " }]).length === 1);
  ok("an explanation of nothing: fails", judge(new Map(), [{ was: check, now: "x" }]).length === 1);
  if (fails.length) {
    console.error(`check-moves self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log("check-moves self-test: ok");
}

function main(args) {
  const ts = createRequire(join(root, "frontend", "package.json"))("typescript");
  if (args.includes("--self-test")) return selfTest(ts);
  const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : "origin/main";
  const git = (a) => execFileSync("git", a, { cwd: root, encoding: "utf8", maxBuffer: 64 << 20 });
  const from = git(["merge-base", "HEAD", base]).trim();
  const was = {};
  for (const path of git(["ls-tree", "--name-only", from, `${E2E}/`]).split("\n").filter((p) => p.endsWith(".ts")))
    was[path.slice(E2E.length + 1)] = checksIn(ts, path, git(["show", `${from}:${path}`]));
  const now = {};
  for (const f of readdirSync(join(root, E2E)).filter((f) => f.endsWith(".ts"))) now[f] = checksIn(ts, f, readFileSync(join(root, E2E, f), "utf8"));
  const list = existsSync(join(root, LIST)) ? JSON.parse(readFileSync(join(root, LIST), "utf8")) : [];
  const faults = judge(missing(was, now), list);
  const total = (all) => Object.values(all).reduce((n, l) => n + l.length, 0);
  for (const f of faults) console.error(`  ${f}`);
  console.log(`check-moves: ${faults.length ? "FAIL" : "ok"} -- ${total(was)} checks at ${from.slice(0, 8)}, ${total(now)} now, ${list.length} explained`);
  if (faults.length) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
