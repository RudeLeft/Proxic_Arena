// Spec 0223 (Phase 12 Decision 95, S8 B; AGENTS UI-015) -- every shadow, time and
// easing curve in the battlefield's style sheets is a name from ONE list,
// frontend/src/battlefield/look-tokens.css.
//
// Fails the build when a battlefield sheet (frontend/src/battlefield/*.css) writes
// one itself instead of naming it:
//
//   - a `box-shadow` or `text-shadow` that is not `none` (or a CSS-wide keyword)
//     or one `var(--shadow-...)`, `var(--text-shadow-...)`, `var(--gs-window-shadow)`;
//   - a `drop-shadow(...)` anywhere in a value (a filter names `var(--drop-...)`);
//   - a time other than zero (`150ms`, `0.15s`): it is `var(--t-150)`;
//   - an easing curve (`cubic-bezier(...)`, `steps(...)`): it is `var(--ease-...)`.
//     The keywords (ease, ease-in, ease-out, ease-in-out, linear) are names already.
//
// One exception: a shadow that reads a variable set on the element itself (the
// card's height `--card-h`, a pointer or merge colour) stays in its rule -- a token
// on :root is worked out at the root, where that variable does not exist.
//
// And over the list itself: every `var(--t-|ease-|shadow-|text-shadow-|drop-...)` a
// sheet names is in it; no two names hold the same value (one value, one name: the
// duplicates were merged, and stay merged); a time is `--t-<N>: <N>ms`; and every
// name is used by a sheet (a list of unused names drifts).
//
// Not counted: comments, url() pictures, quoted strings. The dev catalog's own sheet
// (catalog/) is not the game screen.
//
//   node ci/check-look-tokens.mjs              over the repository
//   node ci/check-look-tokens.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BATTLEFIELD = join(root, "frontend", "src", "battlefield");
const LIST_NAME = "look-tokens.css";

