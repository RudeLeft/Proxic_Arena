// Spec 0172 (Phase 12 Standard 3, Decision 29; AGENTS UI-011) -- the
// battlefield's words follow one word list.
//
// Fails the build when battlefield player text uses a word or pattern the
// list retired:
//
//   - "pick", "select" or "tick" for a decision: the word is "Choose"
//     ("Click" only to take a pick back);
//   - "the board", "the table" or "in play" for the zone: it is "the
//     battlefield";
//   - "Seat 2" for a player: their name, or "your opponent";
//   - a curly apostrophe (straight ones only), three dots for an ellipsis
//     ("…"), or a middle dot anywhere but WHO · CARD (and the documented
//     exceptions below);
//   - "Forge" (the engine's name is never player text; check-wording.py
//     checks the other pages);
//   - "the line above" (or below): talk about the screen, not the game
//     (spec 0221, Phase 12 Decision 95 S5; spec 0172 had retired it, and
//     four hints still said it, N-1);
//   - "see the table", "left the table", "at the board", "your table": the
//     zone is "the battlefield" (spec 0221, Decision 95 S5, F-WIN-09); "play
//     area", "playing field" and "stack pile" are no zone either (spec 0238);
//   - a number word ("two" to "ten", "twenty", "hundred" ...) in our own
//     words: every number is a digit, "Draw 2 cards?" (spec 0232, Phase 12
//     Decision 102 S1 A). Quoted text ("…you may draw two cards") is a card's
//     own and is left as printed; "a"/"an", "one", "once", "twice", "first"
//     to "tenth" and "both" are kept words and never caught.
//
// What is read:
//
//   - page strings: every string, template and JSX text in the game
//     screen's code (frontend/src/battlefield, every component the game draws
//     from outside it, and the shared words and dates: words.ts, dates.ts;
//     spec 0238), through
//     scripts/upkeep/page-strings.mjs (the frontend's own TypeScript, so comments
//     are never read). A JSX attribute that no player reads (className,
//     data-*, href, key ...), an import, a type, a compared or indexed
//     string, a case label, a console call or an Error are not player text.
//     A label set by hand (`setAttribute("title", ...)`), a sentence put
//     into state (`useState("Pick a card")`) and one lowercase word shown as
//     an element's own text (`{open ? "picked" : "chosen"}`) are (spec 0238);
//   - worker sentence templates: the string literals in every worker file
//     (workerFiles below, by rule: the whole worker source except the Lab's
//     test-only Lab*.java; spec 0224, the second analysis found six player-text
//     files the old list of three never read), comments left out. A string
//     that is one code word ("picked", "PICK", "picks:done"), an exception's
//     or a log line's text, or a string only measured (`"Select".length()`)
//     is not player text.
//
// Not counted: test files, the dev-only pages and their made-up cards, the
// worker's log lines (System.err), and card rules text, which reaches the
// player from the game and is never in these files. ALLOW lists each
// documented exception with its reason.
//
//   node ci/look/check-words.mjs              over the repository
//   node ci/look/check-words.mjs --root <dir> over another checkout (the bite check)
//   node ci/look/check-words.mjs --self-test  planted faults are caught, the clean text passes
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { rootOf, scopeSelfTest, sharedPieces } from "./game-scope.mjs";

const here = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const root = rootOf();
const SRC = join(root, "frontend", "src");
const BATTLEFIELD = join(SRC, "battlefield");
const EXTRA = [...sharedPieces(SRC), "base/words.ts", "base/dates.ts"].map((f) => join(SRC, f));
// Spec 0198: the component catalog (battlefield/catalog/) is a dev page like
// /dev/board and /dev/bench: its describing lines and made-up cards are not
// player text (the pieces it draws are the game's own, checked where they live).
const SKIP =
    /(?:\.test\.tsx?|[\\/]Dev(?:Board|Bench)Page\.tsx|[\\/]benchScenes\.ts|[\\/]fixture\.ts|[\\/]colours\.ts|[\\/]layers\.ts|[\\/]catalog[\\/][^\\/]+)$/;
