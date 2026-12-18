// Spec 0231 (Phase 12 Decision 99; AGENTS UI-016) -- one window shell.
//
// Every game window is drawn by ONE shell, `WindowShell` in
// frontend/src/battlefield/GameWindow.tsx: it owns the frame (its classes are
// the `FRAMES` list there), the kicker and title (`WindowHead`,
// `WindowKicker`), the footer with Peek and the window's buttons
// (`WindowActions`, `PeekFoot`, `WindowButton`), the Tab hold (spec 0222),
// Escape and a close-up's click-away, and the placement beside its card
// (spec 0173). The second deep dive (2026-12-17) found about twelve windows
// that copied that markup by hand, and copies drift.
//
// Fails the build when, in frontend/src/battlefield (tests, the Dev*Page
// files and catalog/ aside), any file but GameWindow.tsx:
//
//   - writes a frame class (a class in FRAMES) or one of the shell's own
//     parts (PARTS below) in a string -- a className, a template, a variable;
//     a selector naming one (".gs-win") is reading it, not drawing it, and
//     passes;
//   - writes role="dialog" or role="alertdialog", or aria-modal (the shell
//     says what a window is: `alert`, `region`, `modal`);
//     (spec 0238) however the role is given: in a constant, on one side of a
//     choice, in an object, or by the browser's own <dialog>;
//   - (spec 0238) draws an element named as a window (a class ending in win,
//     window, dialog, popup, modal or overlay) with a button in it: a
//     window without a role is a window all the same;
//   - calls useHoldsFocus, usePeek, useMeasuredHeight or placeWindow, or
//     draws <FarMarks (the shell holds the keyboard, fades, measures and
//     places).
//
// The shared pieces the game draws from outside the folder are held for roles
// and windows too (game-scope.mjs). ALLOW lists each exception with its reason.
//
// And it holds the shell to its job: WindowShell draws FRAMES[frame] and
// calls usePeek, useHoldsFocus, useKeyOwner("Escape" ...) and placeWindow;
// Bubble and Tray are drawn by it; every frame in FRAMES is drawn by some
// window (`frame="<name>"`), so the list holds no dead frame.
//
//   node ci/check-windows.mjs              over the repository
//   node ci/check-windows.mjs --root <dir> over another checkout (the bite check)
//   node ci/check-windows.mjs --self-test  planted faults are caught, clean text passes
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { scopeSelfTest, sharedPieces, ts } from "./game-scope.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");

/** The shell's own parts: written only in GameWindow.tsx. */
export const PARTS = Object.freeze([
    "gs-win-peek",
    "gs-backdrop",
    "gs-bubble-pointer",
    "gs-win-head",
    "gs-win-words",
    "gs-win-picture",
    "gs-win-from",
    "gs-win-title",
    "gs-win-actions",
    "gs-peek-foot",
    "gs-peek-foot-buttons",
    "gs-win-peek-hint",
    "gs-far-line",
    "gs-far-ring",
    "gs-win-btn",
    "gs-win-btn-main",
    "gs-win-btn-quiet",
    "gs-win-decline",
]);

/** Documented exceptions: [file, pattern on the fault, reason]. Each must match, or it is stale. */
export const ALLOW = [
    [
        "frontend/src/LobbyChat.tsx",
        /^role="dialog"/,
        "the chat's emoji panel: a list of emoji in the chat box itself, the same on the lobby page (spec 0007); no title, buttons or Peek",
    ],
    [
        "frontend/src/ReportDialog.tsx",
        /^role="dialog"/,
        "the report window belongs to every page, not to the table (spec 0171 reads its colours)",
    ],
];

