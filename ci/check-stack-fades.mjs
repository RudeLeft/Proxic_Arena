// Spec 0209 (Phase 12 Decision 80; AGENTS UI-013, Standard 5 items 2 and 4)
// -- one card, one journey: no swap, dim, swell, vanish or fade-in, and
// pointing over the stack fades nothing (Decisions 46 E2 B and 47 E1).
//
// Fails the build when a stack card or the casting card fades:
//
//   - in a style sheet under frontend/src/battlefield, a rule whose subject
//     is a stack card (`.bf-stack-slot`, `.bf-stack-card`, `.bf-stack-top`,
//     `.bf-stack-whole`) or the casting card (`.gs-cast` and its face, back,
//     sway and turn) that
//       - transitions `opacity` (or `all`),
//       - runs an animation whose keyframes change `opacity`, or
//       - sets an `opacity` under 1 (a dim);
//   - in CastingCard.tsx, a Web Animation on the casting card itself
//     (`el.animate(...)`) with a keyframe at an opacity other than 1 or
//     `FLIGHT_END_OPACITY`, or `FLIGHT_END_OPACITY` other than 1.
//
// Allowed, by name (the standard's own exceptions):
//   - the see-through over a card you can choose (spec 0068, narrowed by
//     0174 and 0179: never over a stack card): `.gs-cast.gs-cast-see` and the
//     `.gs-cast` opacity transition that takes it there;
//   - the countered card's grey ash (Decision 46 E5 A) and the embers, cost
//     line and turning flash are parts round the card, not the card, and are
//     not selected here (`.bf-mote*`, `.gs-cast-embers`, `.gs-cast-cost`,
//     `.gs-cast-flash`).
//
// PENDING lists what the scan found on the tree when it was written (spec
// 0209, 2026-12-15), reported to the owner and not yet decided: each is
// printed as a warning, not a failure, and the self-test fails once one no
// longer exists, so the list only shrinks. A new fade is a failure.
// Spec 0216 (Phase 12 Decision 91 Q1, Canvas 38, owner 2026-12-17) emptied
// it: all six went solid (F1 the stack card slides in, F2 switches at once,
// F3 and F4 rise solid, F5 and F6 glide to the owner's graveyard or exile
// tile). The self-test plants each of the six as it was and fails unless it
// is caught, so none comes back.
//
// Not scanned: the Web Animations in Board.tsx (the stack's own leave and
// land); fixes0174screen, fixes0179screen and the match-stack browser specs
// hold those frame by frame.
//
//   node ci/check-stack-fades.mjs              over the repository
//   node ci/check-stack-fades.mjs --self-test  planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BATTLEFIELD = join(root, "frontend", "src", "battlefield");

/** A selector's subject is a stack card or the casting card. */
const CARD =
    /\.(?:bf-stack-(?:slot|card|top|whole)|gs-cast(?:-(?:sway|turn|back|picture|plain|glide|leaving|see))?)(?![\w-])/;
/** Allowed by name: "<selector> | <kind>". */
const ALLOWED = new Set([
    ".gs-cast.gs-cast-see | dim",
    ".gs-cast | transition",
]);
/**
 * Found 2026-12-15 (spec 0209), reported, awaiting the owner: "<file> |
 * <selector or marker> | <kind>". Empty since spec 0216 (Decision 91): it
 * only shrinks, so it stays empty.
 */
export const PENDING = Object.freeze([]);

const strip = (t) =>
    t.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/** The keyframes that change opacity, by name. */
