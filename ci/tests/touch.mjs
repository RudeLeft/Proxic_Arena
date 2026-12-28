// The touch map (spec 0152): from the files a change touches to the browser
// specs and the speed measures it needs. The map is data, ci/tests/touch-map.json;
// this file reads it. ci/run/preflight.mjs runs the specs, ci/speed/measure.mjs
// `touched` runs the measures.
//
//   node ci/tests/touch.mjs                      this checkout against origin/main
//   node ci/tests/touch.mjs --base <ref>         against another base (merge base
//                                          with HEAD, plus uncommitted and new files)
//   node ci/tests/touch.mjs --range <a>..<b>     the files one range of commits changed
//   node ci/tests/touch.mjs --files a,b,...      these files
//   (any of them) --json                   the selection as JSON
//   node ci/tests/touch.mjs --self-test          the map's promises, on fixed file lists
//
// Each file takes the first rule that matches it; a file no rule matches is
// unmapped and selects every game spec and every board measure (the safe
// default). A change of documentation alone (CI's own rule, ci/run/changes.py)
// needs no browser run at all.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MATCH_SPEC } from "./browser-shard.mjs";
import { ciDecks } from "./ci-decks.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const e2e = join(root, "frontend", "e2e");

// ci/run/changes.py's DOCS and NEVER_DOCS, word for word: one meaning of "documentation".
const DOCS = /\.md$|^docs\//;
const NEVER_DOCS = /^(docs\/build-and-test\/|Test Deck\/|ci\/|\.github\/)/;
export const isDocs = (file) => DOCS.test(file) && !NEVER_DOCS.test(file);

export const loadMap = () => JSON.parse(readFileSync(join(root, "ci", "tests", "touch-map.json"), "utf8"));

