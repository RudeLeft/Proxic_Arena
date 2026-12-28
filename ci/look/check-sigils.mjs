// Spec 0209 (Phase 12 Decision 80; AGENTS UI-014, Standard 6) -- the sigils
// keep their one language: Decisions 49-52 (sigils, rims by group, never under
// 20 px, no words across a card) and 57-65 (the tile, Decision 65; the lose
// violet, Decision 64).
//
// Fails the build when, under frontend/src/battlefield:
//
//   RIMS (never gold, never theirs; gold means "you can choose")
//   - `SigilRim` (sigils.tsx) names a rim outside the six: ice, orange,
//     violet, bone, block, tapped;
//   - `RIM_COLOUR` gives a rim any colour but its own (ice = COLOUR.ice,
//     orange = COLOUR.attack, violet = COLOUR.lose, bone = COLOUR.bone,
//     block = COLOUR.block, tapped = COLOUR.grey62);
//   - a sigil in `SIGILS` wears a rim its group does not have (2 ice,
//     3 violet, 4 orange or bone, 5 and 6 bone, the middle strip orange,
//     block or tapped);
//   - a `.bf-rim-<rim>` rule sets `--rim` to another colour;
//   - a sigil file (sigils.tsx, SigilTile.tsx, SigilParts.tsx,
//     sigilEmblems.tsx, plateMarks.tsx) or a sigil rule in a style sheet
//     reads a gold or theirs colour, by that name or by another: the main
//     button's gold (`--c-main-*`), or a name with the same value (spec 0238).
//   SIZE (they grow with the card, never under 20 px)
//   - `SIGIL_MIN_PX` (SigilParts.tsx) is under 20, or `sigilH` does not
//     floor the share with it;
//   - `.bf-mark` is not sized by `--sigil-h`, or a `--sigil-h` is set in the
//     code from anything but `sigilH(...)` (or a value it made);
//   - a sigil rule sizes a sigil under 20 px, or shrinks one after it was
//     sized (`scale`, `transform: scale(...)` or `zoom` under 1; spec 0238).
//   THE TILE (Decision 65)
//   - SigilTile.tsx's card or full tile lacks its frame, face or rim light,
//     drawn on the cut-corner `oct()` shapes, or the card emblem is not 80%;
//   - a sigil in `SIGILS` has no emblem in `EMBLEMS` (protection is drawn
//     apart, in sigils.tsx);
//   - an emblem has a ring round its middle (a circle of radius 10 or more
//     at 12,12 on its 24-unit box): "without the circle in the middle";
//   - a file draws a card sigil (`bf-mark bf-sigil`) without `<SigilTile`.
//   NO WORDS ACROSS A CARD (Decision 51 D8a)
//   - a string or JSX text in the battlefield code is a state word in
//     capitals (ATTACKING, BLOCKING, TAPPED, TARGET, CHOSEN ...) or, as the
//     whole text of a `bf-` piece, in any letters ("Attacking"), a style
//     sheet writes one with `content:`, or the old word tags (`bf-state`,
//     `bf-zone`) come back.
//   FROM THE GAME (Standard 6 item 11)
//   - a sigil file reads a card's rules text (`oracle`, `rulesText`, `.text`);
//   - any battlefield file looks for words IN a card's rules text (a pattern
//     tried on `rulesText` / `oracleText`; showing it is fine; spec 0238).
//   ONE TAP MARK (spec 0211, Decision 85, Canvas 34 A)
//   - the card's middle strip may hold tapped again: Board.tsx draws the
//     strip from anything but `middleSigils(...)`, or marks.tsx's
//     `middleSigils` no longer leaves "tapped" out;
//   - the tap mark is not drawn: no `<TapMark` in tableCard.tsx, or no `.bf-tap`
//     rule placed by `--tap-left` / `--tap-top` (never the middle's 50%);
//   - the gold TAP corner sign comes back on the table: Board.tsx draws the
//     table card's `<PaySign tone={k.act.pay.tone} />` without leaving the
//     "tap" tone out.
//   THE SEEN EYE ON THE MARK TILE (spec 0216, Decision 91 Q4 A, Canvas 38)
//   - the round, white-ringed seen sign comes back: PaySign.tsx takes a
//     `seen` prop or draws `bf-seen-sign`, or Board.tsx draws a
//     `<PaySign ... seen`;
//   - the eye is not drawn as a mark: handCard.tsx draws no `<SeenMark`, or no
//     `.bf-seen` rule places it at --seen-left / --seen-edge, or that rule
//     draws a ring (a border or a round radius).
//   The "seen" sigil wears the bone rim (it is a state of a hand card, the
//   only state sigil not in the middle strip or the corner's tap mark).
//   THE PILE FAN'S MARKS ON THE MARK TILE (spec 0227, Decision 98 S4 A, Canvas 41)
//   - spec 0087's gold-rimmed square comes back: FanCards.tsx reads a gold
//     or theirs colour or draws `bf-fan-square`, a style rule for
//     `.bf-fan-square` is there again, or the fan draws no `<FanMark`;
//   - `.bf-fan-mark` (a sigil rule, so never gold and never under 20 px)
//     draws a rim of its own (a border).
//   The foretold, plotted and usable sigils wear the bone rim, as the seen eye.
//   WHAT IT NAMES, AND HOW MANY (spec 0220, Decision 95 S1 A and S2 A, Canvas 40)
//   - marks.tsx's `keywordMark` stops giving hexproof its colours ("hexproof
//     from black" holds the black symbol, as protection from red holds red)
//     or stops reading `holdsOf`; `holdsOf` no longer names creatures,
//     artifacts and everything;
//   - sigilEmblems.tsx's `Holds` or `holdsPicture` loses one of the three
//     pictures (a claw, a gear, a star);
//   - sigils.tsx's `sigilBody` draws hexproof without its mana symbol or its
//     held picture, or protection without its held picture;
//   - marks.tsx's `columnSigils` draws several regeneration shields without
//     their count (`n: shields`), as prevent damage and a sprocket draw theirs.
//
// The unit tests (fixes0178, fixes0193 and the rest) hold what is drawn;
// this scan holds the source, so a new sigil, rim or style sheet rule meets
// the standard before anything draws it.
//
//   node ci/look/check-sigils.mjs              over the repository
//   node ci/look/check-sigils.mjs --root <dir> over another checkout
//   node ci/look/check-sigils.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
// Spec 0223: the sheets name their shadows from look-tokens.css; a sigil rule is read
// with the values put back, so a gold shadow behind a name is still seen.
import { withLookTokens } from "./check-look-tokens.mjs";
import { colourEntries, cssName, gameFile, rootOf } from "./game-scope.mjs";

