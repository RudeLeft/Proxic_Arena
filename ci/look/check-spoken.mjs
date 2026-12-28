// Spec 0247, 0260 (Phase 12 Decisions 109 and 125, AGENTS TEST-014) -- no screen
// reader pieces at all.
//
// The owner's players all see the screen, and words only a screen reader reads
// made tests pass on things nobody saw; spec 0260 took every one out. Any piece
// in frontend/src (the test files aside) fails: an aria-* mark (live regions
// included), a role on an element, a picture description (alt, when it says
// something) or visually hidden text. Since spec 0262 (C-07, C-08) a role
// counts however it reaches an element: written on it, in an object spread
// onto it (kept in a constant, or on one side of a choice), or handed to
// createElement; check-windows.mjs no longer hunts dialog roles itself; and
// an SVG's `focusable` (an old browser's keyboard hint, C-16) is one too.
//
//   node ci/look/check-spoken.mjs              over the repository
//   node ci/look/check-spoken.mjs --root <dir> over another checkout
//   node ci/look/check-spoken.mjs --self-test  planted pieces are found, clean code is not
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rootOf, ts } from "./game-scope.mjs";

const MARK = /^(?:aria-[a-z]+|aria[A-Z][a-z]+)$/;
const HIDDEN = /\b(?:pa-visually-hidden|visually-hidden|sr-only)\b/;

