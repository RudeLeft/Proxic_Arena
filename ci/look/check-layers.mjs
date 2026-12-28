// Spec 0170 (Phase 12 Standard 1, Decision 18; AGENTS UI-009) -- every layer
// number on the game screen is a name from frontend/src/battlefield/look/layers.ts.
//
// Fails the build when, under frontend/src/battlefield (the game screen's
// code and its style sheets, catalog/ included), a `z-index` or `zIndex` is a bare number,
// or names a layer that layers.ts does not have:
//
//   - a style rule's z-index must be `var(--layer-<name>)`, with
//     `calc(var(--layer-<name>) + N)` where a sibling offset is documented,
//     `var(--inside-<name>)` for order inside one piece (never a screen
//     layer), `var(--screen-over-page)` for the screen itself, or `auto`;
//   - inline `zIndex` in the code must not be a number, however it is given:
//     written out, as text, on one side of a choice, in a constant of the file
//     or by `setProperty("z-index", ...)` (it reads LAYER, LEVEL or INSIDE, or
//     a box's `z` that layout.ts made from them);
//   - a `z-index: N` inside a template string counts as a style rule.
//
// Spec 0238: the shared pieces the game draws from outside the folder are read
// too, and the page sheets' rules for the game's own pieces (game-scope.mjs).
//
// The check is static: it sees the name, not where the piece is mounted.
// The unit tests (layers.test.ts) hold the list itself monotonic and
// complete, and the real-screen measurements in the spec hold the order.
//
//   node ci/look/check-layers.mjs            over the repository
//   node ci/look/check-layers.mjs --root <dir>  over another checkout (the bite check)
//   node ci/look/check-layers.mjs --self-test   planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { gameFile, gameSheets, pageLooks, ratchet, rootOf, scopeSelfTest, sharedPieces, ts } from "./game-scope.mjs";

const root = rootOf();
const BATTLEFIELD = join(root, "frontend", "src", "battlefield");

/** The names layers.ts exports: LAYER and INSIDE keys (as CSS: kebab-case). */
export function namesOf(layersSource) {
    const block = (name) => {
        const m = new RegExp(
            `export const ${name} = Object\\.freeze\\(\\{([\\s\\S]*?)\\n\\}\\);`,
        ).exec(layersSource);
        if (!m) throw new Error(`layers.ts: no ${name} block`);
        return [...m[1].matchAll(/^\s*([a-zA-Z][a-zA-Z0-9]*):/gm)].map(
            (k) => k[1],
        );
    };
    const dash = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    return {
        layers: new Set(block("LAYER").map(dash)),
        inside: new Set(block("INSIDE").map(dash)),
    };
}

const CSS_OK =
    /^(?:auto|var\(--screen-over-page\)|var\(--layer-([a-z-]+)\)|calc\(var\(--layer-([a-z-]+)\)\s*\+\s*\d+\)|var\(--inside-([a-z0-9-]+)\))(?:\s*!important)?$/;

/** The faults in one file's text: [{ line, text, why }]. */
export function checkText(file, text, names) {
    const faults = [];
    const lines = text.split(/\r?\n/);
    const isCss = /\.css$/.test(file);
    const spaces = (m) => m.replace(/[^\n]/g, " ");
    // Comments are not rules. A sheet is read whole, so a value may sit on the next line.
    const code = isCss
        ? text.replace(/\/\*[\s\S]*?\*\//g, spaces)
        : text.replace(/^[ \t]*\/\/.*$/gm, spaces);
    const rule = isCss
        ? /(?<![\w-])z-index\s*:\s*([^;}]+?)\s*(?=[;}]|$)/g
        : /z-index[ \t]*:\s*([^;}"'`\n]+?)[ \t]*(?:;|$|["'`}])/gm;
    for (const m of code.matchAll(rule)) {
        const line = code.slice(0, m.index).split("\n").length;
        const at = { file, line, text: lines[line - 1].trim() };
        const value = m[1].replace(/\s+/g, " ").trim();
        const ok = CSS_OK.exec(value);
        if (!ok) faults.push({ ...at, why: `z-index is not a layer name: "${value}"` });
        else if ((ok[1] ?? ok[2]) && !names.layers.has(ok[1] ?? ok[2]))
            faults.push({ ...at, why: `no layer "${ok[1] ?? ok[2]}" in layers.ts` });
        else if (ok[3] && !names.inside.has(ok[3]))
            faults.push({ ...at, why: `no inside order "${ok[3]}" in layers.ts` });
    }
    if (!isCss) faults.push(...codeNumbers(file, text, lines));
    return faults;
}

