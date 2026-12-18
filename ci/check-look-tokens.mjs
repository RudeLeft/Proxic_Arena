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
// Spec 0226 (Phase 12 Decisions 98 S2 A and 99) -- and every spacing, corner radius,
// opacity, font weight, line height and border width, each named by its value:
//
//   - a px length other than zero in a padding, margin or gap: `var(--space-8)`
//     (`--space-n3` is -3px);
//   - a px length or 50% in a border radius: `var(--radius-8)`, `var(--radius-round)`;
//   - a px length in a border or outline width (the shorthand too): `var(--border-1)`;
//   - an opacity other than 0 or 1: `var(--o-60)` (0.6);
//   - a font weight written as a number (in `font-weight` or first in a `font:`
//     shorthand): `var(--weight-700)`;
//   - a line height written as a number, px or em (in `line-height` or after the / of
//     a `font:` shorthand): `var(--lh-1-15)`, `var(--lh-14px)`.
//
// Lengths that follow the card (`calc(var(--card-h) * 0.02)`), em and % spacing, and a
// var() fallback (`var(--card-h, 120px)`, a card's height) are proportions, not values
// of the family, and stay as written. Inline style objects in the game's .tsx files are
// held to the same families (a `padding: "6px"`, `fontWeight: 700`, `borderRadius: 4`);
// the SVG drawings' own attributes are part of the pictures, as spec 0223 left them.
//
// And over the list itself: every `var(--t-|ease-|shadow-|text-shadow-|drop-|space-|
// radius-|o-|weight-|lh-|border-...)` a sheet names is in it; no two names in one
// family hold the same value (one value, one name: the duplicates were merged, and
// stay merged; an 8px gap and an 8px corner are two meanings); a time is
// `--t-<N>: <N>ms`, and each spec 0226 name says its value (`--space-8: 8px`,
// `--o-60: 0.6`); and every name is used by a sheet or a .tsx (a list of unused names
// drifts).
//
// Not counted: comments, url() pictures, quoted strings. The dev catalog's own sheet
// (catalog/) is not the game screen.
//
//   node ci/check-look-tokens.mjs              over the repository
//   node ci/check-look-tokens.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BATTLEFIELD = join(root, "frontend", "src", "battlefield");
const LIST_NAME = "look-tokens.css";

