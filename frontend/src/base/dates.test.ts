import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayText as purgeDay } from "../admin/beltRecords";
import { gameDate, gameDateTime, gameDay, gameTime } from "./dates";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// "This year" is the year of the dates below, whatever year the tests run in.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 18, 9, 0));
});
afterEach(() => {
  vi.useRealTimers();
});

// Spec 0232 (Phase 12 Decision 101 S3c, S3d) -- one date and time style, the
// same on every computer: "Dec 17", "Sun, Dec 20", "4:07 PM".
describe("the game's one date style (spec 0232)", () => {
  const now = new Date(2026, 11, 18, 9, 0);

  it("writes month first, short, the year only when it is not this year", () => {
    expect(gameDate(new Date(2026, 11, 17, 16, 7), { now })).toBe("Dec 17");
    expect(gameDate(new Date(2026, 0, 3), { now })).toBe("Jan 3");
    expect(gameDate(new Date(2025, 10, 28), { now })).toBe("Nov 28, 2025");
  });

  it("keeps the weekday for a deadline, the same way", () => {
    expect(gameDay(new Date(2026, 11, 20, 18, 0), { now })).toBe("Sun, Dec 20");
  });

  it("writes the 12-hour clock with no leading zero", () => {
    expect(gameTime(new Date(2026, 11, 17, 16, 7))).toBe("4:07 PM");
    expect(gameTime(new Date(2026, 11, 17, 7, 14))).toBe("7:14 AM");
    expect(gameTime(new Date(2026, 11, 17, 0, 5))).toBe("12:05 AM");
    expect(gameTime(new Date(2026, 11, 17, 12, 0))).toBe("12:00 PM");
    expect(gameDateTime(new Date(2026, 11, 17, 19, 47), { now })).toBe("Dec 17, 7:47 PM");
  });

  it("reads a date-only value in UTC so its day never moves", () => {
    expect(gameDate(Date.UTC(2027, 0, 1), { utc: true, now })).toBe("Jan 1, 2027");
    expect(purgeDay("2026-12-17")).toBe("Dec 17");
  });

  it("gives nothing for a date it cannot read", () => {
    expect(gameDate("not a date")).toBe("");
    expect(gameTime("not a date")).toBe("");
  });

  it("is what every page calls, with no page keeping its own name for it (spec 0267 B-17)", () => {
    const here = join(dirname(fileURLToPath(import.meta.url)), "..");
    const own = readdirSync(here, { recursive: true, encoding: "utf8" })
      .map((n) => n.replace(/\\/g, "/"))
      .filter((n) => !/^(battlefield|search)\//.test(n))
      .filter((n) => /\.tsx?$/.test(n) && !n.includes(".test.") && n !== "base/dates.ts")
      .filter((n) =>
        /\{\s*return game(Date|Day|Time|DateTime)\([^)]*\);\s*\}/.test(
          readFileSync(join(here, n), "utf8"),
        ),
      );
    expect(own).toEqual([]);
    expect(gameTime(new Date(2026, 11, 17, 20, 21))).toBe("8:21 PM");
  });

  it("never asks the viewer's computer for its language", () => {
    // Read with this file, not inside the test: every source file one by one is over its 5 s limit
    // on a busy machine.
    const files = import.meta.glob<string>(
      [
        "../**/*.{ts,tsx}",
        "!../**/*.test.{ts,tsx}",
        "!../base/dates.ts",
        "!../testing/test-setup.ts",
      ],
      { query: "?raw", import: "default", eager: true },
    );
    const offenders: string[] = [];
    expect(Object.keys(files).length).toBeGreaterThan(100);
    for (const [file, text] of Object.entries(files)) {
      if (/toLocale(?:Date|Time)String\(|\.toLocaleString\(\s*(?:\[\]|undefined)/.test(text))
        offenders.push(file);
    }
    // Spec 0244: the report's log too ("4:07:32 PM").
    expect(offenders).toEqual([]);
  });
});
