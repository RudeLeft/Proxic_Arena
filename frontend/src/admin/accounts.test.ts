// PHASE_07 §7.67 — the Admin page: the accounts' requests, and Last seen, without a browser.

import { describe, expect, it, vi } from "vitest";
import { lastSeenText, setDisplayName, setStatus } from "./accounts";

describe("admin actions", () => {
  it("passes the server's refusal on in its own words", async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            errorCode: "LAST_ADMIN",
            detail: "RudeLeft is the only active administrator. Make somebody else one first.",
          }),
          { status: 409, headers: { "content-type": "application/json" } },
        ),
      ),
    ) as unknown as typeof fetch;
    expect(await setStatus("u-1", "DISABLED", fetchFn)).toEqual({
      ok: false,
      message: "RudeLeft is the only active administrator. Make somebody else one first.",
    });
  });
});

describe("renaming a player (spec 0041 Amendment 3)", () => {
  it("sends the display name to its own address", async () => {
    const fetchFn = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(
        new Response(JSON.stringify({ name: "pat", detail: "Pat is now Patty." }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      ),
    );
    const outcome = await setDisplayName("u-1", "Patty", fetchFn as unknown as typeof fetch);
    expect(outcome.ok).toBe(true);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe("/api/admin/accounts/u-1/display-name");
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(init?.body as string)).toEqual({ displayName: "Patty" });
  });
});

describe("the Accounts list's Last seen (spec 0143)", () => {
  const now = Date.parse("2026-12-04T12:00:00Z");
  const off = { kind: "offline" as const, label: "Offline" };
  it("says when they were last on the site, in words, never hours past a day", () => {
    const signedIn = new Date(now - 450 * 3_600_000).toISOString();
    expect(lastSeenText({ lastSignInAt: signedIn, lastSeenAt: null }, off, now)).toBe(
      "Last seen 18 days ago",
    );
    expect(
      lastSeenText(
        { lastSignInAt: signedIn, lastSeenAt: new Date(now - 26 * 3_600_000).toISOString() },
        off,
        now,
      ),
    ).toBe("Last seen yesterday");
    expect(lastSeenText({ lastSignInAt: null, lastSeenAt: null }, off, now)).toBe(
      "Never signed in",
    );
    expect(lastSeenText({ lastSignInAt: signedIn }, { kind: "online", label: "Online" }, now)).toBe(
      "Online",
    );
    expect(
      lastSeenText({ lastSignInAt: signedIn }, { kind: "away", label: "Away for 7 minutes" }, now),
    ).toBe("Away for 7 minutes");
  });
});
