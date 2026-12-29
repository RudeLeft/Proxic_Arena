// TESTING.md T6: every page marker a browser test names is really on a page. A test that says
// "this badge is not shown" by the badge's old name passes for ever, so a name no page draws fails.
// check-testing.mjs runs this over frontend/e2e.
//
// A marker is a pa-, bf- or gs- class (or animation), or a data- attribute. It is on a page when
// the page's own code (frontend/src but its tests, index.html) writes it -- whole, as `dataset.x`,
// or from a prefix it fills in (`bf-gem-${kind}`) -- or a style sheet names it as an animation.
// One the test file itself puts on the page (setAttribute, classList.add, dataset, @keyframes)
// counts too. Values (`[data-kind="..."]`) are not checked: most come from the game engine.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** The text without its comments, line for line. */
const code = (text) => text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[\s;{(,])\/\/.*$/gm, "$1");
const kebab = (name) => `data-${name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
const animations = (text) => [...text.matchAll(/@keyframes ([\w-]+)/g)].map((m) => m[1]);

/** The page's own code and its style sheets, each as one text. */
export function pageSource(root) {
  const src = join(root, "frontend", "src");
  const read = (re) =>
    readdirSync(src, { recursive: true })
      .map((f) => f.replaceAll("\\", "/"))
      .filter((f) => re.test(f) && !/\.test\.tsx?$|(^|\/)testing\//.test(f))
      .map((f) => readFileSync(join(src, f), "utf8"));
  return { page: [...read(/\.tsx?$/), readFileSync(join(root, "frontend", "index.html"), "utf8")].map(code).join("\n"), css: read(/\.css$/).join("\n") };
}

/** Each marker the test files (name -> text) name that no page has, as a sentence. */
export function missingMarkers(files, { page, css }) {
  const drawn = new Set([...(page.match(/[A-Za-z][\w-]*/g) ?? []), ...animations(css)]);
  for (const m of page.matchAll(/\bdataset\.(\w+)/g)) drawn.add(kebab(m[1]));
  const prefixes = [...page.matchAll(/\b((?:pa|bf|gs|data)-[\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1]);
  const errors = [];
  for (const [file, text] of Object.entries(files)) {
    const own = new Set(animations(text));
    for (const m of text.matchAll(/setAttribute\("([\w-]+)"/g)) own.add(m[1]);
    for (const m of text.matchAll(/\bdataset(?:\.(\w+)|\["(\w+)"\]) = /g)) own.add(kebab(m[1] ?? m[2]));
    for (const m of text.matchAll(/classList\.add\(([^)]*)\)/g)) for (const c of m[1].match(/[\w-]+/g) ?? []) own.add(c);
    code(text).split("\n").forEach((line, i) => {
      for (const [name] of line.matchAll(/(?<![\w-])(?:pa|bf|gs|data)-[\w-]*\w(?![\w-]|\$\{)/g))
        if (!drawn.has(name) && !own.has(name) && !prefixes.some((p) => name.startsWith(p)))
          errors.push(`T6 ${file}:${i + 1} looks for ${name}, which no page draws -- look for what the page shows now (TESTING.md T6)`);
    });
  }
  return errors;
}

export function selfTest(ok) {
  const source = {
    page: code('<i className="pa-row" data-kind={k} />; el.dataset.fanSide = s; `bf-gem-${kind}`; // was gs-old\n"gs-word-" + n'),
    css: "@keyframes gs-breathe {}\n.gs-styled-only {}",
  };
  const found = (text) => missingMarkers({ "a.spec.ts": text }, source).length;
  for (const fine of ['".pa-row[data-kind]"', '"[data-fan-side]"', '".bf-gem-red, .gs-word-3"', '"gs-breathe"', "// .gs-gone", '"--user-data-dir=x"', 'c.classList.add("pa-mine"); ".pa-mine"', 'e.dataset["grown"] = ""; "[data-grown]"', "`.pa-${x}`"])
    ok(found(fine) === 0, `T6: ${fine} is fine`);
  for (const gone of ['".gs-old"', '".gs-styled-only"', '"[data-gone]"', '".pa-row, .pa-rows"', '".bf-ge"']) ok(found(gone) === 1, `T6: ${gone} is refused`);
}