const WORKER_DIR = join(
    root,
    "forge-worker",
    "src",
    "main",
    "java",
    "net",
    "barnflix",
    "proxic",
    "worker",
);

/**
 * The worker's files read for player sentences, by rule, not by list (spec
 * 0224): every Java file under the worker's source (reports, prompts,
 * refusals, labels, the play log and the rest are all built there), the
 * Lab's test-only files (`Lab*.java`, behind spec 0098's switch, never in a
 * real game) excepted. A new file is read without being named here.
 */
export function workerFiles(dir = WORKER_DIR) {
    const out = [];
    for (const name of readdirSync(dir).sort()) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) out.push(...workerFiles(full));
        else if (isWorkerTextFile(name)) out.push(full);
    }
    return out;
}

/** Spec 0224 -- the rule: a Java source that is not the Lab's test-only tooling. */
export function isWorkerTextFile(name) {
    return /\.java$/.test(name) && !/^Lab[A-Z]\w*\.java$/.test(name);
}

/** Spec 0224 -- a Java string that is one code word: a key, a constant's name or an id. */
export function javaCodeWord(text) {
    return (
        /^[a-z][\w-]*$/.test(text) ||
        /^[A-Z][A-Z0-9_]*$/.test(text) ||
        /^[a-z][\w-]*(?::[\w$-]*)+$/.test(text)
    );
}

/**
 * Spec 0232 (Decision 102 S1 A) -- a number word from two up. "one" is the
 * kept word for one thing (beside "a"/"an"), and the ordinals, "once",
 * "twice" and "both" are not counts; "Two-Headed Giant" is a format's name.
 */
export const NUMBER_WORD =
    /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)\b(?!-headed)/i;

/** Our own words of [text]: a quoted part ("…draw two cards") is a card's own, as printed. */
export function ownWords(text) {
    return text.replace(/"[^"]*"|\u201c[^\u201d]*\u201d/g, '""');
}

/** The retired words and patterns: [name, pattern, what to write instead]. */
export const RULES = [
    ["pick", /\b(?:pick|picks|picked|picking)\b/i, 'say "Choose"'],
    [
        "select",
        /\b(?:select|selects|selected|selecting|unselect|unselects|unselected)\b/i,
        'say "Choose"',
    ],
    // "Click" only to take a pick back: a sentence with "click" in it says "take it back".
    [
        "click",
        /(?:^|[.!?]\s+)(?:(?!take (?:it|them) back)[^.!?])*\bclick\b(?:(?!take (?:it|them) back)[^.!?])*(?:[.!?]|$)/i,
        'say "Choose" ("Click" only to take a pick back)',
    ],
    ["tick", /\b(?:tick|ticks|ticked|untick)\b/i, 'say "Choose"'],
    [
        "board",
        /\b(?:on|onto|from|to|off|of|in|above|below|over|under|across|around|at|see|left) the (?:board|table)\b/i,
        'the zone is "the battlefield"',
    ],
    // Spec 0221 (Decision 95 S5) -- "Your table is up to date". "Table" stays
    // for the people at it (the table's voice chat, spec 0155).
    [
        "your table",
        /(?<!voice chat for )\byour (?:board|table)\b(?! in Discord)/i,
        'the zone is "the battlefield"',
    ],
    // Spec 0221 (Decision 95 S5, N-1) -- no talk about the screen's layout.
    [
        "line above",
        /\bthe (?:line|lines|text|words) (?:above|below)\b/i,
        "say the thing itself, not where it sits on the screen",
    ],
    ["in play", /\bin play\b/i, 'the zone is "the battlefield"'],
    [
        "zone name",
        /\b(?:play(?:ing)? (?:area|field)|stack pile)\b/i,
        'the zones are "the battlefield" and "the stack"',
    ],
    ["seat", /\bSeat (?:\d|\$\{)/, 'the player\'s name, or "your opponent"'],
    ["curly apostrophe", /\u2019/, "a straight apostrophe"],
    ["three dots", /\.\.\.(?!\})/, 'an ellipsis "…"'],
    [
        "engine name",
        /\bForge\b/,
        "game words only (AGENTS: no engine name in player text)",
    ],
    ["middle dot", / · /, 'only in WHO · CARD ("${...} · ${...}")'],
    [
        "number word",
        { test: (text) => NUMBER_WORD.test(ownWords(text)) },
        'a digit: "Draw 2 cards?" (spec 0232; a card\'s own quoted text stays as printed)',
    ],
];