/** The lines of one file's pieces. */
export function piecesOf(text) {
    const src = ts.createSourceFile("x.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = [];
    const add = (n) => lines.push(src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1);
    const consts = new Map();
    const gather = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name))
            consts.set(n.name.text, n.initializer);
        ts.forEachChild(n, gather);
    };
    gather(src);
    /** A `role` property in the object(s) this expression gives (a constant followed once). */
    const roleIn = (n, deep = false) => {
        if (ts.isIdentifier(n)) return !deep && consts.has(n.text) ? roleIn(consts.get(n.text), true) : false;
        if (
            (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) &&
            n.name.getText(src).replace(/["']/g, "") === "role"
        )
            return true;
        let got = false;
        ts.forEachChild(n, (c) => {
            got = got || roleIn(c, deep);
        });
        return got;
    };
    const visit = (n) => {
        if (ts.isJsxAttribute(n)) {
            const name = n.name.getText(src);
            const tag = n.parent.parent.tagName.getText(src);
            const value = n.initializer?.getText(src) ?? "";
            if (
                MARK.test(name) ||
                (name === "role" && /^[a-z]/.test(tag)) ||
                name === "focusable" ||
                (name === "alt" && !/^(?:""|\{(?:""|'')\})$/.test(value)) ||
                (name === "className" && HIDDEN.test(value))
            )
                add(n);
        } else if (ts.isJsxSpreadAttribute(n) && /^[a-z]/.test(n.parent.parent.tagName.getText(src))) {
            if (roleIn(n.expression)) add(n);
        } else if (
            ts.isCallExpression(n) &&
            /\bcreateElement$/.test(n.expression.getText(src)) &&
            n.arguments[0] &&
            ts.isStringLiteralLike(n.arguments[0]) &&
            /^[a-z]/.test(n.arguments[0].text) &&
            n.arguments[1] &&
            roleIn(n.arguments[1])
        )
            add(n);
        else if (ts.isPropertyAssignment(n) && MARK.test(n.name.getText(src).replace(/["']/g, ""))) add(n);
        else if (
            ts.isCallExpression(n) &&
            /\.setAttribute$/.test(n.expression.getText(src)) &&
            /^["'](?:aria-|role|alt)/.test(n.arguments[0]?.getText(src) ?? "")
        )
            add(n);
        else if (
            ts.isBinaryExpression(n) &&
            n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            /\.(?:aria[A-Z][a-z]+|role|alt)$/.test(n.left.getText(src)) &&
            !(/\.alt$/.test(n.left.getText(src)) && /^["']{2}$/.test(n.right.getText(src)))
        )
            add(n);
        ts.forEachChild(n, visit);
    };
    visit(src);
    return lines;
}

/** Every file's pieces, the most first. */
function count(root) {
    const src = join(root, "frontend", "src");
    return readdirSync(src, { recursive: true })
        .map((f) => f.replace(/\\/g, "/"))
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f))
        .map((f) => [f, piecesOf(readFileSync(join(src, f), "utf8")).length])
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1]);
}


function selfTest() {
    const cases = [
        ['<div aria-live="polite" />', 1, "a live region"],
        ["<span aria-hidden>x</span>", 1, "a mark with no value"],
        ['<div role="status">{said}</div>', 1, "a role"],
        ['<Panel aria-label="Chat" />', 1, "a component's spoken name"],
        ['<p className="pa-visually-hidden">Your turn.</p>', 1, "hidden text"],
        ['<p className={`x ${on ? "pa-visually-hidden" : ""}`}>a</p>', 1, "hidden text, sometimes"],
        ["<img src={x} alt={card.name} />", 1, "a described picture"],
        ['<b {...(on ? { "aria-label": x } : {})} />', 1, "a mark spread onto an element"],
        ['el.setAttribute("aria-label", x);', 1, "setAttribute"],
        ["el.ariaLabel = x;", 1, "a mark set by hand"],
        ['<button aria-label="Pass the turn">Pass</button>', 1, "a button with words of its own"],
        ['<button aria-label="Close">×</button>', 1, "a picture-only button"],
        ['<WindowButton aria-label="Close" aria-expanded={on}><X /></WindowButton>', 2, "every mark"],
        ['<p className="sr-only">Your turn.</p>', 1, "hidden text by another name"],
        ['<svg viewBox="0 0 24 24" focusable="false" />', 1, "an SVG kept from the keyboard (spec 0262, C-16)"],
        ['<img src={x} alt="" />', 0, "a picture that says nothing"],
        ['img.alt = "";', 0, "a picture that says nothing, set by hand"],
        ["img.alt = card.name;", 1, "a described picture, set by hand"],
        ['<End role="winner" />', 0, "a component's own prop"],
        ['// aria-label="x"\nconst a = "role";', 0, "words in a comment or a string"],
        // Spec 0262 (C-07: moved from check-windows, any role; C-08): a role however it reaches an element.
        ['const kind = "dialog" as const;\nconst a = <div role={kind} />;', 1, "a role in a constant"],
        ['const a = <div role={open ? "dialog" : undefined} />;', 1, "a chosen role"],
        ['const p = { role: "status" };\nconst a = <div {...p} />;', 1, "a role in an object kept in a constant"],
        ['const a = <div {...{ role: "note" }} />;', 1, "a role in an object spread in place"],
        ['const a = <div {...(on ? { role: "alertdialog" } : {})} />;', 1, "a role on one side of a choice"],
        ['React.createElement("div", { role: "status" });', 1, "a role handed to createElement"],
        ['const p = { role: "status" };\ncreateElement("span", p);', 1, "a role in a constant handed to createElement"],
        ['React.createElement("div", { "aria-label": x });', 1, "a mark handed to createElement"],
        ['const p = { role: "winner" };\nconst a = <End {...p} />;', 0, "a component's own prop, spread"],
        ['const seat = { role: "host", name };\nconst a = <div {...rest} />;', 0, "a role kept as data, not spread"],
        ['createElement(End, { role: "winner" });', 0, "a component's own prop, handed to createElement"],
        ['<img src={x} alt={""} />', 0, "a picture that says nothing, in braces"],
    ];
    for (const [text, n, what] of cases) {
        const got = piecesOf(text).length;
        if (got !== n) throw new Error(`self-test: ${what}: expected ${n}, got ${got}`);
    }
    console.log(`check-spoken self-test: OK (${cases.length} cases)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const files = count(rootOf());
        if (files.length > 0) {
            for (const [f, c] of files) console.error(`${String(c).padStart(5)}  ${f}`);
            console.error(
                "check-spoken: screen reader pieces found. Take them out: show it on the screen, and let the test read that (AGENTS TEST-014).",
            );
            process.exit(1);
        }
        console.log("check-spoken: no screen reader pieces");
    }
}
