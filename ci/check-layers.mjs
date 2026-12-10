// Spec 0170 (Phase 12 Standard 1, Decision 18; AGENTS UI-009) -- every layer
// number on the game screen is a name from frontend/src/battlefield/layers.ts.
//
// Fails the build when, under frontend/src/battlefield (the game screen's
// code and its two style sheets), a `z-index` or `zIndex` is a bare number,
// or names a layer that layers.ts does not have:
//
//   - a style rule's z-index must be `var(--layer-<name>)`, with
//     `calc(var(--layer-<name>) + N)` where a sibling offset is documented,
//     `var(--inside-<name>)` for order inside one piece (never a screen
//     layer), `var(--screen-over-page)` for the screen itself, or `auto`;
//   - inline `zIndex` in the code must not be a numeric literal (it reads
//     LAYER, LEVEL or INSIDE, or a box's `z` that layout.ts made from them);
//   - a `z-index: N` inside a template string counts as a style rule.
//
// The check is static: it sees the name, not where the piece is mounted.
// The unit tests (layers.test.ts) hold the list itself monotonic and
// complete, and the real-screen measurements in the spec hold the order.
//
//   node ci/check-layers.mjs            over the repository
//   node ci/check-layers.mjs --self-test   planted faults are caught, the clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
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
    lines.forEach((line, i) => {
        const at = { file, line: i + 1, text: line.trim() };
        // Comments are not rules.
        const code = isCss
            ? line.replace(/\/\*.*?\*\//g, "")
            : line.replace(/^\s*\/\/.*$/, "");
        for (const m of code.matchAll(
            /z-index\s*:\s*([^;}"'`]+?)\s*(?:;|$|["'`}])/g,
        )) {
            const value = m[1].trim();
            const ok = CSS_OK.exec(value);
            if (!ok)
                faults.push({
                    ...at,
                    why: `z-index is not a layer name: "${value}"`,
                });
            else if (ok[1] && !names.layers.has(ok[1]))
                faults.push({ ...at, why: `no layer "${ok[1]}" in layers.ts` });
            else if (ok[2] && !names.layers.has(ok[2]))
                faults.push({ ...at, why: `no layer "${ok[2]}" in layers.ts` });
            else if (ok[3] && !names.inside.has(ok[3]))
                faults.push({
                    ...at,
                    why: `no inside order "${ok[3]}" in layers.ts`,
                });
        }
        if (!isCss) {
            // zIndex: 7 / zIndex = 7 / zIndex: -1 / zIndex: 10 + 3 (a sum of literals is still a number)
            for (const m of code.matchAll(
                /zIndex\s*[:=]\s*(-?\d[\d\s+*-]*)\b(?![\w.])/g,
            )) {
                faults.push({
                    ...at,
                    why: `zIndex is a bare number: ${m[1].trim()}`,
                });
            }
            for (const m of code.matchAll(
                /zIndex\s*=\s*String\(\s*(-?\d+)\s*\)/g,
            )) {
                faults.push({ ...at, why: `zIndex is a bare number: ${m[1]}` });
            }
        }
    });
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
    const names = namesOf(readFileSync(join(BATTLEFIELD, "layers.ts"), "utf8"));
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
    return faults;
}

function selfTest() {
    const names = namesOf(readFileSync(join(BATTLEFIELD, "layers.ts"), "utf8"));
    const expectFaults = (file, text, n, what) => {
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
    const live = checkRepo();
    if (live.length > 0) {
        console.error("self-test: the repository itself has faults:", live);
        process.exit(1);
    }
    console.log("check-layers self-test: OK (11 cases, repository clean)");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const faults = checkRepo();
        if (faults.length > 0) {
            for (const f of faults)
                console.error(`${f.file}:${f.line}: ${f.why}\n    ${f.text}`);
            console.error(
                `\ncheck-layers: ${faults.length} fault(s). Every layer number on the game screen is a name from frontend/src/battlefield/layers.ts (spec 0170, AGENTS UI-009).`,
            );
            process.exit(1);
        }
        console.log(
            "check-layers: every z-index under frontend/src/battlefield is a layer name",
        );
    }
}
