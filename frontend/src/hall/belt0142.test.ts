// Spec 0142 (F-0142-B) — every player-facing word about the Belt says three
// days now (spec 0048's seven, owner 2026-12-03). A scan of the page code and
// the server's Hall: no "seven days" or "7 days" about the Belt is left (but
// the server's comments and IDLE_BEFORE, spec 0142 Amendment 1), and
// the numbers the words come from are three days and one day.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REMIND_MS, everyDays } from "./beltWords";
import { latestCard } from "./recordWords";
import { peopleOf } from "../base/people";

const src = join(__dirname, "..");
const hallServer = join(__dirname, "../../../server/src/main/kotlin/net/barnflix/proxic/hall");

/** The page code (not its tests) and the server's Hall code, with their names. */
function sources(): { name: string; text: string }[] {
  const pages = readdirSync(src, { recursive: true, encoding: "utf8" })
    .map((name) => name.replace(/\\/g, "/"))
    .filter((name) => !/^(battlefield|search)\//.test(name))
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name))
    .map((name) => ({ name, text: readFileSync(join(src, name), "utf8") }));
  const server = readdirSync(hallServer)
    .filter((name) => name.endsWith(".kt"))
    .map((name) => ({ name, text: readFileSync(join(hallServer, name), "utf8") }));
  return [...pages, ...server];
}

describe("spec 0142 · the Belt's 3 days, in every word (F-0142-B)", () => {
  it("no line that names the Belt (or defending it) says 7 days", () => {
    const old = /\bseven days\b|\b7 days\b|\b7-day\b|ofDays\(7\)/i;
    const found = sources().flatMap(({ name, text }) =>
      text
        .split("\n")
        .map((line, index) => ({ line, where: `${name}:${index + 1}` }))
        .filter(({ line }) => old.test(line))
        .filter(({ line, where }) => {
          // A line about the Belt, or within the Belt's own files.
          return (
            /belt|defend|idle|hadn't played/i.test(line) ||
            /^(Belt\.kt|hall\/beltWords\.ts):/.test(where)
          );
        })
        // The history of the rule ("it was 7, spec 0048") is not a player's word.
        .filter(({ line }) => !/it was 7|made it 7|spec 0048 made/.test(line))
        // Spec 0142 Amendment 1: the server keeps the seven days for what fell due
        // before 4 December 2026, in a comment and IDLE_BEFORE; no player reads them.
        .filter(
          ({ line, where }) =>
            !(/\.kt:/.test(where) && /^\s*(\/\/|\*|\/\*\*)|IDLE_BEFORE/.test(line)),
        )
        .map(({ where, line }) => `${where}: ${line.trim()}`),
    );
    expect(found).toEqual([]);
  });

  it("the numbers the words come from: 3 days, reminded one day before", () => {
    expect(REMIND_MS).toBe(86_400_000);
    expect(everyDays(3)).toBe("3 days");
    const belt = readFileSync(join(hallServer, "Belt.kt"), "utf8");
    expect(belt).toMatch(/val IDLE: Duration = Duration\.ofDays\(3\)/);
    expect(
      latestCard(
        { at: "", kind: "belt", players: ["a", "b"], turn: null, change: null, beltTaken: false },
        peopleOf([
          { userId: "a", displayName: "Ash" },
          { userId: "b", displayName: "Pat" },
        ]),
        3,
      ).line,
    ).toEqual(["Pat hadn't played for 3 days"]);
  });
});
