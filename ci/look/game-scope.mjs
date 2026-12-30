// The owner's choice: what the game
// screen draws that is NOT under frontend/src/battlefield, for the checks that
// hold its words, colours, looks, layers, windows and notes:
//
//   - sharedPieces: every component outside the folder that the battlefield's
//     code imports (the chat panel, the Belt mark, a fitted name, a face ...),
//     read from the imports, so a new one is held without being named here, and
//     the match's own words (MATCH_WORDS);
//   - gamePart: the rules of a page sheet (shell/*.css and the sheets app.css brings in) that style
//     a piece of the game screen: the game's chat (.pa-chat*, .pa-react*,
//     .pa-emoji*), the Belt mark, and anything named .gs- or .bf-;
//   - ratchet: those rules are the lobby chat's look too, written before the
//     lists. page-looks.json counts each value they
//     write now; one more, or a new one, fails, and one fewer says so too, so
//     the counts only shrink (looks and layers; colours are named whole,
//     so they are not counted);
//   - pageSheets, colourEntries, cssName: the page sheets, the
//     colour list's entries and its CSS name rule, read once for every check.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ts = createRequire(join(here, "frontend", "package.json"))("typescript");

/** The repository the check reads: this one, or `--root <dir>` (the bite check). */
export function rootOf(argv = process.argv) {
    const at = argv.indexOf("--root");
    return at > 0 ? argv[at + 1] : here;
}

const SKIP = /\.test\.tsx?$|\.d\.ts$|(?:^|\/)Dev\w*Page\.tsx$/;

/**
 * Every file under [dir] (frontend/src/battlefield), its folders' too, as "casting/PaySign.tsx",
 * sorted. catalog/ is the dev page and left out. The one list the checks read, so a file moved into a
 * folder is never a file no check sees.
 */
export function gameFiles(dir) {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile())
        .map((f) => posix.join(relative(dir, f.parentPath).replaceAll("\\", "/"), f.name))
        .filter((f) => !f.startsWith("catalog/"))
        .sort();
}

/**
 * The game screen's sheets under [dir] in the order the page loads them: battlefield.css and
 * its parts, then game.css and its parts. A sheet neither brings in is styled by nothing: it throws.
 */
export function gameCss(dir) {
    const order = [];
    const add = (f) => {
        for (const m of readFileSync(join(dir, f), "utf8").matchAll(/^@import "([^"]+)";/gm)) add(posix.join(posix.dirname(f), m[1]));
        order.push(f);
    };
    for (const f of ["board/battlefield.css", "game.css"]) add(f);
    // colours.css is every page's: styles.css brings it in.
    const lost = gameFiles(dir).filter((f) => f.endsWith(".css") && f !== "look/colours.css" && !order.includes(f));
    if (lost.length > 0) throw new Error(`no sheet brings in ${lost.join(", ")}`);
    return order;
}

/** The path of the game screen's file named [name], whatever folder of [dir] it is in. */
export function gameFile(dir, name) {
    const at = gameFiles(dir).find((f) => posix.basename(f) === name);
    if (!at) throw new Error(`no file named ${name} under ${dir}`);
    return join(dir, at);
}

/** The match's own words, which the game screen says: no component, and held like one. */
const MATCH_WORDS = ["match/cancelWords.ts", "match/questionWords.ts", "match/resultWords.ts", "match/targetWords.ts"];

/** The .tsx outside battlefield/ that its code imports, and the match's words, relative to frontend/src, sorted. */
export function sharedPieces(src) {
    const out = new Set();
    for (const n of gameFiles(join(src, "battlefield"))) {
        if (!/\.tsx?$/.test(n) || SKIP.test(n)) continue;
        const text = readFileSync(join(src, "battlefield", n), "utf8");
        for (const m of text.matchAll(/\bfrom "(?:\.\.\/)+([\w/]+)";/g))
            if (MATCH_WORDS.includes(`${m[1]}.ts`)) out.add(`${m[1]}.ts`);
            else if (existsSync(join(src, `${m[1]}.tsx`))) out.add(`${m[1]}.tsx`);
    }
    return [...out].sort();
}

const GAME_PIECE = /\.(?:pa-chat|pa-react|pa-emoji|pa-belt-mark|gs-|bf-)/;
const blank = (s) => s.replace(/[^\n]/g, " ");