const blank = (s) => s.replace(/[^\n]/g, " ");
const FAMILY = "t|ease|shadow|text-shadow|drop|space|radius|o|weight|lh|border";
const TOKEN_REF = new RegExp(`var\\((--(?:${FAMILY})-[\\w-]+)\\)`, "g");
const KEYWORD = /^(none|inherit|initial|unset|revert|revert-layer)$/;
const SHADOW_NAME = /^var\(--(?:shadow-[\w-]+|text-shadow-[\w-]+|gs-window-shadow)\)$/;
const DROP = /drop-shadow\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g;
const TIME = /(?<![\w.-])(\d*\.?\d+)(ms|s)(?![\w-])/g;
const CURVE = /\b(?:cubic-bezier|steps)\(/g;

// Spec 0226: the families named by their value.
const SPACE_PROP =
    /^(?:padding|margin)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$|^(?:gap|row-gap|column-gap)$/;
const RADIUS_PROP = /^border(?:-(?:top|bottom)-(?:left|right)|-(?:start|end)-(?:start|end))?-radius$/;
const BORDER_PROP =
    /^(?:border|outline)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?(?:-width)?$/;
const PX = /(?<![\w.-])(-?\d*\.?\d+)px(?![\w-])/g;
/** A value with each var() fallback blanked: `var(--card-h, 120px)` is a card's height. */
const noFallbacks = (v) => v.replace(/var\((--[\w-]+),[^()]*\)/g, "var($1)");
const pxIn = (v) => [...noFallbacks(v).matchAll(PX)].filter((m) => parseFloat(m[1]) !== 0);
/** The first top-level "/" of a value (a font shorthand's line height follows it). */
function topSlash(v) {
    let depth = 0;
    for (let i = 0; i < v.length; i++) {
        if (v[i] === "(") depth++;
        else if (v[i] === ")") depth--;
        else if (v[i] === "/" && depth === 0) return i;
    }
    return -1;
}
const LENGTH_OR_NUMBER = /^\d*\.?\d+(?:px|em)?$/;

/** The spec 0226 faults in one declaration: [what]. */
export function familyFaults(prop, v) {
    const out = [];
    if (prop.startsWith("--")) return out;
    const named = (fam) => `-- name it var(--${fam}-...) from ${LIST_NAME}`;
    if (SPACE_PROP.test(prop))
        for (const m of pxIn(v)) out.push(`${m[0]} in ${prop} ${named("space")}`);
    if (RADIUS_PROP.test(prop)) {
        for (const m of pxIn(v)) out.push(`${m[0]} in ${prop} ${named("radius")}`);
        if (/(?<![\w.-])50%/.test(noFallbacks(v)))
            out.push(`50% in ${prop} -- name it var(--radius-round) from ${LIST_NAME}`);
    }
    if (BORDER_PROP.test(prop))
        for (const m of pxIn(v)) out.push(`${m[0]} in ${prop} ${named("border")}`);
    if (prop === "opacity" && /^-?\d*\.?\d+$/.test(v) && +v !== 0 && +v !== 1)
        out.push(`opacity: ${v} ${named("o")}`);
    if (prop === "font-weight" && /^\d+$/.test(v)) out.push(`font-weight: ${v} ${named("weight")}`);
    if (prop === "line-height" && LENGTH_OR_NUMBER.test(v))
        out.push(`line-height: ${v} ${named("lh")}`);
    if (prop === "font") {
        if (/^\d+\s/.test(v)) out.push(`the weight in font: ${v} ${named("weight")}`);
        const s = topSlash(v);
        const lh = s < 0 ? null : /^\s*(\S+)/.exec(v.slice(s + 1))?.[1];
        if (lh && LENGTH_OR_NUMBER.test(lh))
            out.push(`the line height in font: ${v} ${named("lh")}`);
    }
    return out;
}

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
        for (const what of familyFaults(d.prop, v)) faults.push({ line, what });
        for (const m of v.matchAll(TOKEN_REF))
            if (!tokens.has(m[1]))
                faults.push({ line, what: `${m[1]} is not in ${LIST_NAME}` });
    }
    return faults;
}

// Spec 0226: an inline style object in a game .tsx file -- the same families, in their
// React spelling. A number or a string with a length; zero, "auto", a var() and a
// calc() on the card's size pass.
const TSX_PROP = new RegExp(
    "\\b(padding(?:Top|Right|Bottom|Left|Inline|Block)?|margin(?:Top|Right|Bottom|Left|Inline|Block)?" +
        "|gap|rowGap|columnGap|border(?:(?:Top|Bottom)(?:Left|Right))?Radius" +
        "|border(?:Top|Right|Bottom|Left)?(?:Width)?|outline(?:Width)?|fontWeight|lineHeight)" +
        "\\s*:\\s*(-?\\d*\\.?\\d+(?![\\w.])|\"[^\"\\n]*\"|'[^'\\n]*'|`[^`\\n]*`)",
    "g",
);
const cssProp = (p) => p.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());

