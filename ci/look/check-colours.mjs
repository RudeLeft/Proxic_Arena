// Spec 0171 (Phase 12 Standard 2, Decision 26; AGENTS UI-010) -- every colour
// on the game screen is a name from frontend/src/battlefield/look/colours.ts.
//
// Fails the build when a game-screen file writes a colour itself instead of
// naming one from the list:
//
//   - in a style sheet: a hex colour (#abc, #aabbcc, #aabbccdd), an rgb() /
//     rgba() / hsl() / hsla() / hwb() / lab() / lch() / oklab() / oklch() /
//     color() with numbers in it, or a CSS colour keyword
//     (white, black, red ...) in a declaration's value. Names are
//     `var(--c-<name>)`, with transparency `rgb(var(--c-<name>-rgb) / 40%)`;
//     `var(--c-<name>)` must be a name the list has. `transparent`,
//     `currentColor` and `inherit` are not colours and pass;
//   - in the code: the same literals inside a string or template string, and
//     a colour keyword given to a colour property (fill="white",
//     { color: "black" }). The code reads `COLOUR.<name>`, and `tint()` for
//     transparency.
//
// Not counted: comments, and the inside of a `url(...)` picture (a data-URI
// cursor or noise texture is a picture, like the mana PNGs). colours.ts
// itself is the list. Test files, the dev-only pages (DevBoardPage,
// DevBenchPage) and their made-up cards (fixture.ts) are not the game screen.
//
// Scope: frontend/src/battlefield (its code and its sheets), the report
// dialog (ReportDialog.tsx, report.css), the Hourglass, every shared piece the game draws
// from outside the folder (spec 0238), and since spec 0260 part 2 (spec 0259 item 2's
// leftover, Decision 125) the page sheets whole: every rule of frontend/src/shell/*.css, the sheets app.css brings in and styles.css,
// gated, no longer counted. A page's own `--pa-*` name stays, its value a
// `var(--c-...)`. Since spec 0262 (B-04) every page component too: each .tsx
// under frontend/src.
//
// And the list holds no dead name (spec 0262, B-05): a name no code or sheet
// draws (`COLOUR.<key>`, `var(--c-<name>)`, `--c-<name>-rgb`; the catalog,
// which shows every name, and tests aside) fails.
//
// Not seen: a listed name used for another meaning (block's blue on an
// attacker); look.test.ts and the catalog hold the meanings.
//
// The list as CSS (spec 0260 part 2c): frontend/src/battlefield/look/colours.css, the
// `--c-<name>` and `--c-<name>-rgb` names on :root, is WRITTEN from colours.ts by
// `--write-css` and read by styles.css, so the very first paint has the colours
// before any script runs. It is never edited by hand; the check fails when it
// differs from what colours.ts makes.
//
//   node ci/look/check-colours.mjs --root <dir> over another checkout (the bite check)
//   node ci/look/check-colours.mjs              over the repository
//   node ci/look/check-colours.mjs --write-css  write colours.css from colours.ts
//   node ci/look/check-colours.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { colourEntries, cssName, gameFile, pageSheets, rootOf, scopeSelfTest, sharedPieces } from "./game-scope.mjs";

const root = rootOf();
const SRC = join(root, "frontend", "src");
const BATTLEFIELD = join(SRC, "battlefield");
const LIST = gameFile(BATTLEFIELD, "colours.ts");
const LIST_CSS = gameFile(BATTLEFIELD, "colours.css");
const EXTRA = [...new Set(["report/ReportDialog.tsx", "ui/Hourglass.tsx", ...sharedPieces(SRC)])].map((f) =>
    join(SRC, f),
);
/** Spec 0260 part 2 (spec 0259 item 2's leftover): the page sheets, whole (game-scope.mjs pageSheets). */
const PAGES = pageSheets(root).map((s) => join(root, s.file));
const SKIP =
    /(?:\.test\.tsx?|[\\/]colours\.(?:ts|css)|[\\/]Dev(?:Board|Bench)Page\.tsx|[\\/]fixture\.ts)$/;

