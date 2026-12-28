// Spec 0238 (Phase 12 Decision 103, deep dive 3 B2, B11 and B14; AGENTS UI-018)
// -- every movement on the game screen obeys the player's reduced-motion
// setting, and one helper reads it (frontend/src/battlefield/motion/reducedMotion.ts).
//
// Fails the build when:
//
//   IN A STYLE SHEET (frontend/src/battlefield/*.css)
//   - a rule runs an animation whose keyframes MOVE something (MOVES below:
//     transform, translate, scale, rotate, a place, a size, a drawn line), or one that
//     never ends (a glow that breathes for ever), or
//   - transitions something that moves (or `all`),
//   and no `@media (prefers-reduced-motion: reduce)` rule stops it for that
//   same piece: one at least as strong and further down, that sets the
//   animation or transition to `none` (or another animation, which is then
//   judged itself), or hides the piece or what it sits in. A rule inside
//   `@media (prefers-reduced-motion: no-preference)` is still already.
//   A change of colour, light or opacity that ends is not movement, and stays.
//
//   IN THE CODE (frontend/src/battlefield/*.ts, *.tsx; tests, dev pages and
//   catalog/ aside)
//   - a file asks `matchMedia` for the setting itself instead of the helper;
//   - `.animate(...)` is called with no `reducedMotion()` (or a value made
//     from it) read in the function that makes the movement, or in an
//     effect or handler round it. Unless the call is a clock that shows
//     nothing, it is in ALLOW_CODE with the reason.
//
// What it can't see -- whether a guard is the right way round, or a class the
// page never wears -- the browser spec sees: e2e/reduced-motion.spec.ts lists
// everything that really moves on /dev/board and /dev/catalog.
//
//   node ci/look/check-motion.mjs              over the repository
//   node ci/look/check-motion.mjs --root <dir> over another checkout (the bite check)
//   node ci/look/check-motion.mjs --self-test  planted faults are caught, clean text passes
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gameCss, gameFiles } from "./game-scope.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const ts = createRequire(join(here, "frontend", "package.json"))("typescript");

/** The properties that move a piece, or draw a line along. */
const MOVES =
    /^(?:transform|translate|scale|rotate|offset(?:-distance|-path)?|top|right|bottom|left|inset(?:-[\w-]+)?|(?:min-|max-)?(?:width|height)|margin(?:-[\w-]+)?|padding(?:-[\w-]+)?|background-position(?:-[xy])?|stroke-dashoffset|stroke-width|clip-path|all)$/;

/**
 * Movements in the sheets that stay with reduced motion, or are stopped where no
 * sheet can say it: [selector, reason]. Each must still be found, or it is stale.
 */
export const ALLOW_CSS = [
    // Clocks: they tell the time left, so they go on.
    [".gs-coin-ring", "a clock: the seconds left on the button"],
    [".bf-stack-rest .gs-coin-ring", "a clock: the rest before the next answer"],
    [".gs-reveal-drain", "a clock: how long the restart's window holds the table"],
];

/**
 * Parts whose own rule does not name the piece they sit in: [selector, the
 * piece]. The piece must really be hidden by a reduced-motion rule
 * (`display: none`); which piece it is, the .tsx named says.
 */
export const PART_OF = [
    [".bf-mote", ".bf-motes"], // marksDrawn.tsx Motes
    [".bf-merge-flash", ".bf-merge"], // Board.tsx, the fusions
    [".bf-merge-ring", ".bf-merge"],
    [".bf-merge-spark", ".bf-merge"],
    [".bf-beam-glint-dot", ".bf-beam-glint"], // Arrows.tsx BeamLife
    [".bf-beam-mote", ".bf-beam-motes"],
    [".gs-curse-light-core", ".gs-curse-light"], // PlateRows.tsx useCurseLight
];

/**
 * `.animate()` calls whose guard is read where they are started, not round
 * the call: [file, enclosing function, how many, where the guard is]. One
 * more call in that function fails, so it is looked at.
 */
