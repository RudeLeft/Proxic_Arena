// Spec 0234 (Phase 12 Decision 101 S2 A; AGENTS UI-017) -- one hover note.
//
// On the game screen a control that explains itself when pointed at does it
// with the game's own note (frontend/src/battlefield/sigils/ControlNote.tsx: the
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
//   - draws an SVG `<title>` (the browser shows it as the same grey box);
//   - (spec 0238) hands one over out of sight: an object with a `title` key
//     kept in a constant and spread onto an element, or
//     `createElement("span", { title })`;
//   - (spec 0238) draws a button that says nothing at all: no words in it and
//     no note (spec 0260: an aria-label no longer counts; there are none).
//
// Every folder under battlefield/ is read but catalog/, and every shared piece
// the game draws from outside it (game-scope.mjs), so a new one is read without
// being named here.
//
// ALLOW lists each place that may still write one, with the reason: the
// shared components the pages use too, whose `title` is the pages' (the game
// passes the note instead). Every entry must still match something, so a
// stale one fails too.
//
//   node ci/look/check-notes.mjs              over the repository
//   node ci/look/check-notes.mjs --root <dir> over another checkout (the bite check)
//   node ci/look/check-notes.mjs --self-test  planted faults are caught, clean text passes
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { scopeSelfTest, sharedPieces, ts } from "./game-scope.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

/** The game screen's own code, and the page components it draws (relative to frontend/src). */
export const SCOPE = Object.freeze({
    dirs: ["battlefield"],
    files: ["match/cancelWords.ts", "match/questionWords.ts", "match/resultWords.ts", "match/targetWords.ts", "lobby/LobbyChat.tsx", "ui/FitName.tsx", "hall/BeltMark.tsx", "ui/avatars.tsx", "ui/Hourglass.tsx"],
});

/** Components that pass `title` on to their own element. */
export const FORWARDS = Object.freeze(["WindowButton"]);

/**
 * Documented exceptions: [file (relative to the repository), pattern on the
 * fault's text, reason]. Each must match a fault, or it is stale.
 */
export const ALLOW = [
    [
        "frontend/src/ui/FitName.tsx",
        /\{ title: name \}/,
        "a name on the pages (the Hall, the lobby) keeps the browser's box; the game's plate passes `note` (spec 0234)",
    ],
    [
        "frontend/src/hall/BeltMark.tsx",
        /title=/,
        "the Belt beside a name on the pages; in the game only inside a note, which the pointer never reaches (spec 0250)",
    ],
    [
        "frontend/src/ui/avatars.tsx",
        /\{ title: RANK_WORDS\[rank\] \}/,
        "a Hall medal on the pages; the game's faces are `noted` (spec 0234)",
    ],
    [
        "frontend/src/account/AccountPage.tsx",
        /pa-avatar-choice/,
        "the avatar picker's pictures are the choice itself; no title was asked for (spec 0262 reported it to the owner)",
    ],
    [
        "frontend/src/ui/avatars.tsx",
        /title=\{statusLabel \?\? status\}/,
        "the presence dot, drawn only on the pages (the game never gives a face a status)",
    ],
];

/**
 * Spec 0262 (A-05) -- components that draw only a picture: inside a button they
 * say nothing, so the button needs words or the game's note. Mana symbols are
 * the game's own words (Decision 128 S5 A), so ManaText and ManaCost say.
 */
export const PICTURES = ["CloseMark", "BigCard", "SharpCard", "Avatar", "DeckIcon", "Glyph"];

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
    out.push(...hiddenTitles(text));
    return out
        .sort((a, b) => a.at - b.at)
        .map((f) => ({ line: lineOf(src, f.at), what: f.what, text: src.slice(f.at, f.at + 80).split("\n")[0] }));
}

/**
 * Spec 0262 (A-10) -- on the pages a title is their way (UI-017), so only a
 * button that says nothing at all (no words, no title, no note) is a fault.
 */
export function pageFaultsOf(text) {
    const src = code(text);
    return hiddenTitles(text)
        .filter((f) => f.silent)
        .map((f) => ({
            line: lineOf(src, f.at),
            what: "a page button that says nothing: give it words or a title",
            text: f.silent,
        }));
}