/** The hooks and pieces only the shell uses. */
const SHELL_CALLS = /(?<!function\s+)\b(useHoldsFocus|usePeek|useMeasuredHeight|placeWindow)\s*\(|<FarMarks\b/g;

/** Strings and comments, in source order (a comment is blanked, a string kept). */
const TOKENS =
    /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\/[^\n]*|\/\*[\s\S]*?\*\//g;

/** The text with its comments blanked (line numbers kept). */
export function stripComments(text) {
    return text.replace(TOKENS, (m, str) =>
        str !== undefined ? m : m.replace(/[^\n]/g, " "),
    );
}

const lineOf = (text, index) => text.slice(0, index).split("\n").length;

/** The frames, read from GameWindow.tsx's `FRAMES` object: name -> its classes. */
export function framesOf(shellText) {
    const m = /export const FRAMES = \{([\s\S]*?)\n\} as const;/.exec(shellText);
    if (!m) return null;
    const out = new Map();
    for (const e of stripComments(m[1]).matchAll(/(\w+):\s*"([^"]+)"/g))
        out.set(e[1], e[2].split(/\s+/));
    return out;
}

/** A function's body in [text]: from its declaration to the next top-level declaration. */
function bodyOf(text, name) {
    const start = new RegExp(`^export function ${name}\\b`, "m").exec(text);
    if (!start) return null;
    const rest = text.slice(start.index + 1);
    const next = /^(?:export )?(?:function|const|let|type|interface|class) /m.exec(rest);
    return rest.slice(0, next ? next.index : rest.length);
}

/** The faults in one file's text (not the shell's own file). */
export function checkText(text, forbidden, file = "<text>") {
    const faults = [];
    const code = stripComments(text);
    for (const m of code.matchAll(TOKENS)) {
        if (m[1] === undefined) continue;
        for (const c of m[1].matchAll(/(?<![\w.#-])(gs-[a-z0-9-]+)(?![\w-])/g)) {
            if (forbidden.has(c[1]))
                faults.push({
                    file,
                    line: lineOf(code, m.index + c.index),
                    why: `"${c[1]}" written by hand: a window's frame and parts are the shell's (WindowShell, GameWindow.tsx)`,
                });
        }
    }
    faults.push(...handWindows(text, file));
    for (const m of code.matchAll(/\baria-modal\b/g))
        faults.push({
            file,
            line: lineOf(code, m.index),
            why: "aria-modal written by hand: the shell's `modal` says it",
        });
    for (const m of code.matchAll(SHELL_CALLS))
        faults.push({
            file,
            line: lineOf(code, m.index),
            why: `${m[1] ?? "<FarMarks"} outside the shell: the shell holds the keyboard, fades and places every window`,
        });
    return faults;
}

/** Spec 0238 -- windows drawn by hand, read by the compiler: by their role, however given, or their name. */
export function handWindows(text, file = "<text>") {
    const src = ts.createSourceFile("x.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const faults = [];
    const add = (n, why) =>
        faults.push({ file, line: src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1, why });
    const consts = new Map();
    const gather = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name))
            consts.set(n.name.text, n.initializer);
        ts.forEachChild(n, gather);
    };
    gather(src);
    /** The dialog role this expression can give, if any (a string only compared is not given). */
    const roleIn = (n, deep = false) => {
        if (ts.isStringLiteralLike(n)) return /^(?:alert)?dialog$/.test(n.text) ? n.text : null;
        if (ts.isBinaryExpression(n) && /^[=!]==?$/.test(n.operatorToken.getText(src))) return null;
        if (ts.isIdentifier(n)) return !deep && consts.has(n.text) ? roleIn(consts.get(n.text), true) : null;
        let got = null;
        ts.forEachChild(n, (c) => {
            got = got ?? roleIn(c, deep);
        });
        return got;
    };
    const hasButton = (n) => {
        let got = false;
        const look = (c) => {
            if (
                (ts.isJsxOpeningElement(c) || ts.isJsxSelfClosingElement(c)) &&
                /^(?:button|WindowButton)$/.test(c.tagName.getText(src))
            )
                got = true;
            if (!got) ts.forEachChild(c, look);
        };
        look(n);
        return got;
    };
    const WINDOW = /(?<![\w-])(?:gs|bf|pa)-[\w-]*(?:win|window|dialog|popup|modal|overlay)(?![\w-])/;
    const visit = (n) => {
        if (
            (ts.isJsxAttribute(n) || ts.isPropertyAssignment(n)) &&
            n.name.getText(src).replace(/["']/g, "") === "role" &&
            n.initializer
        ) {
            const role = roleIn(n.initializer);
            if (role)
                add(n, `role="${role}" written by hand: draw the window with <WindowShell> (alert for an alert dialog)`);
        }
        if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) {
            const open = ts.isJsxElement(n) ? n.openingElement : n;
            const tag = open.tagName.getText(src);
            const cls = open.attributes.properties.find(
                (a) => ts.isJsxAttribute(a) && a.name.getText(src) === "className",
            );
            const name = WINDOW.exec(cls?.initializer?.getText(src) ?? "")?.[0];
            if (tag === "dialog") add(open, "the browser's own <dialog>: draw the window with <WindowShell>");
            else if (/^(?!button$)[a-z]/.test(tag) && name && name !== "gs-win" && hasButton(n))
                add(open, `"${name}" is a window built by hand (it has buttons): draw it with <WindowShell>`);
        }
        ts.forEachChild(n, visit);
    };
    visit(src);
    return faults;
}

/** The shell's own file: does it still do its job? */
export function checkShell(shellText, frames, used) {
    const faults = [];
    const file = "frontend/src/battlefield/GameWindow.tsx";
    if (!frames || frames.size === 0)
        return [{ file, line: 1, why: "no `export const FRAMES = { ... } as const;` list" }];
    const shell = bodyOf(shellText, "WindowShell");
    if (!shell) return [{ file, line: 1, why: "no `export function WindowShell`" }];
    for (const [need, what] of [
        [/FRAMES\[frame\]/, "draws its frame from FRAMES"],
        [/\busePeek\(/, "fades with Peek (usePeek)"],
        [/\buseHoldsFocus\(/, "holds Tab (useHoldsFocus)"],
        [/\buseKeyOwner\(\s*"Escape"/, "owns Escape at its place (useKeyOwner)"],
        [/\bplaceWindow\(/, "places a pointing window (placeWindow)"],
    ])
        if (!need.test(shell))
            faults.push({ file, line: 1, why: `WindowShell no longer ${what}` });
    for (const name of ["Bubble", "Tray"]) {
        const body = bodyOf(shellText, name);
        if (!body || !/<WindowShell\b/.test(body))
            faults.push({ file, line: 1, why: `${name} is not drawn by <WindowShell>` });
    }
    for (const name of frames.keys())
        if (!used.has(name))
            faults.push({
                file,
                line: 1,
                why: `FRAMES.${name} is drawn by no window (frame="${name}"): take it out`,
            });
    return faults;
}

function* files(dir) {
    for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
            if (name !== "catalog" && name !== "node_modules") yield* files(path);
        } else if (
            /\.tsx?$/.test(name) &&
            !/\.test\.tsx?$|\.d\.ts$/.test(name) &&
            !/^Dev\w*Page\.tsx$/.test(name)
        )
            yield path;
    }
}

export function checkRepo(root = here) {
    const dir = join(root, "frontend", "src", "battlefield");
    const shellPath = join(dir, "GameWindow.tsx");
    const shellText = readFileSync(shellPath, "utf8");
    const frames = framesOf(shellText);
    const forbidden = new Set([...(frames ? [...frames.values()].flat() : []), ...PARTS]);
    // Before spec 0231 there was no FRAMES list: judge the old tree by the frames it built.
    if (!frames)
        for (const c of [
            "gs-win", "gs-bubble", "gs-tray", "gs-away-win", "gs-pause-win", "gs-popup",
            "gs-inspect", "gs-viewer", "gs-ztray", "gs-over", "gs-spectator-over",
            "gs-opening", "gs-status-list", "gs-reveal", "gs-report-column",
        ])
            forbidden.add(c);
    const faults = [];
    const used = new Set();
    for (const m of stripComments(shellText).matchAll(/\bframe="(\w+)"/g)) used.add(m[1]);
    let scanned = 0;
    for (const path of files(dir)) {
        if (path === shellPath) continue;
        const text = readFileSync(path, "utf8");
        scanned += 1;
        for (const m of stripComments(text).matchAll(/\bframe="(\w+)"/g)) used.add(m[1]);
        faults.push(...checkText(text, forbidden, relative(root, path).replace(/\\/g, "/")));
    }
    faults.push(...checkShell(shellText, frames, used));
    const src = join(root, "frontend", "src");
    for (const f of sharedPieces(src))
        faults.push(...handWindows(readFileSync(join(src, f), "utf8"), `frontend/src/${f}`));
    const allowed = new Set();
    for (let i = faults.length - 1; i >= 0; i--) {
        const a = ALLOW.findIndex(([f, re]) => f === faults[i].file && re.test(faults[i].why));
        if (a < 0 || allowed.has(a)) continue; // one fault each: a second is a new one
        allowed.add(a);
        faults.splice(i, 1);
    }
    if (root === here)
        ALLOW.forEach(([f, re], i) => {
            if (!allowed.has(i)) faults.push({ file: f, line: 0, why: `ALLOW entry ${re} matches nothing: remove it` });
        });
    return { faults, scanned, frames: frames ? frames.size : 0, used };
}

function selfTest() {
    const forbidden = new Set(["gs-win", "gs-bubble", "gs-popup", "gs-inspect", ...PARTS]);
    let cases = 0;
    const expect = (text, n, what) => {
        cases += 1;
        const got = checkText(text, forbidden);
        if (got.length !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s), got ${got.length}`, got);
            process.exit(1);
        }
    };
    // Planted: a window that builds its own frame (the away window as it was).
    expect(
        'return (\n  <div\n    ref={self}\n    className={`gs-win gs-bubble gs-away-win${peek ? " gs-win-peek" : ""}`}\n    role="alertdialog"\n  >\n    <span className="gs-bubble-pointer" aria-hidden="true" />\n  </div>\n);',
        5,
        "the hand-built away window (gs-win, gs-bubble, gs-win-peek, alertdialog, the pointer)",
    );
    expect('<div className="gs-win-head"><h2 className="gs-win-title">x</h2></div>', 2, "a hand-built head");
    expect('<div className="gs-win-actions"><PeekHint /></div>', 1, "a hand-built button row");
    expect('<button type="button" className="gs-win-btn gs-win-btn-main">OK</button>', 2, "a hand-built window button");
    expect('const cls = "gs-popup";', 1, "a frame class in a variable");
    expect("<div className={`gs-popup${peek ? ' gs-win-peek' : ''}`} />", 2, "a frame class glued to a template");
    expect('<div role="dialog" aria-modal="true" />', 2, "a hand-written dialog role and aria-modal");
    expect("<div role={'dialog'} />", 1, "a role in braces");
    expect('<div className={`gs-backdrop${x}`} onClick={onClose} />', 1, "a hand-built backdrop");
    expect("const held = useRef(null);\nuseHoldsFocus(held, true);", 1, "a window holding Tab itself");
    expect("const peek = usePeek(true);", 1, "a window fading itself");
    expect("const [self, h] = useMeasuredHeight();", 1, "a window measuring itself");
    expect("const placed = placeWindow(ask, size, table);", 1, "a window placing itself");
    expect("<FarMarks placed={p} card={c} peek={false} />", 1, "a window drawing the far marks");
    // Clean: the shell used as meant; selectors and comments naming a frame.
    expect(
        '<WindowShell frame="away" alert label={t} holds="closeUp" pointer="gs-away-pointer">\n  <WindowHead picture={f} from={a} title={t} />\n  <WindowActions>\n    <WindowButton look="main" onClick={go}>OK</WindowButton>\n  </WindowActions>\n</WindowShell>',
        0,
        "the shell used as meant",
    );
    expect(
        'const WINDOWS = ".gs-reveal, .gs-win, [role=\'dialog\']";\nel.closest(".gs-win-btn");\n// a gs-win frame, in words\n/* className="gs-win" */',
        0,
        "selectors and comments that name a frame",
    );
    expect('<span className="gs-win-prompt gs-bubble-left gs-win-picture-open" />', 0, "the window's own body classes");
    expect("export function usePeek(active: boolean) {}", 0, "a definition is not a call");
    // Spec 0238 (deep dive 3, finding 12): each gap it found, planted.
    expect('const kind = "dialog" as const;\nconst a = <div role={kind} />;', 1, "a role in a constant");
    expect('const a = <div role={open ? "dialog" : undefined} />;', 1, "a chosen role");
    expect('const p = { role: "alertdialog" };\nconst a = <div {...p} />;', 1, "a role in an object");
    expect('const a = <div role={kind === "dialog" ? "note" : "status"} />;', 0, "a role only compared");
    expect("const a = <dialog open />;", 1, "the browser's own dialog");
    expect('const a = <div className="gs-mywin"><h2>Choose a card</h2><button>Close</button></div>;', 1, "a window with no role");
    expect('const a = <span className="gs-my-win">2</span>;', 0, "a name with no button is not a window");
    cases += scopeSelfTest();
    // The shell's own checks.
    const good = readFileSync(join(here, "frontend", "src", "battlefield", "GameWindow.tsx"), "utf8");
    const frames = framesOf(good);
    cases += 1;
    if (!frames || !frames.has("bubble") || !frames.get("away").includes("gs-away-win")) {
        console.error("self-test: FRAMES not read from GameWindow.tsx", frames);
        process.exit(1);
    }
    const all = new Set(frames.keys());
    const shellCase = (text, n, what, used = all) => {
        cases += 1;
        const got = checkShell(text, framesOf(text), used);
        if (got.length !== n) {
            console.error(`self-test: ${what}: expected ${n} fault(s), got ${got.length}`, got);
            process.exit(1);
        }
    };
    shellCase(good, 0, "the shell as it is");
    shellCase(good.replace(/useHoldsFocus\(self/, "noop(self"), 1, "a shell that no longer holds Tab");
    shellCase(good.replace(/usePeek\(given/, "noop(given"), 1, "a shell that no longer fades");
    shellCase(good.replace(/useKeyOwner\("Escape"/, 'useKeyOwner("Enter"'), 1, "a shell that no longer owns Escape");
    shellCase(good.replace("FRAMES[frame]", "frame"), 1, "a shell that no longer draws FRAMES");
    shellCase(
        good.replace(/(export function Bubble[\s\S]*?)<WindowShell\b/, "$1<div"),
        1,
        "Bubble drawn by hand",
    );
    shellCase(good, 1, "a frame no window draws", new Set([...all].filter((n) => n !== "pause")));
    shellCase(good.replace("export const FRAMES = {", "export const FRAME = {"), 1, "no FRAMES list");
    const live = checkRepo();
    if (live.faults.length > 0) {
        console.error("self-test: the repository itself has faults:", live.faults);
        process.exit(1);
    }
    console.log(
        `check-windows self-test: OK (${cases} cases; repository clean: ${live.scanned} files, ${live.frames} frames)`,
    );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const at = process.argv.indexOf("--root");
        const root = at > 0 ? process.argv[at + 1] : here;
        const { faults, scanned, frames } = checkRepo(root);
        for (const f of faults) console.error(`${f.file}:${f.line}: ${f.why}`);
        if (faults.length > 0) {
            console.error(
                `\ncheck-windows: ${faults.length} fault(s). Every game window is drawn by the one shell, WindowShell in GameWindow.tsx (spec 0231, AGENTS UI-016).`,
            );
            process.exit(1);
        }
        console.log(
            `check-windows: every game window drawn by the one shell (${scanned} files, ${frames} frames)`,
        );
    }
}
