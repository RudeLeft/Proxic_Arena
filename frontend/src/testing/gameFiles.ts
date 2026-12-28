// Tests only. The game screen's own files, whatever folder they are in (spec
// 0306): a test that reads them all still reads them all after one moves. Not
// the tests, and not catalog/ (the dev page).

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const GAME = join(__dirname, "..", "battlefield");

export interface GameFile {
  /** Its own name, as "PaySign.tsx": no two are alike. */
  name: string;
  text: string;
}

/** Every code file and sheet of the game screen, by name. */
export function gameFiles(kind = /\.tsx?$/): GameFile[] {
  const files = readdirSync(GAME, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && kind.test(f.name) && !f.name.includes(".test."))
    .filter((f) => f.parentPath !== join(GAME, "catalog"))
    .map((f) => ({ name: f.name, text: readFileSync(join(f.parentPath, f.name), "utf8") }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  const twice = files.filter((f, i) => f.name === files[i + 1]?.name);
  if (twice.length > 0) throw new Error(`two files named ${twice[0]!.name}`);
  return files;
}

const modules = import.meta.glob<Record<string, unknown>>([
  "../battlefield/**/*.{ts,tsx}",
  "!../battlefield/**/*.test.{ts,tsx}",
]);

/** What the game file named [name] exports. */
export function gameModule(name: string): Promise<Record<string, unknown>> {
  const at = Object.keys(modules).find((path) => path.endsWith(`/${name}`));
  if (!at) throw new Error(`no game file named ${name}`);
  return modules[at]!();
}

/**
 * The text of the game file, sheet or recorded round named [name], wherever it is. A sheet that is
 * a list of parts (game.css, battlefield.css) reads as its parts in their order, as the page loads it.
 */
export function gameText(name: string): string {
  const [file] = gameFiles(new RegExp(`^${name.replaceAll(".", "\\.")}$`));
  if (!file) throw new Error(`no game file named ${name}`);
  if (!name.endsWith(".css")) return file.text;
  return file.text.replace(/^@import "[^"]*\/([\w-]+\.css)";$/gm, (whole, part: string) =>
    part === "look-tokens.css" ? whole : gameText(part),
  );
}
