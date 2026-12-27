// Spec 0267 item 7 (Phase 12 Decision 138 Q6, B-10 and B-19) -- the pages draw
// close and the drop-down arrow one way each: the game's CloseMark, and DropArrow.

import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const pages = readdirSync(here, { recursive: true, encoding: "utf8" })
  .map((n) => n.replace(/\\/g, "/"))
  .filter((n) => !/^(battlefield|search)\//.test(n))
  .filter((n) => n.endsWith(".tsx") && !n.includes(".test."))
  .map((name) => ({ name, text: readFileSync(join(here, name), "utf8") }));

describe("F-0267-F · item 7: one close mark and one drop-down arrow on the pages", () => {
  it("no page draws its own close (a typed × or a button holding its own cross)", () => {
    const own = pages.filter(
      ({ text }) =>
        />\s*[×✕]\s*</.test(text) ||
        /<button[^>]*>\s*<svg[^>]*>\s*<path d="M\d+ \d+l\d+ \d+M/.test(text),
    );
    expect(own.map((p) => p.name)).toEqual([]);
  });

  it("no page draws its own drop-down arrow", () => {
    const own = pages.filter(
      ({ name, text }) => name !== "ui/DropArrow.tsx" && text.includes('viewBox="0 0 11 7"'),
    );
    expect(own.map((p) => p.name)).toEqual([]);
  });
});