const root = rootOf();
const BATTLEFIELD = join(root, "frontend", "src", "battlefield");
const SKIP =
    /(?:\.test\.tsx?|[\\/]Dev(?:Board|Bench)Page\.tsx|[\\/]fixture\.ts)$/;

export const MIN_PX = 20;
/** Each rim and the one colour it may be (colours.ts name, CSS name). */
export const RIMS = Object.freeze({
    ice: ["ice", "ice"],
    orange: ["attack", "attack"],
    violet: ["lose", "lose"],
    bone: ["bone", "bone"],
    block: ["block", "block"],
    tapped: ["grey62", "grey-62"],
});
/** The rims each group may wear ("null" is the state sigils: the middle strip's and, spec 0211, the tap mark). */
export const GROUP_RIMS = Object.freeze({
    2: ["ice"],
    3: ["violet"],
    4: ["orange", "bone"],
    5: ["bone"],
    6: ["bone"],
    null: ["orange", "block", "tapped"],
});
/** Spec 0216 -- a state sigil with its own rim outside the middle strip's: the seen eye, bone. */
export const STATE_RIMS = Object.freeze({
    seen: ["bone"],
    // Spec 0227 (Decision 98 S4 A) -- the pile fan's three marks, on the mark tile as the seen eye.
    foretold: ["bone"],
    plotted: ["bone"],
    usable: ["bone"],
});
const SIGIL_FILES = [
    "sigils.tsx",
    "SigilTile.tsx",
    "SigilParts.tsx",
    "sigilEmblems.tsx",
    "plateMarks.tsx",
];
/** A style rule about a sigil: the card sigil, its tile, its rim, its note, a plate row's tile. */
const SIGIL_SELECTOR =
    /\.(?:bf-mark\b|bf-tile\b|bf-tile-|bf-rim-|bf-sigil\b|bf-sigil-|bf-gl\b|bf-gl-|bf-strip\b|bf-tap\b|bf-seen\b|bf-fan-mark\b|bf-fan-square\b|bf-badge-more\b|gs-mark-tile\b)/;
/** The gold and theirs names (the main button is gold too), and every other name with one's value. */
function goldNames() {
    const named = "\\bCOLOUR\\.(?:gold|theirs|main[A-Z])\\w*|--c-(?:gold|theirs|main)[\\w-]*";
    const list = colourEntries(readFileSync(gameFile(BATTLEFIELD, "colours.ts"), "utf8"));
    const gold = (name) => /^(?:gold|theirs|main[A-Z])/.test(name);
    const values = new Set(list.filter(([name]) => gold(name)).map(([, hex]) => hex));
    const twins = list.filter(([name, hex]) => values.has(hex) && !gold(name)).map(([name]) => name);
    const css = twins.map(cssName);
    return new RegExp(
        twins.length
            ? `${named}|\\bCOLOUR\\.(?:${twins.join("|")})\\b|--c-(?:${css.join("|")})(?![\\w-])`
            : named,
    );
}
const GOLD_OR_THEIRS = goldNames();
const STATE_WORDS =
    "ATTACKING|BLOCKING|BLOCKED|TAPPED|UNTAPPED|TARGET|TARGETED|CHOSEN|GOADED|DETAINED|EXERTED|BORROWED|MONSTROUS|RENOWNED|SUSPECTED|SADDLED|SICK|PHASED|FACE DOWN|ATTACKS|BLOCKS";

/** Code with its comments blanked (line numbers kept). */
export function stripCode(text) {
    return text
        .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
        .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, a) => a);
}
export function stripCss(text) {
    return text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/** Every innermost `selector { body }` of a style sheet, with its line. */
export function cssRules(text) {
    const t = stripCss(text);
    const out = [];
    for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        out.push({
            selector: m[1].trim().replace(/\s+/g, " "),
            body: m[2],
            line: lineOf(t, m.index + m[0].length - m[2].length - 1),
        });
    }
    return out;
}

// --- the checks, each on text so the self-test can plant faults --------------

