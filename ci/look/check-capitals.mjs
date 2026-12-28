// The capitals standard (spec 0290, Decision 166, docs/development/CAPITALS.md):
// a button, a title, a heading, a column, a menu choice, a setting's name and
// a box's label have their main words capitalized. Notes, statuses and sentences are
// read, not named, and are left to the eye.
//
//   node ci/look/check-capitals.mjs              over the page's source
//   node ci/look/check-capitals.mjs --self-test  planted faults are caught, clean text passes
//
// A game window's title and buttons are capitalized where they are drawn
// (battlefield/windows/Titled.tsx), so the words handed to them are not read here.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SRC = join(ROOT, "frontend", "src");
const ts = createRequire(join(ROOT, "frontend", "package.json"))("typescript");

/** Small unless they come first or last. */
const JOINING = new Set(
    "a an the and or of in on at to for with from by".split(" "),
);
/** The properties that name a thing or a button. */
const NAMING = /^(label|title|heading|ask|action)$/;
/** Drawn through Titled, or a page only the developers open. */
const TITLED =
    /^(WindowButton|Bubble|Tray|WindowHead|PlateWindow|Titled|Section)$/;
const DEV =
    /[\\/](catalog|dev|bench|search)[\\/]|(Bench|Scenarios|Catalog)\w*\.tsx$|[\\/]Dev\w*\.tsx$/;
/** What a player reads as it is written, not as a name: file, words. */
const AS_WRITTEN = [
    ["battlefield/board/Board.tsx", "more"], // "3 more": a count beside the stack
    ["battlefield/windows/RevealTray.tsx", ", in the play log"], // a line that is read
    ["lobby/YourRoom.tsx", "cards)"], // a deck's name, and a note after it
    ["lobby/YourRoom.tsx", " · shared by {}"],
];

/**
 * The first of [text]'s words that should have a capital, or null. A whole
 * sentence is left alone. [starts]: false when other words stand before it;
 * [ends]: true when nothing can stand after it.
 */
export function smallWord(text, starts = true, ends = false) {
    if (/[.…]\s*$/.test(text)) return null;
    const words = text.split(/[\s/]+/).filter(Boolean);
    for (const [i, raw] of words.entries()) {
        const word = raw.match(/^[("“‘+]*([a-z][a-z'’-]*)[)"”’?!:,]*$/)?.[1];
        const inside =
            (i > 0 || !starts) && !(ends && i > 0 && i === words.length - 1);
        if (word && !(JOINING.has(word) && inside)) return word;
    }
    return null;
}

function said(node, file) {
    if (ts.isJsxText(node))
        return node.getText(file).replace(/\s+/g, " ").trim();
    if (ts.isTemplateExpression(node))
        return (
            node.head.text +
            node.templateSpans.map((s) => "{}" + s.literal.text).join("")
        );
    return node.text ?? node.getText(file).trim();
}

/** Every fault in one file: line, what it is, its words. */
export function faults(path, text) {
    const file = ts.createSourceFile(
        path,
        text,
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
    );
    const found = [];
    const add = (node, what) => {
        const words = said(node, file);
        const starts =
            !ts.isJsxText(node) ||
            node.parent.children.find((c) => said(c, file)) === node;
        if (words && smallWord(words, starts, ts.isStringLiteralLike(node))) {
            const line =
                file.getLineAndCharacterOfPosition(node.getStart(file)).line +
                1;
            found.push({ line, what, words });
        }
    };
    /** The words drawn straight inside [node]; an element of its own is a note, and is left alone. */
    const drawn = (node, what) => {
        if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) return;
        if (ts.isJsxText(node) || ts.isTemplateExpression(node))
            return add(node, what);
        if (ts.isStringLiteralLike(node)) {
            const p = node.parent;
            const compared =
                ts.isBinaryExpression(p) &&
                /^[!=]==?$/.test(p.operatorToken.getText(file));
            if (
                !compared &&
                !ts.isElementAccessExpression(p) &&
                !ts.isCallExpression(p)
            )
                add(node, what);
            return;
        }
        ts.forEachChild(node, (child) => drawn(child, what));
    };
    /** The properties whose words a button puts in `Choose ${noun}`. */
    const put = new Set();
    const visit = (node) => {
        if (ts.isJsxElement(node)) {
            const tag = node.openingElement.tagName.getText(file);
            const what = {
                button: "button",
                option: "choice",
                h1: "title",
                h2: "title",
                h3: "title",
                th: "column",
            }[tag];
            if (what) node.children.forEach((child) => drawn(child, what));
        }
        // A plain element's `title` is its hover note, which is read.
        if (ts.isJsxAttribute(node) && NAMING.test(node.name.getText(file))) {
            const tag = node.parent.parent.tagName.getText(file);
            if (/^[A-Z]/.test(tag) && !TITLED.test(tag) && node.initializer)
                drawn(node.initializer, node.name.getText(file));
        }
        // A list of choices: { value: "todo", label: "Still to Earn" }.
        if (
            ts.isPropertyAssignment(node) &&
            node.name.getText(file) === "label" &&
            ts.isStringLiteralLike(node.initializer)
        )
            add(node.initializer, "label");
        // A component's own words when it is given none: ({ action = "Add It" }).
        if (
            ts.isBindingElement(node) &&
            NAMING.test(node.name.getText(file)) &&
            node.initializer &&
            ts.isStringLiteralLike(node.initializer)
        )
            add(node.initializer, node.name.getText(file));
        // A menu's choices made by a function: item("Close Deck", onClose).
        if (
            ts.isCallExpression(node) &&
            node.expression.getText(file) === "item"
        ) {
            const first = node.arguments[0];
            const either =
                first && ts.isConditionalExpression(first)
                    ? [first.whenTrue, first.whenFalse]
                    : [first];
            for (const one of either)
                if (
                    one &&
                    (ts.isStringLiteralLike(one) ||
                        ts.isTemplateExpression(one))
                )
                    add(one, "choice");
        }
        if (ts.isTemplateExpression(node) && node.head.text === "Choose ")
            for (const { expression } of node.templateSpans)
                if (ts.isIdentifier(expression)) put.add(expression.text);
        ts.forEachChild(node, visit);
    };
    visit(file);
    const visitPut = (node) => {
        if (
            ts.isJsxAttribute(node) &&
            put.has(node.name.getText(file)) &&
            node.initializer &&
            ts.isStringLiteralLike(node.initializer)
        )
            add(node.initializer, "word in a button");
        ts.forEachChild(node, visitPut);
    };
    if (put.size > 0) visitPut(file);
    return found;
}

