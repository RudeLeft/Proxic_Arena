// Spec 0018 — the Hall of Champions page's words.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defendShare,
  defendText,
  heldFor,
  monthName,
  remindHolder,
  seasonName,
  seasonWords,
  timeLeft,
  winPercent,
} from "./hall";

// "This year" is the year of the dates below, whatever year the tests run in.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-18T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

describe("the Hall's words", () => {
  it("names the month, and how long the season has left", () => {
    expect(monthName("2026-11")).toBe("November");
    const now = Date.parse("2026-11-18T12:00:00Z");
    expect(timeLeft("2026-12-01T00:00:00Z", now)).toBe("12 days");
    expect(timeLeft("2026-11-19T13:00:00Z", now)).toBe("one day");
    expect(timeLeft("2026-11-18T17:00:00Z", now)).toBe("5 hours");
    expect(heldFor("2026-11-14T12:00:00Z", now)).toBe("Held for 4 days");
    expect(heldFor("2026-11-18T09:00:00Z", now)).toBe("Held since today");
  });

  it("names a 2-month season by both its months (spec 0142)", () => {
    expect(seasonName({ month: "2026-11" })).toBe("November");
    expect(seasonName({ month: "2026-12", lastMonth: "2027-01" })).toBe("December and January");
    expect(seasonWords("2026-11")).toBe("November 2026");
    expect(seasonWords("2026-12/2027-01")).toBe("December 2026 and January 2027");
  });

  it("counts draws as games in the win share", () => {
    expect(winPercent({ wins: 3, losses: 1, draws: 1 })).toBe(60);
    expect(winPercent({ wins: 0, losses: 0, draws: 0 })).toBe(0);
  });

  it("says when the holder must defend the Belt, and reminds them one day before (specs 0048, 0142)", () => {
    const now = Date.parse("2026-11-04T12:00:00Z");
    expect(defendText("2026-11-08T13:00:00Z", now)).toBe("Defend by Sun, Nov 8 · 4 days left");
    expect(defendText("2026-11-04T10:00:00Z", now)).toBe("Defend by Wed, Nov 4 · due now");
    // Spec 0142: three days to defend it, so two left is two thirds of the bar.
    expect(defendShare("2026-11-06T12:00:00Z", now)).toBeCloseTo(2 / 3);
    expect(defendShare("2026-11-01T12:00:00Z", now)).toBe(0);
    expect(remindHolder("2026-11-08T12:00:00Z", now)).toBe(false);
    // Spec 0142: one day before, no longer two.
    expect(remindHolder("2026-11-06T12:00:00Z", now)).toBe(false);
    expect(remindHolder("2026-11-05T13:00:00Z", now)).toBe(false);
    expect(remindHolder("2026-11-05T12:00:00Z", now)).toBe(true);
    expect(remindHolder(null, now)).toBe(false);
  });
});
