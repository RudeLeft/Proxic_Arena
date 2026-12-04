// Spec 0018 — the Hall of Champions page's words.

import { describe, expect, it } from "vitest";
import {
  defendShare,
  defendText,
  heldFor,
  latestText,
  monthName,
  remindHolder,
  seasonName,
  seasonWords,
  timeLeft,
  winPercent,
} from "./hall";

const names: Record<string, string> = { p: "Pat", a: "Ash" };
const name = (id: string) => names[id] ?? "A player";

describe("the Hall's words", () => {
  it("names the month, and how long the season has left", () => {
    expect(monthName("2026-11")).toBe("November");
    const now = Date.parse("2026-11-18T12:00:00Z");
    expect(timeLeft("2026-12-01T00:00:00Z", now)).toBe("12 days");
    expect(timeLeft("2026-11-19T13:00:00Z", now)).toBe("one day");
    expect(timeLeft("2026-11-18T17:00:00Z", now)).toBe("five hours");
    expect(heldFor("2026-11-14T12:00:00Z", now)).toBe("Held for four days");
    expect(heldFor("2026-11-18T09:00:00Z", now)).toBe("Held since today");
  });

  it("names a two-month season by both its months (spec 0142)", () => {
    expect(seasonName({ month: "2026-11" })).toBe("November");
    expect(seasonName({ month: "2026-12", lastMonth: "2027-01" })).toBe("December and January");
    expect(seasonWords("2026-11")).toBe("November 2026");
    expect(seasonWords("2026-12/2027-01")).toBe("December 2026 and January 2027");
  });

  it("counts draws as games in the win share", () => {
    expect(winPercent({ wins: 3, losses: 1, draws: 1 })).toBe(60);
    expect(winPercent({ wins: 0, losses: 0, draws: 0 })).toBe(0);
  });

  it("says each kind of latest result", () => {
    const base = { at: "", turn: 9, change: 16, beltTaken: false };
    expect(latestText({ ...base, kind: "win", players: ["p", "a"] }, name)).toBe(
      "Pat beat Ash on turn nine (+16)",
    );
    expect(latestText({ ...base, kind: "win", players: ["a", "p"], beltTaken: true }, name)).toBe(
      "Ash beat Pat on turn nine and took the Belt (+16)",
    );
    expect(latestText({ ...base, kind: "draw", players: ["p", "a"], change: null }, name)).toBe(
      "Pat and Ash drew on turn nine",
    );
    expect(latestText({ ...base, kind: "belt", players: ["a", "p"], turn: null }, name)).toBe(
      "Ash took over the Belt: Pat hadn't played for three days",
    );
  });

  it("says when the holder must defend the Belt, and reminds them one day before (specs 0048, 0142)", () => {
    const now = Date.parse("2026-11-04T12:00:00Z");
    expect(defendText("2026-11-08T13:00:00Z", now)).toBe("Defend by Sun, Nov 8 · four days left");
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