/** The numbers the code gives a layer (spec 0238: read by the compiler, so a choice or a constant is seen). */
function codeNumbers(file, text, lines) {
    const faults = [];
    const kind = /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    const K = ts.SyntaxKind;
    const consts = new Map();
    const gather = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name))
            consts.set(n.name.text, n.initializer);
        ts.forEachChild(n, gather);
    };
    gather(src);
    const either = [K.QuestionQuestionToken, K.BarBarToken, K.AmpersandAmpersandToken];
    /** Is this a number someone typed? (`z + 1`, a step from a named layer, is not.) */
    const typed = (n, deep = false) => {
        if (ts.isNumericLiteral(n)) return true;
        if (ts.isStringLiteralLike(n)) return /^\s*-?\d+\s*$/.test(n.text);
        if (ts.isPrefixUnaryExpression(n)) return typed(n.operand, deep);
        if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n)) return typed(n.expression, deep);
        if (ts.isConditionalExpression(n)) return typed(n.whenTrue, deep) || typed(n.whenFalse, deep);
        if (ts.isBinaryExpression(n))
            return either.includes(n.operatorToken.kind)
                ? typed(n.left, deep) || typed(n.right, deep)
                : typed(n.left, deep) && typed(n.right, deep);
        if (ts.isCallExpression(n) && n.expression.getText(src) === "String" && n.arguments[0])
            return typed(n.arguments[0], deep);
        if (ts.isTemplateExpression(n)) return n.templateSpans.every((s) => typed(s.expression, deep));
        if (ts.isIdentifier(n) && !deep && consts.has(n.text)) return typed(consts.get(n.text), true);
        return false;
    };
    const judge = (node, value) => {
        if (!value || !typed(value)) return;
        const line = src.getLineAndCharacterOfPosition(node.getStart(src)).line;
        faults.push({
            file,
            line: line + 1,
            text: lines[line].trim(),
            why: `zIndex is a bare number: ${value.getText(src)}`,
        });
    };
    const visit = (n) => {
        if (ts.isPropertyAssignment(n) && /^["']?(?:zIndex|z-index)["']?$/.test(n.name.getText(src)))
            judge(n, n.initializer);
        if (
            ts.isBinaryExpression(n) &&
            n.operatorToken.kind === K.EqualsToken &&
            /\.zIndex$/.test(n.left.getText(src))
        )
            judge(n, n.right);
        if (
            ts.isCallExpression(n) &&
            /\.setProperty$/.test(n.expression.getText(src)) &&
            n.arguments[0]?.getText(src).replace(/["'`]/g, "") === "z-index"
        )
            judge(n, n.arguments[1]);
        ts.forEachChild(n, visit);
    };
    visit(src);
    return faults;
}

function* files(dir) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) yield* files(p);
        else if (/\.(css|tsx?)$/.test(name) && !/\.test\.tsx?$/.test(name))
            yield p;
    }
}

export function checkRepo() {
    const names = namesOf(readFileSync(gameFile(BATTLEFIELD, "layers.ts"), "utf8"));
    const faults = [];
    for (const file of files(BATTLEFIELD)) {
        faults.push(
            ...checkText(
                relative(root, file).replace(/\\/g, "/"),
                readFileSync(file, "utf8"),
                names,
            ),
        );
    }
    const src = join(root, "frontend", "src");
    for (const f of sharedPieces(src))
        faults.push(...checkText(`frontend/src/${f}`, readFileSync(join(src, f), "utf8"), names));
    const page = gameSheets(root).flatMap((s) => checkText(s.file, s.text, names));
    return [...faults, ...ratchet(page, pageLooks("layers"), (f) => f.why)];
}

