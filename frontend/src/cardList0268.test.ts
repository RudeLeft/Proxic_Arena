// Spec 0268 (Canvas 73, Decision 144) -- the words of the Admin page's card
// list line, in each state the canvas drew. Times are the viewer's own clock.

import { describe, expect, it } from "vitest";
import { asCardList, cardListAlert, cardListLines, failedDays } from "./cardList";

const at = (day: number, hour = 4, minute = 0) =>
  new Date(2026, 11, day, hour, minute).toISOString();
const now = new Date(2026, 11, 23, 14, 5);
const base = {
  on: true,
  listDate: at(23, 1),
  printings: 118467,
  lastCheckAt: at(23),
  lastCheck: "UNCHANGED",
  nextCheckAt: at(24),
};

describe("the card list line", () => {
  it("in use: the list's date and size, the last check and the next", () => {
    const lines = cardListLines(asCardList({ ...base, lastCheck: "NEW_LIST" }), now);
    expect([lines.word, lines.tone]).toEqual(["In use", "ok"]);
    expect(lines.line).toBe("Scryfall's list of Dec 23 · 118,467 printings");
    expect(lines.next).toBe(
      "Checked today 4:00 AM, new list switched in · next check tomorrow 4:00 AM",
    );
    expect(lines.canCheck).toBe(true);
  });

  it("a failed check keeps the last list and says why", () => {
    const state = asCardList({
      ...base,
      listDate: at(22, 1),
      lastCheck: "FAILED",
      problem: "the download stopped at 61%",
      failingSince: at(23),
      failedAt: at(23),
    });
    const lines = cardListLines(state, now);
    expect([lines.word, lines.tone, lines.failed]).toEqual(["Check failed", "bad", true]);
    expect(lines.line).toBe(
      "Today's check failed: the download stopped at 61%. Still using Dec 22's list.",
    );
    expect(lines.next).toBe("Next check tomorrow 4:00 AM, or press Check now");
    expect(cardListAlert(state, now)).toBeNull();
  });

  it("three days running: every day named, and the red dot's words", () => {
    const state = asCardList({
      ...base,
      listDate: at(20, 1),
      lastCheck: "FAILED",
      problem: "Scryfall didn't answer",
      failingSince: at(21),
      failedAt: at(23),
    });
    expect(failedDays(state)).toBe(3);
    const lines = cardListLines(state, now);
    expect(lines.word).toBe("Check failed 3 days running");
    expect(lines.line).toBe(
      "The checks of Dec 21, 22 and 23 all failed (Scryfall didn't answer). Still using Dec 20's list.",
    );
    expect(cardListAlert(state, now)).toBe(
      "Card list check failed 3 days running (Dec 21, 22 and 23). Open Admin to see it.",
    );
  });

  it("checking: which of the three steps, and the list still in use", () => {
    const lines = cardListLines(
      asCardList({
        ...base,
        listDate: at(22, 1),
        updating: true,
        step: "DOWNLOADING",
        percent: 34,
        newDate: at(23, 1),
      }),
      now,
    );
    expect([lines.word, lines.canCheck]).toEqual(["Checking", false]);
    expect(lines.line).toBe("Step 2 of 3: Downloading the Dec 23 card list…");
    expect(lines.next).toBe(
      "Games continue using the Dec 22 card list until the update is complete.",
    );
    const step = (s: Record<string, unknown>) =>
      cardListLines(asCardList({ ...base, updating: true, newDate: at(23, 1), ...s }), now).line;
    expect(step({ step: "ASKING" })).toBe("Step 1 of 3: Checking Scryfall for a newer card list…");
    expect(step({ step: "LOADING" })).toBe("Step 3 of 3: Verifying the Dec 23 card list…");
  });

  it("with checks off it says so and offers no Check now", () => {
    const lines = cardListLines(asCardList({ on: false }), now);
    expect([lines.word, lines.canCheck]).toEqual(["Off", false]);
    expect(lines.line).toBe("Arena has no card list yet.");
    expect(lines.next).toBe(
      "This server doesn't check Scryfall for new lists. That's switched off in its settings.",
    );
  });

  it("a good check after failures ends the run, and the dot with it", () => {
    const state = asCardList({ ...base, failingSince: null, failedAt: null });
    expect(failedDays(state)).toBe(0);
    expect(cardListLines(state, now).word).toBe("In use");
    expect(cardListAlert(state, now)).toBeNull();
  });

  it("a newer file within a day of the last download waits, and says until when", () => {
    const waiting = cardListLines(
      asCardList({ ...base, lastCheck: "NOT_YET", downloadAgainAt: at(24, 3) }),
      now,
    );
    expect(waiting.next).toBe(
      "Checked today 4:00 AM, a newer list waits until tomorrow 3:00 AM (one download a day) · next check tomorrow 4:00 AM",
    );
    const afterFailure = cardListLines(
      asCardList({
        ...base,
        lastCheck: "NOT_YET",
        lastCheckAt: at(23, 14),
        problem: "the download stopped at 61%",
        failingSince: at(23),
        failedAt: at(23),
        downloadAgainAt: at(24, 3),
      }),
      now,
    );
    expect(afterFailure.word).toBe("Check failed");
    expect(afterFailure.next).toBe(
      "Downloaded once in the last day (Scryfall's limit) · the next check after tomorrow 3:00 AM tries again",
    );
  });
});
