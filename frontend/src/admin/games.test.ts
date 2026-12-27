// PHASE_07 §7.67 — the Admin page: a game's record size and how it ended, without a browser.

import { describe, expect, it } from "vitest";
import { outcomeText, sizeText, type AdminMatch } from "./games";

describe("game record sizes (§7.56)", () => {
  it("read as KB or MB, never 0 KB", () => {
    expect(sizeText(120)).toBe("1 KB");
    expect(sizeText(6_400)).toBe("6 KB");
    expect(sizeText(1_400_000)).toBe("1.4 MB");
  });
});

const match = (overrides: Partial<AdminMatch>): AdminMatch => ({
  matchId: "m",
  status: "ENDED",
  createdAt: "2026-10-24T10:00:00Z",
  endedAt: null,
  players: "RudeLeft vs Pat",
  recordBytes: 3000,
  ending: null,
  ...overrides,
});

describe("the overview (spec 0010)", () => {
  it("says how a game ended in plain words, keeping the code for the tooltip", () => {
    expect(outcomeText(match({ status: "ENDED", ending: "RudeLeft won" })).text).toBe(
      "Finished · RudeLeft won",
    );
    const didNot = outcomeText(
      match({ status: "FAILED_STARTUP", ending: "Did not start: WORKER_UNREACHABLE" }),
    );
    expect(didNot).toEqual({
      text: "Didn't start · couldn't reach the rules engine",
      tone: "warn",
      code: "WORKER_UNREACHABLE",
    });
    expect(
      outcomeText(match({ status: "FAILED_RUNTIME", ending: "Stopped: SERVER_RESTARTED" })).text,
    ).toBe("Stopped · the server restarted");
    // Spec 0115 (W3-004): a reason it has no words for is never shown raw;
    // the code is in the tooltip only.
    expect(
      outcomeText(match({ status: "FAILED_RUNTIME", ending: "Stopped: SOMETHING_NEW" })),
    ).toEqual({ text: "Stopped (reason not known)", tone: "bad", code: "Problem (SOMETHING_NEW)" });
    expect(outcomeText(match({ status: "TERMINATED" })).text).toBe("Abandoned");
  });
});
