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
// Spec 0235 (Phase 12 Decision 99) -- and every time, easing curve, shadow, opacity and
// distance the battlefield's CODE hands the browser (`.animate()` keyframes and options,
// inline styles, the motion tables) is a name from the same list, read through its
// TypeScript mirror `lookValues.ts`, which this gate WRITES (`--write-mirror`) and reads
// back on every run. The rules, the exceptions and the bite check (`--dir <old tree>`)
// are with the code pass below.
//
// Spec 0238 -- the page sheets' rules for the game's chat and the Belt mark are read
// too (game-scope.mjs): what they write today is counted in page-looks.json, a new value
// fails. An opacity may be a percentage (`opacity: 60%`). Not a family, so not read: a
// place (top, left, translate), a letter spacing, an outline's offset; an unpaced
// movement in a sheet (motion.test.ts holds the code's).
//
// Spec 0259 item 2 and its leftover, built in spec 0260 part 2 (Decision 125) -- the page sheets (shell/*.css,
// report.css, styles.css) are read whole for two families, gated, no longer counted: every
// corner radius (`pageCornerFaults`) and every spacing (`pageSpacingFaults`) is a name from
// the list, and a name only a page sheet uses is used.
//
// Not counted: comments, url() pictures, quoted strings. The dev catalog's own sheet
// (catalog/) is not the game screen.
//
//   node ci/check-look-tokens.mjs              over the repository
//   node ci/check-look-tokens.mjs --root <dir> over another checkout
//   node ci/check-look-tokens.mjs --dir <battlefield folder>  over another tree (the bite check;
//                                              the page sheets are not read)
//   node ci/check-look-tokens.mjs --write-mirror  write lookValues.ts again from look-tokens.css
//   node ci/check-look-tokens.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gameSheets, pageLooks, ratchet, rootOf, scopeSelfTest } from "./game-scope.mjs";

const root = rootOf();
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
    if (
        prop === "opacity" &&
        /^-?\d*\.?\d+%?$/.test(v) &&
        ![0, 1].includes(parseFloat(v) / (v.endsWith("%") ? 100 : 1))
    )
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
export function listFaults(tokens, sheets, codeTexts = []) {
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
    // Spec 0235: a name the game's code reads through the mirror (`T[450]`, `EASE.glide`) is used.
    const code = codeTexts.join("\n");
    for (const name of tokens.keys())
        if (
            !all.includes(`var(${name})`) &&
            !all.includes(`var(${name},`) &&
            !mirrorUses(name).some((re) => re.test(code))
        )
            faults.push(`${name} is not used by any battlefield sheet or code: remove it`);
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
    return codeIn(dir).filter((f) => f.name.endsWith(".tsx"));
}

/** Spec 0235: the game's .ts and .tsx files under the battlefield -- not the tests, the dev
 * pages (Dev*Page.tsx, catalog/), the type declarations, the mirror itself (lookValues.ts) or
 * the tests' sheet reader (lookTokens.ts). */
function codeIn(dir) {
    const out = [];
    for (const f of readdirSync(dir).sort()) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) continue; // catalog/ is the dev page
        if (
            /\.tsx?$/.test(f) &&
            !/\.test\.tsx?$|\.d\.ts$/.test(f) &&
            !/^Dev\w*Page\.tsx$/.test(f) &&
            f !== MIRROR_NAME &&
            f !== "lookTokens.ts"
        )
            out.push({ name: f, text: readFileSync(p, "utf8") });
    }
    return out;
}

// ---- Spec 0235 (Phase 12 Decision 99): the looks written in the code -------------------
//
// The list's TypeScript mirror, frontend/src/battlefield/lookValues.ts, is WRITTEN from
// look-tokens.css by this script (`--write-mirror`) and checked against it on every run, so
// the two never drift: T (times, ms), EASE (curves), SHADOW, TEXT_SHADOW, DROP (a sheet's
// `var(--c-gold)` is `${COLOUR.gold}`, `rgb(var(--c-gold-rgb) / 40%)` is
// `${tint(COLOUR.gold, 0.4)}` -- the exact strings the code handed the browser before), O
// (opacity) and SPACE (px, for a distance). The game's code reads those names; the TS pass
// below fails a value it types itself:
//
//   - a time: a number in `paced(...)`; `duration:` / `delay:` / `endDelay:` / `offset:` given
//     a number of 10 or more not after a * or / (`span + 200`, `200 / total`); a
//     `const ..._MS = <number>` -- a limit or an estimate, which no one sees move, says so on
//     its line (`// not paced: a limit` / `an estimate`); and a time inside a string;
//   - an easing curve in a string (`cubic-bezier(...)`, `steps(...)`) or a
//     `cubicBezier(<numbers>)` (code that samples a curve reads `curveOf(EASE.glide)`);
//   - an opacity other than 0 or 1 (`opacity: 0.4`, `el.style.opacity = "0.4"`);
//   - a shadow (a `boxShadow:` / `textShadow:` value, a string shaped like a shadow list, a
//     `drop-shadow(...)`) with a layer that types a px length other than zero;
//   - a distance: a `translate(...)` that types a px length other than zero.
//
// Colours are spec 0171's COLOUR names, held by ci/check-colours.mjs (UI-010) in the same
// files. Left as written, by the rules themselves (spec 0235 lists them): a value worked out
// at run time (`${dx}px`, `0.8 * Math.sin(...)`, a time times a share); a shadow layer whose
// colour or size is worked out at run time (a mana ball's or a counter's colour, a glow that
// follows the card) -- as a sheet's shadow that reads the element's own variables stays in
// its rule; 0 and 1; the keywords (`linear`, `ease-out`, `none`, `transparent`); a zero-size
// shadow (a glow's "off" end); a see-through colour's alpha (`tint(COLOUR.gold, 0.4)`, as a
// sheet writes `rgb(var(--c-gold-rgb) / 40%)`); % and em lengths; filter amounts
// (`brightness(1.3)`, which the sheets write too); a JSX attribute's string (an SVG
// drawing's `dur="1.6s"`, `opacity=".45"`, as spec 0226 left SVG presentation attributes);
// and timers that decide when the game changes what it shows (setTimeout, useSettled).