export function fadingKeyframes(sheets) {
    const out = new Set();
    for (const text of sheets) {
        const t = strip(text);
        for (const m of t.matchAll(/@keyframes\s+([\w-]+)\s*\{/g)) {
            let depth = 1;
            let i = m.index + m[0].length;
            while (i < t.length && depth > 0) {
                if (t[i] === "{") depth += 1;
                else if (t[i] === "}") depth -= 1;
                i += 1;
            }
            if (
                /(?:^|[;{\s])opacity\s*:/.test(
                    t.slice(m.index + m[0].length, i),
                )
            )
                out.add(m[1]);
        }
    }
    return out;
}

/** The faults of one sheet: [{ file, line, selector, kind, why }]. */
export function checkSheet(file, text, fading) {
    const faults = [];
    const t = strip(text).replace(
        /@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,
        (m) => m.replace(/[^\n]/g, " "),
    );
    for (const m of t.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const selector = m[1].trim().replace(/\s+/g, " ");
        if (selector.startsWith("@")) continue;
        const subjects = selector.split(",").map((s) =>
            s
                .trim()
                .split(/[\s>+~]+/)
                .pop(),
        );
        if (!subjects.some((s) => CARD.test(s))) continue;
        const body = m[2];
        const line = lineOf(t, m.index + m[1].length);
        const add = (kind, why) => {
            if (ALLOWED.has(`${selector} | ${kind}`)) return;
            faults.push({ file, line, selector, kind, why });
        };
        const tr = /(?:^|[;\s])transition(?:-property)?\s*:\s*([^;]+)/.exec(
            body,
        );
        if (tr && /\b(?:opacity|all)\b/.test(tr[1]))
            add(
                "transition",
                `"${selector}" transitions opacity: a stack or casting card never fades`,
            );
        for (const a of body.matchAll(
            /(?:^|[;\s])animation(?:-name)?\s*:\s*([^;]+)/g,
        ))
            for (const name of a[1].split(/[\s,]+/))
                if (fading.has(name))
                    add(
                        `animation ${name}`,
                        `"${selector}" runs ${name}, which changes opacity: no fade-in, no vanish`,
                    );
        const op = /(?:^|[;\s])opacity\s*:\s*([\d.]+)/.exec(body);
        if (op && Number(op[1]) < 1)
            add(
                "dim",
                `"${selector}" sets opacity ${op[1]}: a stack or casting card is never dimmed`,
            );
    }
    return faults;
}

/** CastingCard.tsx: the card's own Web Animations stay at full strength. */
export function checkCastingCard(file, text) {
    const faults = [];
    const code = text
        .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
        .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, a) => a);
    const end = /export const FLIGHT_END_OPACITY\s*=\s*([\d.]+)/.exec(code);
    if (!end || Number(end[1]) !== 1)
        faults.push({
            file,
            line: end ? lineOf(code, end.index) : 1,
            selector: "FLIGHT_END_OPACITY",
            kind: "flight",
            why: `FLIGHT_END_OPACITY is ${end?.[1] ?? "missing"}: the card glides at full strength`,
        });
    // `el.animate(` / `glide = el.animate(`: the casting card's own element.
    for (const m of code.matchAll(/\bel\.animate\(\s*/g)) {
        let depth = 0;
        let i = m.index + m[0].length;
        const start = i;
        for (; i < code.length; i++) {
            const c = code[i];
            if (c === "[" || c === "(" || c === "{") depth += 1;
            else if (c === "]" || c === ")" || c === "}") {
                if (depth === 0) break;
                depth -= 1;
                if (depth === 0 && c === "]") {
                    i += 1;
                    break;
                }
            } else if (c === "," && depth === 0) break;
        }
        const frames = code.slice(start, i);
        for (const o of frames.matchAll(/\bopacity\s*:\s*([^,}\n]+)/g)) {
            const v = o[1].trim();
            if (
                v === "1" ||
                v === "FLIGHT_END_OPACITY" ||
                /^Number\(el\.style\.opacity/.test(v)
            )
                continue;
            const before = code.slice(Math.max(0, m.index - 600), m.index);
            const marker = /if \(!there\)\s*\{\s*(?:\w+\s*=\s*)?$/.test(before)
                ? "gone where it stands"
                : /if \(!from\) return;[\s\S]*$/.test(before.slice(-400))
                  ? "rise from the hand"
                  : "el.animate";
            faults.push({
                file,
                line: lineOf(code, m.index + (o.index ?? 0)),
                selector: marker,
                kind: `opacity ${v}`,
                why: `the casting card animates to opacity ${v} (${marker}): one card, at full strength`,
            });
        }
    }
    return faults;
}

const rel = (p) => relative(root, p).replace(/\\/g, "/");

export function checkRepo() {
    const sheets = readdirSync(BATTLEFIELD)
        .filter((n) => n.endsWith(".css"))
        .map((n) => join(BATTLEFIELD, n));
    const texts = sheets.map((p) => readFileSync(p, "utf8"));
    const fading = fadingKeyframes(texts);
    const faults = [];
    sheets.forEach((p, i) =>
        faults.push(...checkSheet(rel(p), texts[i], fading)),
    );
    const cast = join(BATTLEFIELD, "CastingCard.tsx");
    faults.push(...checkCastingCard(rel(cast), readFileSync(cast, "utf8")));
    const key = (f) => `${f.file} | ${f.selector} | ${f.kind}`;
    return {
        faults: faults.filter((f) => !PENDING.includes(key(f))),
        pending: faults.filter((f) => PENDING.includes(key(f))),
        stale: PENDING.filter((k) => !faults.some((f) => key(f) === k)),
    };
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
    const fading = fadingKeyframes([
        "@keyframes in { from { opacity: 0; } }\n@keyframes slide { from { translate: 9px 0; } }\n",
    ]);
    expect([...fading], 1, "only the keyframes that change opacity");
    const sheet = (css) => checkSheet("a.css", css, fading);
    expect(
        sheet(".bf-stack-slot {\n  animation: in 200ms;\n}\n"),
        1,
        "a stack card fading in",
    );
    expect(
        sheet(".bf-stack-slot {\n  animation: slide 200ms;\n}\n"),
        0,
        "a stack card sliding in",
    );
    expect(
        sheet(
            ".bf-stack-slot {\n  transition: transform 1s, opacity 160ms;\n}\n",
        ),
        1,
        "an opacity transition",
    );
    expect(
        sheet(".bf-stack-card {\n  transition: all 1s;\n}\n"),
        1,
        "a transition of everything",
    );
    expect(
        sheet(".bf-stack:hover .bf-stack-card {\n  opacity: 0.5;\n}\n"),
        1,
        "pointing dims a stack card",
    );
    expect(
        sheet(".gs-cast.gs-cast-see {\n  opacity: 0.14;\n}\n"),
        0,
        "the see-through, by name",
    );
    expect(
        sheet(".gs-cast.gs-cast-pale {\n  opacity: 0.5;\n}\n"),
        1,
        "another dim of the casting card",
    );
    expect(
        sheet(
            ".gs-cast-embers {\n  animation: in 1s;\n}\n.bf-mote-ash {\n  opacity: 0.4;\n}\n",
        ),
        0,
        "parts round the card",
    );
    expect(
        sheet(".gs-cast-sway {\n  animation: in 3s infinite;\n}\n"),
        1,
        "the floating card fading",
    );
    expect(sheet("/* .bf-stack-slot { opacity: 0; } */\n"), 0, "a comment");
    const tsx = (body) =>
        checkCastingCard(
            "c.tsx",
            `export const FLIGHT_END_OPACITY = 1;\nfunction f(el) {\n${body}\n}\n`,
        );
    expect(
        tsx(
            "el.animate([{ opacity: 1 }, { opacity: FLIGHT_END_OPACITY }], { duration: 9 });",
        ),
        0,
        "a solid glide",
    );
    expect(
        tsx(
            "el.animate([{ transform: 'x', opacity: 0.6 }, { opacity: 1 }], { duration: 9 });",
        ),
        1,
        "a fade-in rise",
    );
    expect(
        tsx(
            "glide = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 9 });",
        ),
        1,
        "a vanish",
    );
    expect(
        tsx(
            "embers.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 9 });",
        ),
        0,
        "the embers, not the card",
    );
    expect(
        checkCastingCard("c.tsx", "export const FLIGHT_END_OPACITY = 0.35;\n"),
        1,
        "a flight that ends faded",
    );
    // Spec 0216 (Decision 91 Q1) -- the six fades spec 0209 found, each
    // planted as it was on the tree: every one is caught again.
    const sixKeyframes = fadingKeyframes([
        "@keyframes bf-stack-in {\n  from {\n    opacity: 0;\n    translate: 24px 0;\n  }\n}\n",
        "@keyframes gs-cast-in {\n  from {\n    opacity: 0;\n  }\n}\n",
    ]);
    const six = (css) => checkSheet("a.css", css, sixKeyframes);
    expect(
        six(
            ".bf-stack-slot {\n  animation: bf-stack-in calc(260ms * var(--pa-pace, 1)) cubic-bezier(0.2, 0.7, 0.2, 1);\n}\n",
        ),
        1,
        "F1 a stack card fading in with nothing flying it in",
    );
    expect(
        six(
            ".bf-stack-slot {\n  transition:\n    transform calc(var(--move-ms, 320ms) * var(--pa-pace, 1)) var(--move-easing, ease),\n    opacity calc(160ms * var(--pa-pace, 1)) ease;\n}\n",
        ),
        1,
        "F2 a stack card easing its opacity under its flying copy",
    );
    expect(
        six(
            ".gs-cast {\n  position: absolute;\n  animation: gs-cast-in calc(0.3s * var(--pa-pace, 1)) ease-out;\n}\n",
        ),
        1,
        "F3 a casting card fading in where it waits",
    );
    const rise = tsx(
        "onRisen?.();\nif (!from) return;\nconst dx = 1;\nel.animate(\n  [\n    { transform: `translate(${dx}px, 0px) scale(0.5)`, opacity: 0.6 },\n    { transform: 'translate(0, 0) scale(1)', opacity: 1 },\n  ],\n  { duration: 9 },\n);",
    );
    expect(rise, 1, "F4 a card rising from the hand see-through");
    expect(
        rise.filter((f) => f.selector === "rise from the hand"),
        1,
        "F4 named as the rise from the hand",
    );
    const gone = tsx(
        "const there = null;\nif (!there) {\n  glide = el.animate([{ opacity: 1 }, { opacity: 0 }], {\n    duration: FLY_MS,\n    fill: 'forwards',\n  });\n  glide.onfinish = done;\n  return;\n}",
    );
    expect(gone, 1, "F5 your resolved spell fading where it stands");
    expect(
        gone.filter((f) => f.selector === "gone where it stands"),
        1,
        "F5 named as gone where it stands",
    );
    expect(
        tsx(
            "const there = toRef.current;\nif (!there) {\n  animation = el.animate([{ opacity: 1 }, { opacity: 0 }], {\n    duration: FLY_MS,\n    fill: 'forwards',\n  });\n  animation.onfinish = onDone;\n  return;\n}",
        ),
        1,
        "F6 their resolved spell fading where it stands",
    );
    if (PENDING.length !== 0) {
        console.error(
            "self-test: PENDING is not empty: the owner decided all six (spec 0216, Decision 91)",
            PENDING,
        );
        process.exit(1);
    }
    const live = checkRepo();
    if (live.faults.length > 0) {
        console.error(
            "self-test: the repository itself has faults:",
            live.faults,
        );
        process.exit(1);
    }
    if (live.stale.length > 0) {
        console.error(
            "self-test: PENDING names fades that are gone (fixed? remove them from PENDING):",
            live.stale,
        );
        process.exit(1);
    }
    console.log(
        `check-stack-fades self-test: OK (${cases} cases, repository clean, ${live.pending.length} pending owner decision)`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const { faults, pending, stale } = checkRepo();
        for (const f of pending)
            console.warn(
                `pending (reported, spec 0209): ${f.file}:${f.line}: ${f.why}`,
            );
        for (const k of stale)
            console.error(`PENDING entry no longer found (remove it): ${k}`);
        if (faults.length > 0) {
            for (const f of faults)
                console.error(`${f.file}:${f.line}: ${f.why}`);
        }
        if (faults.length > 0 || stale.length > 0) {
            console.error(
                `\ncheck-stack-fades: ${faults.length + stale.length} fault(s). A stack card or the casting card never fades: one card, one journey (Standard 5, spec 0209, AGENTS UI-013).`,
            );
            process.exit(1);
        }
        console.log(
            `check-stack-fades: no stack or casting card fades (${pending.length} pending the owner's decision)`,
        );
    }
}
