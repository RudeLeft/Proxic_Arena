// Spec 0018 — the Hall of Champions page's words.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RANKED_GAMES } from "./hall";
import { defendShare, defendText, heldFor, remindHolder, timeLeft } from "./hall/beltWords";
import { seasonName, winPercent } from "./hall/recordWords";

// "This year" is the year of the dates below, whatever year the tests run in.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-18T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the Hall's words", () => {
  it("says how long the season has left, and how long the Belt has been held", () => {
    const now = Date.parse("2026-11-18T12:00:00Z");
    expect(timeLeft("2026-12-01T00:00:00Z", now)).toBe("12 days");
    expect(timeLeft("2026-11-19T13:00:00Z", now)).toBe("one day");
    expect(timeLeft("2026-11-18T17:00:00Z", now)).toBe("5 hours");
    expect(heldFor("2026-11-14T12:00:00Z", now)).toBe("Held for 4 days");
    expect(heldFor("2026-11-18T09:00:00Z", now)).toBe("Held for less than a day");
  });

  it("names a 2-month season by both its months (spec 0142)", () => {
    expect(seasonName(["2026-11"])).toBe("November 2026");
    expect(seasonName(["2026-12", "2027-01"])).toBe("December 2026 and January 2027");
  });

  it("counts draws as games in the win share", () => {
    expect(winPercent({ wins: 3, losses: 1, draws: 1 })).toBe(60);
    expect(winPercent({ wins: 0, losses: 0, draws: 0 })).toBe(0);
  });

  it("asks for as many games to be ranked as the server does", () => {
    const seasons = readFileSync(
      join(__dirname, "../../server/src/main/kotlin/net/barnflix/proxic/hall/Seasons.kt"),
      "utf8",
    );
    expect(seasons).toContain(`const val RANKED = ${RANKED_GAMES}\n`);
  });

  it("says when the holder must defend the Belt, and reminds them one day before (specs 0048, 0142)", () => {
    const now = Date.parse("2026-11-04T12:00:00Z");
    expect(defendText("2026-11-08T13:00:00Z", now)).toBe("Defend by Sun, Nov 8 · 4 days left");
    expect(defendText("2026-11-04T10:00:00Z", now)).toBe("Defend by Wed, Nov 4 · due now");
    // Spec 0142: three days to defend it, so two left is two thirds of the bar.
    expect(defendShare("2026-11-06T12:00:00Z", now, 3)).toBeCloseTo(2 / 3);
    expect(defendShare("2026-11-01T12:00:00Z", now, 3)).toBe(0);
    expect(remindHolder("2026-11-08T12:00:00Z", now)).toBe(false);
    // Spec 0142: one day before, no longer two.
    expect(remindHolder("2026-11-06T12:00:00Z", now)).toBe(false);
    expect(remindHolder("2026-11-05T13:00:00Z", now)).toBe(false);
    expect(remindHolder("2026-11-05T12:00:00Z", now)).toBe(true);
    expect(remindHolder(null, now)).toBe(false);
  });
});
