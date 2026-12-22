// Spec 0247, 0260 (Phase 12 Decisions 109 and 125, AGENTS TEST-014) -- no screen
// reader pieces at all.
//
// The owner's players all see the screen, and words only a screen reader reads
// made tests pass on things nobody saw; spec 0260 took every one out. Any piece
// in frontend/src (the test files aside) fails: an aria-* mark (live regions
// included), a role on an element, a picture description (alt, when it says
// something) or visually hidden text.
//
//   node ci/check-spoken.mjs              over the repository
//   node ci/check-spoken.mjs --root <dir> over another checkout
//   node ci/check-spoken.mjs --self-test  planted pieces are found, clean code is not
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
    const visit = (n) => {
        if (ts.isJsxAttribute(n)) {
            const name = n.name.getText(src);
            const tag = n.parent.parent.tagName.getText(src);
            const value = n.initializer?.getText(src) ?? "";
            if (
                MARK.test(name) ||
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
        ['<img src={x} alt="" />', 0, "a picture that says nothing"],
        ['img.alt = "";', 0, "a picture that says nothing, set by hand"],
        ["img.alt = card.name;", 1, "a described picture, set by hand"],
        ['<End role="winner" />', 0, "a component's own prop"],
        ['// aria-label="x"\nconst a = "role";', 0, "words in a comment or a string"],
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