/** A page sheet with every rule blanked but those of the game's pieces (line numbers kept). */
export function gamePart(text) {
    const t = text.replace(/\/\*[\s\S]*?\*\//g, blank).replace(/@import[^;]*;/g, blank);
    // Innermost rules only: an @media wrapper's own text goes, each rule in it is judged.
    let out = "";
    let last = 0;
    for (const m of t.matchAll(/([^{};]*)\{([^{}]*)\}/g)) {
        out += blank(t.slice(last, m.index));
        out += GAME_PIECE.test(m[1]) ? m[0] : blank(m[0]);
        last = m.index + m[0].length;
    }
    return out + blank(t.slice(last));
}

/** The sheets shell/app.css brings in, one a page folder, in its order, then the two that Admin and the Deck Builder bring themselves. */
function appParts(root) {
    const text = readFileSync(join(root, "frontend", "src", "shell", "app.css"), "utf8");
    const listed = [...text.matchAll(/^@import "([^"]+)";/gm)].map((m) => posix.join("frontend/src/shell", m[1]));
    return [...listed, "frontend/src/admin/admin.css", "frontend/src/builder/builder.css"];
}

/** The page sheets, whole -- shell/*.css, app.css's parts, the Hall's, report.css, adminReports.css, styles.css: [{ file, text }]. */
export function pageSheets(root) {
    const shell = readdirSync(join(root, "frontend", "src", "shell"))
        .filter((n) => n.endsWith(".css"))
        .sort()
        .map((n) => `frontend/src/shell/${n}`);
    const own = ["hall/hall.css", "hall/hallChips.css", "report/report.css", "admin/adminReports.css", "styles.css"].map((n) => `frontend/src/${n}`);
    return [...new Set([...shell, ...appParts(root), ...own])].map((file) => ({
        file,
        text: readFileSync(join(root, file), "utf8"),
    }));
}

/** The page sheets' game parts (shell/*.css and app.css's parts only): [{ file, text }]. */
export function gameSheets(root) {
    const parts = appParts(root);
    return pageSheets(root)
        .filter((s) => s.file.startsWith("frontend/src/shell/") || parts.includes(s.file))
        .map((s) => ({ file: s.file, text: gamePart(s.text) }));
}

/**
 * colours.ts's COLOUR entries, [[key, "#rrggbb"]] in its order -- the one
 * reader of the list (check-colours, check-look-tokens, check-sigils). An entry that is not six
 * lowercase hex digits throws, so no check reads past it.
 */
export function colourEntries(source) {
    const m = /export const COLOUR = Object\.freeze\(\{([\s\S]*?)\n\}\);/.exec(source);
    if (!m) throw new Error("colours.ts: no COLOUR block");
    return [...m[1].matchAll(/^\s*(\w+):\s*"([^"]*)"/gm)].map(([, key, value]) => {
        if (!/^#[0-9a-f]{6}$/.test(value)) throw new Error(`colours.ts: ${key} is "${value}", not six lowercase hex digits`);
        return [key, value];
    });
}

/** A list key's CSS name (`goldLine` -> `gold-line`, `slate7b` -> `slate-7b`): `--c-<it>`, `--ease-<it>` ... */
export const cssName = (key) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`).replace(/(\d+)/g, "-$1");

/** The counted values of one check (`looks`, `layers`). */
export function pageLooks(check) {
    return JSON.parse(readFileSync(join(here, "ci", "look", "page-looks.json"), "utf8"))[check];
}

/**
 * The faults left once the counted values are taken out: those past their
 * count, and one more for each count that is now too high. [key] says a
 * fault's value.
 */
export function ratchet(faults, counts, key) {
    const seen = new Map();
    const over = faults.filter((f) => {
        const k = key(f);
        seen.set(k, (seen.get(k) ?? 0) + 1);
        return seen.get(k) > (counts[k] ?? 0);
    });
    for (const [k, n] of Object.entries(counts))
        if ((seen.get(k) ?? 0) < n)
            over.push({
                file: "ci/look/page-looks.json",
                line: 0,
                text: k,
                why: `counts ${n} of "${k}", found ${seen.get(k) ?? 0}: lower it (the counts only shrink)`,
            });
    return over;
}

/** The self-test of these parts, run by every check that reads them: how many cases it made. */
export function scopeSelfTest() {
    const bad = (what) => {
        console.error(`self-test: ${what}`);
        process.exit(1);
    };
    const text =
        "/* .pa-chat { } */\n.pa-btn { color: red; }\n@media (max-width: 9px) {\n  .pa-lobby .pa-chat { color: blue; }\n}\n.pa-belt-mark { top: 0; }\n";
    const part = gamePart(text);
    if (/red/.test(part) || !/blue/.test(part) || !/pa-belt-mark/.test(part) || part.length !== text.length)
        bad(`gamePart keeps the wrong rules: ${JSON.stringify(part)}`);
    const of = (...v) => v.map((x) => ({ v: x }));
    const left = (faults) => ratchet(faults, { a: 2 }, (x) => x.v).length;
    if (left(of("a", "a")) !== 0) bad("a counted value fails");
    if (left(of("a", "a", "b")) !== 1) bad("a new value passes the counts");
    if (left(of("a", "a", "a")) !== 1) bad("one more of a value passes the counts");
    if (left(of("a")) !== 1) bad("a count too high is not said");
    if (cssName("goldLine") !== "gold-line" || cssName("slate7b") !== "slate-7b" || cssName("manaLightU") !== "mana-light-u")
        bad("cssName writes the wrong name");
    const list = 'export const COLOUR = Object.freeze({\n  gold: "#f2c46a", // a note\n  /** x */\n  slate7b: "#11161d",\n});';
    if (JSON.stringify(colourEntries(list)) !== '[["gold","#f2c46a"],["slate7b","#11161d"]]') bad("colourEntries misreads the list");
    for (const v of ["#ABCDEF", "#abc", "red"]) {
        let threw = false;
        try {
            colourEntries(list.replace("#11161d", v));
        } catch {
            threw = true;
        }
        if (!threw) bad(`colourEntries reads past "${v}"`);
    }
    const sheets = pageSheets(here).map((s) => s.file);
    const parts = ["ui/ui.css", "cards/cards.css", "depot/depot.css", "lobby/lobby.css", "account/account.css", "match/match.css", "shell/shell.css", "admin/admin.css", "builder/builder.css"];
    for (const need of ["shell/app.css", "shell/base.css", "report/report.css", "styles.css", ...parts])
        if (!sheets.includes(`frontend/src/${need}`)) bad(`the page sheet ${need} is not read`);
    const game = gameSheets(here).map((s) => s.file);
    if (game.join() !== sheets.filter((f) => f.startsWith("frontend/src/shell/") || parts.includes(f.slice("frontend/src/".length))).join())
        bad("gameSheets reads other sheets than shell/ and app.css's parts");
    const shared = sharedPieces(join(here, "frontend", "src"));
    for (const need of ["lobby/LobbyChat.tsx", "hall/BeltMark.tsx", ...MATCH_WORDS, "ui/FitName.tsx"])
        if (!shared.includes(need)) bad(`${need} is drawn by the game but not read`);
    return 13;
}