/** A middle dot that is WHO · CARD: a name and a card, either side a value or a word. */
const WHO_CARD =
    /^(?:\$\{\.\.\.\}|[^·]*\$\{\.\.\.\}) · (?:\$\{\.\.\.\}|trigger \$\{\.\.\.\} of \$\{\.\.\.\}|\$\{\.\.\.\} (?:triggers|payments))$/;

/**
 * Documented exceptions: [file (relative), rule, text pattern, reason].
 * Every entry must still match something, so a stale one fails too.
 */
export const ALLOW = [
    [
        "frontend/src/battlefield/casting/combatWords.ts",
        "click",
        /^Click to resolve now$/,
        'Decision 122\'s countdown line, "Resolves in 5 / Click to resolve now", as Canvas 53 section 5 has it (owner-approved)',
    ],
    [
        "frontend/src/shell/NoticeStack.tsx",
        "middle dot",
        /^·$/,
        'Decision 124\'s waiting line, "Waiting: Update coming · Pat has the slow connection", as Canvas 56 section 5 has it (owner-approved, spec 0257)',
    ],
    [
        "frontend/src/battlefield/card/abilities.ts",
        "middle dot",
        /^·$/,
        'reads the worker\'s "Name · words" label apart; never shown',
    ],
    [
        "frontend/src/battlefield/windows/questionWords.ts",
        "middle dot",
        /^·$/,
        'reads the worker\'s "Name · words" label apart; never shown',
    ],
    // Spec 0224 -- the worker's own files, read since the second analysis.
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/pay/ManaPayment.java",
        "middle dot",
        /^·$/,
        'the worker\'s "Name · words" option label (spec 0113 W1-027, PLAYER_WORDS.md): the card and its option, two facts on one button, which the page splits (questionWords optionWords)',
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/PlayLines.java",
        "middle dot",
        /^·$/,
        'the worker\'s "Name · {cost} · words" option label (spec 0113 W1-027, PLAYER_WORDS.md), which the page splits (questionWords optionWords)',
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/OneChoice.java",
        "middle dot",
        /^·$/,
        'the worker\'s "Name · {cost} · words" option label (spec 0113 W1-027, PLAYER_WORDS.md), which the page splits (questionWords optionWords)',
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/OpeningChoices.java",
        "middle dot",
        /^·$/,
        'the worker\'s "Name · {cost} · words" option label (spec 0113 W1-027, PLAYER_WORDS.md), which the page splits (questionWords optionWords)',
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/PlayLines.java",
        "middle dot",
        /^Cast face down ·$/,
        'Decision 125\'s morph choice, "Cast face down · 3 mana", the owner\'s version (Canvas 57 12.11, spec 0258 item 20)',
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/ask/WhyNot.java",
        "select",
        /^Select target$/,
        'Forge\'s own target prompt, matched to be read ("Select target creature"), never shown',
    ],
    [
        "frontend/src/battlefield/windows/GameMenu.tsx",
        "click",
        /^Couldn't move you\. Click again to open Discord\.$/,
        "a link to press again, not a decision in the game",
    ],
    // Spec 0243 -- the owner's picture (Decision 106 S3 C, Canvas 44 v2): the click itself pays.
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/pay/CostWords.java",
        "click",
        /^Click (?:the$|a permanent for each counter\.$)/,
        "a cost's one question, where the click pays it all",
    ],
    // Spec 0232 -- the engine's own words, matched to be read, never shown.
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/view/States.java",
        "number word",
        /^CARDNAME must be blocked by two or more creatures if able\.$/,
        "Forge's keyword line, matched (hasStartOfKeyword) to read a lure; never shown",
    ],
    [
        "forge-worker/src/main/java/net/barnflix/proxic/worker/game/report/PlainWords.java",
        "number word",
        /^(?:Two|Three)$/,
        'the first words of the engine\'s effect text that read on in lower case after "and" (LOWERABLE); never shown alone',
    ],
];