/** CSS colour keywords (CSS Color 4), without transparent / currentcolor. */
const KEYWORDS = new Set(
    (
        "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue " +
        "blueviolet brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk " +
        "crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki " +
        "darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen " +
        "darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue " +
        "dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite " +
        "gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory khaki " +
        "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan " +
        "lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen " +
        "lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen " +
        "magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen " +
        "mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream " +
        "mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid " +
        "palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum " +
        "powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
        "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen " +
        "steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
    ).split(" "),
);

const HEX =
    /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/g;
const FUNC = /(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/g;
const WORD = /(?<![\w-])([a-zA-Z]+)(?![\w-])/g;
const COLOUR_PROPS =
    /(?:\b(?:fill|stroke|color|stopColor|floodColor|lightingColor|background|backgroundColor|borderColor|outlineColor|caretColor|textDecorationColor|"stop-color"|"flood-color")\s*[:=]\s*\{?\s*)(["'`])([a-zA-Z]+)\1/g;

/** Blank a span, keeping line breaks so offsets and line numbers hold. */
const blank = (s) => s.replace(/[^\n]/g, " ");

/** A style sheet with comments, selectors, url() pictures and quoted strings blanked: only values remain. */
export function cssValues(text) {
    let t = text.replace(/\/\*[\s\S]*?\*\//g, blank);
    t = t.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, blank);
    t = t.replace(/"[^"\n]*"|'[^'\n]*'/g, blank);
    // A selector or at-rule prelude is the text before a `{` back to the last `{`, `}` or `;`.
    t = t.replace(/(^|[{};])([^{};]*)(?=\{)/g, (_m, a, sel) => a + blank(sel));
    // Property names: `name:` at the start of a declaration.
    t = t.replace(
        /(^|[{;]\s*)([a-zA-Z-]+)(\s*:)/gm,
        (_m, a, prop, c) => a + blank(prop) + c,
    );
    // Custom-property names inside var(): var(--c-gold) is a name, not a word.
    t = t.replace(/var\(--[\w-]+/g, blank);
    return t;
}

/** The colour literals in a style sheet's text: [{ start, end, literal }]. */
export function cssLiterals(text) {
    const values = cssValues(text);
    const found = [];
    for (const m of values.matchAll(HEX))
        found.push({
            start: m.index,
            end: m.index + m[0].length,
            literal: m[0],
        });
    for (const m of values.matchAll(FUNC)) {
        const close = values.indexOf(")", m.index);
        const inner = values.slice(m.index + m[0].length, close);
        if (/^\s*var\(/.test(text.slice(m.index + m[0].length, close + 1)))
            continue;
        if (!/\d/.test(inner)) continue;
        found.push({
            start: m.index,
            end: close + 1,
            literal: text.slice(m.index, close + 1),
        });
    }
    for (const m of values.matchAll(WORD)) {
        if (KEYWORDS.has(m[1].toLowerCase()))
            found.push({
                start: m.index,
                end: m.index + m[1].length,
                literal: m[1],
            });
    }
    return found.sort((a, b) => a.start - b.start);
}

/** Code with comments blanked (strings kept). */
export function codeWithoutComments(text) {
    let out = "";
    let i = 0;
    let quote = null;
    while (i < text.length) {
        const c = text[i];
        if (quote) {
            out += c;
            if (c === "\\") {
                out += text[i + 1] ?? "";
                i += 2;
                continue;
            }
            if (c === quote) quote = null;
            i += 1;
            continue;
        }
        if (c === "/" && text[i + 1] === "/") {
            const end = text.indexOf("\n", i);
            const stop = end < 0 ? text.length : end;
            out += blank(text.slice(i, stop));
            i = stop;
            continue;
        }
        if (c === "/" && text[i + 1] === "*") {
            const end = text.indexOf("*/", i + 2);
            const stop = end < 0 ? text.length : end + 2;
            out += blank(text.slice(i, stop));
            i = stop;
            continue;
        }
        if (c === '"' || c === "'" || c === "`") quote = c;
        out += c;
        i += 1;
    }
    return out;
}

/** The colour literals in a code file's text: [{ start, end, literal }]. */
export function codeLiterals(text) {
    const code = codeWithoutComments(text);
    const found = [];
    // Inside strings and template strings only: walk them.
    const strings =
        /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\[\s\S])*`/g;
    for (const s of code.matchAll(strings)) {
        let body = s[0];
        // A url(...) picture inside a string is a picture.
        body = body.replace(/url\((?:[^()]|\([^()]*\))*\)/g, blank);
        for (const m of body.matchAll(HEX)) {
            // `#id` selectors and anchors are words; a colour has a hex digit only.
            found.push({
                start: s.index + m.index,
                end: s.index + m.index + m[0].length,
                literal: m[0],
            });
        }
        for (const m of body.matchAll(FUNC)) {
            const after = body.slice(m.index + m[0].length);
            if (/^\s*var\(/.test(after)) continue;
            let depth = 1;
            let j = 0;
            while (j < after.length && depth > 0) {
                if (after[j] === "(") depth += 1;
                else if (after[j] === ")") depth -= 1;
                j += 1;
            }
            found.push({
                start: s.index + m.index,
                end: s.index + m.index + m[0].length + j,
                literal: body.slice(m.index, m.index + m[0].length + j),
            });
        }
        // A template string holding CSS: keywords in its values.
        if (s[0][0] === "`" && /[a-z-]+\s*:\s*[^;]+;/.test(body)) {
            const css = cssLiterals(body.slice(1, -1)).filter(
                (l) => !/^[#a-z]+\(|^#/i.test(l.literal) || false,
            );
            for (const l of css)
                if (KEYWORDS.has(l.literal.toLowerCase()))
                    found.push({
                        start: s.index + 1 + l.start,
                        end: s.index + 1 + l.end,
                        literal: l.literal,
                    });
        }
    }
    for (const m of code.matchAll(COLOUR_PROPS)) {
        if (!KEYWORDS.has(m[2].toLowerCase())) continue;
        const at = m.index + m[0].length - m[2].length - 1;
        found.push({ start: at, end: at + m[2].length, literal: m[2] });
    }
    return found.sort((a, b) => a.start - b.start);
}

/** colours.ts's entries: [[css name, "#rrggbb"]], in its order. */
const entriesOf = (listSource) => colourEntries(listSource).map(([key, hex]) => [cssName(key), hex]);

/** The CSS names the list writes (`--c-<name>` and `--c-<name>-rgb`). */
export function namesOf(listSource) {
    return new Set(entriesOf(listSource).map(([name]) => name));
}

/** colours.css as colours.ts makes it: each colour and its "r g b" channels on :root. */
export function cssOf(listSource) {
    const lines = entriesOf(listSource).flatMap(([name, hex]) => {
        const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(" ");
        return [`  --c-${name}: ${hex};`, `  --c-${name}-rgb: ${rgb};`];
    });
    return (
        "/* WRITTEN by `node ci/look/check-colours.mjs --write-css` from colours.ts, the one colour\n" +
        "   list: never edit it by hand (AGENTS UI-010). styles.css reads it, so the first paint\n" +
        "   has every colour before any script runs. */\n" +
        `:root {\n${lines.join("\n")}\n}\n`
    );
}

/** A fault when colours.css is not what colours.ts makes. */
export function staleCss(listSource, cssText) {
    return cssText === cssOf(listSource)
        ? []
        : [
              {
                  file: "frontend/src/battlefield/look/colours.css",
                  line: 1,
                  text: "",
                  why: "not what colours.ts makes: run node ci/look/check-colours.mjs --write-css",
              },
          ];
}

const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** The faults in one file's text: [{ file, line, text, why }]. */
export function checkText(file, text, names) {
    const isCss = /\.css$/.test(file);
    const lines = text.split("\n");
    const faults = [];
    const literals = isCss ? cssLiterals(text) : codeLiterals(text);
    for (const l of literals) {
        const line = lineOf(text, l.start);
        faults.push({
            file,
            line,
            text: lines[line - 1].trim(),
            why: `a colour that is not a name from colours.ts: ${l.literal}`,
        });
    }
    // Every var(--c-...) must be a name the list has.
    const scan = isCss
        ? text.replace(/\/\*[\s\S]*?\*\//g, blank)
        : codeWithoutComments(text);
    for (const m of scan.matchAll(/var\(--c-([a-z0-9-]+?)(-rgb)?\)/g)) {
        if (!names.has(m[1])) {
            const line = lineOf(text, m.index);
            faults.push({
                file,
                line,
                text: lines[line - 1].trim(),
                why: `no colour "${m[1]}" in colours.ts`,
            });
        }
    }
    return faults;
}

function* files(dir) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) yield* files(p);
        else if (/\.(css|tsx?)$/.test(name) && !SKIP.test(p)) yield p;
    }
}

/** Spec 0262 (B-04): every page component too (.tsx under frontend/src), not only the pieces the game imports. */
export function scopeFiles() {
    const pageCode = [...files(SRC)].filter((p) => p.endsWith(".tsx"));
    return [...new Set([...files(BATTLEFIELD), ...EXTRA, ...PAGES, ...pageCode])];
}

/**
 * Spec 0262 (B-05): a name no code or sheet uses fails -- as `COLOUR.<key>`, `var(--c-<name>)` or
 * `--c-<name>-rgb` in [texts] (frontend/src without tests and the catalog, which shows every name).
 */
export function unusedNames(listSource, texts) {
    const all = texts.join("\n");
    // `import { COLOUR as C }` and `const C = COLOUR;` read `C.<key>`.
    const owners = ["COLOUR", ...[...all.matchAll(/\bCOLOUR as (\w+)|\b(\w+) = COLOUR;/g)].map((m) => m[1] ?? m[2])].join("|");
    return colourEntries(listSource)
        .filter(([key]) => !new RegExp(`\\b(?:${owners})\\.${key}\\b|--c-${cssName(key)}(?:-rgb)?(?![\\w-])`).test(all))
        .map(([key]) => ({
            file: "frontend/src/battlefield/look/colours.ts",
            line: listSource.slice(0, listSource.search(new RegExp(`^\\s*${key}:`, "m"))).split("\n").length,
            text: key,
            why: `"${key}" is drawn by nothing: take it out of the list`,
        }));
}

/** The texts a colour name can be used in (see [unusedNames]). */
function usingTexts() {
    return [...files(SRC)].filter((p) => !/[\\/]catalog[\\/]/.test(p)).map((p) => readFileSync(p, "utf8"));
}

export function checkRepo() {
    const list = readFileSync(LIST, "utf8");
    const names = namesOf(list);
    const faults = [...staleCss(list, readFileSync(LIST_CSS, "utf8")), ...unusedNames(list, usingTexts())];
    for (const file of scopeFiles()) {
        faults.push(
            ...checkText(
                relative(root, file).replace(/\\/g, "/"),
                readFileSync(file, "utf8"),
                names,
            ),
        );
    }
    return faults;
}

function selfTest() {
    const names = namesOf(readFileSync(LIST, "utf8"));
    let cases = 0;
    const expectFaults = (file, text, n, what) => {
        cases += 1;
        const got = checkText(file, text, names);
        if (got.length !== n) {
            console.error(
                `self-test: ${what}: expected ${n} fault(s), got ${got.length}`,
                got,
            );
            process.exit(1);
        }
    };
    const any = [...names][0];
    expectFaults(
        "a.css",
        ".x {\n  color: #e0a44a;\n}\n",
        1,
        "a hex colour in CSS",
    );
    expectFaults(
        "a.css",
        ".x {\n  background: rgb(0 0 0 / 40%);\n}\n",
        1,
        "an rgb() in CSS",
    );
    expectFaults(
        "a.css",
        ".x {\n  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.5),\n    0 2px 4px #000;\n}\n",
        2,
        "two on a multi-line value",
    );
    expectFaults(
        "a.css",
        ".x {\n  border: 1px solid white;\n}\n",
        1,
        "a colour keyword in CSS",
    );
    expectFaults(
        "a.css",
        `.x {\n  color: var(--c-${any});\n  background: rgb(var(--c-${any}-rgb) / 40%);\n  border-color: transparent;\n  fill: currentColor;\n}\n`,
        0,
        "names, transparent and currentColor",
    );
    expectFaults(
        "a.css",
        ".x {\n  color: var(--c-nowhere);\n}\n",
        1,
        "a name not in the list",
    );
    expectFaults(
        "a.css",
        '/* #e0a44a white */\n#root .white-space, .red:hover {\n  white-space: nowrap;\n  animation: bf-red-pulse 1s;\n  cursor: url("data:image/svg+xml,%23000") 2 2, auto;\n  font-family: "Proxic Card Title";\n}\n',
        0,
        "comments, selectors, names with a colour word, url() pictures",
    );
    expectFaults(
        "a.tsx",
        'const GOLD = "#f4c25e";\n',
        1,
        "a hex string in code",
    );
    expectFaults(
        "a.tsx",
        "const s = `0 0 4px rgba(${r}, 1, 2, 0.4)`;\n",
        1,
        "a dynamic rgba() in a template",
    );
    expectFaults(
        "a.tsx",
        '<path fill="white" stroke={"black"} />\nconst s = { color: "red" };\n',
        3,
        "keywords given to colour properties",
    );
    expectFaults(
        "a.tsx",
        'const c = COLOUR.gold;\nconst t = tint(COLOUR.gold, 0.4);\nconst k = "white";\nconst id = "#gs-root";\n// "#e0a44a"\n',
        0,
        "names, a word that is not a colour property, an id, a comment",
    );
    expectFaults(
        "a.tsx",
        "const css = `.x { color: white; }`;\n",
        1,
        "a keyword inside a CSS template string",
    );
    // Spec 0238 (deep dive 3, finding 12): the newer ways to write a colour.
    for (const c of [
        "oklch(70% 0.2 30)",
        "hwb(12 50% 0%)",
        "color(srgb 1 0 0)",
        "lab(50% 40 59)",
        "lch(52% 72 50)",
        "oklab(59% 0.1 0.1)",
    ]) {
        expectFaults("a.css", `.x {\n  color: ${c};\n}\n`, 1, `${c} in CSS`);
        expectFaults("a.tsx", `const s = { color: "${c}" };\n`, 1, `${c} in code`);
    }
    expectFaults(
        "a.css",
        `.x {\n  color: color-mix(in srgb, var(--c-${any}) 70%, transparent);\n}\n`,
        0,
        "a mix of names",
    );
    // Spec 0260 part 2 (spec 0259 item 2's leftover): every page sheet is read whole; a colour in any rule, or in a
    // page name's value, fails; names pass.
    const scope = scopeFiles().map((f) => relative(root, f).replace(/\\/g, "/"));
    for (const sheet of ["lobby/lobby.css", "shell/base.css", "report/report.css", "styles.css"]) {
        cases += 1;
        if (!scope.includes(`frontend/src/${sheet}`)) {
            console.error(`self-test: the page sheet ${sheet} is not read`);
            process.exit(1);
        }
    }
    const page = "frontend/src/lobby/lobby.css";
    expectFaults(page, ".pa-x {\n  color: #c9a24a;\n}\n", 1, "a hex in a page rule");
    expectFaults(page, ".pa-x {\n  background: rgba(0, 0, 0, 0.45);\n}\n", 1, "an rgba() in a page rule");
    expectFaults(page, ".pa-x {\n  border: 1px solid white;\n}\n", 1, "a colour word in a page rule");
    expectFaults(page, ":root {\n  --pa-ink: #e6e9ee;\n}\n", 1, "a page name's value a colour");
    expectFaults(
        page,
        ":root {\n  --pa-ink: var(--c-slate-92);\n}\n.pa-x {\n  color: var(--pa-ink);\n  background: rgb(var(--c-black-rgb) / 45%);\n}\n",
        0,
        "a page name holding a colour name, and names",
    );
    // The list as CSS: what colours.ts makes passes; a changed value or a missing name fails.
    const list = readFileSync(LIST, "utf8");
    const made = cssOf(list);
    for (const [text, n, what] of [
        [made, 0, "colours.css as colours.ts makes it"],
        [made.replace(/#[0-9a-f]{6}/, "#000000"), 1, "a colour changed in colours.css"],
        [made.replace(/\n {2}--c-[^\n]*/, ""), 1, "a name missing from colours.css"],
    ]) {
        cases += 1;
        if (staleCss(list, text).length !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s)`);
            process.exit(1);
        }
    }
    if (!made.includes("--c-gold-line: #d9b26a;\n  --c-gold-line-rgb: 217 178 106;")) {
        console.error("self-test: colours.css does not write a colour and its channels");
        process.exit(1);
    }
    // Spec 0262 (B-04): a page component is read; (B-05) a name nothing draws fails.
    cases += 1;
    if (!scope.includes("frontend/src/lobby/LobbyVoice.tsx")) {
        console.error("self-test: the page component LobbyVoice.tsx is not read");
        process.exit(1);
    }
    const two = 'export const COLOUR = Object.freeze({\n  gold: "#f2c46a",\n  slate7: "#11161d",\n});';
    for (const [texts, n, what] of [
        [["const c = COLOUR.gold;", ".x { color: rgb(var(--c-slate-7-rgb) / 50%); }"], 0, "names used in code and a sheet"],
        [["const c = COLOUR.gold;", ".x { color: var(--c-slate-70); }"], 1, "a name nothing draws"],
        [["const c = COLOUR.goldLine;", ".x { color: var(--c-slate-7); }"], 1, "a longer name is not a use"],
        [['import { COLOUR as C } from "./colours";\nconst c = C.gold;', "--c-slate-7"], 0, "a name read through an alias"],
        [["const K = COLOUR;\nconst c = K.gold;", "--c-slate-7"], 0, "a name read through a constant"],
    ]) {
        cases += 1;
        if (unusedNames(two, texts).length !== n) {
            console.error(`self-test: ${what}: expected ${n} unused name(s)`);
            process.exit(1);
        }
    }
    cases += scopeSelfTest();
    const live = checkRepo();
    if (live.length > 0) {
        console.error(
            `self-test: the repository itself has ${live.length} fault(s), first:`,
            live.slice(0, 5),
        );
        process.exit(1);
    }
    console.log(
        `check-colours self-test: OK (${cases} cases, repository clean)`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else if (process.argv.includes("--write-css")) {
        writeFileSync(LIST_CSS, cssOf(readFileSync(LIST, "utf8")));
        console.log(`check-colours: wrote ${relative(root, LIST_CSS)}`);
    } else {
        const faults = checkRepo();
        if (faults.length > 0) {
            for (const f of faults)
                console.error(`${f.file}:${f.line}: ${f.why}\n    ${f.text}`);
            console.error(
                `\ncheck-colours: ${faults.length} fault(s). Every colour on the game screen and in the page sheets is a name from frontend/src/battlefield/look/colours.ts (specs 0171 and 0260, AGENTS UI-010).`,
            );
            process.exit(1);
        }
        console.log(
            "check-colours: every colour on the game screen and in the page sheets is a name from colours.ts",
        );
    }
}