/** Spec 0238 -- what the text patterns above can't follow, read by the compiler. */
function hiddenTitles(text) {
    const src = ts.createSourceFile("x.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const out = [];
    const titled = (o) =>
        ts.isObjectLiteralExpression(o) &&
        o.properties.some((p) => p.name && p.name.getText(src).replace(/["']/g, "") === "title");
    const consts = new Set();
    const gather = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name)) {
            const init = ts.isAsExpression(n.initializer) ? n.initializer.expression : n.initializer;
            if (titled(init)) consts.add(n.name.text);
        }
        ts.forEachChild(n, gather);
    };
    gather(src);
    // Spec 0262 (A-05) -- what holds the game's note: noteAttrs(...), hint(...) (the chat: a title on
    // the pages, the note in the game), a *Note(...) helper, or a const set from one.
    const NOTE_CALL = /^(?:noteAttrs|hint|\w+Note)$/;
    const noteCall = (e) => ts.isCallExpression(e) && NOTE_CALL.test(e.expression.getText(src));
    const notes = new Set();
    const gatherNotes = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name) && noteCall(n.initializer))
            notes.add(n.name.text);
        ts.forEachChild(n, gatherNotes);
    };
    gatherNotes(src);
    const openOf = (n) => (ts.isJsxElement(n) ? n.openingElement : n);
    const isTag = (n) => ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n);
    /** Does this part of a button say something, or may it (a value, another component)? */
    const says = (n) => {
        if (ts.isJsxText(n)) return n.text.trim() !== "";
        if (ts.isJsxExpression(n)) return !!n.expression;
        if (ts.isJsxFragment(n)) return n.children.some(says);
        if (!isTag(n)) return false;
        const open = openOf(n);
        const tag = open.tagName.getText(src);
        if (/^[A-Z]/.test(tag)) return !PICTURES.includes(tag);
        const alt = open.attributes.properties.find(
            (a) => ts.isJsxAttribute(a) && a.name.getText(src) === "alt",
        );
        if (alt?.initializer && alt.initializer.getText(src) !== '""') return true;
        return ts.isJsxElement(n) && n.children.some(says);
    };
    const visit = (n) => {
        if (ts.isJsxSpreadAttribute(n) && ts.isIdentifier(n.expression) && consts.has(n.expression.text)) {
            const tag = n.parent.parent.tagName.getText(src);
            if (/^[a-z]/.test(tag) || FORWARDS.includes(tag))
                out.push({
                    at: n.getStart(src),
                    what: `<${tag} {...${n.expression.text}}>: it holds a title, the browser's grey box -- use the game's note`,
                });
        }
        if (
            ts.isCallExpression(n) &&
            /(?:^|\.)createElement$/.test(n.expression.getText(src)) &&
            n.arguments[0] &&
            ts.isStringLiteralLike(n.arguments[0]) &&
            n.arguments[1] &&
            (titled(n.arguments[1]) || (ts.isIdentifier(n.arguments[1]) && consts.has(n.arguments[1].text)))
        )
            out.push({
                at: n.getStart(src),
                what: "createElement with a title: the browser's grey box -- use the game's note",
            });
        if (isTag(n) && openOf(n).tagName.getText(src) === "button") {
            const named = openOf(n).attributes.properties.some((a) =>
                ts.isJsxSpreadAttribute(a)
                    ? noteCall(a.expression) || (ts.isIdentifier(a.expression) && notes.has(a.expression.text))
                    : /^(?:data-hover-note|title)$/.test(a.name.getText(src)),
            );
            if (!named && !(ts.isJsxElement(n) && n.children.some(says)))
                out.push({
                    at: openOf(n).getStart(src),
                    what: "a button that says nothing: give it words, or the game's note (noteAttrs)",
                    silent: openOf(n).getText(src).replace(/\s+/g, " "),
                });
        }
        ts.forEachChild(n, visit);
    };
    visit(src);
    return out;
}

