// The Admin page: the sign-ins, grouped, without a browser.

import { describe, expect, it } from "vitest";
import { groupSignIns, signInsByPerson, type SignInEvent } from "./signIns";

const event = (overrides: Partial<SignInEvent>): SignInEvent => ({
  at: "2026-10-21T12:00:00Z",
  kind: "FAILED",
  email: "pat@example.com",
  known: true,
  address: "203.0.113.7",
  ...overrides,
});

describe("sign-in activity", () => {
  it("reads a run of the same attempt as one line with a count", () => {
    const lines = groupSignIns([
      event({}),
      event({}),
      event({}),
      event({ kind: "SIGNED_IN" }),
      event({ address: "198.51.100.2" }),
    ]);
    expect(lines.map((l) => [l.kind, l.count, l.address])).toEqual([
      ["FAILED", 3, "203.0.113.7"],
      ["SIGNED_IN", 1, "203.0.113.7"],
      ["FAILED", 1, "198.51.100.2"],
    ]);
  });

  it("does not merge different names, even from one address", () => {
    expect(groupSignIns([event({}), event({ email: "admin", known: false })])).toHaveLength(2);
  });
});

describe("sign-ins by person", () => {
  it("trouble first, one person however the email was typed", () => {
    const people = signInsByPerson([
      event({ kind: "SIGNED_IN", email: "rude@example.com", at: "2026-10-24T21:42:00Z" }),
      event({ kind: "SIGNED_IN", email: "Rude@example.com", at: "2026-10-24T21:40:00Z" }),
      event({ kind: "FAILED", email: "admin", known: false, at: "2026-10-24T21:30:00Z" }),
      event({ kind: "FAILED", email: "admin", known: false, at: "2026-10-24T21:29:00Z" }),
    ]);
    expect(people.map((p) => p.email)).toEqual(["admin", "rude@example.com"]);
    expect(people[0]).toMatchObject({ failed: 2, signedIn: 0, known: false });
    expect(people[1]).toMatchObject({ signedIn: 2, failed: 0, last: "2026-10-24T21:42:00Z" });
  });
});