const MIRROR_NAME = "lookValues.ts";
/** The mirror's families: CSS prefix -> [TS object, how its key is written]. */
const MIRROR_FAMILIES = [
    ["t", "T", "number"],
    ["ease", "EASE", "camel"],
    ["shadow", "SHADOW", "camel"],
    ["text-shadow", "TEXT_SHADOW", "camel"],
    ["drop", "DROP", "camel"],
    ["o", "O", "number"],
    ["space", "SPACE", "number"],
];
const camel = (s) => s.replace(/-([a-z0-9])/g, (_m, c) => c.toUpperCase());
/** colours.ts's CSS name for a COLOUR key, as colours.css writes it (check-colours.mjs). */
const colourCssName = (name) =>
    name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/(\d+)/g, "-$1");

/** A token's family and its key in the mirror, or null (not mirrored). */
function mirrorKey(name) {
    for (const [prefix, object, how] of MIRROR_FAMILIES) {
        // text-shadow before shadow: "--text-shadow-x" is not "--t-ext..." (t takes digits only).
        const m = new RegExp(`^--${prefix}-(.+)$`).exec(name);
        if (!m) continue;
        if (prefix === "t" && !/^\d+$/.test(m[1])) continue;
        return { object, key: how === "camel" ? camel(m[1]) : m[1] };
    }
    return null;
}

/** How code reads a name through the mirror: `T[450]`, `EASE.glide`, `SPACE["n2-5"]`. */
function mirrorUses(name) {
    const k = mirrorKey(name);
    if (!k) return [];
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
    const out = [new RegExp(`\\b${k.object}\\[["']${esc(k.key)}["']\\]`)];
    if (/^\d+$/.test(k.key)) out.push(new RegExp(`\\b${k.object}\\[${k.key}\\]`));
    if (/^[A-Za-z_$][\w$]*$/.test(k.key)) out.push(new RegExp(`\\b${k.object}\\.${k.key}\\b`));
    return out;
}