function filesIn(dir, base) {
    const out = [];
    if (!existsSync(dir)) return out;
    for (const f of readdirSync(dir).sort()) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) {
            if (f !== "catalog") out.push(...filesIn(p, base)); // catalog/ is the dev page
            continue;
        }
        if (/\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && !/^Dev\w*Page\.tsx$/.test(f))
            out.push(relative(base, p).replace(/\\/g, "/"));
    }
    return out;
}

export function checkRepo(root = here) {
    const src = join(root, "frontend", "src");
    const files = [
        ...SCOPE.dirs.flatMap((d) => filesIn(join(src, d), root)),
        ...[...new Set([...SCOPE.files, ...sharedPieces(src)])].map((f) => `frontend/src/${f}`).filter((f) => existsSync(join(root, f))),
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
    // Spec 0262 (A-10) -- every other component under frontend/src: the pages.
    const game = new Set(files);
    const pages = filesIn(src, root).filter((f) => f.endsWith(".tsx") && !game.has(f));
    for (const file of pages) {
        const text = readFileSync(join(root, file), "utf8").replace(/\r\n/g, "\n");
        for (const f of pageFaultsOf(text)) {
            const allow = ALLOW.findIndex(([af, re]) => af === file && re.test(f.text));
            if (allow >= 0) used.add(allow);
            else faults.push({ file, line: f.line, why: f.what });
        }
    }
    const stale = ALLOW.filter((_, i) => !used.has(i)).map(([file, re]) => ({
        file,
        line: 0,
        why: `ALLOW entry ${re} matches nothing: remove it`,
    }));
    return { faults, stale, scanned: files.length + pages.length };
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
    // Spec 0238 (deep dive 3, finding 12): each gap it found, planted.
    expect('const p = { title: "Graveyard" };\nconst a = <span {...p}>G</span>;', 1, "a title kept in a constant");
    expect('const p = { title: "Graveyard" } as const;\nconst a = <Tray {...p} />;', 0, "a window's title, kept");
    expect('const a = createElement("span", { title: "Graveyard" });', 1, "createElement with a title");
    expect('const a = createElement(Tray, { title: "Graveyard" });', 0, "createElement of a window");
    expect('const a = <button type="button"><svg /></button>;', 1, "a button that says nothing");
    expect('const a = <button type="button"><img src={x} alt="" /></button>;', 1, "a button with a nameless picture");
    expect('const a = <button type="button" aria-label="Close"><svg /></button>;', 1, "an aria-label names nothing");
    expect('const a = <button type="button" data-hover-note="Close"><svg /></button>;', 0, "a button with a note");
    expect('const a = <button type="button"><span>Close</span></button>;', 0, "a button with words");
    expect('const a = <button type="button">{words}</button>;', 0, "a button with a value");
    // Spec 0262 (A-05): a picture drawn by a component is not words; a spread is a note only when it is one.
    expect('const a = <button type="button"><CloseMark /></button>;', 1, "a button with only a picture component");
    expect('const a = <button type="button"><BigCard card={c} /></button>;', 1, "a button with only a card picture");
    expect('const a = <button type="button" {...handlers}><CloseMark /></button>;', 1, "a spread that is not a note");
    expect('const a = <button type="button" {...noteAttrs("Close")}><CloseMark /></button>;', 0, "a picture with its note");
    expect('const n = noteAttrs("Close");\nconst a = <button {...n}><CloseMark /></button>;', 0, "a note kept in a name");
    expect('const a = <button type="button"><BigCard card={c} /><span>Bears</span></button>;', 0, "a picture with words");
    expect('const a = <button type="button"><FitName name={n} /></button>;', 0, "a component that writes words");
    const page = (text, n, what) => {
        cases++;
        const got = pageFaultsOf(text).length;
        if (got !== n) {
            console.error(`self-test: page: ${what}: expected ${n} fault(s), got ${got}`, pageFaultsOf(text));
            process.exit(1);
        }
    };
    page('const a = <button type="button"><svg /></button>;', 1, "a page button that says nothing");
    page('const a = <button type="button" title="Menu"><svg /></button>;', 0, "a page button with its title");
    page('const a = <button type="button">Report</button>;', 0, "a page button with words");
    cases += scopeSelfTest();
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
