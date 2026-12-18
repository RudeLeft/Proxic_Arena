// Spec 0234 (Phase 12 Decision 101 S2 A; AGENTS UI-017) -- one hover note.
//
// On the game screen a control that explains itself when pointed at does it
// with the game's own note (frontend/src/battlefield/ControlNote.tsx: the
// `data-hover-note` / `data-hover-note-line` attributes, drawn by ONE `ControlNotes` per
// screen in the sigils' note window), never with the browser's small grey
// `title` tooltip -- drawn by the operating system, in its own font, outside
// the game's size and look, and on no touch screen at all. Canvas 42 found 28
// places with the grey box; spec 0234 moved them all.
//
// Fails the build when a game-screen file (SCOPE below; tests, the Dev*Page
// files and catalog/ aside):
//
//   - gives an element a `title` attribute: `title=` on a lowercase JSX tag
//     (`<span title=...>`), or on a component that hands it to its button
//     (FORWARDS: `<WindowButton title=...>`); a component's own `title` prop
//     (`<Tray title=...>`, a window's heading) is not an attribute and passes;
//   - spreads an object with a `title` key onto an element
//     (`{...(x ? {} : { title: ... })}`);
//   - sets one by hand: `setAttribute("title", ...)`, or `el.title = ...`
//     (the page's own `document.title` is the tab's name, and passes);
//   - draws an SVG `<title>` (the browser shows it as the same grey box).
//
// ALLOW lists each place that may still write one, with the reason: the
// shared components the pages use too, whose `title` is the pages' (the game
// passes the note instead). Every entry must still match something, so a
// stale one fails too.
//
//   node ci/check-notes.mjs              over the repository
//   node ci/check-notes.mjs --root <dir> over another checkout (the bite check)
//   node ci/check-notes.mjs --self-test  planted faults are caught, clean text passes
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The game screen's own code, and the page components it draws (relative to frontend/src). */
export const SCOPE = Object.freeze({
    dirs: ["battlefield"],
    files: ["matchText.tsx", "LobbyChat.tsx", "FitName.tsx", "BeltMark.tsx", "avatars.tsx", "Hourglass.tsx"],
});

/** Components that pass `title` on to their own element. */
export const FORWARDS = Object.freeze(["WindowButton"]);

/**
 * Documented exceptions: [file (relative to the repository), pattern on the
 * fault's text, reason]. Each must match a fault, or it is stale.
 */
export const ALLOW = [
    [
        "frontend/src/FitName.tsx",
        /\{ title: name \}/,
        "a name on the pages (the Hall, the lobby) keeps the browser's box; the game's plate passes `note` (spec 0234)",
    ],
    [
        "frontend/src/BeltMark.tsx",
        /\{ title: "Champion's Belt holder" \}/,
        "the Belt beside a name on the pages; the game's plate passes `note` (spec 0234)",
    ],
    [
        "frontend/src/avatars.tsx",
        /\{ title: RANK_WORDS\[rank\] \}/,
        "a Hall medal on the pages; the game's faces are `noted` (spec 0234)",
    ],
    [
        "frontend/src/avatars.tsx",
        /title=\{statusLabel \?\? status\}/,
        "the presence dot, drawn only on the pages (the game never gives a face a status)",
    ],
];

const blank = (s) => s.replace(/[^\n]/g, " ");

/** The text with comments blanked (line numbers kept). Strings are kept: a title can be in one. */
export function code(text) {
    return text
        .replace(/\/\*[\s\S]*?\*\//g, blank)
        .replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length)))
        .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, blank);
}

const lineOf = (text, at) => text.slice(0, at).split("\n").length;

/** The JSX tag a `title=` at [at] belongs to: the nearest `<Name` before it at brace depth 0. */
export function tagOf(text, at) {
    let depth = 0;
    for (let i = at - 1; i >= 0; i--) {
        const c = text[i];
        if (c === "}") depth++;
        else if (c === "{") {
            if (depth === 0) return null; // inside an expression, not an attribute list
            depth--;
        } else if (c === "<" && depth === 0) {
            const m = /^<([A-Za-z][\w.]*)/.exec(text.slice(i));
            if (m) return m[1];
        } else if (c === ">" && depth === 0 && text[i - 1] !== "=") {
            return null; // past the end of another tag: this is text
        }
    }
    return null;
}