function selfTest() {
    const names = namesOf(readFileSync(gameFile(BATTLEFIELD, "layers.ts"), "utf8"));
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
    expectFaults(
        "a.css",
        ".x {\n  z-index: 7;\n}\n",
        1,
        "a bare number in CSS",
    );
    expectFaults(
        "a.css",
        ".x {\n  z-index: var(--layer-nowhere);\n}\n",
        1,
        "a name not in the list",
    );
    expectFaults(
        "a.css",
        ".x {\n  z-index: calc(var(--layer-arrows) + 7);\n}\n",
        0,
        "a documented sibling offset",
    );
    expectFaults(
        "a.css",
        ".x {\n  z-index: var(--inside-mid);\n  z-index: auto;\n}\n",
        0,
        "inside order and auto",
    );
    expectFaults(
        "a.css",
        ".x {\n  z-index: var(--inside-nowhere);\n}\n",
        1,
        "an inside name not in the list",
    );
    expectFaults(
        "a.css",
        "/* z-index: 7 */\n.x {\n  z-index: var(--layer-chat) !important;\n}\n",
        0,
        "a comment and !important",
    );
    expectFaults(
        "a.tsx",
        "const s = { zIndex: 7 };\n",
        1,
        "a bare inline number",
    );
    expectFaults(
        "a.tsx",
        "el.style.zIndex = String(4601);\n",
        1,
        "a bare number written as text",
    );
    expectFaults(
        "a.tsx",
        "const s = { zIndex: LEVEL.fight, z: box.z };\nconst t = { zIndex: z + 1 };\n",
        0,
        "names and a box's z",
    );
    expectFaults(
        "a.tsx",
        "const css = `.x { z-index: 30500; }`;\n",
        1,
        "a bare number inside a template string",
    );
    expectFaults("a.tsx", "// zIndex: 7\n", 0, "a code comment");
    // Spec 0238 (deep dive 3, finding 12): each gap it found, planted.
    const css = (text, n, what) => expectFaults("a.css", text, n, what);
    const code = (text, n, what) => expectFaults("a.tsx", text, n, what);
    css(".x {\n  z-index:\n    9999;\n}\n", 1, "a number on the next line");
    css("/* a\n z-index: 7 */\n.x {\n  z-index:\n    var(--layer-chat);\n}\n", 0, "a name on the next line");
    code("const s = { zIndex: open ? 9999 : 1 };\n", 1, "a chosen number");
    code("const s = { zIndex: open ? LEVEL.fight : 1 };\n", 1, "a number on one side of a choice");
    code("const TOP = 9999;\nconst s = { zIndex: TOP };\n", 1, "a number in a constant");
    code("const TOP = LEVEL.fight;\nconst s = { zIndex: TOP };\n", 0, "a name in a constant");
    code("el.style.setProperty('z-index', '9999');\n", 1, "a number by setProperty");
    code("el.style.setProperty('z-index', String(LEVEL.fight));\n", 0, "a name by setProperty");
    code("const s = { zIndex: -1 };\nconst t = { zIndex: 10 + 3 };\n", 2, "a negative and a sum");
    cases += scopeSelfTest();
    const live = checkRepo();
    if (live.length > 0) {
        console.error("self-test: the repository itself has faults:", live);
        process.exit(1);
    }
    console.log(`check-layers self-test: OK (${cases} cases, repository clean)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const faults = checkRepo();
        if (faults.length > 0) {
            for (const f of faults)
                console.error(`${f.file}:${f.line}: ${f.why}\n    ${f.text}`);
            console.error(
                `\ncheck-layers: ${faults.length} fault(s). Every layer number on the game screen is a name from frontend/src/battlefield/look/layers.ts (spec 0170, AGENTS UI-009).`,
            );
            process.exit(1);
        }
        console.log(
            "check-layers: every z-index under frontend/src/battlefield is a layer name",
        );
    }
}
