// Spec 0240 -- one piece says "could not be loaded" on every page: LoadState.tsx.
// A list that writes its own, or never looks whether its read failed, is how
// Admin came to say "No rooms are open." when the server had not answered.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const pages = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((name) => name.replace(/\\/g, "/"))
  .filter((name) => !/^(battlefield|search)\//.test(name))
  .filter((name) => /\.tsx$/.test(name) && !name.includes(".test."))
  .map((name) => ({ name, text: readFileSync(join("src", name), "utf8") }));

/** What is wrong with a page's words for a failed read. */
export function ownFailures(text: string): string[] {
  return text
    .split("\n")
    .filter((line) => /could not be (loaded|read just now)/.test(line))
    .filter((line) => !/^\s*(\/\/|\/?\*|\{\/\*)/.test(line))
    .filter((line) => !/(failure|text)="/.test(line));
}

describe("what could not be loaded", () => {
  it("is said by the one shared piece, with Try again", () => {
    expect(pages.length).toBeGreaterThan(20);
    for (const page of pages) expect([page.name, ownFailures(page.text)]).toEqual([page.name, []]);
  });

  it("the check bites: a page's own words are found", () => {
    expect(ownFailures("<p>Your decks could not be loaded.</p>")).toHaveLength(1);
    expect(ownFailures('<LoadFailed text="Your decks could not be loaded." />')).toHaveLength(0);
  });

  it("a page that draws kept data reads the kept read's failed", () => {
    const users = pages.filter((page) => /\buseKept\(/.test(page.text));
    expect(users.length).toBeGreaterThan(3);
    // `kept.failed`, or `failed` taken from what useKept returns.
    const readsFailed = /\.failed\b|\bfailed\b[^;=]*\}\s*=\s*useKept\(/;
    // Or the whole read is handed to a part that does: `part={kept}`, then `part.failed` there.
    const partReads = (text: string) =>
      [...text.matchAll(/const (\w+) = useKept\(/g)].some(([, kept]) =>
        [...text.matchAll(new RegExp(`\\b(\\w+)=\\{${kept}\\}`, "g"))].some(([, part]) =>
          pages.some((other) => new RegExp(`\\b${part}\\.failed\\b`).test(other.text)),
        ),
      );
    for (const page of users)
      expect([page.name, readsFailed.test(page.text) || partReads(page.text)]).toEqual([
        page.name,
        true,
      ]);
  });
});
