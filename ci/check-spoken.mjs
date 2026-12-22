// Spec 0247 (Phase 12 Decision 109, AGENTS TEST-014) -- no new screen reader pieces.
//
// The owner's players all see the screen, and words only a screen reader reads
// made tests pass on things nobody saw. The pieces in frontend/src (the test
// files aside) are counted: every aria-* mark (live regions included), role,
// picture description (alt, when it says something) and visually hidden text.
// More than LIMIT fails. Fewer fails too, until LIMIT is lowered to match, so
// the limit only goes down; Phase 14 takes the rest away.
//
// Not counted: the name of a picture-only button, which the report log and the
// browser tests know it by.
//
//   node ci/check-spoken.mjs              over the repository
//   node ci/check-spoken.mjs --root <dir> over another checkout
//   node ci/check-spoken.mjs --self-test  planted pieces are counted, clean code is not
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rootOf, ts } from "./game-scope.mjs";

/** How many are left. Only ever lower it. */
const LIMIT = 743;

const MARK = /^(?:aria-[a-z]+|aria[A-Z][a-z]+)$/;
const HIDDEN = /\b(?:pa-visually-hidden|gs-win-option-card)\b/;
const BUTTON = /^(?:button|WindowButton)$/;

/** Does this part of a button show words? (A sign such as "×" or an emoji is a picture.) */
function shows(n) {
    if (ts.isJsxText(n) || ts.isStringLiteralLike(n)) return /[\p{L}\p{N}]/u.test(n.text);
    if (ts.isJsxExpression(n)) return !!n.expression && shows(n.expression);
    if (ts.isParenthesizedExpression(n)) return shows(n.expression);
    if (ts.isConditionalExpression(n)) return shows(n.whenTrue) || shows(n.whenFalse);
    if (ts.isBinaryExpression(n)) return shows(n.right);
    if (ts.isJsxElement(n) || ts.isJsxFragment(n)) return n.children.some(shows);
    return !ts.isJsxSelfClosingElement(n) && n.kind !== ts.SyntaxKind.NullKeyword;
}

/** The lines of one file's pieces. */
export function piecesOf(text) {
    const src = ts.createSourceFile("x.tsx", text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const lines = [];
    const add = (n) => lines.push(src.getLineAndCharacterOfPosition(n.getStart(src)).line + 1);
    const visit = (n) => {
        if (ts.isJsxAttribute(n)) {
            const name = n.name.getText(src);
            const open = n.parent.parent;
            const tag = open.tagName.getText(src);
            const value = n.initializer?.getText(src) ?? "";
            const pictureButton =
                name === "aria-label" &&
                BUTTON.test(tag) &&
                !(ts.isJsxOpeningElement(open) && open.parent.children.some(shows));
            if (
                (MARK.test(name) && !pictureButton) ||
                (name === "role" && /^[a-z]/.test(tag)) ||
                (name === "alt" && value !== '""') ||
                (name === "className" && HIDDEN.test(value))
            )
                add(n);
        } else if (ts.isPropertyAssignment(n) && MARK.test(n.name.getText(src).replace(/["']/g, ""))) add(n);
        else if (
            ts.isCallExpression(n) &&
            /\.setAttribute$/.test(n.expression.getText(src)) &&
            /^["'](?:aria-|role|alt)/.test(n.arguments[0]?.getText(src) ?? "")
        )
            add(n);
        else if (
            ts.isBinaryExpression(n) &&
            n.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
            /\.(?:aria[A-Z][a-z]+|role|alt)$/.test(n.left.getText(src))
        )
            add(n);
        ts.forEachChild(n, visit);
    };
    visit(src);
    return lines;
}

/** Every file's count, the most first. */
function count(root) {
    const src = join(root, "frontend", "src");
    return readdirSync(src, { recursive: true })
        .map((f) => f.replace(/\\/g, "/"))
        .filter((f) => /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f))
        .map((f) => [f, piecesOf(readFileSync(join(src, f), "utf8")).length])
        .filter(([, n]) => n > 0)
        .sort((a, b) => b[1] - a[1]);
}

/** What is wrong with a count of [n], or null. */
export function verdict(n, limit = LIMIT) {
    if (n > limit)
        return `${n} screen reader pieces, ${n - limit} over the limit of ${limit}. Take the new one out: show it on the screen, and let the test read that (AGENTS TEST-014).`;
    if (n < limit) return `${n} screen reader pieces, fewer than the limit of ${limit}: lower LIMIT to ${n}.`;
    return null;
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
        ['<button aria-label="Pass">{words}</button>', 1, "a button that shows a value"],
        ['<button aria-label="Close">×</button>', 0, "a picture-only button: a sign"],
        ['<WindowButton aria-label="Close"><CloseIcon /></WindowButton>', 0, "a picture-only button: a drawing"],
        ['<button aria-label="Sound">{on ? <On /> : <Off />}</button>', 0, "a picture-only button: one of two"],
        ['<button aria-label="Close" aria-expanded={on}><X /></button>', 1, "only its name is free"],
        ['<img src={x} alt="" />', 0, "a picture that says nothing"],
        ['<End role="winner" />', 0, "a component's own prop"],
        ['// aria-label="x"\nconst a = "role";', 0, "words in a comment or a string"],
    ];
    for (const [text, n, what] of cases) {
        const got = piecesOf(text).length;
        if (got !== n) throw new Error(`self-test: ${what}: expected ${n}, got ${got}`);
    }
    if (!verdict(3, 2) || !verdict(1, 2) || verdict(2, 2)) throw new Error("self-test: the limit");
    console.log(`check-spoken self-test: OK (${cases.length + 3} cases)`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const files = count(rootOf());
        const n = files.reduce((sum, [, c]) => sum + c, 0);
        const wrong = verdict(n);
        if (wrong) {
            for (const [f, c] of files) console.error(`${String(c).padStart(5)}  ${f}`);
            console.error(`check-spoken: ${wrong}`);
            process.exit(1);
        }
        console.log(`check-spoken: ${n} screen reader pieces, the limit`);
    }
}