/** A glob from the repository root as a RegExp: ** any folders, * and ? within one name. */
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      i++;
      if (glob[i + 1] === "/") {
        i++;
        re += "(?:.*/)?";
      } else re += ".*";
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${re}$`);
}

/** The browser spec files, and which ones are game specs. */
export function specFiles() {
  const all = readdirSync(e2e).filter((f) => f.endsWith(".spec.ts")).sort();
  return { all, game: all.filter((f) => MATCH_SPEC.test(f)) };
}

/** For every repository file an e2e file imports (directly or through other e2e files): the specs that do. */
function importIndex() {
  const files = readdirSync(e2e).filter((f) => /\.(ts|json)$/.test(f));
  const direct = new Map(); // "frontend/e2e/x.ts" -> Set of repo paths it imports
  const resolve = (from, spec) => {
    const base = posix.normalize(posix.join(posix.dirname(from), spec));
    for (const ext of ["", ".ts", ".tsx", ".json", "/index.ts"])
      if (existsSync(join(root, base + ext)) && !base.endsWith("/") && (ext || /\.\w+$/.test(base)))
        return base + ext;
    return null;
  };
  for (const f of files) {
    const path = `frontend/e2e/${f}`;
    const text = readFileSync(join(e2e, f), "utf8");
    const found = new Set();
    for (const m of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.{1,2}\/[^"']+)["']/g)) {
      const target = resolve(path, m[1]);
      if (target) found.add(target);
    }
    direct.set(path, found);
  }
  const closure = (start) => {
    const seen = new Set();
    const walk = (p) => {
      for (const t of direct.get(p) ?? []) {
        if (seen.has(t)) continue;
        seen.add(t);
        walk(t);
      }
    };
    walk(start);
    return seen;
  };
  const users = new Map(); // repo path -> Set(spec names)
  for (const f of files.filter((f) => f.endsWith(".spec.ts")))
    for (const t of closure(`frontend/e2e/${f}`)) {
      if (!users.has(t)) users.set(t, new Set());
      users.get(t).add(f);
    }
  return users;
}

let specTexts = null; // every browser spec's text, read once
let folders = null;

/** Every fixture folder ci/tests/decks.json builds a deck from: folder -> its zips. */
export function deckFolders() {
  if (folders) return folders;
  folders = new Map();
  for (const d of ciDecks()) {
    const folder = d.args.find((a) => a.startsWith("protocol/fixtures/"));
    if (folder) folders.set(folder, [...(folders.get(folder) ?? []), d.zip]);
  }
  return folders;
}

/** The specs that read a deck CI builds (ci/tests/decks.json) from this fixture folder (by the deck's file name). */
function deckUsers(fixtureDir, all) {
  const zips = deckFolders().get(fixtureDir) ?? [];
  specTexts ??= all.map((f) => [f, readFileSync(join(e2e, f), "utf8")]);
  // A group deck is named by its batch, not by its zip: the specs that drive a group's
  // recipe (groups-driver.ts) or build the zip's name from the recipe's fixture.
  const byBatch = zips.some((z) => /^groups-/.test(z));
  const plays = (t) => zips.some((z) => t.includes(z)) || (byBatch && /groups-driver|\}-deck\.zip/.test(t));
  return { zips, specs: specTexts.filter(([, t]) => plays(t)).map(([f]) => f) };
}

/**
 * The selection for these changed files:
 * { files: [{ file, why, specs, measures }], specs: { name: [reasons] },
 *   measures: { name: [reasons] }, unmapped: [files], docsOnly, browser }
 */
export function select(changed, map = loadMap()) {
  const { all, game } = specFiles();
  const board = Object.keys(map.measures).filter((m) => map.measures[m].board);
  // "@deck-folders" (spec 0237): the folders ci/tests/decks.json names, whatever they are called.
  const paths = (r) =>
    r.paths.flatMap((p) => (p === "@deck-folders" ? [...deckFolders().keys()].map((f) => `${f}/**`) : [p]));
  const rules = map.rules.map((r) => ({ ...r, res: paths(r).map(globToRegExp) }));
  for (const r of map.rules)
    for (const s of r.specs)
      if (!s.startsWith("@") && !all.includes(s))
        throw new Error(`touch-map.json names a spec that does not exist: ${s} (${r.why})`);
  let importers = null;
  const out = { files: [], specs: {}, measures: {}, unmapped: [], docsOnly: false, browser: true };
  const add = (bag, names, why) => {
    for (const n of names) (bag[n] ??= []).includes(why) || bag[n].push(why);
  };
  for (const file of changed) {
    const rule = rules.find((r) => (r.docs ? isDocs(file) : r.res.some((re) => re.test(file))));
    let specs;
    let measures;
    let why;
    if (!rule) {
      out.unmapped.push(file);
      why = "unmapped: every game spec and every board measure (the safe default)";
      specs = [...game];
      measures = [...board];
    } else {
      why = rule.why;
      specs = [];
      for (const s of rule.specs) {
        if (s === "@game") specs.push(...game);
        else if (s === "@self") specs.push(posix.basename(file));
        else if (s === "@importers") {
          importers ??= importIndex();
          specs.push(...(importers.get(file) ?? []));
        } else if (s === "@deck-users") {
          const folder = file.split("/").slice(0, 3).join("/");
          const found = deckUsers(folder, all);
          if (found.zips.length === 0) {
            why += ` (${folder} is no deck ci/tests/decks.json builds)`;
          } else if (found.specs.length === 0) {
            why += ` (no spec names ${found.zips.join(", ")}: every game spec)`;
            specs.push(...game);
          } else specs.push(...found.specs);
        } else specs.push(s);
      }
      measures = rule.measures.flatMap((m) => (m === "@board" ? board : [m]));
    }
    // A spec file this change deleted selects nothing (a rule naming a missing one is refused above).
    specs = [...new Set(specs)].filter((s) => all.includes(s));
    const known = measures.filter((m) => m in map.measures);
    if (known.length !== measures.length)
      throw new Error(`touch-map.json names a measure that is not in "measures": ${measures.join(", ")}`);
    out.files.push({ file, why, specs, measures: known });
    add(out.specs, specs, `${file} (${why})`);
    add(out.measures, known, `${file} (${why})`);
  }
  out.docsOnly = changed.length > 0 && changed.every(isDocs);
  out.browser = changed.length > 0 && !out.docsOnly;
  return out;
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);

/** The files a change touches: the merge base with HEAD to the working tree, and new files. */
export function changedFiles({ base = "origin/main", range = null, files = null } = {}) {
  if (files) return files;
  if (range) {
    const [a, b] = range.split("..");
    return lines(git("diff", "--name-only", a, b || "HEAD"));
  }
  const from = git("merge-base", base, "HEAD").trim();
  return [
    ...new Set([...lines(git("diff", "--name-only", from)), ...lines(git("ls-files", "--others", "--exclude-standard"))]),
  ].sort();
}