/** COLOUR's keys by their CSS name, read from colours.ts. */
export function colourKeys(coloursSource) {
    const m = /export const COLOUR = Object\.freeze\(\{([\s\S]*?)\n\}\);/.exec(coloursSource);
    const out = new Map();
    for (const k of (m?.[1] ?? "").matchAll(/^\s*(\w+):\s*"#/gm)) out.set(colourCssName(k[1]), k[1]);
    return out;
}

/** A token's value as the code writes it: a number, a quoted string or a template. */
export function mirrorValue(name, value, colours) {
    const k = mirrorKey(name);
    if (k.object === "T") return String(parseFloat(value));
    if (k.object === "O") return String(+value);
    if (k.object === "SPACE") return String(parseFloat(value));
    if (k.object === "EASE") return JSON.stringify(value);
    let ok = true;
    const ts = value
        .replace(/rgb\(var\(--c-([\w-]+)-rgb\)\s*\/\s*([\d.]+)%\)/g, (_m, c, p) => {
            if (!colours.has(c)) ok = false;
            return `\${tint(COLOUR.${colours.get(c)}, ${+(p / 100).toFixed(5)})}`;
        })
        .replace(/var\(--c-([\w-]+)\)/g, (_m, c) => {
            if (!colours.has(c)) ok = false;
            return `\${COLOUR.${colours.get(c)}}`;
        });
    if (!ok || /var\(|`/.test(ts)) return null; // reads a variable the code doesn't have
    return "`" + ts + "`";
}

/** The mirror's entries from the list: Map object -> [[key, value as code]]. */
export function mirrorEntries(tokens, colours) {
    const out = new Map(MIRROR_FAMILIES.map(([, o]) => [o, []]));
    for (const [name, value] of tokens) {
        const k = mirrorKey(name);
        if (!k) continue;
        const v = mirrorValue(name, value, colours);
        if (v !== null) out.get(k.object).push([k.key, v, name]);
    }
    return out;
}

const keyText = (k) => (/^(?:[A-Za-z_$][\w$]*|\d+)$/.test(k) ? k : JSON.stringify(k));

/** lookValues.ts, written from the list. */
export function mirrorText(tokens, colours) {
    const entries = mirrorEntries(tokens, colours);
    const about = {
        T: "Times (ms): `--t-<N>`. A movement is `paced(T[450])`, as a sheet writes `calc(var(--t-450) * var(--pa-pace, 1))`.",
        EASE: "Easing curves: `--ease-<name>`. Code that samples a curve itself reads `curveOf(EASE.glide)` (motion.ts).",
        SHADOW: "Box shadows: `--shadow-<name>`.",
        TEXT_SHADOW: "Text shadows: `--text-shadow-<name>`.",
        DROP: "Drop shadows, for a filter list: `--drop-<name>`.",
        O: "Opacity levels: `--o-<N>` is N hundredths (0 and 1 are written as they are).",
        SPACE: "Spacing and distances (px): `--space-<N>`, `--space-n<N>` negative, a dash for a decimal point.",
    };
    const blocks = [];
    for (const [, object] of MIRROR_FAMILIES) {
        const lines = entries.get(object).map(([k, v]) => `  ${keyText(k)}: ${v},`);
        blocks.push(`/** ${about[object]} */\nexport const ${object} = list({\n${lines.join("\n")}\n});`);
    }
    return [
        "// Spec 0235 (Phase 12 Decision 99; AGENTS UI-015) -- the look list's TypeScript mirror.",
        "//",
        "// WRITTEN by `node ci/check-look-tokens.mjs --write-mirror` from look-tokens.css, the one",
        "// list: never edit it by hand. A new value is added to look-tokens.css, then this file is",
        "// written again; the gate fails when the two differ. The game's code names every time,",
        "// easing curve, shadow, opacity and distance it hands the browser from here (`T[450]`,",
        "// `EASE.glide`, `SHADOW.badge`, `O[60]`, `SPACE.n5`), so its keyframes and options say",
        "// exactly what the sheets' names say. Colours are COLOUR's names (colours.ts).",
        'import { COLOUR, tint } from "./colours";',
        "",
        "/** A frozen list; its values typed as their kind (a number, a string), not each literal. */",
        "const list = <K extends string | number, V>(entries: Record<K, V>): Readonly<Record<K, V>> =>",
        "  Object.freeze(entries);",
        "",
        blocks.join("\n\n"),
        "",
    ].join("\n");
}

/** The entries a written mirror holds, read back (prettier may wrap it): Map object -> Map key -> value. */
export function mirrorRead(text) {
    const out = new Map();
    for (const b of text.matchAll(/export const (\w+) = list\(\{([\s\S]*?)\n\}\);/g)) {
        const m = new Map();
        for (const e of b[2].matchAll(/(?:^|\n)\s*("[^"]+"|[\w$]+):\s*(-?[\d.]+|"[^"]*"|`[^`]*`),/g))
            m.set(e[1].replace(/^"|"$/g, ""), e[2].replace(/\s+/g, " "));
        out.set(b[1], m);
    }
    return out;
}

/** The mirror's faults: an entry missing, extra or not the list's value. */
export function mirrorFaults(text, tokens, colours) {
    const want = mirrorEntries(tokens, colours);
    const have = mirrorRead(text);
    const faults = [];
    for (const [object, entries] of want) {
        const got = have.get(object) ?? new Map();
        for (const [k, v, name] of entries) {
            if (!got.has(k)) faults.push(`${object}[${k}] is missing (${name})`);
            else if (got.get(k) !== v.replace(/\s+/g, " "))
                faults.push(`${object}[${k}] is ${got.get(k)}, the list says ${v} (${name})`);
        }
        for (const k of got.keys())
            if (!entries.some(([key]) => key === k)) faults.push(`${object}[${k}] is not in ${LIST_NAME}`);
    }
    if (faults.length) faults.push(`write it again: node ci/check-look-tokens.mjs --write-mirror`);
    return faults;
}

/** A name the code reads through the mirror that the list doesn't have (`T[451]`). */
export function mirrorRefFaults(text, tokens, colours) {
    const want = mirrorEntries(tokens, colours);
    const { code } = scanCode(text);
    const faults = [];
    const re = /\b(T|O|SPACE)\[\s*(?:"([^"]+)"|(\d+))\s*\]|\b(EASE|SHADOW|TEXT_SHADOW|DROP)\.([\w$]+)/g;
    for (const m of code.matchAll(re)) {
        const object = m[1] ?? m[4];
        const key = m[2] ?? m[3] ?? m[5];
        if (!want.get(object).some(([k]) => k === key))
            faults.push({ line: lineOf(text, m.index), what: `${m[0]} is not in ${LIST_NAME}: add it there first` });
    }
    return faults;
}

/** A .ts/.tsx text: `code` with comments blanked (strings kept, offsets kept) and every
 * string and template literal: { start, end, body, exprs } -- the body with each `${...}`
 * written "§", and the expressions' source in order. */
export function scanCode(text) {
    const chars = text.split("");
    const strings = [];
    const blankRange = (a, b) => {
        for (let k = a; k < b; k++) if (chars[k] !== "\n") chars[k] = " ";
    };
    let i = 0;
    let prev = "";
    const quoted = (q) => {
        let j = i + 1;
        let body = "";
        while (j < text.length && text[j] !== q) {
            if (text[j] === "\n") {
                // Not a string: an apostrophe in a JSX text ("Don't").
                prev = q;
                i += 1;
                return;
            }
            if (text[j] === "\\") {
                body += text[j] + (text[j + 1] ?? "");
                j += 2;
                continue;
            }
            body += text[j];
            j += 1;
        }
        strings.push({ start: i, end: j + 1, body, exprs: [] });
        i = j + 1;
        prev = q;
    };
    const template = () => {
        const start = i;
        const exprs = [];
        i += 1;
        let body = "";
        while (i < text.length && text[i] !== "`") {
            if (text[i] === "\\") {
                body += text[i] + (text[i + 1] ?? "");
                i += 2;
                continue;
            }
            if (text[i] === "$" && text[i + 1] === "{") {
                body += "§";
                i += 2;
                const from = i;
                code(true);
                exprs.push(text.slice(from, i - 1).trim());
                continue;
            }
            body += text[i];
            i += 1;
        }
        i += 1;
        strings.push({ start, end: i, body, exprs });
        prev = "`";
    };
    const regex = () => {
        let j = i + 1;
        let inClass = false;
        while (j < text.length) {
            const c = text[j];
            if (c === "\n") {
                i += 1; // not a regex after all
                prev = "/";
                return;
            }
            if (c === "\\") {
                j += 2;
                continue;
            }
            if (c === "[") inClass = true;
            else if (c === "]") inClass = false;
            else if (c === "/" && !inClass) break;
            j += 1;
        }
        j += 1;
        while (j < text.length && /\w/.test(text[j])) j += 1;
        i = j;
        prev = "/";
    };
    function code(stopAtBrace) {
        let depth = 0;
        while (i < text.length) {
            const c = text[i];
            if (c === "/" && text[i + 1] === "/") {
                const e = text.indexOf("\n", i);
                const stop = e < 0 ? text.length : e;
                blankRange(i, stop);
                i = stop;
                continue;
            }
            if (c === "/" && text[i + 1] === "*") {
                const e = text.indexOf("*/", i + 2);
                const stop = e < 0 ? text.length : e + 2;
                blankRange(i, stop);
                i = stop;
                continue;
            }
            if (c === '"' || c === "'") {
                quoted(c);
                continue;
            }
            if (c === "`") {
                template();
                continue;
            }
            if (c === "/" && text[i + 1] !== ">" && /^$|[(,=:[!&|?{;]$/.test(prev)) {
                regex();
                continue;
            }
            if (c === "{") depth += 1;
            if (c === "}") {
                if (stopAtBrace && depth === 0) {
                    i += 1;
                    return;
                }
                depth -= 1;
            }
            if (!/\s/.test(c)) prev = c;
            i += 1;
        }
    }
    code(false);
    return { code: chars.join(""), strings };
}

const TS_NUM = String.raw`(?:\d[\d_]*(?:\.\d+)?|\.\d+)`;
const tsNum = (s) => Number(s.replace(/_/g, ""));
const MIRRORED = /\b(?:T|O|SPACE)\[[^\]]*\]|\b(?:T|O|SPACE|EASE|SHADOW|TEXT_SHADOW|DROP)\.[\w$]+/g;
/** The px lengths other than zero typed in a piece of a string (`§px` is worked out). */
const typedPx = (s) =>
    [...s.matchAll(/(?<![\w.§-])-?(\d*\.?\d+)px(?![\w-])/g)].filter((m) => parseFloat(m[1]) !== 0);
const SHADOW_SHAPE =
    /^\s*(?:inset\s+)?(?:-?(?:\d*\.?\d+(?:px)?|§(?:px)?)\s+){2,}-?(?:\d*\.?\d+px|§px)/;
const LIMIT = /not paced: (?:a limit|an estimate)/;
/** An expression in a template that is a name from a list (a colour, a look). */
const NAMED_EXPR =
    /^(?:COLOUR\.\w+|tint\(COLOUR\.\w+,\s*[\d.]+\)|(?:SHADOW|TEXT_SHADOW|DROP)\.\w+|(?:SPACE|O|T)(?:\.\w+|\[[^\]]+\]))$/;

/** Split a template body at its top-level commas, each piece with its expressions. */
function layersOf(body, exprs) {
    const out = [];
    let depth = 0;
    let from = 0;
    let n = 0;
    let first = 0;
    for (let k = 0; k <= body.length; k++) {
        const c = body[k];
        if (c === "(") depth += 1;
        else if (c === ")") depth -= 1;
        else if (c === "§") n += 1;
        if (k === body.length || (c === "," && depth === 0)) {
            out.push({ text: body.slice(from, k), exprs: exprs.slice(first, n) });
            from = k + 1;
            first = n;
        }
    }
    return out;
}
/** A piece that reads a value worked out at run time (not a name from a list). */
const worksOut = (piece) => piece.exprs.some((e) => !NAMED_EXPR.test(e));

/** The balanced argument text after an opening "(" at `at`. */
function argsAt(code, at) {
    let depth = 0;
    for (let k = at; k < code.length; k++) {
        if (code[k] === "(") depth += 1;
        else if (code[k] === ")" && --depth === 0) return code.slice(at + 1, k);
    }
    return code.slice(at + 1);
}
/** A property's value expression: up to its top-level "," or "}". */
function valueAt(code, at) {
    let depth = 0;
    for (let k = at; k < code.length; k++) {
        const c = code[k];
        if ("([{".includes(c)) depth += 1;
        else if (")]}".includes(c)) {
            if (depth === 0) return code.slice(at, k);
            depth -= 1;
        } else if (c === "," && depth === 0) return code.slice(at, k);
    }
    return code.slice(at);
}
/** A whole number of 10 or more typed in an expression, not after a * or / (a share). */
const TYPED_TIME = /(?<![\w.$])(?<![*/]\s*)(\d[\d_]{1,}(?:\.\d+)?)(?![\w.])/;

/** The spec 0235 faults in one code file's text: [{ line, what }]. */
export function tsFaults(text) {
    const { code, strings } = scanCode(text);
    const lines = text.split("\n");
    const faults = [];
    const add = (at, what) => faults.push({ line: lineOf(text, at), what });
    const FROM = `from ${MIRROR_NAME}`;
    // Times.
    for (const m of code.matchAll(/\bpaced\(/g)) {
        const args = argsAt(code, m.index + 5).replace(MIRRORED, "");
        const n = /(?<![\w.$])(\d[\d_]*(?:\.\d+)?)/.exec(args);
        if (n && tsNum(n[1]) > 1) add(m.index, `paced(${n[1]}) -- name the time: paced(T[${tsNum(n[1])}]) ${FROM}`);
    }
    for (const m of code.matchAll(/\b(duration|delay|endDelay|offset)\s*:(?!:)/g)) {
        const v = valueAt(code, m.index + m[0].length);
        if (/^\s*number\b/.test(v)) continue; // a type
        const bare = new RegExp(String.raw`^\s*(${TS_NUM})\s*$`).exec(v);
        if (m[1] !== "offset" && bare) {
            if (tsNum(bare[1]) > 1) add(m.index, `${m[1]}: ${bare[1]} -- name the time: T[${tsNum(bare[1])}] ${FROM}`);
            continue;
        }
        const n = TYPED_TIME.exec(v.replace(MIRRORED, ""));
        if (n && !/["'`]/.test(v)) add(m.index, `${m[1]}: ${v.trim()} -- a time typed in it: name it T[${tsNum(n[1])}] ${FROM}`);
    }
    for (const m of code.matchAll(
        new RegExp(String.raw`\b(?:const|let)\s+(\w+(?:_MS|Ms))\s*(?::\s*number\s*)?=\s*(${TS_NUM})\s*;`, "g"),
    )) {
        const line = lines[lineOf(text, m.index) - 1] ?? "";
        if (tsNum(m[2]) > 1 && !LIMIT.test(line))
            add(m.index, `${m[1]} = ${m[2]} -- name the time: T[${tsNum(m[2])}] ${FROM} (a limit or estimate says so)`);
    }
    for (const m of code.matchAll(new RegExp(String.raw`\bcubicBezier\(\s*-?${TS_NUM}`, "g")))
        add(m.index, `cubicBezier(<numbers>) -- read the curve: curveOf(EASE....) ${FROM}`);
    // Opacity.
    for (const m of code.matchAll(new RegExp(String.raw`\bopacity\s*:\s*["']?(${TS_NUM})["']?(?=\s*[,}\n;)])`, "g")))
        if (tsNum(m[1]) !== 0 && tsNum(m[1]) !== 1)
            add(m.index, `opacity: ${m[1]} -- name it O[${Math.round(tsNum(m[1]) * 100)}] ${FROM}`);
    for (const m of code.matchAll(new RegExp(String.raw`\.opacity\s*=\s*["'](${TS_NUM})["']`, "g")))
        if (tsNum(m[1]) !== 0 && tsNum(m[1]) !== 1) add(m.index, `opacity = "${m[1]}" -- name it O[...] ${FROM}`);
    // Strings: curves, times, shadows, distances.
    for (const s of strings) {
        const before = code.slice(Math.max(0, s.start - 60), s.start);
        if (/[\w-]=\s*\{?\s*$/.test(before)) continue; // a JSX attribute: an SVG drawing's own
        const b = s.body;
        for (const m of b.matchAll(/\b(cubic-bezier|steps)\(/g))
            add(s.start, `${b.slice(m.index, b.indexOf(")", m.index) + 1)} -- name it EASE.... ${FROM}`);
        for (const m of b.matchAll(/(?<![\w.§$-])(\d*\.?\d+)(ms|s)(?![\w-])/g))
            if (parseFloat(m[1]) !== 0) add(s.start, `${m[0]} in "${b}" -- name the time: T[...] ${FROM}`);
        const shadowValue = /\b(?:boxShadow|textShadow)\s*[:=]\s*$/.test(before);
        const noDrops = b.replace(/drop-shadow\([^()]*\)/g, (d) => d.replace(/[^§]/g, " "));
        if (shadowValue || SHADOW_SHAPE.test(noDrops))
            for (const piece of layersOf(noDrops, s.exprs))
                if (typedPx(piece.text).length && !worksOut(piece))
                    add(s.start, `a shadow "${piece.text.trim()}" -- name it SHADOW.... ${FROM}`);
        for (const m of b.matchAll(/drop-shadow\(([^()]*)\)/g)) {
            const first = (b.slice(0, m.index).match(/§/g) ?? []).length;
            const n = (m[1].match(/§/g) ?? []).length;
            const piece = { text: m[1], exprs: s.exprs.slice(first, first + n) };
            if (typedPx(m[1]).length && !worksOut(piece)) add(s.start, `${m[0]} -- name it DROP.... ${FROM}`);
        }
        for (const m of b.matchAll(/\btranslate(?:X|Y|Z|3d)?\(([^()]*)\)/g))
            for (const px of typedPx(m[1]))
                add(s.start, `${px[0]} in ${m[0]} -- name the distance: SPACE[...] ${FROM}`);
    }
    return faults.sort((a, b) => a.line - b.line);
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
    // Spec 0235: every .ts/.tsx -- the code-written looks -- and the mirror.
    const code = codeIn(dir);
    for (const s of code)
        for (const f of tsFaults(s.text))
            out.push(`frontend/src/battlefield/${s.name}:${f.line}: ${f.what}`);
    const colours = colourKeys(readFileSync(join(dir, "colours.ts"), "utf8"));
    let mirror = "";
    try {
        mirror = readFileSync(join(dir, MIRROR_NAME), "utf8");
    } catch {
        // no mirror yet: every entry is missing
    }
    for (const f of mirrorFaults(mirror, tokens, colours))
        out.push(`frontend/src/battlefield/${MIRROR_NAME}: ${f}`);
    for (const s of code)
        for (const f of mirrorRefFaults(s.text, tokens, colours))
            out.push(`frontend/src/battlefield/${s.name}:${f.line}: ${f.what}`);
    // Spec 0260 part 2 (spec 0259 item 2's leftover): a name only the page sheets use is used (not over another tree).
    const pages = dir === BATTLEFIELD ? pageSheets().map((s) => s.text) : [];
    for (const f of listFaults(
        tokens,
        [...sheets.map((s) => s.text), ...tsx.map((s) => s.text), ...pages],
        code.map((s) => s.text),
    ))
        out.push(`frontend/src/battlefield/${LIST_NAME}: ${f}`);
    return out;
}

/** Spec 0238: the faults in the page sheets' rules for the game's pieces, past those counted. */
export function pageFaults() {
    const tokens = tokensOf(readFileSync(join(BATTLEFIELD, LIST_NAME), "utf8"));
    const page = gameSheets(root).flatMap((s) =>
        sheetFaults(s.text, tokens).map((f) => ({ file: s.file, line: f.line, why: f.what })),
    );
    return ratchet(page, pageLooks("looks"), (f) => f.why.split(" -- ")[0]).map(
        (f) => `${f.file}:${f.line}: ${f.why}`,
    );
}

/** Spec 0259 item 2: the sheets of the pages, whole (every rule, not only the game's pieces). */
export const PAGE_SHEETS = ["frontend/src/report.css", "frontend/src/styles.css"];

/**
 * Spec 0259 item 2 (Canvas 57 S9 A) and its leftover in spec 0260 part 2: every corner radius and
 * every spacing in the page sheets is named from the list -- gated, no longer
 * counted. The other families on the pages are still those counted for the game's
 * pieces ([pageFaults]).
 */
function pageFamilyFaults(sheets, family) {
    const tokens = tokensOf(readFileSync(join(BATTLEFIELD, LIST_NAME), "utf8"));
    return sheets.flatMap((s) =>
        sheetFaults(s.text, tokens)
            .filter((f) => family.test(f.what))
            .map((f) => `${s.file}:${f.line}: ${f.what}`),
    );
}
export const pageCornerFaults = (sheets = pageSheets()) => pageFamilyFaults(sheets, /radius/);
export const pageSpacingFaults = (sheets = pageSheets()) => pageFamilyFaults(sheets, /--space-/);

function pageSheets() {
    const shell = readdirSync(join(root, "frontend", "src", "shell"))
        .filter((n) => n.endsWith(".css"))
        .sort()
        .map((n) => `frontend/src/shell/${n}`);
    return [...shell, ...PAGE_SHEETS].map((file) => ({
        file,
        text: readFileSync(join(root, file), "utf8"),
    }));
}

/** Spec 0235: write lookValues.ts from the list. */
function writeMirror(dir = BATTLEFIELD) {
    const tokens = tokensOf(readFileSync(join(dir, LIST_NAME), "utf8"));
    const colours = colourKeys(readFileSync(join(dir, "colours.ts"), "utf8"));
    writeFileSync(join(dir, MIRROR_NAME), mirrorText(tokens, colours));
    console.log(`wrote frontend/src/battlefield/${MIRROR_NAME} from ${LIST_NAME} (run prettier on it)`);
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
    // Spec 0235: the looks written in the code.
    const cleanTs = [
        "// a comment may say paced(450), duration: 300 and cubic-bezier(0, 0, 1, 1)",
        "/* opacity: 0.5 and drop-shadow(0 0 8px red) in a comment */",
        "export const MOVE_MS = paced(T[450]);",
        "export const HURRY_MS = T[100]; // not paced: a wait (spec 0106)",
        "export const FIGHTS_MAX_MS = 8000; // not paced: a limit (spec 0106)",
        "const MORE_MOVE_MS = 60; // not paced: an estimate (spec 0119)",
        "export const COUNTER_GO_MS = paced(T[380] + T[40]) + ASH_MS;",
        "const glide = curveOf(EASE.glide);",
        "const out = curveOf(\"ease-out\");",
        "el.animate(",
        "  [",
        "    { offset: 0, opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(0.45)` },",
        "    { offset: T[200] / total, opacity: O[40], boxShadow: SHADOW.tilePulse },",
        "    { offset: 0.5, opacity: 0.8 * Math.sin(p), filter: DROP.breath },",
        "    { offset: 1, opacity: 1, transform: `translateX(${SPACE.n5}px)`, boxShadow: \"none\" },",
        "  ],",
        "  { duration: MOVE_MS * 0.6, delay: T[40] + i++ * T[10], easing: EASE.settle, fill: \"both\" },",
        ");",
        "card.animate(frames, { duration: Math.max(1, settle), easing: \"linear\" });",
        "const ring = `0 0 0 ${(3 * (1 - q)).toFixed(2)}px ${colour}, ${SHADOW.badge}`;",
        "const lit = `0 0 0 2.5px ${c.body}, 0 0 14px 4px ${c.glow}`;",
        "const dark = `0 0 0 0 ${tint(COLOUR.gold, 0)}, inset 0 0 0 ${tint(COLOUR.gold81b, 0)}`;",
        "const glow = (g) => `drop-shadow(0px 0px ${14 * g}px ${tint(COLOUR.gold, 0.85 * g)})`;",
        "const banished = `brightness(1.9) grayscale(0.5) ${DROP.banished}`;",
        "const a = <animateMotion dur=\"1.6s\" begin={`${-i * 0.23}s`} />;",
        "const b = <ellipse rx=\"58\" opacity=\".8\" />;",
        "const word = \"Don't wait 2s\";".replace("2s", "two seconds"),
        "const x = { duration: number; delay: number };",
        "const re = /\"[^\"]*\"/g;",
    ].join("\n");
    expect("clean ts", tsFaults(cleanTs).map((f) => f.what).join(" | "), "");
    const plantedTs = [
        ["export const MOVE_MS = paced(450);", "a time in paced()"],
        ["export const COUNTER_GO_MS = paced(T[380] + 40) + ASH_MS;", "a time added in paced()"],
        ["export const HURRY_MS = 100; // not paced: a wait (spec 0106)", "a wait typed as a number"],
        ["const FLOAT_MS = 1_150;", "a time constant with an underscore"],
        ["el.animate(f, { duration: 300, easing: EASE.settle });", "a duration typed"],
        ["el.animate(f, { duration: T[300], delay: 120 });", "a delay typed"],
        ["el.animate(f, { duration: span + 200 });", "a time added to a duration"],
        ["const f = [{ offset: 200 / total, opacity: 1 }];", "a time over a total in an offset"],
        ["const f = [{ offset: at(40), opacity: 1 }];", "a time in an offset helper"],
        ['el.animate(f, { duration: T[300], easing: "cubic-bezier(.45,0,.25,1)" });', "a curve in options"],
        ['const f = [{ offset: 0, transform: rest, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" }];', "a curve in a keyframe"],
        ['export const MOVE_EASING = "steps(1, end)";', "a steps() curve"],
        ["const ease = cubicBezier(0.4, 0, 0.2, 1);", "a curve sampled from numbers"],
        ["const f = [{ opacity: 0 }, { opacity: 0.85 }, { opacity: 0 }];", "an opacity in keyframes"],
        ['el.style.opacity = "0.4";', "an opacity set on a style"],
        ["const s = <div style={{ opacity: 0.5 }} />;", "an opacity in an inline style"],
        ['const s = <div style={{ transition: "opacity 200ms ease" }} />;', "a time in an inline style"],
        ["const s = <div style={{ animationDelay: `${n}ms`, animation: `spin 1.2s linear` }} />;", "a time in a template"],
        ["const f = [{ boxShadow: `0 0 0 2px ${COLOUR.gold}, 0 0 18px ${tint(COLOUR.gold, 0.6)}` }];", "a shadow in keyframes"],
        ["const lit = `0 0 0 2px ${COLOUR.gold}, 0 0 20px ${tint(COLOUR.gold, 0.8)}`;", "a shadow-shaped string"],
        ["const ring = `0 0 0 ${q}px ${colour}, 0 1px 3px ${tint(COLOUR.black, 0.667)}`;", "a named layer typed beside a worked-out one"],
        ['el.style.boxShadow = "-1px 0 3px rgba(0, 0, 0, 0.5)";', "a shadow set on a style"],
        ["const f = [{ filter: `drop-shadow(0 0 10px ${COLOUR.gain})` }];", "a drop shadow"],
        ["const B = `brightness(1.9) drop-shadow(0px 0px 14px ${tint(COLOUR.ice, 0.85)})`;", "a drop shadow in a filter list"],
        ['const f = [{ transform: "translateX(-5px)" }];', "a distance in a transform"],
        ['const f = [{ transform: "translateX(-50%) translateY(-40px) scale(0.5)" }];', "a distance beside a share"],
    ];
    for (const [text, label] of plantedTs) expect(label, tsFaults(text).length > 0, true);
    // Spec 0235: the mirror is the list, and the code reads only names the list has.
    const colours = new Map([
        ["gold", "gold"],
        ["black", "black"],
        ["gold-line", "goldLine"],
        ["moss-8b", "moss8b"],
    ]);
    const mirror = mirrorText(tokens, colours);
    expect("mirror written from the list reads back clean", mirrorFaults(mirror, tokens, colours).join(" | "), "");
    expect(
        "the mirror's shadow is the code's spelling",
        mirrorRead(mirror).get("SHADOW").get("badge"),
        "`0 1px 3px ${tint(COLOUR.black, 0.667)}`",
    );
    const badMirrors = [
        [mirror.replace("150: 150,", "150: 151,"), "a mirror time that drifted"],
        [mirror.replace('settle: "cubic-bezier(0.2, 0.7, 0.2, 1)"', 'settle: "cubic-bezier(0.2, 0.7, 0.2, 0.9)"'), "a mirror curve that drifted"],
        [mirror.replace("0.667)}`", "0.66)}`"), "a mirror shadow that drifted"],
        [mirror.replace("150: 150,", "150: 150,\n  175: 175,"), "a mirror time the list lacks"],
        [mirror.replace("  8: 8,\n", ""), "a mirror missing a name"],
    ];
    for (const [text, label] of badMirrors) expect(label, mirrorFaults(text, tokens, colours).length > 0, true);
    const badRefs = [
        ["el.animate(f, { duration: paced(T[175]) });", "a time the list lacks"],
        ["el.animate(f, { easing: EASE.bouncy });", "a curve the list lacks"],
        ['const f = [{ transform: `translateX(${SPACE["n2-5"]}px)` }];', "a distance the list lacks"],
    ];
    for (const [text, label] of badRefs) expect(label, mirrorRefFaults(text, tokens, colours).length > 0, true);
    expect("a time the list has", mirrorRefFaults("paced(T[150]) + O[60] + SPACE.n3 + EASE.settle", tokens, colours).length, 0);
    const withT300 = tokensOf(list.replace("}", "  --t-300: 300ms;\n}"));
    expect(
        "a name only the code reads is used",
        listFaults(withT300, [clean], ["const x = paced(T[300])"]).some((f) => f.startsWith("--t-300 ")),
        false,
    );
    expect(
        "a name neither a sheet nor the code reads is not",
        listFaults(withT300, [clean], ["const x = paced(T[3000])"]).some((f) => f.startsWith("--t-300 ")),
        true,
    );
    // Spec 0238: a percentage is an opacity too; the game's rules in the page sheets are read.
    expect("opacity: 60%", familyFaults("opacity", "60%").length, 1);
    expect("opacity: 100%", familyFaults("opacity", "100%").length, 0);
    scopeSelfTest();
    expect("the page sheets' game rules", pageFaults().join("\n"), "");
    // Spec 0259 item 2: a raw corner on a page is caught; a named one passes.
    const page = (text) => pageCornerFaults([{ file: "page.css", text }]).length;
    expect("a page's raw corner", page(".pa-x { border-radius: 10px; }"), 1);
    expect("a page's raw round corner", page(".pa-x { border-radius: 50%; }"), 1);
    expect("a page's named corner", page(".pa-x { border-radius: var(--radius-12); padding: 3px; }"), 0);
    expect("the page sheets' corners", pageCornerFaults().join("\n"), "");
    // Spec 0260 part 2 (spec 0259 item 2's leftover): a raw spacing on a page is caught, in any rule; a named one passes.
    const spacing = (text) => pageSpacingFaults([{ file: "page.css", text }]).length;
    expect("a page's raw padding", spacing(".pa-x { padding: 6px 10px; }"), 2);
    expect("a page's raw negative margin", spacing("@media (min-width: 9px) { .pa-x { margin-top: -3px; } }"), 1);
    expect("a page's raw gap in calc", spacing(".pa-x { gap: calc(4px + 1em); }"), 1);
    expect("a page's spacing name not in the list", spacing(".pa-x { gap: var(--space-9999); }"), 1);
    expect(
        "a page's named spacing, em, 0 and a fallback",
        spacing(".pa-x { padding: var(--space-8) 0; margin: 0.5em var(--x, 12px); gap: 0; width: 12px; }"),
        0,
    );
    expect("the page sheets' spacing", pageSpacingFaults().join("\n"), "");
    if (failed) process.exit(1);
    const n =
        planted.length +
        badLists.length +
        plantedTsx.length +
        plantedTs.length +
        badMirrors.length +
        badRefs.length;
    console.log(
        `check-look-tokens self-test: ${n} planted faults caught; the clean sheet, list, .tsx, code and mirror pass`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else if (process.argv.includes("--write-mirror")) writeMirror();
    else runRepo();
}

/** Spec 0235: a code fault's family, for the count (the bite check reads it). */
function familyOf(fault) {
    const what = fault.slice(fault.indexOf(": ", fault.indexOf(".ts")) + 2);
    if (!/from lookValues\.ts/.test(what)) return null;
    if (/name the time|a time typed/.test(what)) return "time";
    if (/EASE|curve/.test(what)) return "easing";
    if (/opacity/.test(what)) return "opacity";
    if (/SHADOW|DROP/.test(what)) return "shadow";
    if (/distance/.test(what)) return "distance";
    return "other";
}

function runRepo() {
    // `--dir <battlefield folder>`: run over another tree (the bite check: the tree before 0235).
    const at = process.argv.indexOf("--dir");
    const faults =
        at > 0
            ? check(process.argv[at + 1])
            : [...check(), ...pageFaults(), ...pageCornerFaults(), ...pageSpacingFaults()];
    if (faults.length) {
        for (const f of faults) console.error(f);
        const families = {};
        for (const f of faults) {
            const k = familyOf(f);
            if (k) families[k] = (families[k] ?? 0) + 1;
        }
        const code = Object.values(families).reduce((a, b) => a + b, 0);
        console.error(
            `\n${faults.length} look value(s) not named from ${LIST_NAME} (AGENTS UI-015, specs 0223, 0226 and 0235);` +
                ` ${code} written in the code: ${JSON.stringify(families)}.`,
        );
        process.exit(1);
    }
    console.log(
        "check-look-tokens: every shadow, time, easing curve, spacing, corner radius, opacity, font weight," +
            ` line height and border width in the battlefield sheets and inline styles, and every time, curve,` +
            ` shadow, opacity and distance the code writes, is named from ${LIST_NAME} (the code through ${MIRROR_NAME})`,
    );
}