function walk(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const full = join(dir, name);
        if (statSync(full).isDirectory()) walk(full, out);
        else if (/\.tsx?$/.test(name) && !SKIP.test(full)) out.push(full);
    }
    return out;
}

/** Not player text: where a string sits that no player reads. */
export function silent(where, text = "") {
    // Spec 0238 -- words all the same: a label set by hand, an element's own text, a sentence kept in state.
    if (/^(?:attr-set:title|shown)$/.test(where))
        return /^\s*(?:bf|gs|pa)-/.test(text);
    if (/useState$/.test(where)) return !/[A-Za-z]\S* \S/.test(text);
    // A class name or one lowercase word (a state's or a kind's name) is code, not words.
    if (
        /^\s*(?:bf|gs|pa)-[\w-]+(?:\s|$)/.test(text) ||
        /^[a-z][\w-]*$/.test(text)
    )
        return true;
    if (!where) return false;
    if (
        where === "import" ||
        where === "type" ||
        where === "index" ||
        where === "key" ||
        where === "case"
    )
        return true;
    if (where === "compare") return true;
    if (/^attr:(?!(?:title|placeholder|label)$)/.test(where))
        return true;
    return /^(?:console\.\w+|new (?:Error|TypeError|RangeError)|\S*(?:querySelector(?:All)?|closest|matches|getAttribute|setAttribute|hasAttribute|getItem|setItem|removeItem|startsWith|endsWith|includes|test|exec|match|replace|split|indexOf|addEventListener|removeEventListener|dispatchEvent|getPropertyValue|setProperty|animate|classList\.\w+|postMessage|createElement|send|answer|setTab|setMode|useState|useRef|has|get|set|delete))$/.test(
        where,
    );
}

/** Every page string of the game screen: {file, line, text}. */
function pageStrings() {
    const files = [...walk(BATTLEFIELD), ...EXTRA];
    const out = execFileSync(
        process.execPath,
        [join(here, "scripts", "upkeep", "page-strings.mjs"), "--held", ...files],
        {
            encoding: "utf8",
            maxBuffer: 64 * 1024 * 1024,
        },
    );
    return out
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
        .map((s) => ({ ...s, file: s.file.slice(s.file.indexOf("frontend/src/")) }))
        .filter((s) => !silent(s.where, s.text));
}

