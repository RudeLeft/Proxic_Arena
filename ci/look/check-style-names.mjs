// Spec 0239 (Phase 12 Decision 103; deep dive 3, G2, G15 and G27; AGENTS
// UI-019) -- one style name means one thing.
//
// A class name two different pieces of the game screen both use gets both
// sets of style rules on both pieces. `.gs-popout` was the plate's pop-outs
// AND the chat's own browser window, so "Known cards on top of your library"
// was cut off at the pop-out's edge; `.gs-roll` was the dice AND the turn
// line's words. Nothing failed: each piece's own test looks at its own piece.
//
// Fails the build when a name has a rule of its own (`.name {`, alone, not
// inside a media query) in two or more places in the battlefield's sheets
// AND is written in two or more of the battlefield's source files (tests, the
// Dev*Page files and catalog/ aside). One of the two is common and fine: a
// rule added to later for the same piece, or one piece's name drawn from two
// files. Both together is how two pieces come to share a name.
//
// What it cannot see: two pieces in ONE file sharing a name.
//
// ALLOW lists each name that does both and is one thing, with the reason. A
// stale entry fails too.
//
//   node ci/look/check-style-names.mjs              over the repository
//   node ci/look/check-style-names.mjs --root <dir> over another checkout (the bite check)
//   node ci/look/check-style-names.mjs --self-test  planted faults are caught, clean text passes
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gameFiles } from "./game-scope.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIR = "frontend/src/battlefield";

/** [name, reason]: one thing, drawn from several files, its rule written in several places. */
export const ALLOW = [
    ["bf-card", "a card on the table, wherever one is drawn (the fan, a close-up's small card, the aiming card)"],
    ["gs-cast", "the card being cast: at its place, and in flight (CastingCard, CastingFlight)"],
    ["bf-stack-slot", "a place on the stack: a card there, and the one being paid for"],
    ["bf-pile", "a pile of cards: on the table, and leaving it"],
];

const blank = (text) => text.replace(/[^\n]/g, " ");

/** Each class with a rule of its own outside any @-block: name -> line numbers. */
export function ownRules(css) {
    const src = css.replace(/\/\*[\s\S]*?\*\//g, blank);
    const out = new Map();
    let depth = 0;
    let from = 0;
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        if (c === "{") {
            if (depth === 0) {
                const name = /^\.([\w-]+)$/.exec(src.slice(from, i).trim());
                if (name) {
                    const line = src.slice(0, i).split("\n").length;
                    out.set(name[1], [...(out.get(name[1]) ?? []), line]);
                }
            }
            depth++;
        } else if (c === "}") {
            depth = Math.max(0, depth - 1);
            from = i + 1;
        } else if (c === ";" && depth === 0) from = i + 1;
    }
    return out;
}

/** Whether [code] (comments aside) writes the class [name] as a word in a string. */
export function writes(code, name) {
    const src = code.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[^:"'`])\/\/[^\n]*/g, "$1");
    return new RegExp(`["'\`\\s}]${name}(?=["'\`\\s$])`).test(src);
}

/** The names that are two things: [sheets] and [files] as { name: text }. */
export function faultsOf(sheets, files, allow = ALLOW) {
    const places = new Map();
    for (const [sheet, css] of Object.entries(sheets))
        for (const [name, lines] of ownRules(css))
            places.set(name, [...(places.get(name) ?? []), ...lines.map((n) => `${sheet}:${n}`)]);
    const faults = [];
    const used = new Set();
    for (const [name, at] of places) {
        if (at.length < 2) continue;
        const by = Object.keys(files).filter((f) => writes(files[f], name));
        if (by.length < 2) continue;
        if (allow.some(([ok]) => ok === name)) used.add(name);
        else faults.push(`.${name} has a rule of its own at ${at.join(", ")}, and ${by.join(" and ")} use it`);
    }
    for (const [name] of allow)
        if (!used.has(name)) faults.push(`ALLOW entry "${name}" is not needed any more: remove it`);
    return faults;
}

export function checkRepo(root = here) {
    const dir = join(root, DIR);
    const read = (f) => readFileSync(join(dir, f), "utf8").replace(/\r\n/g, "\n");
    const sheets = {};
    const files = {};
    for (const f of gameFiles(dir)) {
        if (f.endsWith(".css")) sheets[f] = read(f);
        else if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !/(?:^|\/)Dev\w*Page\.tsx$/.test(f)) files[f] = read(f);
    }
    return { faults: faultsOf(sheets, files), sheets: Object.keys(sheets).length, files: Object.keys(files).length };
}

function selfTest() {
    let cases = 0;
    const expect = (sheets, files, n, what, allow = []) => {
        cases++;
        const got = faultsOf(sheets, files, allow);
        if (got.length !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s), got ${got.length}`, got);
            process.exit(1);
        }
    };
    const two = { "a.tsx": '<div className="gs-x" />', "b.tsx": 'doc.body.className = "gs-x";' };
    const twice = ".gs-x {\n  color: red;\n}\n.gs-y {\n}\n.gs-x {\n  overflow: hidden;\n}\n";
    // Planted faults.
    expect({ "g.css": twice }, two, 1, "one name, two pieces");
    expect({ "g.css": ".gs-x { }", "b.css": ".gs-x { }" }, two, 1, "its two rules in two sheets");
    expect({ "g.css": twice }, { ...two, "b.tsx": "className={`gs-x gs-x-${corner}`}" }, 1, "in a template");
    expect({ "g.css": twice }, { ...two, "b.tsx": 'className={`gs-z${on ? " gs-x" : ""}`}' }, 1, "added by a choice");
    expect({ "g.css": ".gs-x { }" }, two, 1, "a stale ALLOW entry", [["gs-x", "once"]]);
    // Clean texts.
    expect({ "g.css": twice }, { "a.tsx": two["a.tsx"] }, 0, "one piece, its rule added to later");
    expect({ "g.css": ".gs-x { }" }, two, 0, "one rule, two files");
    expect({ "g.css": twice }, two, 0, "an allowed one", [["gs-x", "one thing"]]);
    expect({ "g.css": ".gs-x { }\n@media (prefers-reduced-motion: reduce) {\n .gs-x { }\n}" }, two, 0, "a media query");
    expect({ "g.css": ".gs-x { }\n.gs-x:hover { }\n.gs-y .gs-x { }\n.gs-x,\n.gs-y { }" }, two, 0, "not its own rule");
    expect({ "g.css": ".gs-x { }\n/* .gs-x { } */" }, two, 0, "a rule in a comment");
    expect({ "g.css": twice }, { ...two, "b.tsx": '// "gs-x" once\nclassName="gs-x-list"' }, 0, "a comment, a longer name");
    // The repository, and a fault planted in it.
    const live = checkRepo();
    if (live.faults.length > 0) {
        console.error("self-test: the repository itself has faults:", live.faults);
        process.exit(1);
    }
    console.log(`check-style-names self-test: OK (${cases} cases; repository clean: ${live.sheets} sheets, ${live.files} files)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const at = process.argv.indexOf("--root");
        const { faults, sheets, files } = checkRepo(at > 0 ? process.argv[at + 1] : here);
        for (const f of faults) console.error(f);
        if (faults.length > 0) {
            console.error(
                `\ncheck-style-names: ${faults.length} fault(s). A style name means one thing: give the second piece a name of its own (spec 0239, AGENTS UI-019).`,
            );
            process.exit(1);
        }
        console.log(`check-style-names: every style name means one thing (${sheets} sheets, ${files} files)`);
    }
}