/** The faults in one .tsx file's text: [{ line, what }]. */
export function tsxFaults(text) {
    const faults = [];
    const code = text
        .replace(/\/\*[\s\S]*?\*\//g, blank)
        .replace(/(^|[^:])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length)));
    for (const m of code.matchAll(TSX_PROP)) {
        const prop = cssProp(m[1]);
        let v = m[2];
        if (/^["'`]/.test(v)) v = v.slice(1, -1).trim();
        else if (prop === "font-weight" || prop === "line-height") v = String(+v);
        else v = +v === 0 ? "0" : `${+v}px`; // React adds px to a bare number
        for (const what of familyFaults(prop, v))
            faults.push({ line: lineOf(text, m.index), what: `${m[1]}: ${m[2]} -- ${what}` });
    }
    return faults;
}

/** The faults in the list itself, given the sheets that use it. */
export function listFaults(tokens, sheets) {
    const faults = [];
    const seen = new Map();
    for (const [name, value] of tokens) {
        if (!new RegExp(`^--(?:${FAMILY})-[\\w-]+$|^--gs-window-shadow$`).test(name))
            faults.push(`${name}: not a look token name`);
        // One value, one name -- within a family (spec 0226): an 8px gap and an 8px
        // corner are two meanings. Spec 0223's five families are one family here.
        const family = /^--(space|radius|o|weight|lh|border)-/.exec(name)?.[1] ?? "0223";
        const key = family + " " + value.replace(/\s*([(),/])\s*/g, "$1");
        if (seen.has(key))
            faults.push(`${name} holds the same value as ${seen.get(key)}: use that name`);
        else seen.set(key, name);
        const says = valueOfName(name);
        if (says !== null && says !== value)
            faults.push(`${name}: a spec 0226 name says its value (${says}; it is ${value})`);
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

/** The value a spec 0226 name says (`--space-n12-5` is -12.5px), or null for another family. */
export function valueOfName(name) {
    if (name === "--radius-round") return "50%";
    const m = /^--(space|radius|o|weight|lh|border)-(n?)([\d-]+?)(px|em)?$/.exec(name);
    if (!m) return /^--(space|radius|o|weight|lh|border)-/.test(name) ? "(a number)" : null;
    const n = (m[2] ? -1 : 1) * parseFloat(m[3].replace("-", "."));
    if (m[3].split("-").length > 2 || Number.isNaN(n)) return "(a number)";
    if (m[1] === "o") return String(+(n / 100).toFixed(5));
    if (m[1] === "weight") return String(n);
    if (m[1] === "lh") return `${n}${m[4] ?? ""}`;
    return m[4] ? "(a number)" : `${n}px`;
}

/** A sheet's text with every look token put back as its value, on the same line -- for a
 * gate that reads values in rules (check-sigils: a sigil rule never reads gold or theirs). */
export function withLookTokens(text, dir = BATTLEFIELD) {
    const tokens = tokensOf(readFileSync(join(dir, LIST_NAME), "utf8"));
    return text.replace(TOKEN_REF, (m, name) => tokens.get(name) ?? m);
}

/** The game's .tsx files under the battlefield (tests and the dev pages not). */
function tsxIn(dir) {
    const out = [];
    for (const f of readdirSync(dir).sort()) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) continue; // catalog/ is the dev page
        if (/\.tsx$/.test(f) && !/\.test\.tsx$/.test(f) && !/^Dev\w*Page\.tsx$/.test(f))
            out.push({ name: f, text: readFileSync(p, "utf8") });
    }
    return out;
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
    const tsx = tsxIn(dir);
    for (const s of tsx)
        for (const f of tsxFaults(s.text))
            out.push(`frontend/src/battlefield/${s.name}:${f.line}: ${f.what}`);
    for (const f of listFaults(tokens, [...sheets.map((s) => s.text), ...tsx.map((s) => s.text)]))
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
        "  --space-8: 8px;",
        "  --space-n3: -3px;",
        "  --radius-8: 8px;",
        "  --radius-round: 50%;",
        "  --border-1: 1px;",
        "  --border-1-5: 1.5px;",
        "  --o-60: 0.6;",
        "  --weight-700: 700;",
        "  --lh-1-15: 1.15;",
        "  --lh-14px: 14px;",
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
        ".h { padding: var(--space-8) 0; margin: var(--space-n3) auto 0; gap: calc(var(--card-h) * 0.02); }",
        ".i { border-radius: var(--radius-round); border: var(--border-1) solid var(--c-gold); }",
        ".i2 { outline: var(--border-1-5) dashed var(--c-ice); }",
        ".j { border-radius: calc(var(--card-h, 120px) * 0.035) var(--radius-8); padding: 0.25em 4%; }",
        ".k { opacity: var(--o-60); font-weight: var(--weight-700); line-height: var(--lh-1-15); }",
        ".l { opacity: 0; font-weight: normal; line-height: inherit; border: 0; padding: 0px; }",
        ".m { font: var(--weight-700) calc(var(--card-h) * 0.13) / var(--lh-14px) var(--pa-card); }",
        "@keyframes k2 { 50% { opacity: var(--o-60); } to { opacity: 1; } }",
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
        // Spec 0226's families.
        [".x { padding: 6px 10px; }", "a raw padding"],
        [".x { padding: var(--space-8) 10px; }", "a name plus a raw padding"],
        [".x { margin-top: -3px; }", "a raw negative margin"],
        [".x { gap: 4px; }", "a raw gap"],
        [".x { column-gap: calc(4px + var(--space-8)); }", "a raw length in calc"],
        [".x { border-radius: 8px; }", "a raw radius"],
        [".x { border-top-left-radius: 50%; }", "a raw round corner"],
        [".x { border: 1px solid var(--c-gold); }", "a raw border width"],
        [".x { border-left-width: 2px; }", "a raw border-left-width"],
        [".x { outline: 2px solid var(--c-focus); }", "a raw outline width"],
        [".x { opacity: 0.6; }", "a raw opacity"],
        ["@keyframes q { 40% { opacity: .5; } }", "a raw opacity in keyframes"],
        [".x { font-weight: 700; }", "a raw font weight"],
        [".x { line-height: 1.2; }", "a raw line height"],
        [".x { line-height: 14px !important; }", "a raw line height in px, important"],
        [".x { font: 700 var(--pa-size-md) / var(--lh-1-15) var(--pa-card); }", "a raw weight in font"],
        [".x { font: var(--weight-700) var(--pa-size-md) / 1.15 var(--pa-card); }", "a raw line height in font"],
        [".x { padding: var(--space-9); }", "a spacing name not in the list"],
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
    badLists.push(
        [list.replace("}", "  --space-gutter: 8px;\n}"), "a spacing name that doesn't say its value"],
        [list.replace("}", "  --space-10: 12px;\n}"), "a spacing name with the wrong value"],
        [list.replace("}", "  --o-50: 0.55;\n}"), "an opacity name with the wrong value"],
        [list.replace("}", "  --lh-1-2: 1.2px;\n}"), "a line height with the wrong unit"],
        [list.replace("}", "  --border-1-5b: 1.5px;\n}"), "a second border name for one value"],
    );
    for (const [text, label] of badLists) {
        const t = tokensOf(text);
        const uses =
            clean +
            "\n.y { box-shadow: var(--shadow-twin); filter: var(--glow-x); }" +
            "\n.y2 { padding: var(--space-gutter) var(--space-10); opacity: var(--o-50); }" +
            "\n.z { line-height: var(--lh-1-2); border-width: var(--border-1-5b); }";
        expect(label, listFaults(t, [uses]).length > 0, true);
    }
    // Spec 0226: inline style objects in a .tsx.
    const cleanTsx = [
        "// a comment may say padding: 8 and fontWeight: 700",
        'const a = <text style={{ fontFamily: "var(--pa-card)", fontWeight: "var(--weight-700)" }} />;',
        'const b = <div style={{ marginBottom: `calc(var(--card-h) * ${x})`, margin: "0", padding: 0 }} />;',
        'const c = <div style={{ opacity: 0, borderRadius: "var(--radius-round)", lineHeight: "var(--lh-1-15)" }} />;',
        "const d = { gap: number, padding: px };",
    ].join("\n");
    expect("clean tsx", tsxFaults(cleanTsx).map((f) => f.what).join(" | "), "");
    const plantedTsx = [
        ['<div style={{ padding: "4px 8px" }} />', "a raw padding string"],
        ["<div style={{ gap: 6 }} />", "a bare number gap (React's px)"],
        ["<div style={{ marginTop: -3 }} />", "a bare negative margin"],
        ["<div style={{ borderRadius: 4 }} />", "a bare radius"],
        ['<div style={{ border: "1px solid red" }} />', "a raw border width"],
        ["<text style={{ fontWeight: 700 }} />", "a raw font weight"],
        ["<p style={{ lineHeight: 1.2 }} />", "a raw line height"],
    ];
    for (const [text, label] of plantedTsx) expect(label, tsxFaults(text).length > 0, true);
    if (failed) process.exit(1);
    const n = planted.length + badLists.length + plantedTsx.length;
    console.log(
        `check-look-tokens self-test: ${n} planted faults caught; the clean sheet, list and .tsx pass`,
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
            `\n${faults.length} look value(s) not named from ${LIST_NAME} (AGENTS UI-015, specs 0223 and 0226).`,
        );
        process.exit(1);
    }
    console.log(
        "check-look-tokens: every shadow, time, easing curve, spacing, corner radius, opacity, font weight," +
            ` line height and border width in the battlefield sheets and inline styles is named from ${LIST_NAME}`,
    );
}
