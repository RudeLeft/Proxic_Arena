// PHASE_07 §7.67 — the Admin page: the five tiles' numbers, without a browser.

import { describe, expect, it } from "vitest";
import { overviewNumbers, type AdminOverview } from "./overview";

describe("the overview (spec 0010)", () => {
  it("the five tiles say what the server counted; before it has answered, 0", () => {
    const counted = { accounts: 2, disabled: 1, gamesToday: 2, didNotStart: 1 };
    const server = { ...counted, signedInToday: 1, failedToday: 3 } as AdminOverview;
    expect(overviewNumbers(server, 2, 1)).toMatchObject({
      online: 2,
      away: 1,
      active: 2,
      disabled: 1,
      gamesToday: 2,
      didNotStart: 1,
      signedIn: 1,
      failed: 3,
    });
    expect(overviewNumbers(undefined, 2, 0)).toMatchObject({ online: 2, active: 0, failed: 0 });
  });
});