function files(dir) {
    return readdirSync(dir).flatMap((name) => {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) return files(path);
        return /\.tsx$/.test(name) &&
            !/\.test\.tsx$/.test(name) &&
            !DEV.test(path)
            ? [path]
            : [];
    });
}

function repository() {
    return files(SRC).flatMap((path) => {
        const name = relative(SRC, path).replaceAll("\\", "/");
        return faults(path, readFileSync(path, "utf8"))
            .filter(
                (f) =>
                    !AS_WRITTEN.some(
                        ([file, words]) => file === name && words === f.words,
                    ),
            )
            .map(
                (f) => `frontend/src/${name}:${f.line}: ${f.what} "${f.words}"`,
            );
    });
}

if (process.argv.includes("--self-test")) {
    const bad = [
        "<button>Send to deck</button>",
        '<h2>{on ? "Sign in" : "Sign Out"}</h2>',
        '<Field label="Display name" />',
        "<option>Not fixed yet</option>",
        'const LIST = [{ value: "todo", label: "Still to earn" }];',
        "<button>{`Undo ${what} now`}</button>",
        "<th>By turn 3</th>",
        '<Printings action="Use this printing" />',
        'function Printings({ action = "Add 1 to the deck" }) {}',
        '<div>{item("Close deck", onClose)}</div>',
        '<div>{item(all ? "Close all" : "Close Other Decks", onClose)}</div>',
        '<div><button><span>{`Choose ${noun}`}</span></button><Picker noun="card forms" /></div>',
    ];
    const good = [
        "<button>Send to Deck Depot</button>",
        "<button>Sign In <small>on this computer</small></button>",
        "<h2>Belt and Records</h2>",
        "<h2>Put {name} in Deck Depot</h2>",
        '<span title="Previous card" />',
        "<h2>The server could not be reached.</h2>",
        '<button onClick={() => go("some place")} aria-label="x">Go</button>',
        '<button>{kind === "a thing" ? "Yes" : "No"}</button>',
        '<Tray title="Choose a creature" />',
        "<p>Nobody away</p>",
        '<th scope="col">Win %</th>',
        "<th>Wins <small>of all games</small></th>",
        'function Mark({ tone = "mine", title = "Chat" }) {}',
        '<div>{item({ key: "any", name })}</div>',
        '<div>{item("Plain List", ".txt", onList)}</div>',
        '<div><button>{`Choose ${mainWords(noun)}`}</button><Picker noun="card forms" /></div>',
    ];
    const wrong = [
        ...bad
            .filter((t) => faults("x.tsx", t).length !== 1)
            .map((t) => `not caught: ${t}`),
        ...good
            .filter((t) => faults("x.tsx", t).length > 0)
            .map((t) => `wrongly caught: ${t}`),
    ];
    if (wrong.length) {
        process.stderr.write(wrong.join("\n") + "\n");
        process.exit(1);
    }
    process.stdout.write(
        `check-capitals self-test: OK (${bad.length + good.length} cases)\n`,
    );
} else {
    const found = repository();
    if (found.length) {
        process.stderr.write(
            found.join("\n") +
                `\ncheck-capitals: ${found.length} not in main words (docs/development/CAPITALS.md)\n`,
        );
        process.exit(1);
    }
    process.stdout.write(
        "check-capitals: titles, buttons and labels follow the capitals standard\n",
    );
}