/** sigils.tsx: the rim list, the rim colours, each sigil's rim by its group. */
export function checkSigilsSource(file, text) {
    const faults = [];
    const code = stripCode(text);
    const union = /export type SigilRim\s*=\s*([^;]+);/.exec(code);
    if (!union)
        faults.push({ file, line: 1, why: "no `export type SigilRim`" });
    else
        for (const m of union[1].matchAll(/"([^"]+)"/g))
            if (!(m[1] in RIMS))
                faults.push({
                    file,
                    line: lineOf(code, union.index),
                    why: `rim "${m[1]}" is not one of ${Object.keys(RIMS).join(", ")} (a new rim needs the owner's approval)`,
                });
    const colours = /export const RIM_COLOUR[^=]*=\s*\{([^}]*)\}/.exec(code);
    if (!colours) faults.push({ file, line: 1, why: "no `RIM_COLOUR`" });
    else
        for (const m of colours[1].matchAll(/(\w+)\s*:\s*([^,\n]+)/g)) {
            const want = RIMS[m[1]];
            const got = m[2].trim();
            if (!want || got !== `COLOUR.${want[0]}`)
                faults.push({
                    file,
                    line: lineOf(code, colours.index + m.index),
                    why: `RIM_COLOUR.${m[1]} is ${got}, not ${want ? `COLOUR.${want[0]}` : "a rim"}`,
                });
        }
    const block = /export const SIGILS = Object\.freeze\(\{([\s\S]*?)\n\}/.exec(
        code,
    );
    if (!block) faults.push({ file, line: 1, why: "no `SIGILS`" });
    else
        for (const m of block[1].matchAll(
            /^\s*(\w+):\s*k\(\s*(\d|null)\s*,\s*"(\w+)"/gm,
        )) {
            const allowed =
                (m[2] === "null" ? STATE_RIMS[m[1]] : undefined) ??
                GROUP_RIMS[m[2]] ??
                [];
            if (!allowed.includes(m[3]))
                faults.push({
                    file,
                    line: lineOf(code, block.index + m.index),
                    why: `sigil "${m[1]}" in group ${m[2]} wears the ${m[3]} rim (group ${m[2]}: ${allowed.join(" or ")})`,
                });
        }
    return faults;
}

/** A sigil file: no gold or theirs colour; no rules text read. */
export function checkSigilFile(file, text) {
    const faults = [];
    // Protection's mana rounds (sigils.tsx `MANA`) are the mana symbol's own
    // colour where no mana picture is found -- white mana is a pale gold on
    // the list -- not a rim or a meaning.
    const code = stripCode(text).replace(
        /const MANA: Record<string, string> = \{[^}]*\};/,
        (m) => m.replace(/[^\n]/g, " "),
    );
    code.split("\n").forEach((line, i) => {
        const g = GOLD_OR_THEIRS.exec(line);
        if (g)
            faults.push({
                file,
                line: i + 1,
                why: `a sigil reads ${g[0]} (sigils are never gold or theirs)`,
            });
        const r =
            /\b(?:oracle\w*|rulesText|oracleText|cardText)\b|\.text\b(?!\s*\()/i.exec(
                line,
            );
        if (r)
            faults.push({
                file,
                line: i + 1,
                why: `a sigil file reads a card's rules text (${r[0]}); sigils come from what the game sent`,
            });
    });
    return faults;
}

/** A style sheet: sigil rules never gold or theirs, never under 20 px; rims; `.bf-mark` grows; no word tags. */
export function checkSheet(file, text) {
    const faults = [];
    for (const r of cssRules(text)) {
        const at = { file, line: r.line };
        const sigil = SIGIL_SELECTOR.test(r.selector);
        if (sigil) {
            const g = GOLD_OR_THEIRS.exec(r.body);
            if (g)
                faults.push({
                    ...at,
                    why: `sigil rule "${r.selector}" uses ${g[0]} (never gold, never theirs)`,
                });
            for (const m of r.body.matchAll(
                /(?:^|[;\s])((?:min-|max-)?(?:width|height|inline-size|block-size))\s*:\s*(\d+(?:\.\d+)?)px/g,
            ))
                if (Number(m[2]) > 0 && Number(m[2]) < MIN_PX)
                    faults.push({
                        ...at,
                        why: `sigil rule "${r.selector}" sets ${m[1]} ${m[2]}px (never under ${MIN_PX} px)`,
                    });
        }
        if (sigil)
            for (const m of r.body.matchAll(
                /(?:^|[;\s])(?:scale|zoom)\s*:\s*([\d.]+)(%?)|\bscale(?:X|Y|3d)?\(\s*([\d.]+)(%?)/g,
            )) {
                const n = Number(m[1] ?? m[3]) / (m[2] || m[4] ? 100 : 1);
                if (n > 0 && n < 1)
                    faults.push({
                        ...at,
                        why: `sigil rule "${r.selector}" shrinks a sigil to ${n} of its size (never under ${MIN_PX} px: --sigil-h sizes it)`,
                    });
            }
        const rim = /^\.bf-rim-([a-z]+)$/.exec(r.selector);
        if (rim) {
            const want = RIMS[rim[1]];
            const got = /--rim\s*:\s*([^;]+)/.exec(r.body)?.[1].trim();
            if (!want)
                faults.push({ ...at, why: `.bf-rim-${rim[1]} is not a rim` });
            else if (got !== `var(--c-${want[1]})`)
                faults.push({
                    ...at,
                    why: `.bf-rim-${rim[1]} sets --rim to ${got}, not var(--c-${want[1]})`,
                });
        }
        if (r.selector === ".bf-mark") {
            for (const prop of ["width", "height"]) {
                const v = new RegExp(
                    `(?:^|[;\\s])${prop}\\s*:\\s*([^;]+)`,
                ).exec(r.body)?.[1];
                if (!v || !v.includes("var(--sigil-h"))
                    faults.push({
                        ...at,
                        why: `.bf-mark's ${prop} is not grown with the card by --sigil-h (${v ?? "none"})`,
                    });
            }
        }
        if (/\.bf-(?:state|zone)\b/.test(r.selector))
            faults.push({
                ...at,
                why: `"${r.selector}": the old word tags across a card are gone (Decision 51 D8a)`,
            });
        const content = new RegExp(
            `content\\s*:\\s*["'](?:${STATE_WORDS})["']`,
            "i",
        ).exec(r.body);
        if (content)
            faults.push({
                ...at,
                why: `"${r.selector}" writes ${content[0]}: no words across a card (Decision 51 D8a)`,
            });
    }
    return faults;
}

/** SigilParts.tsx: the 20 px floor and sigilH using it. */
export function checkSigilParts(file, text) {
    const faults = [];
    const code = stripCode(text);
    const min = /export const SIGIL_MIN_PX\s*=\s*(\d+(?:\.\d+)?)/.exec(code);
    if (!min || Number(min[1]) < MIN_PX)
        faults.push({
            file,
            line: min ? lineOf(code, min.index) : 1,
            why: `SIGIL_MIN_PX is ${min?.[1] ?? "missing"} (never under ${MIN_PX} px)`,
        });
    const fn = /export function sigilH\([^)]*\)[^{]*\{([\s\S]*?)\n\}/.exec(
        code,
    );
    if (
        !fn ||
        !/Math\.max\(\s*SIGIL_H\s*,\s*SIGIL_MIN_PX\s*\/\s*\w+\s*\)/.test(fn[1])
    )
        faults.push({
            file,
            line: fn ? lineOf(code, fn.index) : 1,
            why: "sigilH does not floor the share at SIGIL_MIN_PX (Math.max(SIGIL_H, SIGIL_MIN_PX / drawnH))",
        });
    return faults;
}

/** SigilTile.tsx: the frame, the face and the rim light on the cut-corner shapes; the card emblem 80%. */
export function checkTile(file, text) {
    const faults = [];
    const code = stripCode(text);
    const card = /if \(mode === "card"\)\s*return \(([\s\S]*?)\n\s*\);/.exec(
        code,
    );
    const full =
        /<svg className="bf-tile" data-tile="full"[\s\S]*?<\/svg>/.exec(code);
    for (const [name, m, parts] of [
        ["card", card, ["bf-tile-metal", "bf-tile-face", "bf-tile-rim"]],
        [
            "full",
            full,
            ["bf-tile-metal", "bf-tile-bevel", "bf-tile-face", "bf-tile-rim"],
        ],
    ]) {
        if (!m) {
            faults.push({ file, line: 1, why: `no ${name} tile` });
            continue;
        }
        for (const part of parts)
            if (
                !new RegExp(
                    `className="${part}(?: [^"]*)?" d=\\{O\\d+\\}`,
                ).test(m[0])
            )
                faults.push({
                    file,
                    line: lineOf(code, m.index),
                    why: `the ${name} tile has no ${part} on a cut-corner oct() shape (Decision 65)`,
                });
    }
    for (const m of code.matchAll(/^const (O\d+) = ([^;]+);$/gm))
        if (!/^oct\(/.test(m[2]))
            faults.push({
                file,
                line: lineOf(code, m.index),
                why: `${m[1]} is not a cut-corner oct() shape`,
            });
    const e = /card:\s*\{\s*at:\s*([\d.]+),\s*scale:\s*([\d.]+)/.exec(code);
    if (
        !e ||
        Math.abs((Number(e[2]) * 24) / 120 - 0.8) > 0.001 ||
        Number(e[1]) * 2 + Number(e[2]) * 24 !== 120
    )
        faults.push({
            file,
            line: e ? lineOf(code, e.index) : 1,
            why: "the card tile's emblem is not 80% of the tile, centred (EMBLEM.card)",
        });
    return faults;
}

/** sigilEmblems.tsx against sigils.tsx: every sigil has an emblem; no ring round the middle. */
export function checkEmblems(file, text, sigilsText) {
    const faults = [];
    const code = stripCode(text);
    const ids = [...stripCode(sigilsText).matchAll(/^\s{2}(\w+):\s*k\(/gm)].map(
        (m) => m[1],
    );
    const have = new Set(
        [...code.matchAll(/^\s{2}(\w+):\s*[(<]/gm)].map((m) => m[1]),
    );
    for (const id of ids)
        if (id !== "protection" && !have.has(id))
            faults.push({
                file,
                line: 1,
                why: `sigil "${id}" has no emblem in EMBLEMS (one picture family)`,
            });
    for (const m of code.matchAll(/<circle\b[^>]*>/g)) {
        const at = (n) =>
            Number(new RegExp(`\\b${n}="([\\d.]+)"`).exec(m[0])?.[1]);
        if (at("cx") === 12 && at("cy") === 12 && at("r") >= 10)
            faults.push({
                file,
                line: lineOf(code, m.index),
                why: `a ring round the emblem's middle (r ${at("r")}): no ring (Decision 65)`,
            });
    }
    return faults;
}

/** Any battlefield code file: no state word in capitals as text; card sigils drawn as tiles; --sigil-h from sigilH. */
export function checkCode(file, text) {
    const faults = [];
    const code = stripCode(text);
    const word = new RegExp(
        `(?:["'\`]|>)\\s*(${STATE_WORDS})\\b[^"'\`<\\n]*(?:["'\`]|<)`,
        "g",
    );
    for (const m of code.matchAll(word))
        faults.push({
            file,
            line: lineOf(code, m.index),
            why: `"${m[1]}" written as words: no words across a card; a state is a sigil (Decision 51 D8a)`,
        });
    // Spec 0238 -- in any letters, when it is the whole text of a piece on the battlefield
    // (the type line of a face-down card's bar says what it is: `bf-type`).
    for (const m of code.matchAll(
        new RegExp(`className="(?!bf-type")[^"]*\\bbf-[^"]*"[^>]*>\\s*(${STATE_WORDS})\\s*<`, "gi"),
    ))
        if (m[1] !== m[1].toUpperCase())
            faults.push({
                file,
                line: lineOf(code, m.index),
                why: `"${m[1]}" written as words: no words across a card; a state is a sigil (Decision 51 D8a)`,
            });
    for (const m of code.matchAll(
        /\/[a-z]*\.(?:test|exec)\(\s*[\w.?!]*\b(?:rulesText|oracleText)\b|\b(?:rulesText|oracleText)\)?[?!]?\.(?:match|matchAll|includes|search|indexOf|startsWith)\(/g,
    ))
        faults.push({
            file,
            line: lineOf(code, m.index),
            why: "looks for words in a card's rules text: what a card is or does comes from what the game sent",
        });
    for (const m of code.matchAll(/\bbf-(?:state|zone)\b/g))
        faults.push({
            file,
            line: lineOf(code, m.index),
            why: `the old word tag "${m[0]}" (Decision 51 D8a)`,
        });
    if (
        /["'`][^"'`]*\bbf-mark bf-sigil\b/.test(code) &&
        !code.includes("<SigilTile")
    )
        faults.push({
            file,
            line: lineOf(code, code.search(/\bbf-mark bf-sigil\b/)),
            why: "draws a card sigil (bf-mark bf-sigil) without <SigilTile> (Decision 65's tile)",
        });
    for (const m of code.matchAll(
        /\["--sigil-h" as string\]\s*:\s*([^,}\n]+)/g,
    )) {
        const v = m[1].trim();
        if (!/^(?:sigilH\(|h\b|h\.toFixed)/.test(v))
            faults.push({
                file,
                line: lineOf(code, m.index),
                why: `--sigil-h set from ${v}, not from sigilH(...) (never under ${MIN_PX} px)`,
            });
        else if (
            /^h\b/.test(v) &&
            !/\bsigilH\(|\bh: number\b|\bh\s*=\s*sigilH\(/.test(code)
        )
            faults.push({
                file,
                line: lineOf(code, m.index),
                why: "--sigil-h set from h, but nothing here makes h with sigilH(...)",
            });
    }
    return faults;
}

/**
 * Spec 0211 (Decision 85) -- one tap mark on the top-left corner: the middle
 * strip never holds tapped, the tap mark is drawn and placed by its own
 * rule, and the table has no gold TAP corner sign.
 */
export function checkTapMark(board, marks, sheet) {
    const faults = [];
    const b = stripCode(board.text);
    const strip = /<StateStrip marks=\{(\w+)\}/.exec(b);
    const made = strip
        ? new RegExp(`const ${strip[1]}\\s*=\\s*(\\w+)\\(`).exec(b)
        : null;
    if (!strip || !made || made[1] !== "middleSigils")
        faults.push({
            file: board.file,
            line: strip ? lineOf(b, strip.index) : 1,
            why: "the middle strip is not drawn from middleSigils(...): tapped is the corner's tap mark (Decision 85)",
        });
    const m = stripCode(marks.text);
    const fn = /export function middleSigils\([\s\S]*?\n\}(?=\r?\n|$)/.exec(m);
    if (!fn || !/!==\s*"tapped"/.test(fn[0]))
        faults.push({
            file: marks.file,
            line: fn ? lineOf(m, fn.index) : 1,
            why: "middleSigils does not leave \"tapped\" out of the middle strip (Decision 85)",
        });
    if (!/<TapMark\b/.test(b))
        faults.push({
            file: board.file,
            line: 1,
            why: "no <TapMark>: a tapped card wears the one tap mark on its top-left corner (Decision 85)",
        });
    for (const pay of b.matchAll(/<PaySign tone=\{k\.act\.pay\.tone\} \/>/g)) {
        const before = b.slice(Math.max(0, pay.index - 200), pay.index);
        if (!/k\.act\.pay\.tone !== "tap"/.test(before))
            faults.push({
                file: board.file,
                line: lineOf(b, pay.index),
                why: "the table's pay sign does not leave the TAP tone out: the gold TAP corner badge is gone (Decision 85)",
            });
    }
    const tap = cssRules(sheet.text).find((r) => r.selector === ".bf-tap");
    if (
        !tap ||
        !/left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--tap-left/.test(tap.body) ||
        !/top:\s*calc\(var\(--card-h\)\s*\*\s*var\(--tap-top/.test(tap.body) ||
        /top:\s*50%/.test(tap.body)
    )
        faults.push({
            file: sheet.file,
            line: tap ? tap.line : 1,
            why: "no `.bf-tap` rule placing the tap mark at --tap-left / --tap-top (the top-left corner, Decision 85)",
        });
    return faults;
}

/**
 * Spec 0216 (Decision 91 Q4 A) -- the "seen" eye is the mark tile: no round,
 * ringed pay sign for it, `<SeenMark` drawn, `.bf-seen` placed by its
 * variables and ringless.
 */
export function checkSeenMark(board, paySign, sheet) {
    const faults = [];
    const b = stripCode(board.text);
    const pay = stripCode(paySign.text);
    for (const m of b.matchAll(/<PaySign\b[^>]*\bseen\b[^>]*\/>/g))
        faults.push({
            file: board.file,
            line: lineOf(b, m.index),
            why: "the seen eye drawn as the round pay sign: it is the mark tile, no ring (Decision 91 Q4 A)",
        });
    if (/\bseen\??\s*:|bf-seen-sign/.test(pay))
        faults.push({
            file: paySign.file,
            line: 1,
            why: "PaySign takes `seen` again: the seen eye is SeenMark, the mark tile (Decision 91 Q4 A)",
        });
    if (!/<SeenMark\b/.test(b))
        faults.push({
            file: board.file,
            line: 1,
            why: "no <SeenMark>: a hand card the other player has seen wears the eye on its mark tile (Decision 91 Q4 A)",
        });
    const seen = cssRules(sheet.text).find((r) => r.selector === ".bf-seen");
    if (
        !seen ||
        !/left:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-left/.test(seen.body) ||
        !/top:\s*calc\(var\(--card-h\)\s*\*\s*var\(--seen-edge/.test(seen.body) ||
        /(?:^|[;\s])border(?:-width)?\s*:|border-radius\s*:\s*50%/.test(seen.body)
    )
        faults.push({
            file: sheet.file,
            line: seen ? seen.line : 1,
            why: "no ringless `.bf-seen` rule placing the eye at --seen-left / --seen-edge (Decision 91 Q4 A)",
        });
    return faults;
}

/**
 * Spec 0227 (Decision 98 S4 A, Canvas 41) -- the pile fan's foretold, plotted
 * and usable-from-there marks are the mark tile (`<FanMark`, the bone rim),
 * never spec 0087's gold-rimmed square.
 */
export function checkFanMarks(fan, sheet) {
    const faults = [];
    const f = stripCode(fan.text);
    f.split("\n").forEach((line, i) => {
        const g = GOLD_OR_THEIRS.exec(line);
        if (g)
            faults.push({
                file: fan.file,
                line: i + 1,
                why: `the pile fan reads ${g[0]}: its marks are the mark tile, never gold (Decision 98 S4 A)`,
            });
        if (/bf-fan-square/.test(line))
            faults.push({
                file: fan.file,
                line: i + 1,
                why: "the pile fan draws spec 0087's gold-rimmed square: its marks are <FanMark> (Decision 98 S4 A)",
            });
    });
    if (!/<FanMark\b/.test(f))
        faults.push({
            file: fan.file,
            line: 1,
            why: "no <FanMark>: a foretold, plotted or usable-from-there card wears its mark on the mark tile (Decision 98 S4 A)",
        });
    for (const r of cssRules(sheet.text)) {
        if (/\.bf-fan-square\b/.test(r.selector))
            faults.push({
                file: sheet.file,
                line: r.line,
                why: `"${r.selector}": spec 0087's gold-rimmed square is gone; the fan's marks are .bf-fan-mark (Decision 98 S4 A)`,
            });
        if (
            /\.bf-fan-mark\b/.test(r.selector) &&
            /(?:^|[;\s])border(?:-width|-color)?\s*:/.test(r.body)
        )
            faults.push({
                file: sheet.file,
                line: r.line,
                why: `"${r.selector}" draws a rim of its own: the mark tile's rim is its group's (Decision 98 S4 A)`,
            });
    }
    return faults;
}

/**
 * Spec 0220 (Decision 95 S1 A, S2 A) -- a protection or hexproof sigil holds
 * what it names (a colour's mana symbol, a claw, a gear, a star), and several
 * regeneration shields carry their count.
 */
export function checkHolds(marks, sigils, emblems) {
    const faults = [];
    const m = stripCode(marks.text);
    const s = stripCode(sigils.text);
    const e = stripCode(emblems.text);
    const THREE = ["creatures", "artifacts", "everything"];
    const fn = (text, name) =>
        new RegExp(
            `(?:export )?function ${name}\\([\\s\\S]*?\\n\\}(?=\\r?\\n|$)`,
        ).exec(text);
    const kw = fn(m, "keywordMark");
    if (
        !kw ||
        !/id === "protection" \|\| id === "hexproof"/.test(kw[0]) ||
        !/protectionColours\(/.test(kw[0]) ||
        !/holdsOf\(/.test(kw[0])
    )
        faults.push({
            file: marks.file,
            line: kw ? lineOf(m, kw.index) : 1,
            why: "keywordMark does not give protection and hexproof what they name (protectionColours and holdsOf): Decision 95 S1 A",
        });
    const holdsOf = fn(m, "holdsOf");
    for (const what of THREE)
        if (!holdsOf || !new RegExp(`return "${what}"`).test(holdsOf[0]))
            faults.push({
                file: marks.file,
                line: holdsOf ? lineOf(m, holdsOf.index) : 1,
                why: `holdsOf does not name "${what}" (a claw, a gear, a star): Decision 95 S1 A`,
            });
    const type = /export type Holds = ([^;]+);/.exec(e);
    const pic = fn(e, "holdsPicture");
    for (const what of THREE) {
        if (!type || !type[1].includes(`"${what}"`))
            faults.push({
                file: emblems.file,
                line: type ? lineOf(e, type.index) : 1,
                why: `the Holds type has no "${what}": Decision 95 S1 A`,
            });
        if (!pic || !new RegExp(`case "${what}":`).test(pic[0]))
            faults.push({
                file: emblems.file,
                line: pic ? lineOf(e, pic.index) : 1,
                why: `holdsPicture draws nothing for "${what}" (a claw, a gear, a star): Decision 95 S1 A`,
            });
    }
    const body = fn(s, "sigilBody");
    const hex = body ? /if \(id === "hexproof"\) \{[\s\S]*?\n {2}\}/.exec(body[0]) : null;
    const pro = body ? /if \(id === "protection"\) \{[\s\S]*?\n {2}\}/.exec(body[0]) : null;
    if (!hex || !/protectionMana\(/.test(hex[0]) || !/holdsPicture\(/.test(hex[0]))
        faults.push({
            file: sigils.file,
            line: body ? lineOf(s, body.index) : 1,
            why: "sigilBody draws hexproof without the mana symbol or the picture it names: Decision 95 S1 A",
        });
    if (!pro || !/holdsPicture\(/.test(pro[0]))
        faults.push({
            file: sigils.file,
            line: body ? lineOf(s, body.index) : 1,
            why: "sigilBody draws protection without the picture it names (a claw, a gear, a star): Decision 95 S1 A",
        });
    const column = fn(m, "columnSigils");
    const regen = column ? /state\(\s*"regen"[\s\S]*?\);/.exec(column[0]) : null;
    if (!regen || !/n: shields/.test(regen[0]))
        faults.push({
            file: marks.file,
            line: column ? lineOf(m, column.index) : 1,
            why: "several regeneration shields drawn without their count (n: shields), as prevent and sprocket: Decision 95 S2 A",
        });
    return faults;
}

// --- over the repository ------------------------------------------------------

function* files(dir) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) yield* files(p);
        else if (/\.(css|tsx?)$/.test(name) && !SKIP.test(p)) yield p;
    }
}

const rel = (p) => relative(root, p).replace(/\\/g, "/");
const read = (name) => readFileSync(gameFile(BATTLEFIELD, name), "utf8");

export function checkRepo() {
    const faults = [];
    faults.push(
        ...checkSigilsSource(
            rel(gameFile(BATTLEFIELD, "sigils.tsx")),
            read("sigils.tsx"),
        ),
    );
    faults.push(
        ...checkSigilParts(
            rel(gameFile(BATTLEFIELD, "SigilParts.tsx")),
            read("SigilParts.tsx"),
        ),
    );
    faults.push(
        ...checkTile(
            rel(gameFile(BATTLEFIELD, "SigilTile.tsx")),
            read("SigilTile.tsx"),
        ),
    );
    faults.push(
        ...checkEmblems(
            rel(gameFile(BATTLEFIELD, "sigilEmblems.tsx")),
            read("sigilEmblems.tsx"),
            read("sigils.tsx"),
        ),
    );
    for (const name of SIGIL_FILES)
        faults.push(
            ...checkSigilFile(rel(gameFile(BATTLEFIELD, name)), read(name)),
        );
    faults.push(
        ...checkTapMark(
            { file: rel(gameFile(BATTLEFIELD, "tableCard.tsx")), text: read("tableCard.tsx") },
            { file: rel(gameFile(BATTLEFIELD, "marks.tsx")), text: read("marks.tsx") },
            {
                file: rel(gameFile(BATTLEFIELD, "cardFace.css")),
                text: read("cardFace.css"),
            },
        ),
    );
    faults.push(
        ...checkHolds(
            { file: rel(gameFile(BATTLEFIELD, "marks.tsx")), text: read("marks.tsx") },
            { file: rel(gameFile(BATTLEFIELD, "sigils.tsx")), text: read("sigils.tsx") },
            {
                file: rel(gameFile(BATTLEFIELD, "sigilEmblems.tsx")),
                text: read("sigilEmblems.tsx"),
            },
        ),
    );
    faults.push(
        ...checkSeenMark(
            { file: rel(gameFile(BATTLEFIELD, "handCard.tsx")), text: read("handCard.tsx") },
            { file: rel(gameFile(BATTLEFIELD, "PaySign.tsx")), text: read("PaySign.tsx") },
            {
                file: rel(gameFile(BATTLEFIELD, "cardFace.css")),
                text: read("cardFace.css"),
            },
        ),
    );
    faults.push(
        ...checkFanMarks(
            { file: rel(gameFile(BATTLEFIELD, "FanCards.tsx")), text: read("FanCards.tsx") },
            {
                file: rel(gameFile(BATTLEFIELD, "fans.css")),
                text: read("fans.css"),
            },
        ),
    );
    for (const p of files(BATTLEFIELD)) {
        const text = readFileSync(p, "utf8");
        if (p.endsWith(".css")) faults.push(...checkSheet(rel(p), withLookTokens(text)));
        // The rule that sizes every card sigil must be there to be held.
        if (
            p.endsWith("marks.css") &&
            !cssRules(text).some((r) => r.selector === ".bf-mark")
        )
            faults.push({
                file: rel(p),
                line: 1,
                why: "no `.bf-mark` rule sizing the sigils",
            });
        else faults.push(...checkCode(rel(p), text));
    }
    return faults;
}

function selfTest() {
    let cases = 0;
    const expect = (got, n, what) => {
        cases += 1;
        if (got.length !== n) {
            console.error(
                `self-test: ${what}: expected ${n} fault(s), got ${got.length}`,
                got,
            );
            process.exit(1);
        }
    };
    const sigils = read("sigils.tsx");
    const parts = read("SigilParts.tsx");
    const tile = read("SigilTile.tsx");
    const emblems = read("sigilEmblems.tsx");
    // The parts of battlefield.css that draw the sigils.
    const sheet = ["cardFace.css", "marks.css", "fans.css"].map(read).join("\n");
    // The real files are clean ...
    expect(checkSigilsSource("s", sigils), 0, "sigils.tsx as it is");
    expect(checkSigilParts("p", parts), 0, "SigilParts.tsx as it is");
    expect(checkTile("t", tile), 0, "SigilTile.tsx as it is");
    expect(checkEmblems("e", emblems, sigils), 0, "sigilEmblems.tsx as it is");
    // ... and each planted fault is caught.
    // Spec 0238 (deep dive 3, finding 12): each gap it found, planted.
    const rule = (body) => checkSheet("a.css", `.bf-sigil-x {\n  ${body};\n}\n`);
    expect(rule("transform: scale(0.5)"), 1, "a sigil shrunk by its transform");
    expect(rule("scale: 0.5"), 1, "a sigil shrunk by scale");
    expect(rule("scale: 60%"), 1, "a sigil shrunk by a percentage");
    expect(rule("transform: scale(1.2)"), 0, "a sigil grown");
    expect(rule("color: var(--c-main-top)"), 1, "the main button's gold");
    expect(rule("color: var(--c-sigil-ink)"), 0, "the sigils' own ink");
    const piece = (text) => checkCode("x.tsx", text);
    expect(piece('const a = <span className="bf-across">Attacking</span>;'), 1, "a state word across a card");
    expect(piece('const a = <span className="gs-note">Attacking</span>;'), 0, "a state word in a note");
    expect(piece("const f = (c) => /flying/i.test(c.rulesText);"), 1, "flying read from the rules text");
    expect(piece('const f = (c) => c.rulesText?.includes("flying");'), 1, "flying looked for in the rules text");
    expect(piece("const a = <p>{c.rulesText}</p>;"), 0, "the rules text shown");
    // Spec 0223: a gold shadow named from look-tokens.css is still seen (read with its value).
    expect(
        checkSheet(
            "a.css",
            withLookTokens(".bf-sigil-x {\n  box-shadow: var(--shadow-mote-gold);\n}\n"),
        ).filter((f) => /never gold/.test(f.why)),
        1,
        "a gold shadow behind a look token on a sigil rule",
    );
    expect(
        checkSigilsSource(
            "s",
            sigils.replace(
                '"block" | "tapped";',
                '"block" | "tapped" | "gold";',
            ),
        ),
        1,
        "a gold rim in SigilRim",
    );
    expect(
        checkSigilsSource(
            "s",
            sigils.replace("bone: COLOUR.bone,", "bone: COLOUR.gold,"),
        ),
        1,
        "a rim coloured gold",
    );
    expect(
        checkSigilsSource(
            "s",
            sigils.replace('flying: k(4, "orange"', 'flying: k(4, "violet"'),
        ),
        1,
        "a combat sigil on the violet rim",
    );
    expect(
        checkSigilsSource(
            "s",
            sigils.replace(
                'hexproof: k(\n    2,\n    "ice"',
                'hexproof: k(\n    2,\n    "bone"',
            ),
        ),
        1,
        "a protection sigil on the bone rim",
    );
    expect(
        checkSigilFile("f", "const c = COLOUR.gold;\n"),
        1,
        "gold read in a sigil file",
    );
    expect(
        checkSigilFile("f", 'const c = "var(--c-theirs-text)";\n'),
        1,
        "theirs read in a sigil file",
    );
    expect(
        checkSigilFile("f", "// COLOUR.gold in a comment\n"),
        0,
        "gold in a comment",
    );
    expect(
        checkSigilFile(
            "f",
            "const MANA: Record<string, string> = {\n  W: COLOUR.gold88d,\n};\nconst r = COLOUR.gold;\n",
        ),
        1,
        "protection's white mana passes, a gold beside it does not",
    );
    expect(
        checkSigilFile("f", "const k = card.oracleText;\n"),
        1,
        "rules text read",
    );
    expect(
        checkSigilFile("f", "const k = card.text;\n"),
        1,
        "a card's .text read",
    );
    expect(
        checkSigilParts(
            "p",
            parts.replace("SIGIL_MIN_PX = 20", "SIGIL_MIN_PX = 16"),
        ),
        1,
        "a 16 px floor",
    );
    expect(
        checkSigilParts(
            "p",
            parts.replace(
                "Math.max(SIGIL_H, SIGIL_MIN_PX / drawnH)",
                "SIGIL_H",
            ),
        ),
        1,
        "sigilH without the floor",
    );
    expect(checkSheet("a.css", sheet), 0, "the sigils' sheets as they are");
    expect(
        checkSheet(
            "a.css",
            ".bf-mark {\n  width: 18px;\n  height: calc(var(--card-h) * var(--sigil-h, 0.17));\n}\n",
        ),
        2,
        "a sigil 18 px wide, not grown with the card",
    );
    expect(
        checkSheet("a.css", ".gs-mark-tile {\n  width: 16px;\n}\n"),
        1,
        "a plate row's tile 16 px",
    );
    expect(
        checkSheet("a.css", ".bf-tile-rim {\n  stroke: var(--c-gold);\n}\n"),
        1,
        "a gold tile rim",
    );
    expect(
        checkSheet(
            "a.css",
            ".bf-mark[data-lit] {\n  outline: 2px solid var(--c-theirs);\n}\n",
        ),
        1,
        "a theirs ring on a sigil",
    );
    expect(
        checkSheet("a.css", ".bf-rim-bone {\n  --rim: var(--c-gold-81);\n}\n"),
        2,
        "the bone rim made gold (a gold in a sigil rule, not its own colour)",
    );
    expect(
        checkSheet("a.css", ".bf-rim-gold {\n  --rim: var(--c-gold);\n}\n"),
        2,
        "a gold rim class (gold, and not a rim)",
    );
    expect(
        checkSheet("a.css", ".bf-state {\n  top: 40%;\n}\n"),
        1,
        "the old word tag back",
    );
    expect(
        checkSheet("a.css", '.bf-card::after {\n  content: "TAPPED";\n}\n'),
        1,
        "a word written by a sheet",
    );
    expect(
        checkSheet(
            "a.css",
            ".bf-gem {\n  background: var(--c-gold);\n  width: 12px;\n}\n",
        ),
        0,
        "a gold gem is an aim mark, not a sigil",
    );
    expect(
        checkTile(
            "t",
            tile.replace('<path className="bf-tile-rim" d={O19} />', ""),
        ),
        1,
        "a card tile without its rim light",
    );
    expect(
        checkTile(
            "t",
            tile.replace("const O9 = oct(9);", "const O9 = round(9);"),
        ),
        1,
        "a round face",
    );
    expect(
        checkTile(
            "t",
            tile.replace(
                "card: { at: 12, scale: 4",
                "card: { at: 24, scale: 3",
            ),
        ),
        1,
        "a 60% emblem",
    );
    expect(
        checkEmblems(
            "e",
            emblems.replace("  sprocket: (", "  sprocketx: ("),
            sigils,
        ),
        1,
        "a sigil with no emblem",
    );
    expect(
        checkEmblems(
            "e",
            emblems.replace(
                '<circle className="f" cx="12" cy="12" r="4" />',
                '<circle className="s" cx="12" cy="12" r="11" />',
            ),
            sigils,
        ),
        1,
        "a ring round the emblem",
    );
    expect(
        checkCode(
            "a.tsx",
            'const w = <span className="bf-word">TAPPED</span>;\n',
        ),
        1,
        "TAPPED across a card",
    );
    expect(
        checkCode("a.tsx", 'const label = "TARGET";\n'),
        1,
        "TARGET as a string",
    );
    expect(
        checkCode("a.tsx", "// the old TARGET tag\nconst x = LEVEL.target;\n"),
        0,
        "a comment and a name",
    );
    expect(
        checkCode("a.tsx", 'const c = "bf-state";\n'),
        1,
        "the old word tag's class",
    );
    expect(
        checkCode("a.tsx", "const c = `bf-mark bf-sigil bf-rim-${r}`;\n"),
        1,
        "a card sigil with no tile",
    );
    expect(
        checkCode("a.tsx", 'const s = { ["--sigil-h" as string]: "0.10" };\n'),
        1,
        "--sigil-h set to a number",
    );
    expect(
        checkCode(
            "a.tsx",
            'const h = sigilH(d);\nconst s = { ["--sigil-h" as string]: h.toFixed(4) };\n',
        ),
        0,
        "--sigil-h from sigilH",
    );
    // Spec 0211 -- one tap mark.
    const tapCase = (board, marks, css) =>
        checkTapMark(
            { file: "Board.tsx", text: board },
            { file: "marks.tsx", text: marks },
            { file: "battlefield.css", text: css },
        );
    const boardText = read("tableCard.tsx");
    const marksText = read("marks.tsx");
    expect(tapCase(boardText, marksText, sheet), 0, "the tap mark as it is");
    expect(
        tapCase(
            boardText.replace("const strip = middleSigils(lead);", "const strip = stripSigils(lead);"),
            marksText,
            sheet,
        ),
        1,
        "the strip drawn with tapped in it",
    );
    expect(
        tapCase(boardText, marksText.replace('m.sigil !== "tapped"', 'm.sigil !== "none"'), sheet),
        1,
        "middleSigils keeping tapped",
    );
    expect(
        tapCase(boardText.replace(/<TapMark\b/g, "<Nothing"), marksText, sheet),
        1,
        "no tap mark drawn",
    );
    expect(
        tapCase(
            boardText.replace('k.act.pay && k.act.pay.tone !== "tap" &&', "k.act.pay &&"),
            marksText,
            sheet,
        ),
        1,
        "the gold TAP corner sign back",
    );
    expect(
        tapCase(
            boardText,
            marksText,
            sheet.replace(
                "top: calc(var(--card-h) * var(--tap-top, -0.038));",
                "top: 50%;",
            ),
        ),
        1,
        "the tap mark back in the middle",
    );
    // Spec 0216 -- the seen eye on the mark tile.
    const seenCase = (board, pay, css) =>
        checkSeenMark(
            { file: "Board.tsx", text: board },
            { file: "PaySign.tsx", text: pay },
            { file: "battlefield.css", text: css },
        );
    const payText = read("PaySign.tsx");
    const handText = read("handCard.tsx");
    expect(seenCase(handText, payText, sheet), 0, "the seen eye as it is");
    expect(
        seenCase(
            handText.replace(
                '<SeenMark h={sigilH(k.drawnH)} corner="top-left" />',
                '<PaySign tone="reveal" seen corner="top-left" />',
            ),
            payText,
            sheet,
        ),
        1,
        "the round seen sign back in your hand",
    );
    expect(
        seenCase(handText.replace(/<SeenMark\b/g, "<Nothing"), payText, sheet),
        1,
        "no seen mark drawn",
    );
    expect(
        seenCase(
            handText,
            payText.replace("  tone: PayTone;", "  tone: PayTone;\n  seen?: boolean;"),
            sheet,
        ),
        1,
        "PaySign taking seen again",
    );
    expect(
        seenCase(
            handText,
            payText,
            sheet.replace(
                "  pointer-events: none;\n}\n.bf-seen.bf-seen-bottom-left",
                "  pointer-events: none;\n  border: 2px solid currentColor;\n}\n.bf-seen.bf-seen-bottom-left",
            ),
        ),
        1,
        "a white ring round the seen eye",
    );
    expect(
        checkSigilsSource("s", sigils.replace('seen: k(null, "bone"', 'seen: k(null, "violet"')),
        1,
        "the seen eye on another rim",
    );
    // Spec 0227 -- the pile fan's marks on the mark tile, never the gold square.
    const fanText = read("FanCards.tsx");
    const fanCase = (fan, css) =>
        checkFanMarks({ file: "FanCards.tsx", text: fan }, { file: "battlefield.css", text: css });
    expect(fanCase(fanText, sheet), 0, "the pile fan's marks as they are");
    expect(
        fanCase(
            fanText.replace(
                "{square && <FanMark kind={square} h={sigilH(box.h)} />}",
                '{square && (\n        <span className="bf-fan-square" data-square={square}>\n          <svg viewBox="0 0 24 24"><circle r="3" fill={COLOUR.gold} /></svg>\n        </span>\n      )}',
            ),
            sheet,
        ),
        3,
        "spec 0087's gold square back in the fan (the square, its gold, no FanMark)",
    );
    expect(
        fanCase(
            fanText,
            sheet +
                "\n.bf-fan-square {\n  border: 1.5px solid var(--c-gold-81);\n}\n",
        ),
        1,
        "the gold square's style rule back",
    );
    expect(
        checkSheet(
            "battlefield.css",
            ".bf-fan-mark {\n  border: 1.5px solid var(--c-gold-81);\n}\n",
        ),
        1,
        "a gold rim on the fan's mark tile",
    );
    expect(
        fanCase(
            fanText,
            sheet.replace(
                "  bottom: calc(var(--card-h) * 0.2);\n  z-index: var(--inside-mid);",
                "  bottom: calc(var(--card-h) * 0.2);\n  border: 1px solid var(--c-bone);\n  z-index: var(--inside-mid);",
            ),
        ),
        1,
        "a rim of its own on the fan's mark",
    );
    expect(
        checkSigilsSource(
            "s",
            sigils.replace(/foretold: k\(\s*null,\s*"bone"/, 'foretold: k(null, "violet"'),
        ),
        1,
        "the foretold mark on another rim",
    );
    // Spec 0220 -- what a sigil holds, and the shields' count.
    const holdsCase = (mk, sg, em) =>
        checkHolds({ file: "m", text: mk }, { file: "s", text: sg }, { file: "e", text: em });
    expect(holdsCase(marksText, sigils, emblems), 0, "what the sigils hold as it is");
    expect(
        holdsCase(
            marksText.replace('id === "protection" || id === "hexproof"', 'id === "protection"'),
            sigils,
            emblems,
        ),
        1,
        "hexproof from black back to the plain picture",
    );
    expect(
        holdsCase(marksText.replace('return "artifacts";', "return null;"), sigils, emblems),
        1,
        "protection from artifacts with no gear",
    );
    expect(
        holdsCase(marksText, sigils, emblems.replace('case "everything":', 'case "nothing":')),
        1,
        "no star drawn for everything",
    );
    expect(
        holdsCase(
            marksText,
            sigils.replace("{protectionMana(colours ?? [], HEX_Y)}", "{null}"),
            emblems,
        ),
        1,
        "hexproof drawn without its mana symbol",
    );
    expect(
        holdsCase(marksText.replace("shields > 1 ? { n: shields } : {}", "{}"), sigils, emblems),
        1,
        "two regeneration shields with no count",
    );
    const live = checkRepo();
    if (live.length > 0) {
        console.error("self-test: the repository itself has faults:", live);
        process.exit(1);
    }
    console.log(
        `check-sigils self-test: OK (${cases} cases, repository clean)`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const faults = checkRepo();
        if (faults.length > 0) {
            for (const f of faults)
                console.error(`${f.file}:${f.line}: ${f.why}`);
            console.error(
                `\ncheck-sigils: ${faults.length} fault(s). Sigils keep one language: rims by group, never gold or theirs, never under 20 px, the cut-corner tile, no words across a card, read from the game (spec 0209, AGENTS UI-014).`,
            );
            process.exit(1);
        }
        console.log(
            "check-sigils: every sigil keeps its rim, its 20 px floor and its tile; no words across a card",
        );
    }
}
