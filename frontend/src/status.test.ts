import { describe, expect, it, vi } from "vitest";
import { checkState, versionState, fetchStatus, isNewBuild, buildTagOf } from "./status";
import type { VersionInfo } from "./status";

const GOOD: VersionInfo = {
  proxicVersion: "0.1.0",
  protocolVersion: 1,
  forgeCommit: "583714b8bfbd9cb04f8bc39ad95861190caf7691",
  forgeRelease: "forge-2.0.16",
  javaVersion: "17",
  buildId: null,
};

describe("service status (PHASE_01 1.69)", () => {
  // The whole point of 1.69: a check we did not make is NOT green.
  it("never reports an unchecked dependency as ready", () => {
    expect(checkState("unconfigured")).toBe("degraded");
    expect(checkState(undefined)).toBe("unavailable");
    expect(checkState("missing")).toBe("degraded");
    expect(checkState("ok")).toBe("ready");
  });

  it("treats a protocol mismatch as its own state, not a generic failure", () => {
    expect(versionState({ ...GOOD, protocolVersion: 99 })).toBe("version-mismatch");
    expect(versionState(null)).toBe("unavailable");
    expect(versionState(GOOD)).toBe("ready");
  });

  it("reads a failing check in the status body (a 200) as degraded, not unreachable", async () => {
    const fake = vi.fn((url: string) => {
      if (String(url).includes("version")) {
        return Promise.resolve(new Response(JSON.stringify(GOOD), { status: 200 }));
      }
      // A failing check is still an answer. Ignoring it would report
      // "unavailable" for a server that is answering fine.
      return Promise.resolve(
        new Response(JSON.stringify({ server: "ok", database: "ok", forgeRuntime: "missing" }), {
          status: 200,
        }),
      );
    }) as unknown as typeof fetch;

    const s = await fetchStatus(fake);
    expect(s.server).toBe("ready");
    expect(s.database).toBe("ready");
    expect(s.forgeRuntime).toBe("degraded");
    // The RAW value must survive to the UI. Collapsing every non-ok
    // state to one label told an operator "Not configured" for a
    // worker that was configured and unreachable.
    expect(s.checks["forgeWorker"]).toBe("missing");
  });

  it("reports unavailable when the server cannot be reached", async () => {
    const fake = vi.fn(() => Promise.reject(new Error("ECONNREFUSED"))) as unknown as typeof fetch;
    const s = await fetchStatus(fake);
    expect(s.server).toBe("unavailable");
    expect(s.version).toBeNull();
  });

  it("a version mismatch overrides every other indicator", async () => {
    const fake = vi.fn((url: string) =>
      Promise.resolve(
        String(url).includes("version")
          ? new Response(JSON.stringify({ ...GOOD, protocolVersion: 99 }), { status: 200 })
          : new Response(JSON.stringify({ server: "ok", database: "ok", forgeRuntime: "ok" }), {
              status: 200,
            }),
      ),
    ) as unknown as typeof fetch;
    const s = await fetchStatus(fake);
    expect(s.server).toBe("version-mismatch");
    expect(s.database).toBe("version-mismatch");
  });
});

describe("isNewBuild", () => {
  it("is a new build only when both builds are known and differ", () => {
    expect(isNewBuild("f1794ba", "f7e5a8e")).toBe(true);
    expect(isNewBuild("f1794ba", "f1794ba")).toBe(false);
    // Unknown is not newer: an older server, or a development run.
    expect(isNewBuild(null, "f7e5a8e")).toBe(false);
    expect(isNewBuild("f1794ba", null)).toBe(false);
  });
});

describe("buildTagOf (P11-E16)", () => {
  it("is the server's tag: SHA-256 of the build id, the first 16 hex (HttpEfficiencyTest)", async () => {
    expect(await buildTagOf("dev")).toBe("ef260e9aa3c673af");
    expect(await buildTagOf("4a5acfe")).toBe("7e0996dfcf0124fe");
    expect(await buildTagOf(null)).toBe(null);
  });
});