/** The selection in words. */
export function describe(sel) {
  const out = [];
  if (sel.docsOnly) out.push("documentation only: no browser run, no measures");
  for (const f of sel.files)
    out.push(
      `  ${f.file}\n      ${f.why}\n      specs: ${f.specs.length > 6 ? `${f.specs.length} specs` : f.specs.join(" ") || "-"}; measures: ${f.measures.join(" ") || "-"}`,
    );
  out.push(`selected ${Object.keys(sel.specs).length} specs: ${Object.keys(sel.specs).sort().join(" ") || "-"}`);
  out.push(`measures: ${Object.keys(sel.measures).join(" ") || "none"}`);
  if (sel.unmapped.length) out.push(`UNMAPPED (every game spec): ${sel.unmapped.join(" ")}`);
  return out.join("\n");
}

function selfTest() {
  const fails = [];
  const expect = (what, ok) => ok || fails.push(what);
  const { game } = specFiles();
  const map = loadMap();
  const board = Object.keys(map.measures).filter((m) => map.measures[m].board);
  const has = (sel, names) => names.every((n) => n in sel.specs);

  // 1. Spec 0150 (git diff 85ebdcaa..75c5f59b): every spec that draws a board, bench-scenes included
  // (hand-picking missed it and CI failed), and the board measures.
  const s0150 = select([
    "AGENTS.md",
    "ROADMAP.md",
    "docs/architecture/BATTLEFIELD_LAYOUT_CONTRACT.md",
    "docs/features/0150-battlefield-placement-regions.md",
    "frontend/e2e/battlefield.spec.ts",
    "frontend/e2e/bench-scenes.spec.ts",
    "frontend/src/battlefield/board/Board.tsx",
    "frontend/src/battlefield/casting/fixes0091.test.tsx",
    "frontend/src/battlefield/board/layout.test.ts",
    "frontend/src/battlefield/board/layout.ts",
  ]);
  expect("0150: a browser run", s0150.browser);
  expect("0150: bench-scenes.spec.ts", has(s0150, ["bench-scenes.spec.ts"]));
  expect("0150: battlefield.spec.ts", has(s0150, ["battlefield.spec.ts"]));
  expect("0150: every game spec (each draws the board)", has(s0150, game));
  for (const s of ["match-attachments.spec.ts", "match-big-combat.spec.ts", "match-board-motion.spec.ts", "match-last-jumps.spec.ts", "match-speed.spec.ts"])
    expect(`0150: ${s}`, has(s0150, [s]));
  expect("0150: the board measures", board.length === 4 && board.every((m) => m in s0150.measures));
  expect("0150: nothing unmapped", s0150.unmapped.length === 0);
  // The same without the specs 0150 edited itself: the layout alone still selects them.
  const layout = select(["frontend/src/battlefield/board/layout.ts"]);
  expect("layout.ts alone: bench-scenes and battlefield", has(layout, ["bench-scenes.spec.ts", "battlefield.spec.ts"]));
  expect("layout.ts alone: every game spec", has(layout, game));

  // 2. Documentation alone: no browser run, no measures. docs/build-and-test/ is not documentation.
  const docs = select(["AGENTS.md", "docs/features/0152-faster-testing.md", "README.md"]);
  expect("docs: documentation only", docs.docsOnly && !docs.browser);
  expect("docs: no specs, no measures", Object.keys(docs.specs).length === 0 && Object.keys(docs.measures).length === 0);
  expect("docs/build-and-test/ is not documentation", !select(["docs/build-and-test/mechanics-lab-status.json"]).docsOnly);
  expect("docs + code is not documentation only", !select(["AGENTS.md", "server/src/main/kotlin/X.kt"]).docsOnly);

  // 3. A source file no rule knows: every game spec, every board measure.
  const un = select(["brand-new-folder/Thing.kt"]);
  expect("unmapped: listed", un.unmapped.length === 1);
  expect("unmapped: every game spec", has(un, game));
  expect("unmapped: every board measure", board.every((m) => m in un.measures));

  // 4. A page no game visits but one: that game spec alone, no measures.
  const hall = select(["frontend/src/hall/HallPage.tsx"]);
  expect("Hall page: match-game-ahead only", JSON.stringify(Object.keys(hall.specs)) === '["match-game-ahead.spec.ts"]');
  expect("Hall page: no measures", Object.keys(hall.measures).length === 0);

  // 5. A browser test helper: the specs that import it; a spec: itself.
  expect("speed-kit.ts: match-speed", has(select(["frontend/e2e/speed-kit.ts"]), ["match-speed.spec.ts"]));
  expect("match-helpers.ts: many game specs", Object.keys(select(["frontend/e2e/match-helpers.ts"]).specs).length > 40);
  const one = select(["frontend/e2e/match-trample.spec.ts"]);
  expect("a spec: itself only", JSON.stringify(Object.keys(one.specs)) === '["match-trample.spec.ts"]');

  // 6. A deck fixture: the specs that play its deck.
  expect("green-deck fixture: match-speed", has(select(["protocol/fixtures/green-deck/decklist.txt"]), ["match-speed.spec.ts"]));
  // Spec 0237: every deck folder ci/tests/decks.json builds from, the group decks too, selects its players.
  const groupDecks = readFileSync(join(root, "ci", "tests", "decks.json"), "utf8").match(/"groups-[^"]+-deck\.zip"/g) ?? [];
  expect("deck folders: every group deck", groupDecks.length >= 9 && [...deckFolders().keys()].filter((f) => /\/groups-/.test(f)).length === groupDecks.length);
  for (const [folder, zips] of deckFolders())
    expect(`${folder}: the specs that play ${zips.join(", ")}`, Object.keys(select([`${folder}/decklist.txt`]).specs).length > 0);
  expect("groups-3: match-groups", has(select(["protocol/fixtures/groups-3/decklist.txt"]), ["match-groups.spec.ts"]));
  expect("groups-3: its players, not every game spec", Object.keys(select(["protocol/fixtures/groups-3/decklist.txt"]).specs).length < 10);
  let refused = false;
  try {
    select(["x"], { ...map, rules: [{ why: "planted", paths: ["y"], specs: ["no-such.spec.ts"], measures: [] }] });
  } catch {
    refused = true;
  }
  expect("a rule naming a missing spec is refused", refused);
  // Spec 0228: the deck list itself is how every deck is built: every game spec.
  expect("ci/tests/decks.json: every game spec", Object.keys(select(["ci/tests/decks.json"]).specs).length === specFiles().game.length);

  // 7. Tests and tools outside the browser: no browser specs.
  for (const f of ["server/src/test/kotlin/X.kt", "frontend/src/battlefield/board/layout.test.ts", "scripts/lab/check-moves.py", "ci/tests/flaky-report.mjs"])
    expect(`${f}: no specs`, Object.keys(select([f]).specs).length === 0);
  // 8. The measuring kit: its measures, no specs. A page-only change: no measures.
  const kit = select(["frontend/tools/measure/repaint.spec.ts"]);
  expect("repaint.spec.ts: repaint and busy-board", "repaint" in kit.measures && "busy-board" in kit.measures && !("redraw-game" in kit.measures));
  // 9. The server: every game spec.
  expect("server code: every game spec", has(select(["server/src/main/kotlin/net/barnflix/proxic/room/RoomRoutes.kt"]), game));
  // 10. Globs.
  expect("glob **", globToRegExp("frontend/src/**").test("frontend/src/a/b.ts"));
  expect("glob */", !globToRegExp("frontend/e2e/*.ts").test("frontend/e2e/x/y.ts"));
  expect("glob **/x", globToRegExp("server/**/x.kt").test("server/x.kt"));

  if (fails.length) {
    console.error(`touch-map self-test FAILED:\n  ${fails.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`touch-map self-test passed (${game.length} game specs; 0150 selects ${Object.keys(s0150.specs).length} specs)`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  const opt = (n) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : null);
  if (args.includes("--self-test")) selfTest();
  else {
    const files = opt("files")?.split(",").filter(Boolean) ?? null;
    const changed = changedFiles({ base: opt("base") ?? "origin/main", range: opt("range"), files });
    const sel = select(changed);
    console.log(args.includes("--json") ? JSON.stringify(sel, null, 1) : describe(sel));
  }
}