/** The faults in one file's text: [{ line, what }]. */
export function faultsOf(text) {
    const src = code(text);
    const out = [];
    for (const m of src.matchAll(/(?<![\w.-])title=(?=["'{])/g)) {
        const tag = tagOf(src, m.index);
        if (!tag) continue;
        if (/^[a-z]/.test(tag) || FORWARDS.includes(tag))
            out.push({ at: m.index, what: `<${tag} title=...>: the browser's grey box -- use the game's note (noteAttrs)` });
    }
    // An object with a title key inside a JSX spread ({...(x ? {} : { title: ... })}).
    for (const m of src.matchAll(/\{\.\.\./g)) {
        let depth = 0;
        let end = m.index;
        for (; end < src.length; end++) {
            if (src[end] === "{") depth++;
            else if (src[end] === "}" && --depth === 0) break;
        }
        const inside = src.slice(m.index + 4, end);
        for (const k of inside.matchAll(/[{,]\s*title\s*:/g)) {
            const at = m.index + 4 + k.index;
            out.push({ at, what: `${src.slice(at, at + 40).replace(/\s+/g, " ")}...: a title spread onto an element -- use the game's note` });
        }
    }
    for (const m of src.matchAll(/setAttribute\(\s*["']title["']/g))
        out.push({ at: m.index, what: 'setAttribute("title"): the browser\'s grey box -- use the game\'s note' });
    for (const m of src.matchAll(/(?<!\bdocument|\bdoc)\.title\s*=(?!=)/g))
        out.push({ at: m.index, what: ".title = ...: the browser's grey box -- use the game's note" });
    for (const m of src.matchAll(/<title[\s>]/g))
        out.push({ at: m.index, what: "an SVG <title>: the browser shows it as the grey box -- use the game's note" });
    return out
        .sort((a, b) => a.at - b.at)
        .map((f) => ({ line: lineOf(src, f.at), what: f.what, text: src.slice(f.at, f.at + 80).split("\n")[0] }));
}

function filesIn(dir, base) {
    const out = [];
    if (!existsSync(dir)) return out;
    for (const f of readdirSync(dir).sort()) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) continue; // catalog/ is the dev page
        if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !/^Dev\w*Page\.tsx$/.test(f))
            out.push(relative(base, p).replace(/\\/g, "/"));
    }
    return out;
}

export function checkRepo(root = here) {
    const src = join(root, "frontend", "src");
    const files = [
        ...SCOPE.dirs.flatMap((d) => filesIn(join(src, d), root)),
        ...SCOPE.files.map((f) => `frontend/src/${f}`).filter((f) => existsSync(join(root, f))),
    ];
    const faults = [];
    const used = new Set();
    for (const file of files) {
        const text = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
        for (const f of faultsOf(text)) {
            const allow = ALLOW.findIndex(([af, re]) => af === file && re.test(f.text));
            if (allow >= 0) {
                used.add(allow);
                continue;
            }
            faults.push({ file, line: f.line, why: f.what });
        }
    }
    const stale = ALLOW.filter((_, i) => !used.has(i)).map(([file, re]) => ({
        file,
        line: 0,
        why: `ALLOW entry ${re} matches nothing: remove it`,
    }));
    return { faults, stale, scanned: files.length };
}

function selfTest() {
    let cases = 0;
    const expect = (text, n, what) => {
        cases++;
        const got = faultsOf(text).length;
        if (got !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s), got ${got}`, faultsOf(text));
            process.exit(1);
        }
    };
    // Planted faults.
    expect('<span className="x" title="Graveyard">', 1, "a title on a span");
    expect("<button\n  type=\"button\"\n  title={`Look at ${card.name}`}\n>", 1, "a title over several lines");
    expect('<img src={belt} alt="" title={words} />', 1, "a title on a picture");
    expect('<WindowButton look="main" title="Peek">', 1, "a title a component hands to its button");
    expect("<span {...(note ?? { title: name })}>", 1, "a title spread onto an element");
    expect("<span {...(who ? {} : { title: HOLDER_WORDS[kind] })}>", 1, "a title spread in a choice");
    expect('el.setAttribute("title", "Exile");', 1, "setAttribute title");
    expect('button.title = "Exile";', 1, "a title set by hand");
    expect("<svg><title>Graveyard</title></svg>", 1, "an SVG title");
    expect('<span title="a" data-x={1}><b title="b">', 2, "two in one line");
    // Clean texts.
    expect('<span {...noteAttrs("Graveyard", "3 cards.")}>', 0, "the game's note");
    expect('<Tray title="Choose a pile" from={from}>', 0, "a window's title prop");
    expect('<WindowKicker from={from} title={title} titleClass={c} />', 0, "a component's title prop");
    expect('doc.title = "Game chat, Proxic Arena";', 0, "the chat window's tab name");
    expect('document.title = "Proxic Arena";', 0, "the page's tab name");
    expect("return { title: words.title, says: null };", 0, "a window's words, returned");
    expect("const w = { title: `${label} skipped`, line };", 0, "a words object, not spread");
    expect("// title=\"old\" in a comment\n/* <span title=\"x\"> */", 0, "comments");
    expect("<p>Choose a title= for it</p>", 0, "words in the text");
    expect("{cards.map((c) => <Card key={c.id} title={c.name} />)}", 0, "a component prop in a map");
    expect("{open && <span>{n}</span>} title={x}", 0, "not inside a tag");
    // The repository.
    const live = checkRepo();
    if (live.faults.length > 0 || live.stale.length > 0) {
        console.error("self-test: the repository itself has faults:", live.faults, live.stale);
        process.exit(1);
    }
    console.log(
        `check-notes self-test: OK (${cases} cases; repository clean: ${live.scanned} files, ${ALLOW.length} allowed)`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const at = process.argv.indexOf("--root");
        const root = at > 0 ? process.argv[at + 1] : here;
        const { faults, stale, scanned } = checkRepo(root);
        const all = [...faults, ...(at > 0 ? [] : stale)];
        for (const f of all) console.error(`${f.file}:${f.line}: ${f.why}`);
        if (all.length > 0) {
            console.error(
                `\ncheck-notes: ${all.length} fault(s). A game-screen control explains itself with the game's own note (noteAttrs, ControlNote.tsx), never the browser's title (spec 0234, AGENTS UI-017).`,
            );
            process.exit(1);
        }
        console.log(`check-notes: no browser tooltip on the game screen (${scanned} files)`);
    }
}