/** A Java source's string literals, comments and log lines left out: {line, text}. */
export function javaStrings(text) {
    const out = [];
    let i = 0;
    let line = 1;
    let statementStart = 0;
    while (i < text.length) {
        const c = text[i];
        if (c === "\n") {
            line += 1;
            i += 1;
        } else if (c === "/" && text[i + 1] === "/") {
            while (i < text.length && text[i] !== "\n") i += 1;
        } else if (c === "/" && text[i + 1] === "*") {
            const end = text.indexOf("*/", i + 2);
            const stop = end < 0 ? text.length : end + 2;
            line += (text.slice(i, stop).match(/\n/g) ?? []).length;
            i = stop;
        } else if (c === ";" || c === "{" || c === "}") {
            statementStart = i + 1;
            i += 1;
        } else if (c === "'") {
            i += text[i + 1] === "\\" ? 4 : 3;
        } else if (c === '"') {
            if (text.startsWith('"""', i)) {
                const end = text.indexOf('"""', i + 3);
                const stop = end < 0 ? text.length : end + 3;
                line += (text.slice(i, stop).match(/\n/g) ?? []).length;
                i = stop;
                continue;
            }
            let j = i + 1;
            let value = "";
            while (j < text.length && text[j] !== '"') {
                if (text[j] === "\\") {
                    value +=
                        text[j + 1] === "u"
                            ? String.fromCharCode(
                                  parseInt(text.slice(j + 2, j + 6), 16),
                              )
                            : text[j + 1];
                    j += text[j + 1] === "u" ? 6 : 2;
                } else {
                    value += text[j];
                    j += 1;
                }
            }
            const statement = text.slice(statementStart, i);
            // A log line, an exception's text, a regular expression, a key or
            // a string only measured (`"Select".length()`) is not player text.
            if (
                !text.startsWith(".length()", j + 1) &&
                !/new \w*(?:Exception|Error)\(|System\.(?:err|out)|Pattern\.compile|\.matches\(|replaceAll\(|replaceFirst\(|\.equals\(|addProperty\(\s*$|\.has\(|\.get\(\s*$|startsWith\(|endsWith\(|contains\(|indexOf\(|split\(|case\s*$/.test(
                    statement.slice(-80),
                )
            ) {
                out.push({ line, text: value });
            }
            i = j + 1;
        } else {
            i += 1;
        }
    }
    return out;
}

function workerStrings() {
    return workerFiles().flatMap((file) =>
        javaStrings(readFileSync(file, "utf8"))
            .filter((s) => !javaCodeWord(s.text))
            .map((s) => ({
                file: relative(root, file).split("\\").join("/"),
                ...s,
            })),
    );
}

/** The faults in [strings]: {file, line, text, rule, fix}; [used] collects the ALLOW entries that matched. */
export function faults(strings, used = new Set()) {
    const out = [];
    for (const s of strings) {
        for (const [name, pattern, fix] of RULES) {
            if (!pattern.test(s.text)) continue;
            if (name === "middle dot" && WHO_CARD.test(s.text.trim())) continue;
            const allowed = ALLOW.findIndex(
                ([file, rule, text]) =>
                    file === s.file &&
                    rule === name &&
                    text.test(s.text.trim()),
            );
            if (allowed >= 0) {
                used.add(allowed);
                continue;
            }
            out.push({
                file: s.file,
                line: s.line,
                text: s.text,
                rule: name,
                fix,
            });
        }
    }
    return out;
}

function report(found) {
    for (const f of found) {
        process.stderr.write(
            `${f.file}:${f.line}: ${f.rule} (${f.fix}): ${JSON.stringify(f.text)}\n`,
        );
    }
}

function selfTest() {
    let cases = 0;
    const expect = (what, text, n) => {
        cases += 1;
        const got = faults([
            { file: "frontend/src/battlefield/X.tsx", line: 1, text },
        ]);
        if (got.length !== n) {
            process.stderr.write(
                `self-test: ${what}: expected ${n} fault(s), got ${got.length}\n`,
            );
            process.exit(1);
        }
    };
    expect("pick", "Pick a creature.", 1);
    expect("select", "Select a target.", 1);
    expect("tick", "Tick the cards to keep.", 1);
    expect("board", "Choose a highlighted card on the board.", 1);
    expect("board", "Your choice is above the board", 1);
    expect("table", "It goes back to the table.", 1);
    expect("in play", "Begin with it in play", 1);
    expect("seat", "Seat 2", 1);
    expect("seat template", "Seat ${...}", 1);
    expect("curly", "Pat\u2019s move", 1);
    expect("dots", "Waiting...", 1);
    expect("forge", "Forge asked", 1);
    expect("stray dot", "Finished · RudeLeft won", 1);
    expect("click to decide", "Click a highlighted card.", 1);
    expect("click in a later sentence", "Deal 1 damage. Click a player.", 1);
    expect("picked", "2 picked.", 1);
    expect("unselect", "Press Esc to unselect them", 1);
    expect(
        "clean click back",
        "Choose them in order. Click a numbered card to take it back.",
        0,
    );
    expect("clean choose", "Choose a target creature.", 0);
    expect("clean battlefield", "It returns to the battlefield.", 0);
    expect("clean who card", "${...} · ${...}", 0);
    expect("clean copies", "${...} · ${...} triggers", 0);
    expect("clean copy n", "${...} · trigger ${...} of ${...}", 0);
    expect("clean ellipsis", "Search 5 choices…", 0);
    expect("clean apostrophe", "Pat's move", 0);
    expect("clean template", "${...}", 0);
    expect("words inside", "epicurean tables", 0);
    // Spec 0221 (Decision 95 S5).
    expect(
        "line above",
        "Only these can be chosen. The line above says why.",
        1,
    );
    expect(
        "line above, how many",
        "Choose them one at a time. The line above says how many more.",
        1,
    );
    expect("line below", "The line below says what to do.", 1);
    expect("see the table", "Hold to see the table (or hold Space)", 1);
    expect("left the table", "A permanent of yours left the table", 1);
    expect("at the board", "Look at the board", 1);
    expect("your table", "Your table is up to date.", 1);
    expect(
        "clean battlefield peek",
        "Hold to see the battlefield (or hold Space)",
        0,
    );
    expect("clean a line", "A line of cards", 0);
    expect("clean voice", "Talk with your table in Discord.", 0);
    // Spec 0232 (Decision 102 S1 A): every number in our own words is a digit.
    expect("number word", "Draw two cards?", 1);
    expect("number word, capital", "Three triggers at once", 1);
    expect("number word, big", "At most twenty dice.", 1);
    expect("number word, lowercase run", " of five", 1);
    expect("number word, hyphened", "Open Format is a two-player game.", 1);
    // Spec 0234 follow-up: the library warning's old form, and its form now.
    expect(
        "number word, library warning",
        "Three cards left. Drawing from an empty library loses the game.",
        1,
    );
    expect("clean library warning", "3 cards left. Drawing from an empty library loses the game.", 0);
    expect("clean library warning, one", "One card left. Drawing from an empty library loses the game.", 0);
    expect("clean digits", "Draw 2 cards?", 0);
    expect("clean one", "Choose up to one more target", 0);
    expect("clean a", "Draw a card?", 0);
    expect("clean once and twice", "Pay it once, or twice, or 3 times", 0);
    expect("clean ordinals", "first to resolve, the second time, tenth", 0);
    expect("clean both", "Yes to both", 0);
    expect("clean no cards", "no cards in graveyard", 0);
    expect("clean quoted card text", 'Card: "…you may draw two cards."', 0);
    expect("clean format name", "Two-Headed Giant", 0);
    expect("words inside", "often, Tenth District, attention", 0);
    // Spec 0238 (deep dive 3, finding 12): the zone's other names, and where words hide.
    expect("play area", "Put it onto the play area", 1);
    expect("stack pile", "It goes on top of the stack pile", 1);
    expect("clean play", "Play a land", 0);
    for (const [where, text, skip] of [
        ["attr-set:title", "Pick a card", false],
        ["attr:alt", "Pick a card", true],
        ["useState", "Pick a card", false],
        ["useState", "idle", true],
        ["shown", "picked", false],
        ["", "picked", true],
        ["attr:className", "gs-win picked", true],
    ]) {
        cases += 1;
        if (silent(where, text) !== skip) {
            process.stderr.write(`self-test: "${text}" in ${where || "nothing"}: read wrongly\n`);
            process.exit(1);
        }
    }
    cases += scopeSelfTest();
    // The Java reader: comments and log lines are left out, strings kept.
    cases += 1;
    const java = javaStrings(
        '// Pick one\n/* Select */ String a = "Choose a card.";\nSystem.err.println("pick me");\n' +
            'if (x.equals("Seat 2")) {}\nreturn "Not on the board";',
    );
    if (
        java.length !== 2 ||
        java[0].text !== "Choose a card." ||
        java[1].text !== "Not on the board"
    ) {
        process.stderr.write(
            `self-test: java strings read wrong: ${JSON.stringify(java)}\n`,
        );
        process.exit(1);
    }
    // Spec 0224 -- every worker file by rule, the Lab's test-only files left out.
    const fail = (what) => {
        process.stderr.write(`self-test: ${what}\n`);
        process.exit(1);
    };
    cases += 1;
    const read = workerFiles().map((f) => f.split(/[\\/]/).pop());
    for (const name of [
        "PlainWords.java",
        "PlayLog.java",
        "YesNoWords.java",
        "Stickers.java",
        "ReportBook.java",
        "WhyNot.java",
        "ActionReports.java",
        "CombatChoices.java",
        "MatchCostDecision.java",
        "MatchController.java",
        "WorkerMain.java",
    ]) {
        if (!read.includes(name)) fail(`the worker file ${name} is not read`);
    }
    if (read.some((name) => /^Lab/.test(name)))
        fail("a Lab test-only file is read");
    cases += 1;
    if (
        !isWorkerTextFile("NewWindowWords.java") ||
        isWorkerTextFile("LabDice.java")
    )
        fail("the worker file rule is wrong");
    cases += 1;
    for (const word of ["picked", "PICK", "picks:done", "mana:ability:"])
        if (!javaCodeWord(word)) fail(`"${word}" should be a code word`);
    for (const said of ["Pick a card", "Select", "Alice picked cards from "])
        if (javaCodeWord(said)) fail(`"${said}" should be read as words`);
    cases += 1;
    const skipped = javaStrings(
        'failure.set(new UnsupportedOperationException("Forge asked for " + m));\n' +
            't = "Choose" + t.substring("Select".length());\n' +
            'return who + " picked cards from " + where;\n' +
            'return what + " · " + sheet;',
    ).map((x) => x.text);
    if (
        JSON.stringify(skipped) !==
        JSON.stringify(["Choose", " picked cards from ", " · "])
    )
        fail(`java strings read wrong: ${JSON.stringify(skipped)}`);
    cases += 1;
    const planted = faults(
        skipped.slice(1).map((text) => ({
            file: "forge-worker/src/main/java/net/barnflix/proxic/worker/game/view/Stickers.java",
            line: 1,
            text,
        })),
    );
    if (planted.length !== 2)
        fail(
            `a planted worker "picked" and middle dot: ${planted.length} fault(s)`,
        );
    const live = run();
    if (live.length > 0) {
        process.stderr.write(
            `self-test: the repository itself has ${live.length} fault(s), first:\n`,
        );
        report(live.slice(0, 5));
        process.exit(1);
    }
    process.stdout.write(
        `check-words self-test: OK (${cases} cases, repository clean)\n`,
    );
}

function run() {
    const used = new Set();
    const found = faults([...pageStrings(), ...workerStrings()], used);
    ALLOW.forEach(([file, rule, text, why], i) => {
        if (!used.has(i) && !/never matches/.test(why)) {
            found.push({
                file,
                line: 0,
                text: String(text),
                rule: `stale exception (${rule})`,
                fix: "remove it from ALLOW",
            });
        }
    });
    return found;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
    if (process.argv.includes("--self-test")) selfTest();
    else {
        const found = run();
        if (found.length > 0) {
            report(found);
            process.stderr.write(
                `check-words: ${found.length} retired word(s) in battlefield player text\n`,
            );
            process.exit(1);
        }
        process.stdout.write(
            "check-words: the battlefield's words follow the word list\n",
        );
    }
}