const blank = (s) => s.replace(/[^\n]/g, " ");
const TOKEN_REF = /var\((--(?:t|ease|shadow|text-shadow|drop)-[\w-]+)\)/g;
const KEYWORD = /^(none|inherit|initial|unset|revert|revert-layer)$/;
const SHADOW_NAME = /^var\(--(?:shadow-[\w-]+|text-shadow-[\w-]+|gs-window-shadow)\)$/;
const DROP = /drop-shadow\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;
const TIME = /(?<![\w.-])(\d*\.?\d+)(ms|s)(?![\w-])/g;
const CURVE = /\b(?:cubic-bezier|steps)\(/g;

/** A sheet's text with comments, url() pictures and quoted strings blanked (offsets kept). */
export function values(text) {
    let t = text.replace(/\/\*[\s\S]*?\*\//g, blank);
    t = t.replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, blank);
    return t.replace(/"[^"\n]*"|'[^'\n]*'/g, blank);
}

/** The declarations: [{ prop, value, at }]. */
export function declarations(text) {
    const t = values(text);
    const out = [];
    const re = /(^|[{;])(\s*)(--[\w-]+|[a-zA-Z-]+)(\s*:)([^;{}]*)(?=[;}])/g;
    for (const m of t.matchAll(re)) {
        const at = m.index + m[1].length + m[2].length;
        const value = m[5]
            .replace(/\s*!important\s*$/, "")
            .replace(/\s+/g, " ")
            .trim();
        out.push({ prop: m[3], value, at });
    }
    return out;
}

/** The list: Map name -> value (whitespace as one space). */
export function tokensOf(text) {
    const out = new Map();
    for (const d of declarations(text))
        if (d.prop.startsWith("--")) out.set(d.prop, d.value);
    return out;
}

/** Does a value read a variable set on the element (not a colour, not a token)? */
const readsElementVar = (value, tokens) =>
    [...value.matchAll(/var\((--[\w-]+)/g)].some(
        (m) => !m[1].startsWith("--c-") && !tokens.has(m[1]),
    );

const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** The faults in one sheet: [{ line, what }]. */
export function sheetFaults(text, tokens) {
    const faults = [];
    for (const d of declarations(text)) {
        const line = lineOf(text, d.at);
        const v = d.value;
        if (d.prop === "box-shadow" || d.prop === "text-shadow") {
            if (!KEYWORD.test(v) && !SHADOW_NAME.test(v) && !readsElementVar(v, tokens))
                faults.push({
                    line,
                    what: `${d.prop}: ${v} -- name it from ${LIST_NAME}`,
                });
        }
        for (const m of v.matchAll(DROP))
            if (!readsElementVar(m[0], tokens))
                faults.push({
                    line,
                    what: `${m[0]} -- name it var(--drop-...) from ${LIST_NAME}`,
                });
        for (const m of v.matchAll(TIME))
            if (parseFloat(m[1]) !== 0)
                faults.push({
                    line,
                    what: `${m[0]} in ${d.prop} -- name it var(--t-...) from ${LIST_NAME}`,
                });
        for (const m of v.matchAll(CURVE))
            faults.push({
                line,
                what: `${v.slice(m.index, v.indexOf(")", m.index) + 1)} -- name it var(--ease-...) from ${LIST_NAME}`,
            });
        for (const m of v.matchAll(TOKEN_REF))
            if (!tokens.has(m[1]))
                faults.push({ line, what: `${m[1]} is not in ${LIST_NAME}` });
    }
    return faults;
}

/** The faults in the list itself, given the sheets that use it. */
export function listFaults(tokens, sheets) {
    const faults = [];
    const seen = new Map();
    for (const [name, value] of tokens) {
        if (!/^--(?:t|ease|shadow|text-shadow|drop)-[\w-]+$|^--gs-window-shadow$/.test(name))
            faults.push(`${name}: not a look token name`);
        const key = value.replace(/\s*([(),/])\s*/g, "$1");
        if (seen.has(key))
            faults.push(`${name} holds the same value as ${seen.get(key)}: use that name`);
        else seen.set(key, name);
        const t = /^--t-(\d+)$/.exec(name);
        if (name.startsWith("--t-") && (!t || value !== `${t[1]}ms`))
            faults.push(`${name}: a time is --t-<N>: <N>ms (it is ${value})`);
        if (name.startsWith("--t-") && t && Number(t[1]) === 0)
            faults.push(`${name}: zero is written as 0ms, not named`);
    }
    const all = sheets.join("\n");
    for (const name of tokens.keys())
        if (!all.includes(`var(${name})`) && !all.includes(`var(${name},`))
            faults.push(`${name} is not used by any battlefield sheet: remove it`);
    return faults;
}

/** A sheet's text with every look token put back as its value, on the same line -- for a
 * gate that reads values in rules (check-sigils: a sigil rule never reads gold or theirs). */
export function withLookTokens(text, dir = BATTLEFIELD) {
    const tokens = tokensOf(readFileSync(join(dir, LIST_NAME), "utf8"));
    return text.replace(TOKEN_REF, (m, name) => tokens.get(name) ?? m);
}

function sheetsIn(dir) {
    return readdirSync(dir)
        .filter((f) => f.endsWith(".css") && f !== LIST_NAME)
        .sort()
        .map((f) => ({ name: f, text: readFileSync(join(dir, f), "utf8") }));
}

export function check(dir = BATTLEFIELD) {
    const tokens = tokensOf(readFileSync(join(dir, LIST_NAME), "utf8"));
    const sheets = sheetsIn(dir);
    const out = [];
    for (const s of sheets)
        for (const f of sheetFaults(s.text, tokens))
            out.push(`frontend/src/battlefield/${s.name}:${f.line}: ${f.what}`);
    for (const f of listFaults(
        tokens,
        sheets.map((s) => s.text),
    ))
        out.push(`frontend/src/battlefield/${LIST_NAME}: ${f}`);
    return out;
}

function selfTest() {
    const list = [
        ":root {",
        "  --t-150: 150ms;",
        "  --ease-settle: cubic-bezier(0.2, 0.7, 0.2, 1);",
        "  --shadow-badge: 0 1px 3px rgb(var(--c-black-rgb) / 66.7%);",
        "  --text-shadow-zone-n: 0 1px 3px var(--c-black);",
        "  --drop-gem: drop-shadow(0 2px 4px rgb(var(--c-black-rgb) / 60%));",
        "  --gs-window-shadow: 0 16px 44px rgb(var(--c-black-rgb) / 70%);",
        "}",
    ].join("\n");
    const tokens = tokensOf(list);
    const clean = [
        "/* a comment may say 150ms and cubic-bezier(0, 0, 1, 1) */",
        ".a {",
        "  transition: opacity var(--t-150) var(--ease-settle), transform 0ms;",
        "  animation: spin calc(var(--t-150) * var(--pa-pace, 1)) linear var(--fx-delay, 0ms) infinite;",
        "  box-shadow: var(--shadow-badge);",
        "  filter: var(--drop-gem) brightness(1.1);",
        "}",
        ".b { text-shadow: var(--text-shadow-zone-n); box-shadow: none; }",
        ".c { box-shadow: var(--gs-window-shadow); }",
        ".d { box-shadow: 0 calc(var(--card-h) * 0.02) calc(var(--card-h) * 0.06) rgb(var(--c-black-rgb) / 45%); }",
        ".e { filter: drop-shadow(0 0 calc(var(--tp-h) * 0.039) var(--pointer)); }",
        '.f { background: url("data:image/svg+xml;utf8,<svg dur=\'2s\'/>"); content: "1s"; }',
        ".g { box-shadow: none !important; transition: none; }",
    ].join("\n");
    let failed = 0;
    const expect = (label, got, want) => {
        if (got !== want) {
            console.error(`self-test FAILED: ${label}: got ${got}, want ${want}`);
            failed++;
        }
    };
    const cleanFaults = sheetFaults(clean, tokens);
    expect("clean sheet", cleanFaults.map((f) => f.what).join(" | "), "");
    expect(
        "clean list",
        listFaults(tokens, [clean]).join(" | "),
        "",
    );
    const planted = [
        [".x { transition: opacity 150ms; }", "a raw time"],
        [".x { transition: opacity 0.15s; }", "a raw time in seconds"],
        [".x { animation-delay: calc(var(--fx-delay, 0ms) + 220ms); }", "a raw delay in calc"],
        [".x { transition: opacity var(--t-150) cubic-bezier(0.2, 0.7, 0.2, 1); }", "a raw curve"],
        [".x { animation: a var(--t-150) steps(1, end); }", "a raw steps()"],
        [".x { box-shadow: 0 1px 3px rgb(var(--c-black-rgb) / 66.7%); }", "a raw shadow"],
        [".x {\n  box-shadow:\n    0 0 0 2px var(--c-gold),\n    0 0 8px var(--c-gold);\n}", "a raw shadow over lines"],
        [".x { text-shadow: 0 1px 2px var(--c-black); }", "a raw text shadow"],
        [".x { filter: drop-shadow(0 0 4px var(--c-gold)); }", "a raw drop shadow"],
        [".x { box-shadow: var(--shadow-badge), 0 0 4px var(--c-gold); }", "a name plus a raw layer"],
        [".x { box-shadow: var(--shadow-nobody); }", "a name not in the list"],
        [".x { transition: opacity var(--t-151); }", "a time not in the list"],
        ["@keyframes k { 50% { box-shadow: 0 0 6px var(--c-ice); } }", "a raw shadow in keyframes"],
        [".x { box-shadow: 0 0 6px var(--c-ice) !important; }", "a raw shadow, important"],
    ];
    for (const [text, label] of planted)
        expect(label, sheetFaults(text, tokens).length > 0, true);
    const badLists = [
        [list.replace("}", "  --t-200: 0.2s;\n}"), "a time spelled in seconds"],
        [list.replace("}", "  --shadow-twin: 0 1px 3px rgb(var(--c-black-rgb) / 66.7%);\n}"), "a duplicate value"],
        [list.replace("}", "  --shadow-twin: 0 1px 3px rgb( var(--c-black-rgb) / 66.7% );\n}"), "a duplicate spelled apart"],
        [list.replace("}", "  --t-300: 300ms;\n}"), "an unused name"],
        [list.replace("}", "  --glow-x: 0 0 1px var(--c-gold);\n}"), "a name outside the families"],
    ];
    for (const [text, label] of badLists) {
        const t = tokensOf(text);
        const uses = clean + "\n.y { box-shadow: var(--shadow-twin); filter: var(--glow-x); }";
        expect(label, listFaults(t, [uses]).length > 0, true);
    }
    if (failed) process.exit(1);
    console.log(
        `check-look-tokens self-test: ${planted.length + badLists.length} planted faults caught; the clean sheet and list pass`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else runRepo();
}

function runRepo() {
    const faults = check();
    if (faults.length) {
        for (const f of faults) console.error(f);
        console.error(
            `\n${faults.length} look value(s) not named from ${LIST_NAME} (AGENTS UI-015, spec 0223).`,
        );
        process.exit(1);
    }
    console.log(
        `check-look-tokens: every shadow, time and easing curve in the battlefield sheets is named from ${LIST_NAME}`,
    );
}