export const ALLOW_CODE = [
    ["CardBadges.tsx", "playGone", 1, "Board.tsx makes `goneMarks` only past its reducedMotion() guard (spec 0085)"],
    ["CardBadges.tsx", "playBadges", 4, "Board.tsx makes `sizePlaying` only past its reducedMotion() guard (spec 0078)"],
    ["SizeFigure.tsx", "runSizeLooks", 4, "Board.tsx makes `sizePlaying` only past its reducedMotion() guard (spec 0078)"],
    ["CastingCard.tsx", "CastingCard", 1, "the step aside: its run is made with reducedMotion() (`still`), see-through and no slide (spec 0091)"],
    ["plateEnd.tsx", "EndEnter", 1, "the end's start is -1 with reduced motion (GameScreen `setEndStart(-1)`)"],
    ["plateEnd.tsx", "usePlateEnd", 1, "the end's start is -1 with reduced motion (GameScreen `setEndStart(-1)`)"],
    ["OpeningHand.tsx", "OpeningGhost", 2, "ghosts are made only past useWindowMotion's reducedMotion() guard"],
    ["breathMotion.ts", "followCards", 1, "copies movements already running on the card: none run with reduced motion"],
    ["flights.tsx", "PlayerFlights", 9, "play() is called only when reducedMotion() is false"],
    ["playerMarks.tsx", "DungeonMap", 2, "`step` is set only past its reducedMotion() guard"],
    ["turnStart.tsx", "Rolling", 2, "`old` is set only when reducedMotion() is false"],
    ["turnStart.tsx", "TurnSweep", 1, "`sweeping` is set only when reducedMotion() is false"],
    // Spec 0306 -- the Board's own movements, each called by it only past its `!still` guard.
    ["drawn.ts", "glide", 1, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["drawn.ts", "tickBadge", 2, "Board.tsx ticks only past its `!still` guard"],
    ["drawn.ts", "tickMany", 2, "playStack.ts ticks only past its `!still` guard"],
    ["drawn.ts", "tickTile", 2, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["Board.tsx", "Board", 1, "pulseSquare: every caller asks reducedMotion() first (playDamage, playFights, playSurvive, the refused ward and menace)"],
    ["playAlive.ts", "playAlive", 2, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playDeaths.ts", "playDeaths", 1, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playFights.ts", "playFightsOf", 3, "playDamage.ts plans no fight when reducedMotion() is true"],
    ["playLandings.ts", "playLandings", 3, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playMoves.ts", "playMoves", 3, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playPiles.ts", "playOutOfPiles", 1, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playResolved.ts", "playResolved", 2, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["tokensMade.ts", "readTokensMade", 2, "Board.tsx plays a board's changes only past its `!still` guard"],
    ["playFans.ts", "playFans", 12, "Board.tsx plays the fans only past its `!still` guard"],
    ["GhostCard.tsx", "GhostCard", 1, "`unseen` is set only past Board.tsx's `!still` guard"],
    ["marksDrawn.tsx", "FightMarkDrawn", 1, "Board.tsx makes a fight's marks only past its reducedMotion() guard"],
    ["marksDrawn.tsx", "ReturnMarkView", 1, "Board.tsx makes the marks only past its `!still` guard"],
];

const blank = (s) => s.replace(/[^\n]/g, " ");
const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** Split at top-level commas. */
function commas(s) {
    const out = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i <= s.length; i++) {
        if (s[i] === "(") depth++;
        else if (s[i] === ")") depth--;
        if (i === s.length || (s[i] === "," && depth === 0)) {
            out.push(s.slice(from, i).trim().replace(/\s+/g, " "));
            from = i + 1;
        }
    }
    return out.filter(Boolean);
}

/** Every rule of a sheet: { selectors, decls: [[prop, value]], media, line, at }, and its keyframes. */
export function parseSheet(text) {
    const t = text.replace(/\/\*[\s\S]*?\*\//g, blank);
    const rules = [];
    const frames = new Map();
    const declsOf = (body) =>
        body
            .split(";")
            .map((d) => /^\s*([\w-]+)\s*:\s*([\s\S]+)$/.exec(d))
            .filter(Boolean)
            .map((m) => [m[1], m[2].replace(/\s+/g, " ").trim()]);
    const walk = (from, to, media) => {
        let i = from;
        while (i < to) {
            const open = t.indexOf("{", i);
            if (open < 0 || open >= to) return;
            const semi = t.lastIndexOf(";", open);
            const start = Math.max(i, semi >= i ? semi + 1 : i);
            const pre = t.slice(start, open).trim().replace(/\s+/g, " ");
            let depth = 1;
            let j = open + 1;
            for (; j < to && depth; j++) depth += t[j] === "{" ? 1 : t[j] === "}" ? -1 : 0;
            const kf = /^@keyframes ([\w-]+)/.exec(pre);
            if (kf) {
                // The same value in every frame is a place, not a movement.
                const seen = new Map();
                const steps = [...t.slice(open + 1, j - 1).matchAll(/([^{}]*)\{([^{}]*)\}/g)];
                for (const m of steps)
                    for (const [p, v] of declsOf(m[2]))
                        if (MOVES.test(p)) seen.set(p, [...(seen.get(p) ?? []), v]);
                const moved = [...seen].filter(
                    ([, v]) => steps.length < 2 || v.length < steps.length || new Set(v).size > 1,
                );
                frames.set(kf[1], new Set(moved.map(([p]) => p)));
            } else if (pre.startsWith("@")) walk(open + 1, j - 1, media ? `${media} ${pre}` : pre);
            else
                rules.push({
                    selectors: commas(pre),
                    decls: declsOf(t.slice(open + 1, j - 1)),
                    media: media ?? "",
                    line: lineOf(t, open),
                    at: open,
                });
            i = j;
        }
    };
    walk(0, t.length, null);
    return { rules, frames };
}

/** One compound selector's simple parts. */
const partsOf = (compound) =>
    compound.match(/::?[\w-]+(?:\([^()]*(?:\([^()]*\)[^()]*)*\))?|\.[\w-]+|#[\w-]+|\[[^\]]*\]|^[a-z][\w-]*|\*/gi) ?? [];
/** A selector's compounds, last one the subject. */
const compoundsOf = (sel) => {
    const out = [];
    let depth = 0;
    let cur = "";
    for (const c of sel) {
        if (c === "(" || c === "[") depth++;
        if (c === ")" || c === "]") depth--;
        if (depth === 0 && /[\s>+~]/.test(c)) {
            if (cur) out.push(cur);
            cur = "";
        } else cur += c;
    }
    if (cur) out.push(cur);
    return out;
};
/** [ids, classes, elements], near enough for these sheets. */
export function specificity(sel) {
    const n = [0, 0, 0];
    for (const c of compoundsOf(sel))
        for (const p of partsOf(c)) {
            if (p.startsWith("::")) n[2]++;
            else if (/^:where\(/.test(p)) continue;
            else if (/^:(?:not|is|has)\(/.test(p)) {
                const inner = commas(p.slice(p.indexOf("(") + 1, -1)).map(specificity);
                const top = inner.sort(cmp).pop() ?? [0, 0, 0];
                top.forEach((v, i) => (n[i] += v));
            } else if (p.startsWith("#")) n[0]++;
            else if (/^[.:[]/.test(p)) n[1]++;
            else if (p !== "*") n[2]++;
        }
    return n;
}
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const within = (a, b) => partsOf(a).every((p) => partsOf(b).includes(p));

/** Does [q] match whatever [s] matches? (its subject and its ancestors all asked of [s] too) */
function covers(q, s) {
    const a = compoundsOf(q);
    const b = compoundsOf(s);
    if (!within(a.at(-1), b.at(-1))) return false;
    let at = b.length - 2;
    for (let i = a.length - 2; i >= 0; i--) {
        while (at >= 0 && !within(a[i], b[at])) at--;
        if (at < 0) return false;
        at--;
    }
    return true;
}
/** Does [q] match something [s]'s piece is (the piece itself, its ::before's owner) or sits in? */
function holdsPiece(q, s) {
    const b = compoundsOf(s);
    const own = b.at(-1).replace(/::[\w-]+$/, "");
    for (let k = 0; k < b.length; k++)
        if (covers(q, [...b.slice(0, k), k === b.length - 1 ? own : b[k]].join(" "))) return true;
    return covers(q, s);
}

const REDUCE = /prefers-reduced-motion: reduce/;
const NO_PREF = /prefers-reduced-motion: no-preference/;

/** The last value a rule gives a property, or undefined. */
const get = (rule, prop) => rule.decls.filter(([p]) => p === prop).at(-1)?.[1];

/** What a rule moves: [{ kind, what }]. */
function movesOf(rule, frames) {
    const out = [];
    const anim = [get(rule, "animation"), get(rule, "animation-name")].filter(Boolean).join(", ");
    if (anim && !/^none/.test(anim)) {
        for (const name of anim.split(/[\s,]+/)) {
            const f = frames.get(name);
            if (f?.size) out.push({ kind: "animation", what: `${name} moves ${[...f].join(", ")}` });
        }
        const for_ever = /\binfinite\b/.test(
            `${get(rule, "animation") ?? ""} ${get(rule, "animation-iteration-count") ?? ""}`,
        );
        if (for_ever && !out.length) out.push({ kind: "animation", what: "never ends" });
    }
    const tr = get(rule, "transition") ?? "";
    const props = [
        ...commas(tr).map((one) => {
            const first = one.split(" ")[0];
            return /^(?:var\(|calc\(|[\d.])/.test(first) ? "all" : first;
        }),
        ...commas(get(rule, "transition-property") ?? ""),
    ].filter((p) => MOVES.test(p) && !/^none/.test(p));
    if (props.length) out.push({ kind: "transition", what: `transitions ${props.join(", ")}` });
    return out;
}

/** The faults over the sheets together, in the order the page loads them: [{ name, text }]. */
export function sheetFaults(sheets, allow = [], used = new Set(), partOf = [], usedPart = new Set()) {
    const frames = new Map();
    const all = [];
    sheets.forEach((s, n) => {
        const p = parseSheet(s.text);
        for (const [k, v] of p.frames) frames.set(k, v);
        for (const r of p.rules) all.push({ ...r, file: s.name, order: n * 1e9 + r.at });
    });
    const still = all.filter((r) => REDUCE.test(r.media));
    const faults = [];
    for (const r of all) {
        if (NO_PREF.test(r.media)) continue;
        for (const m of movesOf(r, frames)) {
            for (const s of r.selectors) {
                const stopped = still.some((q) => {
                    if (q === r) return false;
                    const strong = (sel) =>
                        cmp(specificity(sel), specificity(s)) > 0 ||
                        (cmp(specificity(sel), specificity(s)) === 0 && q.order > r.order);
                    const hides = /^none/.test(get(q, "display") ?? "");
                    if (hides && q.selectors.some((sel) => holdsPiece(sel, s))) return true;
                    const set = get(q, m.kind) ?? (m.kind === "animation" ? get(q, "animation-name") : undefined);
                    const bang = /!important/.test(set ?? "");
                    return (
                        set !== undefined &&
                        (m.kind === "animation" || /^none/.test(set)) &&
                        q.selectors.some((sel) => covers(sel, s) && (bang || strong(sel)))
                    );
                });
                if (stopped) continue;
                const part = partOf.findIndex(([sel]) => sel === s);
                if (
                    part >= 0 &&
                    still.some((q) => /^none/.test(get(q, "display") ?? "") && q.selectors.includes(partOf[part][1]))
                ) {
                    usedPart.add(part);
                    continue;
                }
                const a = allow.findIndex(([sel]) => sel === s);
                if (a >= 0) {
                    used.add(a);
                    continue;
                }
                faults.push({
                    file: r.file,
                    line: r.line,
                    why: `"${s}" ${m.what} (${m.kind}), and no reduced-motion rule stops it`,
                });
            }
        }
    }
    return faults;
}

/** The faults in one code file's text. */
export function codeFaults(file, text, allow = [], used = new Map()) {
    const src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, /x$/.test(file) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const faults = [];
    const at = (node) => src.getLineAndCharacterOfPosition(node.getStart(src)).line + 1;
    const isFn = (n) =>
        ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
    const asks = (n, names) => {
        let found = false;
        const look = (x) => {
            if (found) return;
            if (ts.isCallExpression(x) && x.expression.getText(src) === "reducedMotion") found = true;
            else if (ts.isIdentifier(x) && names.has(x.text)) found = true;
            else ts.forEachChild(x, look);
        };
        look(n);
        return found;
    };
    // Names made from the helper: `const still = reducedMotion();`, and one step on.
    const names = new Set();
    for (let round = 0; round < 2; round++) {
        const gather = (n) => {
            if (
                ts.isVariableDeclaration(n) &&
                n.initializer &&
                ts.isIdentifier(n.name) &&
                !isFn(n.initializer) &&
                n.initializer.getText(src).length < 400 &&
                asks(n.initializer, names)
            )
                names.add(n.name.text);
            ts.forEachChild(n, gather);
        };
        gather(src);
    }
    /** A function's name: its own, its variable's, or the hook it is given to. */
    const nameOf = (fn) => {
        if (fn.name) return fn.name.getText(src);
        const p = fn.parent;
        if (ts.isVariableDeclaration(p)) return p.name.getText(src);
        if (ts.isCallExpression(p) && ts.isVariableDeclaration(p.parent)) return p.parent.name.getText(src);
        return "";
    };
    const visit = (n) => {
        if (ts.isStringLiteralLike(n) && /prefers-reduced-motion/.test(n.text) && !/^\s*[@.]/.test(n.text))
            faults.push({ file, line: at(n), why: "asks for the reduced-motion setting itself: use reducedMotion() (reducedMotion.ts)" });
        if (
            ts.isCallExpression(n) &&
            ts.isPropertyAccessExpression(n.expression) &&
            n.expression.name.text === "animate"
        ) {
            let guarded = false;
            let owner = "";
            for (let p = n.parent; p; p = p.parent) {
                if (!isFn(p)) continue;
                // The whole screen's own function is no guard: it reads the setting for something else.
                const named = nameOf(p);
                if (named) owner = named;
                if (/^[A-Z]/.test(named)) break;
                if (asks(p, names)) {
                    guarded = true;
                    break;
                }
            }
            if (!guarded) {
                const a = allow.findIndex(([f, o]) => file.endsWith(`/${f}`) && o === owner);
                if (a >= 0) used.set(a, (used.get(a) ?? 0) + 1);
                if (a < 0 || used.get(a) > allow[a][2])
                    faults.push({ file, line: at(n), why: `.animate() in ${owner || "(no name)"} never asks reducedMotion()` });
            }
        }
        ts.forEachChild(n, visit);
    };
    visit(src);
    return faults;
}

export function checkRepo(root = here) {
    const dir = join(root, "frontend", "src", "battlefield");
    const names = gameFiles(dir);
    // battlefield.css's parts, then game.css's, as the page loads them.
    const sheets = gameCss(dir).map((n) => ({ name: `frontend/src/battlefield/${n}`, text: readFileSync(join(dir, n), "utf8") }));
    const usedCss = new Set();
    const usedPart = new Set();
    const usedCode = new Map();
    const faults = sheetFaults(sheets, ALLOW_CSS, usedCss, PART_OF, usedPart);
    for (const n of names)
        if (/\.tsx?$/.test(n) && !/\.test\.tsx?$|\.d\.ts$|(?:^|\/)Dev\w*Page\.tsx$|(?:^|\/)reducedMotion\.ts$/.test(n))
            faults.push(...codeFaults(`frontend/src/battlefield/${n}`, readFileSync(join(dir, n), "utf8"), ALLOW_CODE, usedCode));
    ALLOW_CSS.forEach(([s], i) => {
        if (!usedCss.has(i)) faults.push({ file: "ci/look/check-motion.mjs", line: 0, why: `ALLOW_CSS "${s}" matches nothing: remove it` });
    });
    PART_OF.forEach(([s], i) => {
        if (!usedPart.has(i)) faults.push({ file: "ci/look/check-motion.mjs", line: 0, why: `PART_OF "${s}" matches nothing: remove it` });
    });
    ALLOW_CODE.forEach(([f, o, n], i) => {
        if ((usedCode.get(i) ?? 0) < n)
            faults.push({ file: "ci/look/check-motion.mjs", line: 0, why: `ALLOW_CODE ${f} ${o} allows ${n}, found ${usedCode.get(i) ?? 0}: lower it` });
    });
    return faults;
}

function selfTest() {
    let cases = 0;
    const expect = (got, n, what) => {
        cases += 1;
        if (got.length !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s), got ${got.length}`, got);
            process.exit(1);
        }
    };
    const KF =
        "@keyframes go { to { transform: translateX(9px); } }\n@keyframes glow { to { opacity: 0.5; } }\n" +
        "@keyframes held { 0%, 80% { opacity: 1; translate: 5px 0; } 100% { opacity: 0; translate: 5px 0; } }\n";
    const css = (text, ...rest) => sheetFaults([{ name: "a.css", text: KF + text }], ...rest);
    const STILL = (rule) => `@media (prefers-reduced-motion: reduce) { ${rule} }\n`;
    expect(css(".a { animation: go 1s; }"), 1, "a movement nothing stops");
    expect(css(".a { animation: go 1s; }\n" + STILL(".a { animation: none; }")), 0, "stopped");
    expect(css(STILL(".a { animation: none; }") + ".a { animation: go 1s; }"), 1, "stopped too early in the sheet: the later rule wins");
    expect(css(STILL(".s .a { animation: none; }") + ".a { animation: go 1s; }"), 1, "stopped only inside .s");
    expect(css(".a.on { animation: go 1s; }\n" + STILL(".a { animation: none; }")), 1, "stopped by a weaker rule");
    expect(css(".a.on { animation: go 1s; }\n" + STILL(".a { animation: none !important; }")), 0, "a weaker rule with !important");
    expect(css(".a { animation: glow 1s; }"), 0, "a glow that ends is not movement");
    expect(css(".a { animation: glow 1s infinite; }"), 1, "a glow that breathes for ever");
    expect(css(".a { animation: held 1s; }"), 0, "the same place in every frame");
    expect(css(".a::before { animation: go 1s; }\n" + STILL(".a { animation: none; }")), 1, "the piece's ::before is not the piece");
    expect(css(".a::before { animation: go 1s; }\n" + STILL(".a { display: none; }")), 0, "hidden with its ::before");
    expect(css(".b .a { animation: go 1s; }\n" + STILL(".b { display: none; }")), 0, "hidden with what it sits in");
    expect(css(".a { transition: transform 1s, opacity 1s; }"), 1, "a transition that moves");
    expect(css(".a { transition: opacity 1s; }"), 0, "a transition that only fades");
    expect(css(".a { transition: all 1s; }"), 1, "a transition of everything");
    expect(css(".a { transition: transform 1s; }\n" + STILL(".a { transition: none; }")), 0, "a transition stopped");
    expect(css(".a { transition: translate 1s; }\n" + STILL(".a { animation: none; }")), 1, "the wrong one stopped");
    expect(css("@media (prefers-reduced-motion: no-preference) { .a { animation: go 1s; } }"), 0, "only with motion on");
    expect(css("/* .a { animation: go 1s; } */"), 0, "a comment");
    expect(css(STILL(".a { animation-name: go; }")), 1, "a movement with motion turned down");
    const used = new Set();
    expect(css(".a { animation: go 1s; }", [[".a", "a clock"]], used), 0, "allowed by name");
    expect([...used], 1, "and counted as used");
    expect(css(".p { animation: go 1s; }\n" + STILL(".q { display: none; }"), [], new Set(), [[".p", ".q"]]), 0, "a part of a hidden piece");
    expect(css(".p { animation: go 1s; }\n" + STILL(".q { opacity: 0; }"), [], new Set(), [[".p", ".q"]]), 1, "a part of a piece no longer hidden");
    const code = (text, ...rest) => codeFaults("src/x.tsx", text, ...rest);
    expect(code("function f(el) { el.animate([], {}); }"), 1, "code that never asks");
    expect(code("function f(el) { if (reducedMotion()) return; el.animate([], {}); }"), 0, "code that asks");
    expect(code("function f(el) { const still = reducedMotion(); if (!still) g(() => el.animate([], {})); }"), 0, "asks through a name");
    expect(code("function f(el) { el?.animate?.([], {}); }"), 1, "an optional call");
    expect(
        code("function Card() { const a = () => reducedMotion(); useEffect(() => { el.animate([], {}); }); }"),
        1,
        "the component asks for something else",
    );
    expect(code("const q = window.matchMedia('(prefers-reduced-motion: reduce)');"), 1, "a copy of the helper");
    expect(code("function f(el) { el.animate([], {}); }", [["x.tsx", "f", 1, "why"]]), 0, "allowed");
    expect(code("function f(el) { el.animate([], {}); el.animate([], {}); }", [["x.tsx", "f", 1, "why"]]), 1, "one more than allowed");
    const live = checkRepo();
    if (live.length) {
        console.error("self-test: the repository itself has faults:", live);
        process.exit(1);
    }
    console.log(`check-motion self-test: OK (${cases} cases, repository clean)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    const at = process.argv.indexOf("--root");
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const faults = checkRepo(at > 0 ? process.argv[at + 1] : here);
        for (const f of faults) console.error(`${f.file}:${f.line}: ${f.why}`);
        if (faults.length) {
            console.error(`\ncheck-motion: ${faults.length} fault(s). Every movement on the game screen obeys reduced motion (spec 0238, AGENTS UI-018).`);
            process.exit(1);
        }
        console.log("check-motion: every movement on the game screen obeys the reduced-motion setting");
    }
}
