// PHASE_07 §7.67 — the Admin page: a room's words, without a browser.

import { describe, expect, it } from "vitest";
import { idleText } from "./rooms";

describe("the words the page shows", () => {
  it("says idleness in whole words (spec 0244)", () => {
    const now = Date.parse("2026-10-21T12:00:00Z");
    expect(idleText("2026-10-21T09:00:00Z", now)).toBe("3 hours");
    expect(idleText("2026-10-21T11:45:00Z", now)).toBe("15 min");
    expect(idleText("2026-10-21T11:59:30Z", now)).toBe("now");
  });
});
